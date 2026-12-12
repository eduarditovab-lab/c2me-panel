create table if not exists public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  usuario text unique not null,
  nombre text not null,
  username text unique not null,
  rol text not null default 'cliente' check (rol in ('cliente', 'admin')),
  membresia text not null default 'Contact2me Demo',
  codigo text,
  correo text,
  correo_login text unique,
  whatsapp text default '',
  ciudad text default '',
  titular text default '',
  bio text default '',
  instagram text default '',
  facebook text default '',
  linkedin text default '',
  tiktok text default '',
  calendly text default '',
  web text default '',
  pixel text default '',
  clarity text default '',
  brevo text default '',
  fecha_creacion date default current_date
);

create table if not exists public.campanas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.perfiles (id) on delete cascade,
  tipo text not null check (tipo in ('video', 'audiencia')),
  nombre text not null,
  slug text unique not null,
  titular text default '',
  mensaje text default '',
  whatsapp text default '',
  estado text not null default 'activa' check (estado in ('activa', 'pausada')),
  visitas integer not null default 0,
  landing jsonb,
  created_at timestamptz not null default now()
);

alter table public.campanas add column if not exists landing jsonb;

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.perfiles (id) on delete cascade,
  campaign_id uuid not null references public.campanas (id) on delete cascade,
  nombre text not null,
  correo text default '',
  telefono text default '',
  estado text not null default 'nuevo' check (estado in ('nuevo', 'contactado', 'cerrado')),
  monto numeric not null default 0,
  fecha timestamptz not null default now()
);

alter table public.leads add column if not exists monto numeric not null default 0;

create index if not exists campanas_user_id_idx on public.campanas (user_id);
create index if not exists leads_user_id_idx on public.leads (user_id);
create index if not exists leads_campaign_id_idx on public.leads (campaign_id);

alter table public.perfiles enable row level security;
alter table public.campanas enable row level security;
alter table public.leads enable row level security;

create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.perfiles
    where id = auth.uid() and rol = 'admin'
  );
$$;

