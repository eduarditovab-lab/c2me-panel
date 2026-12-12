-- Gracia de 3 días, datos de cada campaña y lo que queda listo para conectar.

alter table public.campanas add column if not exists brevo_lista text not null default '';
alter table public.campanas add column if not exists resenas text not null default '';
alter table public.campanas add column if not exists correo_publico text not null default '';
alter table public.campanas add column if not exists empresa text not null default '';
alter table public.campanas add column if not exists direccion_empresa text not null default '';
alter table public.campanas add column if not exists pago_url text not null default '';
alter table public.campanas add column if not exists instagram text not null default '';
alter table public.campanas add column if not exists facebook text not null default '';
alter table public.campanas add column if not exists linkedin text not null default '';
alter table public.campanas add column if not exists tiktok text not null default '';
alter table public.campanas add column if not exists calendly text not null default '';
alter table public.campanas add column if not exists web text not null default '';

alter table public.notificaciones add column if not exists enlace text not null default '';
alter table public.cursos add column if not exists portada text not null default '';
alter table public.modulos add column if not exists descripcion text not null default '';
alter table public.lecciones add column if not exists documento text not null default '';

create table if not exists public.avisos_leidos (
  user_id uuid not null references public.perfiles (id) on delete cascade,
  aviso_id uuid not null references public.notificaciones (id) on delete cascade,
  primary key (user_id, aviso_id)
);

alter table public.avisos_leidos enable row level security;
drop policy if exists "leer leidos" on public.avisos_leidos;
create policy "leer leidos" on public.avisos_leidos for select to authenticated using (user_id = auth.uid() or public.es_admin());
drop policy if exists "marcar leidos" on public.avisos_leidos;
create policy "marcar leidos" on public.avisos_leidos for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "actualizar leidos" on public.avisos_leidos;
create policy "actualizar leidos" on public.avisos_leidos for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.avisos_leidos to authenticated, service_role;

create table if not exists public.correos_pendientes (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.campanas (id) on delete cascade,
  destino text not null default '',
  asunto text not null default '',
  cuerpo text not null default '',
  estado text not null default 'esperando_buzon',
  created_at timestamptz not null default now()
);

alter table public.correos_pendientes enable row level security;
drop policy if exists "ver correos pendientes" on public.correos_pendientes;
create policy "ver correos pendientes" on public.correos_pendientes for select to authenticated using (public.es_admin());
grant select on public.correos_pendientes to authenticated, service_role;
grant insert, update, delete on public.correos_pendientes to service_role;

create table if not exists public.documentos_publicos (
  clave text primary key,
  nombre text not null,
  url text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.documentos_publicos enable row level security;
drop policy if exists "leer documentos publicos" on public.documentos_publicos;
create policy "leer documentos publicos" on public.documentos_publicos for select to authenticated using (true);
drop policy if exists "escribir documentos publicos" on public.documentos_publicos;
create policy "escribir documentos publicos" on public.documentos_publicos for all to authenticated using (public.es_admin()) with check (public.es_admin());
grant select, insert, update, delete on public.documentos_publicos to authenticated, service_role;

insert into public.documentos_publicos (clave, nombre) values
  ('brochure', 'Brochure'),
  ('terminos', 'Términos y condiciones'),
  ('privacidad', 'Política de privacidad'),
  ('etica', 'Código de ética')
on conflict (clave) do nothing;

create or replace function public.documentos_venta()
returns table (clave text, nombre text, url text)
language sql
stable
security definer
set search_path = public
as $$
  select d.clave, d.nombre, d.url
  from public.documentos_publicos d
  where d.url <> ''
  order by d.clave;
$$;

revoke all on function public.documentos_venta() from public;
grant execute on function public.documentos_venta() to anon, authenticated;

create or replace function public.dueno_al_dia(p_user uuid)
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
      or public.hoy_cr() < (p.pagado_hasta + 3)
    from public.perfiles p
    where p.id = p_user
  ), false);
$$;

revoke all on function public.dueno_al_dia(uuid) from public;
grant execute on function public.dueno_al_dia(uuid) to anon, authenticated;

create or replace function public.cuenta_al_dia()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.dueno_al_dia(auth.uid());
$$;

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
      when coalesce(p_plan, '') ilike '%premium%' then 15
      when coalesce(p_plan, '') ilike '%pro%' then 7
      when coalesce(p_plan, '') ilike '%basic%' then 2
      when coalesce(p_plan, '') ilike '%demo%' then 1
      else null
    end;
  end if;
  if creadas is null then
    creadas := case
      when coalesce(p_plan, '') ilike '%premium%' then 20
      when coalesce(p_plan, '') ilike '%pro%' then 10
      when coalesce(p_plan, '') ilike '%basic%' then 5
      when coalesce(p_plan, '') ilike '%demo%' then 1
      else null
    end;
  end if;
  if creadas is not null and publicadas is not null and creadas < publicadas then
    creadas := publicadas;
  end if;
