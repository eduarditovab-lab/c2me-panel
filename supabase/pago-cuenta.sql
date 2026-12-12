-- Al confirmarse el pago en Stripe o PayPal, se crea la cuenta en el panel.
-- La tabla no la lee el navegador. La clave inicial solo vuelve en la respuesta de cerrar_pago.

create table if not exists public.pedidos_pago (
  id uuid primary key default gen_random_uuid(),
  plan text not null,
  medio text not null default '',
  nombre text not null,
  correo text not null,
  telefono text not null default '',
  ref text not null default '',
  razon text not null default '',
  cedula text not null default '',
  direccion text not null default '',
  factura text not null default '',
  sesion text not null default '',
  estado text not null default 'pendiente',
  user_id uuid,
  usuario text not null default '',
  clave_inicial text not null default '',
  codigo text not null default '',
  creado timestamptz not null default now()
);

alter table public.pedidos_pago enable row level security;
revoke all on table public.pedidos_pago from public, anon, authenticated;
create unique index if not exists pedidos_pago_sesion on public.pedidos_pago (sesion) where sesion <> '';
alter table public.pedidos_pago add column if not exists correos_enviados boolean not null default false;

create or replace function public.precio_plan(p_plan text)
returns jsonb
language sql
immutable
as $$
  select case lower(trim(coalesce(p_plan, '')))
    when 'basic' then jsonb_build_object('centavos', 11187, 'dolares', '111.87', 'nombre', 'C-2Me Basic', 'membresia', 'Contact2me Basic')
    when 'pro' then jsonb_build_object('centavos', 33787, 'dolares', '337.87', 'nombre', 'C-2Me Pro', 'membresia', 'Contact2me Pro')
    when 'premium' then jsonb_build_object('centavos', 67687, 'dolares', '676.87', 'nombre', 'C-2Me Premium', 'membresia', 'Contact2me Premium')
    else null
  end;
$$;

revoke all on function public.precio_plan(text) from public;