create or replace function public.email_por_usuario(p_usuario text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select correo_login
  from public.perfiles
  where lower(usuario) = lower(trim(p_usuario))
  limit 1;
$$;

create or replace function public.pagina_publica(p_slug text)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result json;
begin
  select json_build_object(
    'campaign', json_build_object(
      'id', c.id,
      'userId', c.user_id,
      'tipo', c.tipo,
      'nombre', c.nombre,
      'slug', c.slug,
      'titular', c.titular,
      'mensaje', c.mensaje,
      'whatsapp', c.whatsapp,
      'estado', c.estado,
      'visitas', c.visitas,
      'landing', c.landing
    ),
    'person', json_build_object(
      'id', p.id,
      'nombre', p.nombre,
      'username', p.username,
      'titular', p.titular,
      'bio', p.bio,
      'whatsapp', p.whatsapp,
      'correo', p.correo,
      'instagram', p.instagram,
      'facebook', p.facebook,
      'linkedin', p.linkedin,
      'tiktok', p.tiktok,
      'calendly', p.calendly,
      'web', p.web,
      'pixel', p.pixel,
      'fotoUrl', p.foto_url
    )
  )
  into result
  from public.campanas c
  join public.perfiles p on p.id = c.user_id
  where c.slug = p_slug;

  if result is null then
    select json_build_object(
      'campaign', null,
      'person', json_build_object(
        'id', p.id,
        'nombre', p.nombre,
        'username', p.username,
        'titular', p.titular,
        'bio', p.bio,
        'whatsapp', p.whatsapp,
        'correo', p.correo,
        'instagram', p.instagram,
        'facebook', p.facebook,
        'linkedin', p.linkedin,
        'tiktok', p.tiktok,
        'calendly', p.calendly,
        'web', p.web,
        'pixel', p.pixel,
        'fotoUrl', p.foto_url
      )
    )
    into result
    from public.perfiles p
    where p.username = p_slug;
  end if;

  return result;
end;
$$;

create or replace function public.sumar_visita(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.campanas
  set visitas = visitas + 1
  where id = p_id;
end;
$$;

create or replace function public.crear_lead(
  p_campaign uuid,
  p_nombre text,
  p_correo text,
  p_telefono text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
  owner uuid;
begin
  if length(trim(coalesce(p_nombre, ''))) = 0
    or length(trim(coalesce(p_correo, ''))) = 0
    or length(trim(coalesce(p_telefono, ''))) = 0 then
    raise exception 'Datos incompletos';
  end if;

  select user_id into owner
  from public.campanas
  where id = p_campaign and estado = 'activa';

  if owner is null then
    raise exception 'Campaña no disponible';
  end if;

  insert into public.leads (user_id, campaign_id, nombre, correo, telefono)
  values (owner, p_campaign, trim(p_nombre), trim(p_correo), trim(p_telefono))
  returning id into new_id;

  return new_id;
end;
$$;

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
  end if;
  return new;
end;
$$;

drop trigger if exists proteger_perfil on public.perfiles;
create trigger proteger_perfil
before update on public.perfiles
for each row execute function public.proteger_perfil();

drop policy if exists "ver propio o admin" on public.perfiles;
create policy "ver propio o admin"
on public.perfiles
for select
to authenticated
using (id = auth.uid() or public.es_admin());

drop policy if exists "editar propio" on public.perfiles;
create policy "editar propio"
on public.perfiles
for update
to authenticated
using (id = auth.uid() or public.es_admin())
with check (id = auth.uid() or public.es_admin());

drop policy if exists "leer campanas" on public.campanas;
create policy "leer campanas"
on public.campanas
for select
to authenticated
using (user_id = auth.uid() or public.es_admin());

drop policy if exists "pagina publica" on public.campanas;
create policy "pagina publica"
on public.campanas
for select
to anon
using (true);

drop policy if exists "crear campanas" on public.campanas;
create policy "crear campanas"
on public.campanas
for insert
to authenticated
with check (user_id = auth.uid() or public.es_admin());

drop policy if exists "editar campanas" on public.campanas;
create policy "editar campanas"
on public.campanas
for update
to authenticated
using (user_id = auth.uid() or public.es_admin())
with check (user_id = auth.uid() or public.es_admin());

drop policy if exists "borrar campanas" on public.campanas;
create policy "borrar campanas"
on public.campanas
for delete
to authenticated
using (user_id = auth.uid() or public.es_admin());

drop policy if exists "leer leads" on public.leads;
create policy "leer leads"
on public.leads
for select
to authenticated
using (user_id = auth.uid() or public.es_admin());

drop policy if exists "editar leads" on public.leads;
create policy "editar leads"
on public.leads
for update
to authenticated
using (user_id = auth.uid() or public.es_admin())
with check (user_id = auth.uid() or public.es_admin());

revoke all on public.perfiles from anon;
revoke all on public.leads from anon;
grant select, update on public.perfiles to authenticated;
grant select, insert, update, delete on public.campanas to authenticated;
grant select on public.campanas to anon;
grant select, update on public.leads to authenticated;
grant select, insert, update, delete on public.perfiles to service_role;
grant select, insert, update, delete on public.campanas to service_role;
grant select, insert, update, delete on public.leads to service_role;

revoke all on function public.es_admin() from public;
grant execute on function public.es_admin() to authenticated;

revoke all on function public.email_por_usuario(text) from public;
grant execute on function public.email_por_usuario(text) to anon, authenticated;

revoke all on function public.pagina_publica(text) from public;
grant execute on function public.pagina_publica(text) to anon, authenticated;

revoke all on function public.sumar_visita(uuid) from public;
grant execute on function public.sumar_visita(uuid) to anon, authenticated;

revoke all on function public.crear_lead(uuid, text, text, text) from public;
grant execute on function public.crear_lead(uuid, text, text, text) to anon, authenticated;

alter table public.perfiles add column if not exists logo_url text default '';
alter table public.perfiles add column if not exists foto_url text default '';
alter table public.perfiles add column if not exists razon_social text default '';
alter table public.perfiles add column if not exists direccion text default '';
alter table public.perfiles add column if not exists zona_horaria text default 'America/Costa_Rica';
alter table public.perfiles add column if not exists idioma text default 'Español';
alter table public.perfiles add column if not exists rubro text default '';

create table if not exists public.automatizaciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.perfiles (id) on delete cascade,
  nombre text not null,
  pedido text not null default '',
  pasos jsonb not null default '[]'::jsonb,
  activa boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.archivos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.perfiles (id) on delete cascade,
  campaign_id uuid references public.campanas (id) on delete set null,
  nombre text not null,
  ruta text not null,
  created_at timestamptz not null default now()
);

alter table public.archivos add column if not exists campaign_id uuid references public.campanas (id) on delete set null;

alter table public.automatizaciones enable row level security;
alter table public.archivos enable row level security;

drop policy if exists "leer automatizaciones" on public.automatizaciones;
create policy "leer automatizaciones"
on public.automatizaciones for select to authenticated
using (user_id = auth.uid() or public.es_admin());

drop policy if exists "crear automatizaciones" on public.automatizaciones;
create policy "crear automatizaciones"
on public.automatizaciones for insert to authenticated
with check (user_id = auth.uid() or public.es_admin());

drop policy if exists "editar automatizaciones" on public.automatizaciones;
create policy "editar automatizaciones"
on public.automatizaciones for update to authenticated
using (user_id = auth.uid() or public.es_admin())
with check (user_id = auth.uid() or public.es_admin());

drop policy if exists "borrar automatizaciones" on public.automatizaciones;
create policy "borrar automatizaciones"
on public.automatizaciones for delete to authenticated
using (user_id = auth.uid() or public.es_admin());

drop policy if exists "leer archivos" on public.archivos;
create policy "leer archivos"
on public.archivos for select to authenticated
using (user_id = auth.uid() or public.es_admin());

drop policy if exists "crear archivos" on public.archivos;
create policy "crear archivos"
on public.archivos for insert to authenticated
with check (
  (user_id = auth.uid() or public.es_admin())
  and (
    campaign_id is null
    or exists (
      select 1 from public.campanas c
        where c.id = campaign_id and c.user_id = archivos.user_id
    )
  )
);

drop policy if exists "borrar archivos" on public.archivos;
create policy "borrar archivos"
on public.archivos for delete to authenticated
using (user_id = auth.uid() or public.es_admin());

drop policy if exists "editar archivos" on public.archivos;
create policy "editar archivos"
on public.archivos for update to authenticated
using (user_id = auth.uid() or public.es_admin())
with check (
  (user_id = auth.uid() or public.es_admin())
  and (
    campaign_id is null
    or exists (
      select 1 from public.campanas c
        where c.id = campaign_id and c.user_id = archivos.user_id
    )
  )
);

grant select, insert, update, delete on public.automatizaciones to authenticated, service_role;
grant select, insert, update, delete on public.archivos to authenticated, service_role;

create table if not exists public.citas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.perfiles (id) on delete cascade,
  lead_id uuid references public.leads (id) on delete set null,
  titulo text not null,
  inicio timestamptz not null,
  nota text not null default '',
  created_at timestamptz not null default now()
);

alter table public.citas enable row level security;

drop policy if exists "leer citas" on public.citas;
create policy "leer citas"
on public.citas for select to authenticated
using (user_id = auth.uid() or public.es_admin());

drop policy if exists "crear citas" on public.citas;
create policy "crear citas"
on public.citas for insert to authenticated
with check (user_id = auth.uid() or public.es_admin());

drop policy if exists "editar citas" on public.citas;
create policy "editar citas"
on public.citas for update to authenticated
using (user_id = auth.uid() or public.es_admin())
with check (user_id = auth.uid() or public.es_admin());

drop policy if exists "borrar citas" on public.citas;
create policy "borrar citas"
on public.citas for delete to authenticated
using (user_id = auth.uid() or public.es_admin());

grant select, insert, update, delete on public.citas to authenticated, service_role;

insert into storage.buckets (id, name, public)
values ('medios', 'medios', true)
on conflict (id) do nothing;

drop policy if exists "medios leer" on storage.objects;
create policy "medios leer"
on storage.objects for select to public
using (bucket_id = 'medios');

drop policy if exists "medios subir" on storage.objects;
create policy "medios subir"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'medios'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.es_admin()
  )
);

