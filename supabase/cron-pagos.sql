-- Revisa cada 2 minutos los pagos que quedaron pendientes y, si Stripe/PayPal
-- ya los cobró, crea la cuenta y manda los correos. Cubre el caso de que el
-- cliente cierre la pestaña después de pagar. No toca el flujo normal.

create or replace function public.revisar_pagos_pendientes()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  ped record;
  intentos integer := 0;
begin
  for ped in
    select id, medio, sesion
    from public.pedidos_pago
    where estado = 'pendiente'
      and coalesce(sesion, '') <> ''
      and creado > now() - interval '1 hour'
    order by creado
    limit 10
  loop
    begin
      perform public.cerrar_pago(ped.medio, ped.sesion);
      intentos := intentos + 1;
    exception when others then
      null;
    end;
  end loop;
  return intentos;
end;
$$;

select cron.schedule(
  'c2m-revisar-pagos',
  '*/2 * * * *',
  'select public.revisar_pagos_pendientes();'
);
