-- La mensualidad y el paso de Demo a un plan se cobran dentro del panel.
-- La compra en la web sigue creando la cuenta y el ID.

alter table public.pedidos_pago add column if not exists tipo text not null default 'compra';
alter table public.pedidos_pago add column if not exists cuenta_id uuid;

create or replace function public.proteger_perfil()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(current_setting('app.cobro', true), '') = 'panel' then
    return new;
  end if;
  if auth.uid() is not null and not public.es_admin() then
    new.rol := old.rol;
    new.usuario := old.usuario;
    new.username := old.username;
    new.membresia := old.membresia;
    new.codigo := old.codigo;
    new.correo_login := old.correo_login;
    new.fecha_creacion := old.fecha_creacion;
    new.activo := old.activo;
    new.pagado_hasta := old.pagado_hasta;
  end if;
  return new;
end;
$$;

create or replace function public.iniciar_cobro_panel(
  p_plan text,
  p_medio text,
  p_regreso text,
  p_tipo text
) returns text
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
  perfil public.perfiles%rowtype;
  plan text := lower(trim(coalesce(p_plan, '')));
  medio text := lower(trim(coalesce(p_medio, '')));
  tipo text := lower(trim(coalesce(p_tipo, '')));
  regreso text := trim(coalesce(p_regreso, ''));
  memb text;
  clean_nombre text;
  clean_correo text;
  clean_tel text;
  precio jsonb;
  centavos int;
  dolares text;
  nombre_item text;
  pedido uuid;
  respuesta public.http_response;
  datos jsonb := '{}'::jsonb;
  secreto text;
  paypal_id text;
  paypal_secret text;
  token text;
  sesion_id text := '';
  url text := '';
  admin_id uuid;
begin
  if uid is null then
    raise exception 'Entra a tu cuenta para pagar';
  end if;
  select * into perfil from public.perfiles where id = uid;
  if not found or perfil.rol is distinct from 'cliente' or perfil.activo is false then
    raise exception 'Esta cuenta no paga desde aquí';
  end if;
  if plan not in ('basic', 'pro', 'premium') then
    raise exception 'Elige Basic, Pro o Premium';
  end if;
  if tipo not in ('mes', 'subir') or medio not in ('stripe', 'paypal') then
    raise exception 'No se pudo abrir el pago';
  end if;
  memb := lower(coalesce(perfil.membresia, ''));
  if tipo = 'mes' then
    if memb like '%demo%'
      or not (
        (plan = 'premium' and memb like '%premium%')
        or (plan = 'pro' and memb like '%pro%' and memb not like '%premium%')
        or (plan = 'basic' and memb like '%basic%')
      ) then
      raise exception 'La mensualidad se paga del plan que ya tienes';
    end if;
  elsif memb not like '%demo%' then
    raise exception 'Desde Demo se elige el plan y se paga aquí';
  end if;
  if regreso !~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._~/-]*)?$'
     and regreso !~ '^http://(127\.0\.0\.1|localhost)(:[0-9]+)?(/[A-Za-z0-9._~/-]*)?$' then
    raise exception 'La página de regreso no es válida';
  end if;

  precio := public.precio_plan(plan);
  if precio is null then
    raise exception 'No se pudo abrir el pago';
  end if;
  if tipo = 'mes' then
    centavos := (precio->>'mes_centavos')::int;
    dolares := precio->>'mes_dolares';
    nombre_item := (precio->>'nombre') || ' · mensualidad';
  else
    centavos := (precio->>'centavos')::int;
    dolares := precio->>'dolares';
    nombre_item := precio->>'nombre';
  end if;
  if coalesce(centavos, 0) < 50 then
    raise exception 'El cobro mínimo para abrir el pago es USD 0.50';
  end if;

  clean_nombre := left(trim(coalesce(perfil.nombre, '')), 80);
  if length(clean_nombre) < 2 then
    clean_nombre := 'Cliente C-2Me';
  end if;
  clean_correo := lower(trim(coalesce(nullif(perfil.correo_login, ''), nullif(perfil.correo, ''), '')));
  if clean_correo !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    select lower(email) into clean_correo from auth.users where id = uid;
  end if;
  if coalesce(clean_correo, '') !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Tu cuenta no tiene un correo para el pago';
  end if;
  clean_tel := left(trim(coalesce(perfil.whatsapp, '')), 30);

  insert into public.pedidos_pago (plan, medio, nombre, correo, telefono, tipo, cuenta_id)
  values (plan, medio, clean_nombre, clean_correo, clean_tel, tipo, uid)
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
        || '&line_items[0][price_data][unit_amount]=' || centavos::text
        || '&line_items[0][price_data][product_data][name]=' || public.urlencode(nombre_item)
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
          'description', nombre_item,
          'amount', jsonb_build_object('currency_code', 'USD', 'value', dolares)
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
        case when tipo = 'mes' then 'Empezó la mensualidad ' else 'Empezó el cambio a ' end || upper(plan),
        clean_nombre || E'\n' || clean_correo || E'\nMedio: ' || medio
      );
    exception when others then
      null;
    end;
  end if;

  return url;