drop policy if exists "medios borrar" on storage.objects;
create policy "medios borrar"
on storage.objects for delete to authenticated
using (
  bucket_id = 'medios'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.es_admin()
  )
);

do $$
declare
  regla record;
begin
  for regla in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'perfiles'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%rol%'
  loop
    execute format('alter table public.perfiles drop constraint %I', regla.conname);
  end loop;
end $$;

alter table public.perfiles
  add constraint perfiles_rol_check check (rol in ('cliente', 'admin', 'soporte'));

alter table public.campanas add column if not exists pixel text not null default '';
alter table public.campanas add column if not exists clarity text not null default '';
alter table public.campanas add column if not exists brevo text not null default '';

create or replace function public.es_equipo()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.perfiles
    where id = auth.uid() and rol in ('admin', 'soporte')
  );
$$;

drop policy if exists "leer campanas" on public.campanas;
create policy "leer campanas"
on public.campanas
for select
to authenticated
using (user_id = auth.uid() or public.es_equipo());

drop policy if exists "leer leads" on public.leads;
create policy "leer leads"
on public.leads
for select
to authenticated
using (user_id = auth.uid() or public.es_equipo());

create or replace function public.pagina_publica(p_slug text)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result json;
begin
  select json_build_object(
    'campaign', json_build_object(
      'id', c.id,
      'userId', c.user_id,
      'tipo', c.tipo,
      'nombre', c.nombre,
      'slug', c.slug,
      'titular', c.titular,
      'mensaje', c.mensaje,
      'whatsapp', c.whatsapp,
      'estado', c.estado,
      'visitas', c.visitas,
      'landing', c.landing,
      'pixel', c.pixel,
      'clarity', c.clarity,
      'brevo', c.brevo
    ),
    'person', json_build_object(
      'id', p.id,
      'nombre', p.nombre,
      'username', p.username,
      'titular', p.titular,
      'bio', p.bio,
      'whatsapp', p.whatsapp,
      'correo', p.correo,
      'instagram', p.instagram,
      'facebook', p.facebook,
      'linkedin', p.linkedin,
      'tiktok', p.tiktok,
      'calendly', p.calendly,
      'web', p.web,
      'pixel', p.pixel,
      'fotoUrl', p.foto_url
    )
  )
  into result
  from public.campanas c
  join public.perfiles p on p.id = c.user_id
  where c.slug = p_slug;

  if result is null then
    select json_build_object(
      'campaign', null,
      'person', json_build_object(
        'id', p.id,
        'nombre', p.nombre,
        'username', p.username,
        'titular', p.titular,
        'bio', p.bio,
        'whatsapp', p.whatsapp,
        'correo', p.correo,
        'instagram', p.instagram,
        'facebook', p.facebook,
        'linkedin', p.linkedin,
        'tiktok', p.tiktok,
        'calendly', p.calendly,
        'web', p.web,
        'pixel', p.pixel,
        'fotoUrl', p.foto_url
      )
    )
    into result
    from public.perfiles p
    where p.username = p_slug;
  end if;

  return result;