end;
$$;

update public.ajustes
set valor = (
  select jsonb_agg(
    case item->>'label'
      when 'Basic' then item || jsonb_build_object(
        'amount', 'USD 99 + 19.90',
        'period', '/mes',
        'landings', 2,
        'creadas', 5,
        'detail', 'Compra USD 99 y USD 19.90 al mes. Hasta 5 campañas, 2 publicadas a la vez. Academia Basic.'
      )
      when 'Pro' then item || jsonb_build_object(
        'amount', 'USD 299 + 29.90',
        'period', '/mes',
        'landings', 7,
        'creadas', 10,
        'detail', 'Compra USD 299 y USD 29.90 al mes. Hasta 10 campañas, 7 publicadas a la vez. Academia Basic y Pro. Incluye la IA de prospectos.'
      )
      when 'Premium' then item || jsonb_build_object(
        'amount', 'USD 599 + 49.90',
        'period', '/mes',
        'landings', 15,
        'creadas', 20,
        'detail', 'Compra USD 599 y USD 49.90 al mes. Hasta 20 campañas, 15 publicadas a la vez. Todas las academias. Incluye la IA de prospectos y el CRM externo.'
      )
      else item
    end
  )::text
  from jsonb_array_elements(valor::jsonb) item
)
where clave = 'planes_config'
  and left(btrim(valor), 1) = '[';

create or replace function public.nombre_campana_unico()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1 from public.campanas
    where user_id = new.user_id
      and id is distinct from new.id
      and lower(btrim(nombre)) = lower(btrim(new.nombre))
  ) then
    raise exception 'Ya tienes una campaña con ese nombre.';
  end if;
  return new;
end;
$$;

drop trigger if exists nombre_campana_unico on public.campanas;
create trigger nombre_campana_unico
before insert or update of nombre on public.campanas
for each row execute function public.nombre_campana_unico();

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

  if owner is null or not public.dueno_al_dia(owner) then
    raise exception 'Campaña no disponible';
  end if;

  insert into public.leads (user_id, campaign_id, nombre, correo, telefono, respuestas)
  values (owner, p_campaign, trim(p_nombre), trim(p_correo), trim(p_telefono), limpias)
  returning id into new_id;

  insert into public.correos_pendientes (campaign_id, destino, asunto, cuerpo)
  select c.id,
    coalesce(nullif(btrim(c.correo_publico), ''), nullif(btrim(p.correo), ''), ''),
    'Nuevo contacto en ' || c.nombre,
    trim(p_nombre) || E'\n' || trim(p_correo) || E'\n' || trim(p_telefono)
      || case when coalesce(limpias->>'mensaje', '') <> '' then E'\n' || (limpias->>'mensaje') else '' end
  from public.campanas c
  join public.perfiles p on p.id = c.user_id
  where c.id = p_campaign;

  return new_id;
end;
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
  if exists (
    select 1
    from public.campanas c
    where c.slug = p_slug
      and not public.dueno_al_dia(c.user_id)
  ) then
    return json_build_object('apagada', true, 'campaign', null, 'person', null);
  end if;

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
      'brevoLista', c.brevo_lista,
      'resenas', c.resenas,
      'correoCampana', c.correo_publico,
      'empresa', c.empresa,
      'direccionEmpresa', c.direccion_empresa,
      'pagoUrl', c.pago_url,
      'instagram', c.instagram,
      'facebook', c.facebook,
      'linkedin', c.linkedin,
      'tiktok', c.tiktok,
      'calendly', c.calendly,
      'web', c.web,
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

drop function if exists public.pedir_plan(text, text, text, text, text);

create or replace function public.pedir_plan(
  p_nombre text,
  p_correo text,
  p_telefono text,
  p_plan text,
  p_ref text default '',
  p_nota text default ''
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
  clean_nota text := left(trim(coalesce(p_nota, '')), 2000);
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
      || case when clean_nota <> '' then E'\n' || clean_nota else '' end
      || E'\nTodavía no hay cobro en línea. Cuando confirmes el pago, crea la cuenta en Cuentas.'
  );
end;
$$;

revoke all on function public.pedir_plan(text, text, text, text, text, text) from public;
grant execute on function public.pedir_plan(text, text, text, text, text, text) to anon, authenticated;
