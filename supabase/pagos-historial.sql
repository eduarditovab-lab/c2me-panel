-- Guarda el monto cobrado en cada pedido y muestra el @usuario en el historial.

alter table public.pedidos_pago add column if not exists monto_centavos int;

create or replace function public.aceptacion_pedido()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  precio jsonb;
begin
  if new.terminos_aceptados_en is null then
    new.terminos_aceptados_en := now();
  end if;
  if new.privacidad_aceptada_en is null then
    new.privacidad_aceptada_en := now();
  end if;
  if new.monto_centavos is null then
    precio := public.precio_plan(new.plan);
    if precio is not null then
      new.monto_centavos := case
        when coalesce(new.tipo, 'compra') = 'mes' then (precio->>'mes_centavos')::int
        else (precio->>'centavos')::int
      end;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists aceptacion_pedido on public.pedidos_pago;
create trigger aceptacion_pedido
before insert on public.pedidos_pago
for each row execute function public.aceptacion_pedido();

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
      when ped.monto_centavos is not null then to_char(ped.monto_centavos / 100.0, 'FM999990.00')
      when coalesce(ped.tipo, 'compra') = 'mes' then precio->>'mes_dolares'
      else precio->>'dolares'
    end,
    ped.estado,
    coalesce(nullif(ped.nombre, ''), perfil.nombre, ''),
    coalesce(nullif(ped.usuario, ''), perfil.username, '')
  from public.pedidos_pago ped
  cross join lateral (select public.precio_plan(ped.plan) as precio) p
  left join public.perfiles perfil on perfil.id = coalesce(ped.cuenta_id, ped.user_id)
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

revoke all on function public.mis_pagos(uuid) from public, anon;
grant execute on function public.mis_pagos(uuid) to authenticated;