end;
$$;

create table if not exists public.ajustes (
  clave text primary key,
  valor text not null default ''
);

insert into public.ajustes (clave, valor)
values ('video_inicio', 'https://www.youtube.com/watch?v=rryQmSdWW6g'), ('nla_url', '')
on conflict (clave) do nothing;

create table if not exists public.cursos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  descripcion text not null default '',
  categoria text not null default 'Academia',
  plan text not null default 'basico' check (plan in ('demo', 'basico', 'pro', 'premium')),
  created_at timestamptz not null default now()
);

create table if not exists public.modulos (
  id uuid primary key default gen_random_uuid(),
  curso_id uuid not null references public.cursos (id) on delete cascade,
  nombre text not null,
  orden integer not null default 1
);

create table if not exists public.lecciones (
  id uuid primary key default gen_random_uuid(),
  modulo_id uuid not null references public.modulos (id) on delete cascade,
  nombre text not null,
  descripcion text not null default '',
  video_url text not null default '',
  duracion text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.comentarios (
  id uuid primary key default gen_random_uuid(),
  leccion_id uuid not null references public.lecciones (id) on delete cascade,
  user_id uuid not null references public.perfiles (id) on delete cascade,
  texto text not null,
  estado text not null default 'visible' check (estado in ('visible', 'oculto')),
  created_at timestamptz not null default now()
);

create table if not exists public.notificaciones (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  cuerpo text not null default '',
  prioridad text not null default 'normal' check (prioridad in ('normal', 'alta')),
  activa boolean not null default true,
  destinatario_id uuid references public.perfiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.notificaciones add column if not exists destinatario_id uuid references public.perfiles (id) on delete cascade;

create table if not exists public.documentos_ia (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.perfiles (id) on delete cascade,
  nombre text not null,
  texto text not null default '',
  created_at timestamptz not null default now()
);

alter table public.ajustes enable row level security;
alter table public.cursos enable row level security;
alter table public.modulos enable row level security;
alter table public.lecciones enable row level security;
alter table public.comentarios enable row level security;
alter table public.notificaciones enable row level security;
alter table public.documentos_ia enable row level security;

drop policy if exists "leer ajustes" on public.ajustes;
create policy "leer ajustes" on public.ajustes for select to authenticated using (true);
drop policy if exists "escribir ajustes" on public.ajustes;
create policy "escribir ajustes" on public.ajustes for insert to authenticated with check (public.es_admin());
drop policy if exists "editar ajustes" on public.ajustes;
create policy "editar ajustes" on public.ajustes for update to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists "leer cursos" on public.cursos;
create policy "leer cursos" on public.cursos for select to authenticated using (true);
drop policy if exists "escribir cursos" on public.cursos;
create policy "escribir cursos" on public.cursos for insert to authenticated with check (public.es_admin());
drop policy if exists "editar cursos" on public.cursos;
create policy "editar cursos" on public.cursos for update to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists "borrar cursos" on public.cursos;
create policy "borrar cursos" on public.cursos for delete to authenticated using (public.es_admin());

drop policy if exists "leer modulos" on public.modulos;
create policy "leer modulos" on public.modulos for select to authenticated using (true);
drop policy if exists "escribir modulos" on public.modulos;
create policy "escribir modulos" on public.modulos for insert to authenticated with check (public.es_admin());
drop policy if exists "editar modulos" on public.modulos;
create policy "editar modulos" on public.modulos for update to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists "borrar modulos" on public.modulos;
create policy "borrar modulos" on public.modulos for delete to authenticated using (public.es_admin());

drop policy if exists "leer lecciones" on public.lecciones;
create policy "leer lecciones" on public.lecciones for select to authenticated using (true);
drop policy if exists "escribir lecciones" on public.lecciones;
create policy "escribir lecciones" on public.lecciones for insert to authenticated with check (public.es_admin());
drop policy if exists "editar lecciones" on public.lecciones;
create policy "editar lecciones" on public.lecciones for update to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists "borrar lecciones" on public.lecciones;
create policy "borrar lecciones" on public.lecciones for delete to authenticated using (public.es_admin());

drop policy if exists "leer comentarios" on public.comentarios;
create policy "leer comentarios" on public.comentarios for select to authenticated
using (estado = 'visible' or user_id = auth.uid() or public.es_admin());
drop policy if exists "crear comentarios" on public.comentarios;
create policy "crear comentarios" on public.comentarios for insert to authenticated
with check (user_id = auth.uid());
drop policy if exists "editar comentarios" on public.comentarios;
create policy "editar comentarios" on public.comentarios for update to authenticated
using (public.es_admin()) with check (public.es_admin());
drop policy if exists "borrar comentarios" on public.comentarios;
create policy "borrar comentarios" on public.comentarios for delete to authenticated
using (public.es_admin() or user_id = auth.uid());

drop policy if exists "leer avisos" on public.notificaciones;
create policy "leer avisos" on public.notificaciones for select to authenticated using (destinatario_id is null or destinatario_id = auth.uid() or public.es_admin());
drop policy if exists "crear avisos" on public.notificaciones;
create policy "crear avisos" on public.notificaciones for insert to authenticated with check (public.es_admin());
drop policy if exists "editar avisos" on public.notificaciones;
create policy "editar avisos" on public.notificaciones for update to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists "borrar avisos" on public.notificaciones;
create policy "borrar avisos" on public.notificaciones for delete to authenticated using (public.es_admin());

drop policy if exists "leer documentos ia" on public.documentos_ia;
create policy "leer documentos ia" on public.documentos_ia for select to authenticated using (true);
drop policy if exists "crear documentos ia" on public.documentos_ia;
create policy "crear documentos ia" on public.documentos_ia for insert to authenticated with check (public.es_admin());
drop policy if exists "borrar documentos ia" on public.documentos_ia;
create policy "borrar documentos ia" on public.documentos_ia for delete to authenticated using (public.es_admin());

grant select, insert, update, delete on public.ajustes to authenticated, service_role;
grant select, insert, update, delete on public.cursos to authenticated, service_role;
grant select, insert, update, delete on public.modulos to authenticated, service_role;
grant select, insert, update, delete on public.lecciones to authenticated, service_role;
grant select, insert, update, delete on public.comentarios to authenticated, service_role;
grant select, insert, update, delete on public.notificaciones to authenticated, service_role;
grant select, insert, update, delete on public.documentos_ia to authenticated, service_role;

revoke all on function public.es_equipo() from public;
grant execute on function public.es_equipo() to authenticated;

alter table public.perfiles add column if not exists activo boolean not null default true;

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
  end if;
  return new;
end;
$$;

create or replace function public.crear_cuenta(
  p_usuario text,
  p_nombre text,
  p_username text,
  p_correo text,
  p_clave text,
  p_rol text,
  p_membresia text,
  p_codigo text
) returns uuid
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  new_id uuid := gen_random_uuid();
  inst uuid;
  clean_usuario text := lower(trim(coalesce(p_usuario, '')));
  clean_nombre text := trim(coalesce(p_nombre, ''));
  clean_user text := lower(trim(coalesce(p_username, '')));
  clean_correo text := lower(trim(coalesce(p_correo, '')));
  clean_rol text := case when p_rol in ('cliente', 'soporte', 'admin') then p_rol else 'cliente' end;
  clean_plan text := coalesce(nullif(trim(coalesce(p_membresia, '')), ''), 'Contact2me Demo');
  clean_codigo text := nullif(trim(coalesce(p_codigo, '')), '');
begin
  if not public.es_admin() then
    raise exception 'No autorizado';
  end if;
  if clean_user = '' then
    clean_user := clean_usuario;
  end if;
  if length(clean_usuario) < 3 or length(clean_nombre) < 2 or length(coalesce(p_clave, '')) < 6
     or clean_correo !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Completa nombre, usuario, correo y una clave de 6 caracteres';
  end if;
  if exists (
    select 1 from public.perfiles
    where lower(usuario) = clean_usuario
       or lower(username) = clean_user
       or lower(correo_login) = clean_correo
  ) then
    raise exception 'Ese usuario, nombre publico o correo ya existe';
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
    inst,
    new_id,
    'authenticated',
    'authenticated',
    clean_correo,
    crypt(p_clave, gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('usuario', clean_usuario),
    now(),
    now(),
    '',
    '',
    '',
    ''
  );

  insert into auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(),
    new_id,
    jsonb_build_object('sub', new_id::text, 'email', clean_correo),
    'email',
    new_id::text,
    now(),
    now(),
    now()
  );

  insert into public.perfiles (
    id, usuario, nombre, username, rol, membresia, codigo, correo, correo_login, activo, fecha_creacion
  ) values (
    new_id, clean_usuario, clean_nombre, clean_user, clean_rol, clean_plan, clean_codigo, clean_correo, clean_correo, true, current_date
  )
  on conflict (id) do update set
    usuario = excluded.usuario,
    nombre = excluded.nombre,
    username = excluded.username,
    rol = excluded.rol,
    membresia = excluded.membresia,
    codigo = excluded.codigo,
    correo = excluded.correo,
    correo_login = excluded.correo_login,
    activo = true;

  return new_id;
end;
$$;

revoke all on function public.crear_cuenta(text, text, text, text, text, text, text, text) from public;
grant execute on function public.crear_cuenta(text, text, text, text, text, text, text, text) to authenticated;

create or replace function public.inicio_ciclo(p_fecha date)
returns timestamptz
language plpgsql
stable
set search_path = public
as $$
declare
  dia int;
  mes timestamptz;
  inicio timestamptz;
begin
  if p_fecha is null then
    return date_trunc('month', now());
  end if;
  dia := extract(day from p_fecha)::int;
  mes := date_trunc('month', now());
  inicio := mes + (least(dia, extract(day from (mes + interval '1 month - 1 day'))::int) - 1) * interval '1 day';
  if now() < inicio then
    mes := date_trunc('month', now() - interval '1 month');
    inicio := mes + (least(dia, extract(day from (mes + interval '1 month - 1 day'))::int) - 1) * interval '1 day';
  end if;
  return inicio;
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
  creada date;
  tope int;
  total int;
begin
  select membresia, rol, fecha_creacion into plan, papel, creada from public.perfiles where id = new.user_id;
  if papel = 'admin' or public.es_admin() then
    return new;
  end if;
  begin
    select (item->>'landings')::int
    into tope
    from public.ajustes a
    cross join lateral jsonb_array_elements(a.valor::jsonb) item
    where a.clave = 'planes_config'
      and (
        item->>'name' = coalesce(plan, '')
        or item->>'label' = replace(coalesce(plan, ''), 'Contact2me ', '')
      )
    limit 1;
  exception when others then
    tope := null;
  end;
  if tope is null then
    tope := case
      when coalesce(plan, '') ilike '%premium%' then 10
      when coalesce(plan, '') ilike '%pro%' then 5
      when coalesce(plan, '') ilike '%basic%' then 2
      when coalesce(plan, '') ilike '%demo%' then 1
      else null
    end;
  end if;
  if tope is null then
    return new;
  end if;
  if coalesce(plan, '') ilike '%demo%' then
    select count(*) into total from public.campanas where user_id = new.user_id;
  else
    select count(*) into total
    from public.campanas
    where user_id = new.user_id
      and created_at >= public.inicio_ciclo(creada);
  end if;
  if total >= tope then
    raise exception 'Este plan permite % campañas', tope;
  end if;
  return new;
end;
$$;

drop trigger if exists limitar_campanas on public.campanas;
create trigger limitar_campanas
before insert on public.campanas
for each row execute function public.limitar_campanas();

create table if not exists public.referidos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.perfiles (id) on delete cascade,
  correo text not null,
  created_at timestamptz not null default now()
);