create or replace function public.iniciar_pago(
  p_plan text,
  p_medio text,
  p_regreso text,
  p_nombre text,
  p_correo text,
  p_telefono text,
  p_ref text default '',
  p_razon text default '',
  p_cedula text default '',
  p_direccion text default '',
  p_factura text default ''
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  plan text := lower(trim(coalesce(p_plan, '')));
  medio text := lower(trim(coalesce(p_medio, '')));
  regreso text := trim(coalesce(p_regreso, ''));
  clean_nombre text := left(trim(coalesce(p_nombre, '')), 80);
  clean_correo text := left(lower(trim(coalesce(p_correo, ''))), 120);
  clean_tel text := left(trim(coalesce(p_telefono, '')), 30);
  clean_ref text := left(upper(trim(coalesce(p_ref, ''))), 40);
  clean_razon text := left(trim(coalesce(p_razon, '')), 120);
  clean_cedula text := left(trim(coalesce(p_cedula, '')), 40);
  clean_direccion text := left(trim(coalesce(p_direccion, '')), 160);
  clean_factura text := left(lower(trim(coalesce(p_factura, ''))), 120);
  precio jsonb;
  pedido uuid;
  admin_id uuid;
  respuesta public.http_response;
  datos jsonb := '{}'::jsonb;
  secreto text;
  paypal_id text;
  paypal_secret text;
  token text;
  sesion_id text := '';
  url text := '';
begin
  precio := public.precio_plan(plan);
  if precio is null then
    raise exception 'Elige Basic, Pro o Premium';
  end if;
  if medio not in ('stripe', 'paypal') then
    raise exception 'Elige Stripe o PayPal';
  end if;
  if length(clean_nombre) < 2 or clean_correo !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Escribe tu nombre y un correo válido';
  end if;
  if length(regexp_replace(clean_tel, '\D', '', 'g')) < 8 then
    raise exception 'Escribe tu WhatsApp';
  end if;
  if clean_factura <> '' and clean_factura !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'El correo de factura no es válido';
  end if;
  if regreso !~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._~/-]*)?$'
     and regreso !~ '^http://(127\.0\.0\.1|localhost)(:[0-9]+)?(/[A-Za-z0-9._~/-]*)?$' then
    raise exception 'La página de regreso no es válida';
  end if;

  insert into public.pedidos_pago (plan, medio, nombre, correo, telefono, ref, razon, cedula, direccion, factura)
  values (plan, medio, clean_nombre, clean_correo, clean_tel, clean_ref, clean_razon, clean_cedula, clean_direccion, clean_factura)
  returning id into pedido;

  if medio = 'stripe' then
    secreto := public.google_app_secreto('stripe_secret');
    if coalesce(secreto, '') = '' then
      raise exception 'No se pudo abrir el pago';
    end if;
    respuesta := public.http((
      'POST',
      'https://api.stripe.com/v1/checkout/sessions',
      array[
        row('Authorization', 'Bearer ' || secreto)::public.http_header,
        row('Content-Type', 'application/x-www-form-urlencoded')::public.http_header
      ],
      'application/x-www-form-urlencoded',
      'mode=payment'
        || '&success_url=' || public.urlencode(regreso || '?pago=ok&medio=stripe&session_id=') || '{CHECKOUT_SESSION_ID}'
        || '&cancel_url=' || public.urlencode(regreso || '?pago=cancelado')
        || '&client_reference_id=' || pedido::text
        || '&metadata[pedido]=' || pedido::text
        || '&customer_email=' || public.urlencode(clean_correo)
        || '&line_items[0][quantity]=1'
        || '&line_items[0][price_data][currency]=usd'
        || '&line_items[0][price_data][unit_amount]=' || (precio->>'centavos')
        || '&line_items[0][price_data][product_data][name]=' || public.urlencode(precio->>'nombre')
    )::public.http_request);
    begin
      datos := respuesta.content::jsonb;
    exception when others then
      datos := '{}'::jsonb;
    end;
    sesion_id := coalesce(datos->>'id', '');
    url := coalesce(datos->>'url', '');
  else
    paypal_id := public.google_app_secreto('paypal_client_id');
    paypal_secret := public.google_app_secreto('paypal_secret');
    if coalesce(paypal_id, '') = '' or coalesce(paypal_secret, '') = '' then
      raise exception 'No se pudo abrir el pago';
    end if;
    respuesta := public.http((
      'POST',
      'https://api-m.sandbox.paypal.com/v1/oauth2/token',
      array[
        row('Authorization', 'Basic ' || replace(encode(convert_to(paypal_id || ':' || paypal_secret, 'UTF8'), 'base64'), E'\n', ''))::public.http_header,
        row('Content-Type', 'application/x-www-form-urlencoded')::public.http_header
      ],
      'application/x-www-form-urlencoded',
      'grant_type=client_credentials'
    )::public.http_request);
    begin
      token := coalesce((respuesta.content::jsonb)->>'access_token', '');
    exception when others then
      token := '';
    end;
    if token = '' then
      raise exception 'No se pudo abrir el pago';
    end if;
    respuesta := public.http((
      'POST',
      'https://api-m.sandbox.paypal.com/v2/checkout/orders',
      array[
        row('Authorization', 'Bearer ' || token)::public.http_header,
        row('Content-Type', 'application/json')::public.http_header
      ],
      'application/json',
      jsonb_build_object(
        'intent', 'CAPTURE',
        'purchase_units', jsonb_build_array(jsonb_build_object(
          'custom_id', pedido::text,
          'description', precio->>'nombre',
          'amount', jsonb_build_object('currency_code', 'USD', 'value', precio->>'dolares')
        )),
        'application_context', jsonb_build_object(
          'brand_name', 'C-2Me',
          'user_action', 'PAY_NOW',
          'return_url', regreso || '?pago=ok&medio=paypal',
          'cancel_url', regreso || '?pago=cancelado'
        )
      )::text
    )::public.http_request);
    begin
      datos := respuesta.content::jsonb;
    exception when others then
      datos := '{}'::jsonb;
    end;
    sesion_id := coalesce(datos->>'id', '');
    select item->>'href' into url
    from jsonb_array_elements(coalesce(datos->'links', '[]'::jsonb)) item
    where item->>'rel' in ('approve', 'payer-action')
    limit 1;
  end if;

  if coalesce(respuesta.status, 0) >= 400 or coalesce(sesion_id, '') = '' or coalesce(url, '') = '' then
    raise exception 'No se pudo abrir el pago';
  end if;

  update public.pedidos_pago set sesion = sesion_id where id = pedido;

  select id into admin_id from public.perfiles
  where rol = 'admin' and activo is distinct from false
  order by fecha_creacion nulls last
  limit 1;
  if admin_id is not null then
    begin
      insert into public.mensajes_soporte (user_id, asunto, texto)
      values (
        admin_id,
        'Empezó el pago ' || upper(plan),
        clean_nombre || E'\n' || clean_correo
          || E'\nWhatsApp: ' || clean_tel
          || case when clean_ref <> '' then E'\nCódigo de recomendación: ' || clean_ref else '' end
          || case when clean_razon <> '' then E'\nRazón social: ' || clean_razon else '' end
          || case when clean_cedula <> '' then E'\nCédula jurídica: ' || clean_cedula else '' end
          || case when clean_direccion <> '' then E'\nDirección: ' || clean_direccion else '' end
          || case when clean_factura <> '' then E'\nCorreo de factura: ' || clean_factura else '' end
          || E'\nMedio: ' || medio
      );
    exception when others then
      null;
    end;
  end if;

  return url;
