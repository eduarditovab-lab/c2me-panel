-- El correo se encola en segundo plano (pg_net) en vez de esperar al SMTP
-- dentro de la transacción que crea la cuenta. Así la cuenta se guarda rápido
-- y el correo solo sale si la transacción se confirma.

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
  solicitud bigint;
begin
  if destino !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or asunto = '' or cuerpo = '' then
    return false;
  end if;
  llave := public.google_app_secreto('correo_llave');
  if coalesce(llave, '') = '' then
    return false;
  end if;
  select net.http_post(
    url := 'https://c2-me.com/correo.php',
    body := jsonb_build_object('llave', llave, 'para', destino, 'asunto', asunto, 'cuerpo', cuerpo),
    params := '{}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 30000
  ) into solicitud;
  return solicitud is not null;
exception when others then
  return false;
end;
$$;

revoke all on function public.enviar_correo(text, text, text) from public;
grant execute on function public.enviar_correo(text, text, text) to service_role;