alter table public.referidos enable row level security;

drop policy if exists "leer referidos" on public.referidos;
create policy "leer referidos" on public.referidos
for select to authenticated
using (user_id = auth.uid() or public.es_admin());

drop policy if exists "crear referidos" on public.referidos;
create policy "crear referidos" on public.referidos
for insert to authenticated
with check (user_id = auth.uid());

grant select, insert on public.referidos to authenticated;
grant select, insert, update, delete on public.referidos to service_role;

create or replace function public.cuenta_activa()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select activo from public.perfiles where id = auth.uid()), false);
$$;

revoke all on function public.cuenta_activa() from public;
grant execute on function public.cuenta_activa() to authenticated;

create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.perfiles
    where id = auth.uid() and rol = 'admin' and activo
  );
$$;

create or replace function public.es_equipo()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.perfiles
    where id = auth.uid() and rol in ('admin', 'soporte') and activo
  );
$$;

-- Una cuenta en pausa solo puede leer su propio perfil.
do $$
declare
  tabla record;
begin
  for tabla in
    select tablename from pg_tables
    where schemaname = 'public' and rowsecurity and tablename <> 'perfiles'
  loop
    execute format('drop policy if exists "solo cuentas activas" on public.%I', tabla.tablename);
    execute format(
      'create policy "solo cuentas activas" on public.%I as restrictive for all to authenticated using (public.cuenta_activa()) with check (public.cuenta_activa())',
      tabla.tablename
    );
  end loop;
