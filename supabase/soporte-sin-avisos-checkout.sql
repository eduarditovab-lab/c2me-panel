-- Quita los avisos falsos que se creaban al abrir el pago
-- ("Empezó la mensualidad…", "Empezó el cambio a…", "Empezó el pago…").
-- El resto de mensajes de Soporte (soporte real y cuentas creadas) sigue igual.

create or replace function public.ignorar_aviso_checkout()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.asunto ~* '^Empez[oó] (la mensualidad|el cambio|el pago)' then
    return null;
  end if;
  return new;
end;
$$;

drop trigger if exists ignorar_aviso_checkout on public.mensajes_soporte;
create trigger ignorar_aviso_checkout
before insert on public.mensajes_soporte
for each row execute function public.ignorar_aviso_checkout();

delete from public.mensajes_soporte
where asunto ~* '^Empez[oó] (la mensualidad|el cambio|el pago)';
