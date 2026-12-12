-- Historial de pagos que se ve en /app/pagos.
-- Solo lectura: no toca el cobro, ni los estados, ni los precios.
-- El cliente ve los suyos. El admin ve todos, o los de un cliente si recibe p_usuario.

drop function if exists public.mis_pagos();

create or replace function public.mis_pagos(p_usuario uuid default null)
returns table (
  id uuid,
  creado timestamptz,
  plan_nombre text,
  tipo text,
  medio text,
  monto text,
  estado text,
  nombre text,
  usuario text
)
language sql
stable
security definer
set search_path = public, auth
as $$
  select
    ped.id,
    ped.creado,
    coalesce(precio->>'nombre', initcap(ped.plan)),
    coalesce(ped.tipo, 'compra'),
    ped.medio,
    case
      when coalesce(ped.tipo, 'compra') = 'mes' then precio->>'mes_dolares'
      else precio->>'dolares'
    end,
    ped.estado,
    coalesce(ped.nombre, ''),
    coalesce(ped.usuario, '')
  from public.pedidos_pago ped
  cross join lateral (select public.precio_plan(ped.plan) as precio) p
  where (
      case
        when public.es_admin() then
          p_usuario is null
          or ped.user_id = p_usuario
          or ped.cuenta_id = p_usuario
        else
          ped.user_id = auth.uid()
          or ped.cuenta_id = auth.uid()
      end
    )
    and ped.estado in ('al_dia', 'cuenta')
  order by ped.creado desc;
$$;

revoke all on function public.mis_pagos(uuid) from public;
grant execute on function public.mis_pagos(uuid) to authenticated;