end;
$$;

drop policy if exists "solo cuentas activas" on public.perfiles;
create policy "solo cuentas activas" on public.perfiles
as restrictive
for update
to authenticated
using (public.cuenta_activa())
with check (public.cuenta_activa());

create or replace function public.cuidar_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.rol = 'admin' and old.activo
     and (tg_op = 'DELETE' or new.rol <> 'admin' or not new.activo)
     and not exists (
       select 1 from public.perfiles
       where id <> old.id and rol = 'admin' and activo
     ) then
    raise exception 'Tiene que quedar al menos un administrador activo';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create or replace function public.eliminar_cuenta(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.es_admin() then
    raise exception 'No autorizado';
  end if;
  if p_id is null or p_id = auth.uid() then
    raise exception 'No puedes eliminar tu propia cuenta';
  end if;
  if not exists (select 1 from public.perfiles where id = p_id) then
    raise exception 'No encontré esa cuenta';
  end if;
  begin
    delete from auth.sessions where user_id = p_id;
  exception when undefined_table or undefined_column then
    null;
  end;
  begin
    delete from auth.refresh_tokens where user_id = p_id::text;
  exception when undefined_table or undefined_column then
    null;
  end;
  begin
    delete from auth.identities where user_id = p_id;
  exception when undefined_table or undefined_column then
    null;
  end;
  delete from auth.users where id = p_id;
end;
$$;

revoke all on function public.eliminar_cuenta(uuid) from public;
grant execute on function public.eliminar_cuenta(uuid) to authenticated;

drop trigger if exists cuidar_admin on public.perfiles;
create trigger cuidar_admin
before update of rol, activo or delete on public.perfiles
for each row execute function public.cuidar_admin();

create or replace function public.cerrar_sesiones()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if old.activo and not new.activo then
    begin
      delete from auth.refresh_tokens where user_id = new.id::text;
      delete from auth.sessions where user_id = new.id;
    exception when others then
      null;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists cerrar_sesiones on public.perfiles;
create trigger cerrar_sesiones
after update of activo on public.perfiles
for each row execute function public.cerrar_sesiones();

alter table public.perfiles drop constraint if exists perfiles_membresia_check;
alter table public.perfiles add constraint perfiles_membresia_check
check (membresia in ('Contact2me Demo', 'Contact2me Basic', 'Contact2me Pro', 'Contact2me Premium', 'Equipo'));

create unique index if not exists referidos_unico on public.referidos (user_id, lower(correo));

alter table public.campanas add column if not exists encuesta jsonb not null default '[]'::jsonb;
alter table public.leads add column if not exists respuestas jsonb not null default '{}'::jsonb;

drop function if exists public.crear_lead(uuid, text, text, text);
create or replace function public.crear_lead(
  p_campaign uuid,
  p_nombre text,
  p_correo text,
  p_telefono text,
  p_respuestas jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
  owner uuid;
  limpias jsonb := case when jsonb_typeof(p_respuestas) = 'object' then p_respuestas else '{}'::jsonb end;
begin
  if length(trim(coalesce(p_nombre, ''))) = 0
    or length(trim(coalesce(p_correo, ''))) = 0
    or length(trim(coalesce(p_telefono, ''))) = 0 then
    raise exception 'Datos incompletos';
  end if;
  if length(limpias::text) > 20000 then
    raise exception 'Respuestas demasiado largas';
  end if;

  select user_id into owner
  from public.campanas
  where id = p_campaign and estado = 'activa';

  if owner is null then
    raise exception 'Campaña no disponible';
  end if;

  insert into public.leads (user_id, campaign_id, nombre, correo, telefono, respuestas)
  values (owner, p_campaign, trim(p_nombre), trim(p_correo), trim(p_telefono), limpias)
  returning id into new_id;

  return new_id;
end;
$$;

revoke all on function public.crear_lead(uuid, text, text, text, jsonb) from public;
grant execute on function public.crear_lead(uuid, text, text, text, jsonb) to anon, authenticated;

create or replace function public.pagina_publica(p_slug text)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result json;
begin
  select json_build_object(
    'campaign', json_build_object(
      'id', c.id,
      'userId', c.user_id,
      'tipo', c.tipo,
      'nombre', c.nombre,
      'slug', c.slug,
      'titular', c.titular,
      'mensaje', c.mensaje,
      'whatsapp', c.whatsapp,
      'estado', c.estado,
      'visitas', c.visitas,
      'landing', c.landing,
      'pixel', c.pixel,
      'clarity', c.clarity,
      'brevo', c.brevo,
      'encuesta', c.encuesta
    ),
    'person', json_build_object(
      'id', p.id,
      'nombre', p.nombre,
      'username', p.username,
      'titular', p.titular,
      'bio', p.bio,
      'whatsapp', p.whatsapp,
      'correo', p.correo,
      'instagram', p.instagram,
      'facebook', p.facebook,
      'linkedin', p.linkedin,
      'tiktok', p.tiktok,
      'calendly', p.calendly,
      'web', p.web,
      'pixel', p.pixel,
      'fotoUrl', p.foto_url
    )
  )
  into result
  from public.campanas c
  join public.perfiles p on p.id = c.user_id
  where c.slug = p_slug;

  if result is null then
    select json_build_object(
      'campaign', null,
      'person', json_build_object(
        'id', p.id,
        'nombre', p.nombre,
        'username', p.username,
        'titular', p.titular,
        'bio', p.bio,
        'whatsapp', p.whatsapp,
        'correo', p.correo,
        'instagram', p.instagram,
        'facebook', p.facebook,
        'linkedin', p.linkedin,
        'tiktok', p.tiktok,
        'calendly', p.calendly,
        'web', p.web,
        'pixel', p.pixel,
        'fotoUrl', p.foto_url
      )
    )
    into result
    from public.perfiles p
    where p.username = p_slug;
  end if;

  return result;
end;
$$;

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

