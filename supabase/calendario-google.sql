create or replace function public.urlencode(p_texto text)
returns text
language plpgsql
immutable
as $$
declare
  i int;
  c text;
  salida text := '';
begin
  if p_texto is null then return ''; end if;
  for i in 1..char_length(p_texto) loop
    c := substr(p_texto, i, 1);
    if c ~ '^[A-Za-z0-9._~-]$' then
      salida := salida || c;
    else
      salida := salida || regexp_replace(upper(encode(convert_to(c, 'UTF8'), 'hex')), '(..)', '%\1', 'g');
    end if;
  end loop;
  return salida;
end;
$$;

revoke all on function public.urlencode(text) from public;

create or replace function public.google_app_secreto(p_nombre text)
returns text
language sql
stable
security definer
set search_path = vault, public
as $$
  select decrypted_secret from vault.decrypted_secrets where name = p_nombre limit 1;
$$;

revoke all on function public.google_app_secreto(text) from public;

create or replace function public.google_access(p_user uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  refresh text;
  respuesta public.http_response;
  datos jsonb;
begin
  select refresh_token into refresh from public.google_cuentas where user_id = p_user;
  if coalesce(refresh, '') = '' then return ''; end if;
  respuesta := public.http((
    'POST',
    'https://oauth2.googleapis.com/token',
    array[row('Content-Type', 'application/x-www-form-urlencoded')::public.http_header],
    'application/x-www-form-urlencoded',
    'client_id=' || public.urlencode(public.google_app_secreto('google_client_id'))
      || '&client_secret=' || public.urlencode(public.google_app_secreto('google_client_secret'))
      || '&refresh_token=' || public.urlencode(refresh)
      || '&grant_type=refresh_token'
  )::public.http_request);
  datos := respuesta.content::jsonb;
  return coalesce(datos->>'access_token', '');
end;
$$;

revoke all on function public.google_access(uuid) from public;

create or replace function public.google_calendario_estado()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  correo text := '';
begin
  if uid is null then
    raise exception 'Entra a tu cuenta para conectar el calendario';
  end if;
  select g.correo into correo from public.google_cuentas g where g.user_id = uid;
  return jsonb_build_object(
    'clientId', coalesce(public.google_app_secreto('google_client_id'), ''),
    'conectado', found,
    'correo', coalesce(correo, '')
  );
end;
$$;

create or replace function public.google_calendario_conectar(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  respuesta public.http_response;
  datos jsonb;
  refresh text;
  anterior text;
  access text;
  correo text := '';
begin
  if uid is null then
    raise exception 'Entra a tu cuenta para conectar el calendario';
  end if;
  if length(trim(coalesce(p_code, ''))) < 8 then
    raise exception 'Google no devolvió la autorización';
  end if;
  select g.refresh_token into anterior from public.google_cuentas g where g.user_id = uid;
  respuesta := public.http((
    'POST',
    'https://oauth2.googleapis.com/token',
    array[row('Content-Type', 'application/x-www-form-urlencoded')::public.http_header],
    'application/x-www-form-urlencoded',
    'code=' || public.urlencode(trim(p_code))
      || '&client_id=' || public.urlencode(public.google_app_secreto('google_client_id'))
      || '&client_secret=' || public.urlencode(public.google_app_secreto('google_client_secret'))
      || '&redirect_uri=postmessage&grant_type=authorization_code'
  )::public.http_request);
  datos := respuesta.content::jsonb;
  refresh := coalesce(datos->>'refresh_token', anterior, '');
  access := coalesce(datos->>'access_token', '');
  if coalesce(respuesta.status, 0) >= 400 or refresh = '' or access = '' then
    raise exception 'Google no aceptó la conexión. Vuelve a autorizar el permiso';
  end if;
  respuesta := public.http((
    'GET',
    'https://www.googleapis.com/oauth2/v2/userinfo',
    array[row('Authorization', 'Bearer ' || access)::public.http_header],
    null,
    null
  )::public.http_request);
  if coalesce(respuesta.status, 0) < 400 then
    correo := coalesce((respuesta.content::jsonb)->>'email', '');
  end if;
  insert into public.google_cuentas (user_id, refresh_token, correo, actualizado)
  values (uid, refresh, correo, now())
  on conflict (user_id) do update
  set refresh_token = excluded.refresh_token,
      correo = coalesce(nullif(excluded.correo, ''), public.google_cuentas.correo),
      actualizado = now();
  return jsonb_build_object('conectado', true, 'correo', coalesce(nullif(correo, ''), (select g.correo from public.google_cuentas g where g.user_id = uid), ''));
end;
$$;

create or replace function public.google_calendario_desconectar()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Entra a tu cuenta para conectar el calendario';
  end if;
  delete from public.google_cuentas where user_id = uid;
  return jsonb_build_object('conectado', false, 'correo', '');
end;
$$;

create or replace function public.google_calendario_publicar(p_cita uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  cita public.citas%rowtype;
  access text;
  respuesta public.http_response;
  cuerpo jsonb;
  event_id text;
  ruta text;
begin
  if uid is null then
    raise exception 'Entra a tu cuenta para conectar el calendario';
  end if;
  select * into cita from public.citas where id = p_cita and user_id = uid;
  if not found then
    raise exception 'No encontré la cita';
  end if;
  access := public.google_access(uid);
  if access = '' then
    raise exception 'Primero conecta tu Gmail';
  end if;
  cuerpo := jsonb_build_object(
    'summary', cita.titulo,
    'description', cita.nota,
    'start', jsonb_build_object(
      'dateTime', to_char(cita.inicio at time zone 'America/Costa_Rica', 'YYYY-MM-DD"T"HH24:MI:SS'),
      'timeZone', 'America/Costa_Rica'
    ),
    'end', jsonb_build_object(
      'dateTime', to_char((cita.inicio + interval '30 minutes') at time zone 'America/Costa_Rica', 'YYYY-MM-DD"T"HH24:MI:SS'),
      'timeZone', 'America/Costa_Rica'
    )
  );
  event_id := coalesce(cita.google_event_id, '');
  ruta := case
    when event_id <> '' then 'https://www.googleapis.com/calendar/v3/calendars/primary/events/' || public.urlencode(event_id)
    else 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
  end;
  respuesta := public.http((
    case when event_id <> '' then 'PATCH' else 'POST' end,
    ruta,
    array[
      row('Authorization', 'Bearer ' || access)::public.http_header,
      row('Content-Type', 'application/json')::public.http_header
    ],
    'application/json',
    cuerpo::text
  )::public.http_request);
  if coalesce(respuesta.status, 0) >= 400 then
    raise exception 'La cita quedó aquí, pero Google no la recibió';
  end if;
  event_id := coalesce((respuesta.content::jsonb)->>'id', event_id);
  update public.citas set google_event_id = event_id where id = p_cita and user_id = uid;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.google_calendario_quitar(p_cita uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  event_id text := '';
  access text;
  respuesta public.http_response;
begin
  if uid is null then
    raise exception 'Entra a tu cuenta para conectar el calendario';
  end if;
  select google_event_id into event_id from public.citas where id = p_cita and user_id = uid;
  if coalesce(event_id, '') = '' then
    return jsonb_build_object('ok', true);
  end if;
  access := public.google_access(uid);
  if access <> '' then
    respuesta := public.http((
      'DELETE',
      'https://www.googleapis.com/calendar/v3/calendars/primary/events/' || public.urlencode(event_id),
      array[row('Authorization', 'Bearer ' || access)::public.http_header],
      null,
      null
    )::public.http_request);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.google_calendario_estado() from public;
revoke all on function public.google_calendario_conectar(text) from public;
revoke all on function public.google_calendario_desconectar() from public;
revoke all on function public.google_calendario_publicar(uuid) from public;
revoke all on function public.google_calendario_quitar(uuid) from public;

grant execute on function public.google_calendario_estado() to authenticated;
grant execute on function public.google_calendario_conectar(text) to authenticated;
grant execute on function public.google_calendario_desconectar() to authenticated;
grant execute on function public.google_calendario_publicar(uuid) to authenticated;
grant execute on function public.google_calendario_quitar(uuid) to authenticated;