end;
$$;

revoke all on function public.iniciar_cobro_panel(text, text, text, text) from public;
grant execute on function public.iniciar_cobro_panel(text, text, text, text) to authenticated;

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
  centavos_ok int;
  dolares_ok numeric;
  hoy date;
  actual date;
  hasta date;
  codigo_listo text := '';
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
  if ped.estado = 'al_dia' then
    return jsonb_build_object(
      'al_dia', true,
      'tipo', coalesce(ped.tipo, 'compra'),
      'hasta', (select pagado_hasta from public.perfiles where id = ped.cuenta_id),
      'codigo', coalesce((select codigo from public.perfiles where id = ped.cuenta_id), '')
    );
  end if;
    if ped.estado <> 'pendiente' then
    raise exception 'No se pudo confirmar el pago';
  end if;

  precio := public.precio_plan(ped.plan);
  if precio is null then
    raise exception 'No se pudo confirmar el pago';
  end if;
  if coalesce(ped.tipo, 'compra') = 'mes' then
    centavos_ok := (precio->>'mes_centavos')::int;
    dolares_ok := (precio->>'mes_dolares')::numeric;
  else
    centavos_ok := (precio->>'centavos')::int;
    dolares_ok := (precio->>'dolares')::numeric;
  end if;
  if centavos_ok is null or dolares_ok is null then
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
      and (datos->>'amount_total')::int = centavos_ok;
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
        and (datos->'purchase_units'->0->'amount'->>'value')::numeric = dolares_ok;
    end if;
  end if;

  if not pagado then
    raise exception 'El pago todavía no está confirmado';
  end if;

  if coalesce(ped.tipo, 'compra') in ('mes', 'subir') then
    if ped.cuenta_id is null then
      raise exception 'No se pudo confirmar el pago';
    end if;
    perform set_config('app.cobro', 'panel', true);
    hoy := public.hoy_cr();
    if ped.tipo = 'subir' then
      hasta := (hoy + interval '1 month')::date;
      update public.perfiles
      set membresia = precio->>'membresia', pagado_hasta = hasta
      where id = ped.cuenta_id;
    else
      select pagado_hasta into actual from public.perfiles where id = ped.cuenta_id;
      if actual is not null and actual > hoy then
        hasta := (actual + interval '1 month')::date;
      else
        hasta := (hoy + interval '1 month')::date;
      end if;
      update public.perfiles set pagado_hasta = hasta where id = ped.cuenta_id;
    end if;
    select coalesce(codigo, '') into codigo_listo from public.perfiles where id = ped.cuenta_id;
    update public.pedidos_pago
    set estado = 'al_dia', user_id = ped.cuenta_id, codigo = codigo_listo
    where id = ped.id;
    begin
      insert into public.notificaciones (titulo, cuerpo, prioridad, activa, destinatario_id)
      values (
        'Pago registrado',
        case when ped.tipo = 'subir' then 'Tu plan quedó activo hasta el ' else 'Tu mensualidad quedó pagada hasta el ' end
          || to_char(hasta, 'DD/MM/YYYY') || '.',
        'alta',
        true,
        ped.cuenta_id
      );
    exception when others then
      null;
    end;
    begin
      perform public.enviar_correo(
        ped.correo,
        'Pago de C-2Me',
        case when ped.tipo = 'subir'
          then 'Tu plan ' || coalesce(precio->>'nombre', '') || ' quedó activo hasta el ' || to_char(hasta, 'DD/MM/YYYY') || '.' || case when codigo_listo <> '' then E'\nID: ' || codigo_listo else '' end
          else 'Tu mensualidad quedó pagada. El plan sigue activo hasta el ' || to_char(hasta, 'DD/MM/YYYY') || '.'
        end
      );
    exception when others then
      null;
    end;
    return jsonb_build_object('al_dia', true, 'tipo', ped.tipo, 'hasta', hasta, 'codigo', codigo_listo);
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

