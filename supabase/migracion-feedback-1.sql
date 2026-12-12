-- Feedback 1 de José: pago mensual, IDs por plan, topes de campañas, soporte y recomendaciones.

alter table public.perfiles add column if not exists pagado_hasta date;

create or replace function public.hoy_cr()
returns date
language sql
stable
as $$
  select (now() at time zone 'America/Costa_Rica')::date;
$$;

create or replace function public.vence_plan(p_membresia text, p_desde date)
returns date
language sql
immutable
as $$
  select case
    when coalesce(p_membresia, '') = 'Equipo' then null
    when coalesce(p_membresia, '') ilike '%demo%' then coalesce(p_desde, current_date) + 30
    else (coalesce(p_desde, current_date) + interval '1 month')::date
  end;
$$;

update public.perfiles
set pagado_hasta = case
  when membresia ilike '%demo%' then coalesce(fecha_creacion, public.hoy_cr()) + 30
  else (public.inicio_ciclo(fecha_creacion)::date + interval '1 month')::date
end
where pagado_hasta is null
  and rol = 'cliente'
  and membresia <> 'Equipo';

create or replace function public.cuenta_al_dia()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select p.rol in ('admin', 'soporte')
      or p.membresia = 'Equipo'
      or p.pagado_hasta is null
      or public.hoy_cr() < p.pagado_hasta
    from public.perfiles p
    where p.id = auth.uid()
  ), false);
$$;

revoke all on function public.cuenta_al_dia() from public;
grant execute on function public.cuenta_al_dia() to authenticated;

create or replace function public.proteger_perfil()
returns trigger
language plpgsql
set search_path = public
as $$
begin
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

-- IDs DEM / BAS / PRO / PRE + número

create sequence if not exists public.codigos_cuenta;

create or replace function public.prefijo_plan(p_membresia text)
returns text
language sql
immutable
as $$
  select case
    when coalesce(p_membresia, '') ilike '%premium%' then 'PRE'
    when coalesce(p_membresia, '') ilike '%pro%' then 'PRO'
    when coalesce(p_membresia, '') ilike '%basic%' then 'BAS'
    when coalesce(p_membresia, '') ilike '%demo%' then 'DEM'
    else null
  end;
$$;

create or replace function public.poner_codigo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  prefijo text := public.prefijo_plan(new.membresia);
begin
  if coalesce(new.rol, 'cliente') <> 'cliente' or prefijo is null then
    return new;
  end if;
  if coalesce(trim(new.codigo), '') = '' then
    new.codigo := prefijo || lpad(nextval('public.codigos_cuenta')::text, 5, '0');
  elsif new.codigo ~ '^(DEM|BAS|PRO|PRE)[0-9]+$' then
    new.codigo := prefijo || substring(new.codigo from 4);
  end if;
  if tg_op = 'INSERT' and new.pagado_hasta is null then
    new.pagado_hasta := public.vence_plan(new.membresia, coalesce(new.fecha_creacion, public.hoy_cr()));
  end if;
  return new;
end;
$$;

drop trigger if exists poner_codigo on public.perfiles;
create trigger poner_codigo
before insert or update of membresia, codigo on public.perfiles
for each row execute function public.poner_codigo();

update public.perfiles
set codigo = public.prefijo_plan(membresia) || lpad(substring(codigo from '-([0-9]+)$'), 5, '0')
where rol = 'cliente'
  and public.prefijo_plan(membresia) is not null
  and codigo !~ '^(DEM|BAS|PRO|PRE)[0-9]+$'
  and codigo ~ '-[0-9]+$';

select setval(
  'public.codigos_cuenta',
  greatest(2041, coalesce((
    select max(substring(codigo from 4)::int)
    from public.perfiles
    where codigo ~ '^(DEM|BAS|PRO|PRE)[0-9]+$'
  ), 0))
);

update public.perfiles
set codigo = ''
where rol = 'cliente'
  and public.prefijo_plan(membresia) is not null
  and codigo !~ '^(DEM|BAS|PRO|PRE)[0-9]+$';

-- Topes: creadas en total y publicadas a la vez

