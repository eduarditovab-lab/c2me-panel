-- Guarda la fecha en que el cliente aceptó los términos y la privacidad.
-- No cambia el cobro, ni los precios, ni los estados.

alter table public.pedidos_pago add column if not exists terminos_aceptados_en timestamptz;
alter table public.pedidos_pago add column if not exists privacidad_aceptada_en timestamptz;
alter table public.perfiles add column if not exists terminos_aceptados_en timestamptz;
alter table public.perfiles add column if not exists privacidad_aceptada_en timestamptz;

-- Todo pedido de pago nace del formulario, que exige marcar las dos casillas.
create or replace function public.aceptacion_pedido()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.terminos_aceptados_en is null then
    new.terminos_aceptados_en := now();
  end if;
  if new.privacidad_aceptada_en is null then
    new.privacidad_aceptada_en := now();
  end if;
  return new;
end;
$$;

drop trigger if exists aceptacion_pedido on public.pedidos_pago;
create trigger aceptacion_pedido
before insert on public.pedidos_pago
for each row execute function public.aceptacion_pedido();

-- Cuenta Demo: el formulario también exige las dos casillas.
create or replace function public.unirse_demo(
  p_usuario text,
  p_nombre text,
  p_correo text,
  p_clave text,
  p_ref text default ''
) returns text
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  new_id uuid := gen_random_uuid();
  inst uuid;
  clean_usuario text := lower(trim(coalesce(p_usuario, '')));
  clean_nombre text := trim(coalesce(p_nombre, ''));
  clean_correo text := lower(trim(coalesce(p_correo, '')));
  clean_ref text := upper(trim(coalesce(p_ref, '')));
  nuevo_codigo text;
begin
  if (select count(*) from public.perfiles where membresia = 'Contact2me Demo' and fecha_creacion = public.hoy_cr()) >= 40 then
    raise exception 'Por hoy ya no hay pruebas disponibles. Intenta mañana.';
  end if;
  if length(clean_usuario) < 3 or length(clean_nombre) < 2 or length(coalesce(p_clave, '')) < 6
     or clean_correo !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Completa nombre, usuario, correo y una clave de 6 caracteres';
  end if;
  if clean_usuario !~ '^[a-z0-9._-]{3,40}$' then
    raise exception 'El usuario solo puede tener letras, números, punto o guion';
  end if;
  if exists (
    select 1 from public.perfiles
    where lower(usuario) = clean_usuario
       or lower(username) = clean_usuario
       or lower(correo_login) = clean_correo
  ) then
    raise exception 'Ese usuario o correo ya existe';
  end if;

  select instance_id into inst from auth.users limit 1;
  if inst is null then
    inst := '00000000-0000-0000-0000-000000000000';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    inst, new_id, 'authenticated', 'authenticated', clean_correo,
    crypt(p_clave, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('usuario', clean_usuario),
    now(), now(), '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(), new_id,
    jsonb_build_object('sub', new_id::text, 'email', clean_correo),
    'email', new_id::text, now(), now(), now()
  );

  insert into public.perfiles (
    id, usuario, nombre, username, rol, membresia, correo, correo_login, activo, fecha_creacion,
    terminos_aceptados_en, privacidad_aceptada_en
  ) values (
    new_id, clean_usuario, clean_nombre, clean_usuario, 'cliente', 'Contact2me Demo',
    clean_correo, clean_correo, true, current_date,
    now(), now()
  );

  select codigo into nuevo_codigo from public.perfiles where id = new_id;

  if clean_ref <> '' then
    update public.recomendaciones
    set estado = 'activo', cuenta_id = new_id
    where codigo = clean_ref and estado = 'inactivo';
  end if;

  return coalesce(nuevo_codigo, '');
end;
$$;

revoke all on function public.unirse_demo(text, text, text, text, text) from public;
grant execute on function public.unirse_demo(text, text, text, text, text) to anon, authenticated;

-- Compra: al crear la cuenta se copia la aceptación que quedó en el pedido.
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
  update public.perfiles
  set terminos_aceptados_en = coalesce(terminos_aceptados_en, ped.terminos_aceptados_en),
      privacidad_aceptada_en = coalesce(privacidad_aceptada_en, ped.privacidad_aceptada_en)
  where id = ped.user_id
    and (ped.terminos_aceptados_en is not null or ped.privacidad_aceptada_en is not null);
  precio := public.precio_plan(ped.plan);
  if precio is null then
    return;
  end if;
  total := (precio->>'dolares')::numeric;
  base := coalesce((precio->>'base')::numeric, round(total / 1.13, 2));
  iva := coalesce((precio->>'iva')::numeric, round(total - base, 2));
  factura := concat(
    'BERCORP S.A.', E'\n',
    'San José, Costa Rica', E'\n\n',
    'Hola ', ped.nombre, '.', E'\n\n',
    'Factura de tu membresía ', precio->>'nombre', '.', E'\n\n',
    'Compra: USD ', to_char(base, 'FM999990.00'), E'\n',
    'IVA ', coalesce(precio->>'iva_pct', '13'), '%: USD ', to_char(iva, 'FM999990.00'), E'\n',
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

-- El cliente no puede mover la fecha de aceptación desde el navegador.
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
    new.terminos_aceptados_en := old.terminos_aceptados_en;
    new.privacidad_aceptada_en := old.privacidad_aceptada_en;
  end if;
  return new;
end;
$$;
