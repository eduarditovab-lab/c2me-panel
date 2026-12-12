-- Respaldo de public.limitar_campanas antes del cambio a ciclo mensual
-- Fecha: 2026-12-08T19:43:13.039Z
-- Para revertir, ejecutar este archivo completo.

CREATE OR REPLACE FUNCTION public.limitar_campanas()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  plan text;
  papel text;
  tope int;
  total int;
begin
  select membresia, rol into plan, papel
  from public.perfiles
  where id = new.user_id;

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

  select count(*) into total
  from public.campanas
  where user_id = new.user_id;

  if total >= tope then
    raise exception 'Este plan permite % campañas', tope;
  end if;

  return new;
end;
$function$
;