create or replace function public.topes_plan(p_plan text, out publicadas int, out creadas int)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  begin
    select nullif(item->>'landings', '')::int, nullif(item->>'creadas', '')::int
    into publicadas, creadas
    from public.ajustes a
    cross join lateral jsonb_array_elements(a.valor::jsonb) item
    where a.clave = 'planes_config'
      and (
        item->>'name' = coalesce(p_plan, '')
        or item->>'label' = replace(coalesce(p_plan, ''), 'Contact2me ', '')
      )
    limit 1;
  exception when others then
    publicadas := null;
    creadas := null;
  end;
  if publicadas is null then
    publicadas := case
      when coalesce(p_plan, '') ilike '%premium%' then 10
      when coalesce(p_plan, '') ilike '%pro%' then 5
      when coalesce(p_plan, '') ilike '%basic%' then 2
      when coalesce(p_plan, '') ilike '%demo%' then 1
      else null
    end;
  end if;
  if creadas is null then
    creadas := case
      when coalesce(p_plan, '') ilike '%premium%' then 15
      when coalesce(p_plan, '') ilike '%pro%' then 7
      when coalesce(p_plan, '') ilike '%basic%' then 3
      when coalesce(p_plan, '') ilike '%demo%' then 1
      else null
    end;
  end if;
  if creadas is not null and publicadas is not null and creadas < publicadas then
    creadas := publicadas;
  end if;
end;
$$;

create or replace function public.limitar_campanas()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  plan text;
  papel text;
  tope_publicadas int;
  tope_creadas int;
  total int;
  activas int;
begin
  select membresia, rol into plan, papel from public.perfiles where id = new.user_id;
  if papel = 'admin' or public.es_admin() then
    return new;
  end if;
  select t.publicadas, t.creadas into tope_publicadas, tope_creadas from public.topes_plan(plan) t;
  if tg_op = 'INSERT' and tope_creadas is not null then
    select count(*) into total from public.campanas where user_id = new.user_id;
    if total >= tope_creadas then
      raise exception 'Tu plan permite crear % campañas. Borra una para crear otra.', tope_creadas;
    end if;
  end if;
  if new.estado = 'activa'
    and tope_publicadas is not null
    and (tg_op = 'INSERT' or old.estado is distinct from 'activa') then
    select count(*) into activas
    from public.campanas
    where user_id = new.user_id and estado = 'activa' and id <> new.id;
    if activas >= tope_publicadas then
      if tg_op = 'INSERT' then
        new.estado := 'pausada';
      else
        raise exception 'Usted solo puede publicar % campañas en simultáneo. Pausa otra para publicar esta.', tope_publicadas;
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists limitar_campanas on public.campanas;
create trigger limitar_campanas
before insert or update of estado on public.campanas
for each row execute function public.limitar_campanas();

-- Mensajes de soporte

