-- Un cliente sin fecha de pago ya NO queda "al día" para siempre.
-- Admin y equipo siguen sin vencimiento. La gracia sigue siendo 3 días.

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
      or (p.pagado_hasta is not null and public.hoy_cr() < (p.pagado_hasta + 3))
    from public.perfiles p
    where p.id = p_user
  ), false);
$$;
