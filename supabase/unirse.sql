-- Precios públicos de la página Únete, sin abrir el resto de ajustes.
create or replace function public.precios_unete()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select valor from public.ajustes where clave = 'planes_config' limit 1;
$$;

revoke all on function public.precios_unete() from public;
grant execute on function public.precios_unete() to anon, authenticated;

-- Crea solo una cuenta Demo. La usan quienes tocan «PRUEBE C-2Me ahora».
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
    id, usuario, nombre, username, rol, membresia, correo, correo_login, activo, fecha_creacion
  ) values (
    new_id, clean_usuario, clean_nombre, clean_usuario, 'cliente', 'Contact2me Demo',
    clean_correo, clean_correo, true, current_date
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

-- Aviso al administrador cuando alguien quiere Basic, Pro o Premium.
create or replace function public.pedir_plan(
  p_nombre text,
  p_correo text,
  p_telefono text,
  p_plan text,
  p_ref text default ''
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  admin_id uuid;
  clean_nombre text := trim(coalesce(p_nombre, ''));
  clean_correo text := lower(trim(coalesce(p_correo, '')));
  clean_tel text := trim(coalesce(p_telefono, ''));
  clean_plan text := lower(trim(coalesce(p_plan, '')));
  clean_ref text := upper(trim(coalesce(p_ref, '')));
begin
  if clean_plan not in ('basic', 'pro', 'premium') then
    raise exception 'Elige Basic, Pro o Premium';
  end if;
  if length(clean_nombre) < 2 or clean_correo !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Escribe tu nombre y un correo válido';
  end if;
  select id into admin_id from public.perfiles
  where rol = 'admin' and activo is distinct from false
  order by fecha_creacion nulls last
  limit 1;
  if admin_id is null then
    raise exception 'No hay un administrador para recibir la solicitud';
  end if;
  insert into public.mensajes_soporte (user_id, asunto, texto)
  values (
    admin_id,
    'Quiere la membresía ' || upper(clean_plan),
    clean_nombre || E'\n' || clean_correo
      || case when clean_tel <> '' then E'\nWhatsApp: ' || clean_tel else '' end
      || case when clean_ref <> '' then E'\nCódigo de recomendación: ' || clean_ref else '' end
      || E'\nTodavía no hay cobro en línea. Cuando confirmes el pago, crea la cuenta en Cuentas.'
  );
end;
$$;

revoke all on function public.pedir_plan(text, text, text, text, text) from public;
grant execute on function public.pedir_plan(text, text, text, text, text) to anon, authenticated;