create table if not exists public.mensajes_soporte (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.perfiles (id) on delete cascade,
  codigo text not null default '',
  nombre text not null default '',
  asunto text not null default '',
  texto text not null,
  archivos jsonb not null default '[]'::jsonb,
  zona_horaria text not null default 'America/Costa_Rica',
  leido boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.firmar_soporte()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select coalesce(codigo, ''), coalesce(nombre, ''), coalesce(nullif(zona_horaria, ''), new.zona_horaria, 'America/Costa_Rica')
  into new.codigo, new.nombre, new.zona_horaria
  from public.perfiles
  where id = new.user_id;
  new.leido := false;
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists firmar_soporte on public.mensajes_soporte;
create trigger firmar_soporte
before insert on public.mensajes_soporte
for each row execute function public.firmar_soporte();

alter table public.mensajes_soporte enable row level security;

drop policy if exists "leer soporte" on public.mensajes_soporte;
create policy "leer soporte" on public.mensajes_soporte
for select to authenticated
using (user_id = auth.uid() or public.es_admin());

drop policy if exists "crear soporte" on public.mensajes_soporte;
create policy "crear soporte" on public.mensajes_soporte
for insert to authenticated
with check (user_id = auth.uid() and length(trim(texto)) > 0);

drop policy if exists "editar soporte" on public.mensajes_soporte;
create policy "editar soporte" on public.mensajes_soporte
for update to authenticated
using (public.es_admin())
with check (public.es_admin());

drop policy if exists "borrar soporte" on public.mensajes_soporte;
create policy "borrar soporte" on public.mensajes_soporte
for delete to authenticated
using (public.es_admin());

grant select, insert, update, delete on public.mensajes_soporte to authenticated;
grant select, insert, update, delete on public.mensajes_soporte to service_role;

-- Recomendaciones

create sequence if not exists public.codigos_recomendacion;

create table if not exists public.recomendaciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.perfiles (id) on delete cascade,
  codigo text not null default '',
  recomienda_codigo text not null default '',
  recomienda_nombre text not null default '',
  nombre text not null default '',
  correo text not null default '',
  telefono text not null default '',
  plan text not null check (plan in ('Contact2me Demo', 'Contact2me Basic', 'Contact2me Pro', 'Contact2me Premium')),
  estado text not null default 'inactivo' check (estado in ('inactivo', 'activo')),
  cuenta_id uuid references public.perfiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists recomendaciones_codigo on public.recomendaciones (codigo);

create or replace function public.firmar_recomendacion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.codigo := 'REC' || lpad(nextval('public.codigos_recomendacion')::text, 5, '0');
  select coalesce(codigo, ''), coalesce(nombre, '')
  into new.recomienda_codigo, new.recomienda_nombre
  from public.perfiles
  where id = new.user_id;
  if not public.es_admin() then
    new.estado := 'inactivo';
    new.cuenta_id := null;
  end if;
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists firmar_recomendacion on public.recomendaciones;
create trigger firmar_recomendacion
before insert on public.recomendaciones
for each row execute function public.firmar_recomendacion();

alter table public.recomendaciones enable row level security;

drop policy if exists "leer recomendaciones" on public.recomendaciones;
create policy "leer recomendaciones" on public.recomendaciones
for select to authenticated
using (user_id = auth.uid() or public.es_admin());

drop policy if exists "crear recomendaciones" on public.recomendaciones;
create policy "crear recomendaciones" on public.recomendaciones
for insert to authenticated
with check (
  user_id = auth.uid()
  and length(trim(nombre || correo || telefono)) > 0
);

drop policy if exists "editar recomendaciones" on public.recomendaciones;
create policy "editar recomendaciones" on public.recomendaciones
for update to authenticated
using (public.es_admin())
with check (public.es_admin());

drop policy if exists "borrar recomendaciones" on public.recomendaciones;
create policy "borrar recomendaciones" on public.recomendaciones
for delete to authenticated
using (public.es_admin());

grant select, insert, update, delete on public.recomendaciones to authenticated;
grant select, insert, update, delete on public.recomendaciones to service_role;

-- Cuentas pausadas fuera también de las tablas nuevas

drop policy if exists "solo cuentas activas" on public.mensajes_soporte;
create policy "solo cuentas activas" on public.mensajes_soporte
as restrictive for all to authenticated
using (public.cuenta_activa())
with check (public.cuenta_activa());

drop policy if exists "solo cuentas activas" on public.recomendaciones;
create policy "solo cuentas activas" on public.recomendaciones
as restrictive for all to authenticated
using (public.cuenta_activa())
with check (public.cuenta_activa());

-- Cuenta vencida: entra y mira, pero no crea, cambia ni borra nada. Soporte sí puede escribir.

do $$
declare
  t record;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public' and rowsecurity
  loop
    execute format('drop policy if exists "cuenta al dia crear" on public.%I', t.tablename);
    execute format('drop policy if exists "cuenta al dia editar" on public.%I', t.tablename);
    execute format('drop policy if exists "cuenta al dia borrar" on public.%I', t.tablename);
    if t.tablename <> 'mensajes_soporte' then
      execute format(
        'create policy "cuenta al dia crear" on public.%I as restrictive for insert to authenticated with check (public.cuenta_al_dia())',
        t.tablename
      );
    end if;
    execute format(
      'create policy "cuenta al dia editar" on public.%I as restrictive for update to authenticated using (public.cuenta_al_dia()) with check (public.cuenta_al_dia())',
      t.tablename
    );
    execute format(
      'create policy "cuenta al dia borrar" on public.%I as restrictive for delete to authenticated using (public.cuenta_al_dia())',
      t.tablename
    );
  end loop;
end $$;

drop policy if exists "medios subir" on storage.objects;
create policy "medios subir"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'medios'
  and (
    public.es_admin()
    or (
      (storage.foldername(name))[1] = auth.uid()::text
      and (public.cuenta_al_dia() or (storage.foldername(name))[2] = 'soporte')
    )
  )
);

drop policy if exists "medios borrar" on storage.objects;
create policy "medios borrar"
on storage.objects for delete to authenticated
using (
  bucket_id = 'medios'
  and (
    public.es_admin()
    or ((storage.foldername(name))[1] = auth.uid()::text and public.cuenta_al_dia())
  )
);