end;
$$;

revoke all on function public.iniciar_pago(text, text, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.iniciar_pago(text, text, text, text, text, text, text, text, text, text, text) to anon, authenticated;

create or replace function public.cerrar_pago(p_medio text, p_ref text)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  medio text := lower(trim(coalesce(p_medio, '')));
  referencia text := trim(coalesce(p_ref, ''));
  ped public.pedidos_pago%rowtype;
  precio jsonb;
  respuesta public.http_response;
  datos jsonb := '{}'::jsonb;
  secreto text;
  paypal_id text;
  paypal_secret text;
  token text;
  pagado boolean := false;
  new_id uuid := gen_random_uuid();
  inst uuid;
  alfabeto text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  bits bytea;
  clave text := '';
  i int;
  base text;
  candidato text;
  n int := 0;
  nuevo_codigo text := '';
  admin_id uuid;
begin
  if medio = 'stripe' and referencia !~ '^cs_[A-Za-z0-9_]+$' then
    raise exception 'No se pudo confirmar el pago';
  end if;
  if medio = 'paypal' and referencia !~ '^[0-9A-Z]{8,24}$' then
    raise exception 'No se pudo confirmar el pago';
  end if;
  if medio not in ('stripe', 'paypal') then
    raise exception 'No se pudo confirmar el pago';
  end if;

  select * into ped from public.pedidos_pago where sesion = referencia for update;
  if not found or ped.medio <> medio then
    raise exception 'No se pudo confirmar el pago';
  end if;
  if ped.estado = 'cuenta' then
    perform public.avisar_compra(ped.id);
    return jsonb_build_object(
      'usuario', ped.usuario,
      'clave', ped.clave_inicial,
      'codigo', ped.codigo,
      'panel', 'https://c2-me.app',
      'correo', coalesce((select correos_enviados from public.pedidos_pago where id = ped.id), false)
    );
  end if;
  if ped.estado = 'ya_existe' then
    return jsonb_build_object('ya', true, 'panel', 'https://c2-me.app');
  end if;
  if ped.estado <> 'pendiente' then
    raise exception 'No se pudo confirmar el pago';
  end if;

  precio := public.precio_plan(ped.plan);
  if precio is null then
    raise exception 'No se pudo confirmar el pago';
  end if;

  if medio = 'stripe' then
    secreto := public.google_app_secreto('stripe_secret');
    respuesta := public.http((
      'GET',
      'https://api.stripe.com/v1/checkout/sessions/' || referencia,
      array[row('Authorization', 'Bearer ' || coalesce(secreto, ''))::public.http_header],
      'application/json',
      ''
    )::public.http_request);
    begin
      datos := respuesta.content::jsonb;
    exception when others then
      datos := '{}'::jsonb;
    end;
    pagado := coalesce(respuesta.status, 0) < 400
      and datos->>'payment_status' = 'paid'
      and datos->'metadata'->>'pedido' = ped.id::text
      and (datos->>'amount_total') ~ '^[0-9]+$'
      and (datos->>'amount_total')::int = (precio->>'centavos')::int;
  else
    paypal_id := public.google_app_secreto('paypal_client_id');
    paypal_secret := public.google_app_secreto('paypal_secret');
    respuesta := public.http((
      'POST',
      'https://api-m.sandbox.paypal.com/v1/oauth2/token',
      array[
        row('Authorization', 'Basic ' || replace(encode(convert_to(coalesce(paypal_id, '') || ':' || coalesce(paypal_secret, ''), 'UTF8'), 'base64'), E'\n', ''))::public.http_header,
        row('Content-Type', 'application/x-www-form-urlencoded')::public.http_header
      ],
      'application/x-www-form-urlencoded',
      'grant_type=client_credentials'
    )::public.http_request);
    begin
      token := coalesce((respuesta.content::jsonb)->>'access_token', '');
    exception when others then
      token := '';
    end;
    if token <> '' then
      respuesta := public.http((
        'POST',
        'https://api-m.sandbox.paypal.com/v2/checkout/orders/' || referencia || '/capture',
        array[
          row('Authorization', 'Bearer ' || token)::public.http_header,
          row('Content-Type', 'application/json')::public.http_header
        ],
        'application/json',
        '{}'
      )::public.http_request);
      begin
        datos := respuesta.content::jsonb;
      exception when others then
        datos := '{}'::jsonb;
      end;
      if coalesce(respuesta.status, 0) >= 400 or datos->>'status' is distinct from 'COMPLETED' then
        respuesta := public.http((
          'GET',
          'https://api-m.sandbox.paypal.com/v2/checkout/orders/' || referencia,
          array[row('Authorization', 'Bearer ' || token)::public.http_header],
          'application/json',
          ''
        )::public.http_request);
        begin
          datos := respuesta.content::jsonb;
        exception when others then
          datos := '{}'::jsonb;
        end;
      end if;
      pagado := datos->>'status' = 'COMPLETED'
        and datos->'purchase_units'->0->>'custom_id' = ped.id::text
        and (datos->'purchase_units'->0->'amount'->>'value') ~ '^[0-9]+(\.[0-9]+)?$'
        and (datos->'purchase_units'->0->'amount'->>'value')::numeric = (precio->>'dolares')::numeric;
    end if;
  end if;

  if not pagado then
    raise exception 'El pago todavía no está confirmado';
  end if;

  if exists (
    select 1 from public.perfiles
    where lower(correo_login) = ped.correo or lower(correo) = ped.correo
  ) then
    update public.pedidos_pago set estado = 'ya_existe' where id = ped.id;
    return jsonb_build_object('ya', true, 'panel', 'https://c2-me.app');
  end if;

  bits := gen_random_bytes(12);
  for i in 0..11 loop
    clave := clave || substr(alfabeto, 1 + (get_byte(bits, i) % length(alfabeto)), 1);
  end loop;

  base := left(regexp_replace(split_part(ped.correo, '@', 1), '[^a-z0-9._-]', '', 'g'), 20);
  if length(base) < 3 then
    base := 'socio';
  end if;
  candidato := base;
  while exists (
    select 1 from public.perfiles
    where lower(usuario) = candidato or lower(username) = candidato
  ) loop
    n := n + 1;
    candidato := left(base, 16) || n::text;
    if n > 50 then
      raise exception 'No se pudo crear la cuenta';
    end if;
  end loop;

  select instance_id into inst from auth.users limit 1;
  if inst is null then
    inst := '00000000-0000-0000-0000-000000000000';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    inst, new_id, 'authenticated', 'authenticated', ped.correo,
    crypt(clave, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('usuario', candidato),
    now(), now(), '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(), new_id,
    jsonb_build_object('sub', new_id::text, 'email', ped.correo),
    'email', new_id::text, now(), now(), now()
  );

  insert into public.perfiles (
    id, usuario, nombre, username, rol, membresia, correo, correo_login, activo, fecha_creacion
  ) values (
    new_id, candidato, ped.nombre, candidato, 'cliente', precio->>'membresia',
    ped.correo, ped.correo, true, current_date
  );

  select codigo into nuevo_codigo from public.perfiles where id = new_id;

  if ped.ref <> '' then
    begin
      update public.recomendaciones
      set estado = 'activo', cuenta_id = new_id
      where codigo = ped.ref and estado = 'inactivo';
    exception when others then
      null;
    end;
  end if;

  update public.pedidos_pago
  set estado = 'cuenta', user_id = new_id, usuario = candidato, clave_inicial = clave, codigo = coalesce(nuevo_codigo, '')
  where id = ped.id;

  perform public.avisar_compra(ped.id);

  select id into admin_id from public.perfiles
  where rol = 'admin' and activo is distinct from false
  order by fecha_creacion nulls last
  limit 1;
  if admin_id is not null then
    begin
      insert into public.mensajes_soporte (user_id, asunto, texto)
      values (
        admin_id,
        'Pago confirmado ' || upper(ped.plan),
        'Cuenta creada: ' || coalesce(nuevo_codigo, '') || E'\nUsuario: ' || candidato
          || E'\n' || ped.nombre || E'\n' || ped.correo
          || E'\nWhatsApp: ' || ped.telefono
          || case when ped.ref <> '' then E'\nCódigo de recomendación: ' || ped.ref else '' end
          || case when ped.razon <> '' then E'\nRazón social: ' || ped.razon else '' end
          || case when ped.cedula <> '' then E'\nCédula jurídica: ' || ped.cedula else '' end
          || case when ped.direccion <> '' then E'\nDirección: ' || ped.direccion else '' end
          || case when ped.factura <> '' then E'\nCorreo de factura: ' || ped.factura else '' end
      );
    exception when others then
      null;
    end;
  end if;

  return jsonb_build_object(
    'usuario', candidato,
    'clave', clave,
    'codigo', coalesce(nuevo_codigo, ''),
    'panel', 'https://c2-me.app',
    'correo', coalesce((select correos_enviados from public.pedidos_pago where id = ped.id), false)
  );
exception
  when unique_violation then
    update public.pedidos_pago set estado = 'ya_existe' where id = ped.id and estado = 'pendiente';
    return jsonb_build_object('ya', true, 'panel', 'https://c2-me.app');
end;
$$;

revoke all on function public.cerrar_pago(text, text) from public;
grant execute on function public.cerrar_pago(text, text) to anon, authenticated;

create or replace function public.enviar_correo(p_para text, p_asunto text, p_cuerpo text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  destino text := lower(trim(coalesce(p_para, '')));
  asunto text := left(replace(replace(coalesce(p_asunto, ''), E'\n', ' '), E'\r', ' '), 140);
  cuerpo text := left(coalesce(p_cuerpo, ''), 8000);
  llave text;
  respuesta public.http_response;
  datos jsonb := '{}'::jsonb;
begin
  if destino !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or asunto = '' or cuerpo = '' then
    return false;
  end if;
  llave := public.google_app_secreto('correo_llave');
  if coalesce(llave, '') = '' then
    return false;
  end if;
  respuesta := public.http((
    'POST',
    'https://c2-me.com/correo.php',
    array[row('Content-Type', 'application/json')::public.http_header],
    'application/json',
    jsonb_build_object('llave', llave, 'para', destino, 'asunto', asunto, 'cuerpo', cuerpo)::text
  )::public.http_request);
  begin
    datos := respuesta.content::jsonb;
  exception when others then
    datos := '{}'::jsonb;
  end;
  return coalesce(respuesta.status, 0) = 200 and datos->>'ok' = 'true';
exception when others then
  return false;
end;
$$;

revoke all on function public.enviar_correo(text, text, text) from public;

create or replace function public.avisar_compra(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  ped public.pedidos_pago%rowtype;
  precio jsonb;
  total numeric;
  base numeric;
  iva numeric;
  factura text;
  acceso text;
  ok_factura boolean := false;
  ok_acceso boolean := false;
begin
  select * into ped from public.pedidos_pago where id = p_id for update;
  if not found or ped.estado <> 'cuenta' or ped.correos_enviados or ped.usuario = '' or ped.clave_inicial = '' then
    return;
  end if;
  precio := public.precio_plan(ped.plan);
  if precio is null then
    return;
  end if;
  total := (precio->>'dolares')::numeric;
  base := round(total / 1.13, 2);
  iva := round(total - base, 2);
  factura := concat(
    'BERCORP S.A.', E'\n',
    'San José, Costa Rica', E'\n\n',
    'Hola ', ped.nombre, '.', E'\n\n',
    'Factura de tu membresía ', precio->>'nombre', '.', E'\n\n',
    'Compra: USD ', to_char(base, 'FM999990.00'), E'\n',
    'IVA 13%: USD ', to_char(iva, 'FM999990.00'), E'\n',
    'Total: USD ', to_char(total, 'FM999990.00'), E'\n\n',
    'Esta factura corresponde al pago de la compra.'
  );
  acceso := concat(
    'Hola ', ped.nombre, '.', E'\n\n',
    'Tu cuenta de C-2Me ya está lista.', E'\n\n',
    'ID: ', ped.codigo, E'\n',
    'Usuario: ', ped.usuario, E'\n',
    'Clave: ', ped.clave_inicial, E'\n\n',
    'Entra al panel: https://c2-me.app'
  );
  update public.pedidos_pago set correos_enviados = true where id = ped.id;
  ok_factura := public.enviar_correo(ped.correo, 'Factura ' || (precio->>'nombre'), factura);
  ok_acceso := public.enviar_correo(ped.correo, 'Tu acceso a C-2Me', acceso);
  if not (ok_factura and ok_acceso) then
    update public.pedidos_pago set correos_enviados = false where id = ped.id;
  end if;
end;
$$;

revoke all on function public.avisar_compra(uuid) from public;