-- Planes: Demo 30 días, creadas 1/3/7/15, publicadas 1/2/5/10

update public.ajustes
set valor = (
  select jsonb_agg(
    case item->>'label'
      when 'Demo' then item || jsonb_build_object(
        'landings', 1, 'creadas', 1, 'period', '30 días', 'price', 'Gratis 30 días',
        'detail', '30 días. 1 campaña. 100 000 tokens. Cursos Basic.',
        'features', jsonb_build_array(
          jsonb_build_object('ok', true, 'text', '1 campaña creada y publicada'),
          jsonb_build_object('ok', true, 'text', '100 000 tokens de referencia para crearla y personalizarla'),
          jsonb_build_object('ok', true, 'text', 'Academia Basic'),
          jsonb_build_object('ok', false, 'text', 'Academia Pro'),
          jsonb_build_object('ok', false, 'text', 'Academia Premium')))
      when 'Basic' then item || jsonb_build_object(
        'landings', 2, 'creadas', 3,
        'detail', 'Hasta 3 campañas, 2 publicadas a la vez. 300 000 tokens. Academia Basic.',
        'features', jsonb_build_array(
          jsonb_build_object('ok', true, 'text', 'Hasta 3 campañas creadas'),
          jsonb_build_object('ok', true, 'text', '2 campañas publicadas a la vez'),
          jsonb_build_object('ok', true, 'text', '300 000 tokens de referencia para crearlas y personalizarlas'),
          jsonb_build_object('ok', true, 'text', 'Academia Basic'),
          jsonb_build_object('ok', false, 'text', 'Academia Pro'),
          jsonb_build_object('ok', false, 'text', 'Academia Premium')))
      when 'Pro' then item || jsonb_build_object(
        'landings', 5, 'creadas', 7,
        'detail', 'Hasta 7 campañas, 5 publicadas a la vez. 500 000 tokens. Academia Basic y Pro.',
        'features', jsonb_build_array(
          jsonb_build_object('ok', true, 'text', 'Hasta 7 campañas creadas'),
          jsonb_build_object('ok', true, 'text', '5 campañas publicadas a la vez'),
          jsonb_build_object('ok', true, 'text', '500 000 tokens de referencia para crearlas y personalizarlas'),
          jsonb_build_object('ok', true, 'text', 'Academia Basic y Pro'),
          jsonb_build_object('ok', false, 'text', 'Academia Premium')))
      when 'Premium' then item || jsonb_build_object(
        'landings', 10, 'creadas', 15,
        'detail', 'Hasta 15 campañas, 10 publicadas a la vez. 1 000 000 tokens. Todas las academias.',
        'features', jsonb_build_array(
          jsonb_build_object('ok', true, 'text', 'Hasta 15 campañas creadas'),
          jsonb_build_object('ok', true, 'text', '10 campañas publicadas a la vez'),
          jsonb_build_object('ok', true, 'text', '1 000 000 tokens de referencia para crearlas y personalizarlas'),
          jsonb_build_object('ok', true, 'text', 'Academia Basic, Pro y Premium')))
      else item
    end
    order by ord
  )::text
  from jsonb_array_elements(valor::jsonb) with ordinality as x(item, ord)
)
where clave = 'planes_config';

update public.ajustes
set valor = (
  select coalesce(jsonb_object_agg(k, (
    select coalesce(jsonb_agg(p), '[]'::jsonb)
    from jsonb_array_elements_text(v) p
    where p <> 'demo'
  ) || case when v ? 'demo' and not v ? 'basico' then '["basico"]'::jsonb else '[]'::jsonb end), '{}'::jsonb)::text
  from jsonb_each(valor::jsonb) as e(k, v)
)
where clave = 'cursos_planes' and valor ~ '^\s*\{';

-- Una recomendación pasa a ACTIVO cuando se crea una cuenta con ese correo.
create or replace function public.activar_recomendacion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.recomendaciones
  set estado = 'activo', cuenta_id = new.id
  where estado = 'inactivo'
    and correo <> ''
    and lower(correo) in (lower(coalesce(new.correo, '')), lower(coalesce(new.correo_login, '')));
  return new;
end;
$$;

drop trigger if exists activar_recomendacion on public.perfiles;
create trigger activar_recomendacion
after insert on public.perfiles
for each row execute function public.activar_recomendacion();
