-- El precio y el IVA los guarda el admin en Planes. El cobro lee eso. El navegador no lo fija.

create or replace function public.precio_plan(p_plan text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  codigo text := lower(trim(coalesce(p_plan, '')));
  crudo text;
  lista jsonb := '[]'::jsonb;
  fila jsonb;
  compra numeric;
  mes numeric;
  iva numeric := 13;
  total numeric;
  mes_total numeric;
  primero text;
  segundo text;
begin
  if codigo not in ('basic', 'pro', 'premium') then
    return null;
  end if;

  select valor into crudo from public.ajustes where clave = 'planes_config' limit 1;
  begin
    lista := coalesce(crudo, '[]')::jsonb;
  exception when others then
    lista := '[]'::jsonb;
  end;
  if jsonb_typeof(lista) is distinct from 'array' then
    lista := '[]'::jsonb;
  end if;

  select item into fila
  from jsonb_array_elements(lista) item
  where lower(coalesce(item->>'label', '')) = codigo
     or lower(coalesce(item->>'name', '')) = 'contact2me ' || codigo
  limit 1;

  compra := case codigo when 'basic' then 99 when 'pro' then 299 else 599 end;
  if fila is not null and replace(coalesce(fila->>'compra', ''), ',', '.') ~ '^[0-9]+(\.[0-9]+)?$' then
    compra := replace(fila->>'compra', ',', '.')::numeric;
  elsif fila is not null then
    primero := substring(replace(coalesce(fila->>'amount', ''), ',', '.') from '([0-9]+(\.[0-9]+)?)');
    if primero is not null then
      compra := primero::numeric;
    end if;
  end if;
  if compra < 0 then
    compra := 0;
  end if;

  if fila is not null and replace(coalesce(fila->>'iva', ''), ',', '.') ~ '^[0-9]+(\.[0-9]+)?$' then
    iva := least(100, replace(fila->>'iva', ',', '.')::numeric);
  end if;
  if iva < 0 then
    iva := 13;
  end if;

  mes := case codigo when 'basic' then 19.90 when 'pro' then 29.90 else 49.90 end;
  if fila is not null and replace(coalesce(fila->>'mes', ''), ',', '.') ~ '^[0-9]+(\.[0-9]+)?$' then
    mes := replace(fila->>'mes', ',', '.')::numeric;
  elsif fila is not null then
    segundo := substring(replace(coalesce(fila->>'amount', ''), ',', '.') from '[0-9]+(?:\.[0-9]+)?[^0-9]+([0-9]+(?:\.[0-9]+)?)');
    if segundo is not null then
      mes := segundo::numeric;
    end if;
  end if;
  if mes < 0 then
    mes := 0;
  end if;

  total := round(compra * (1 + iva / 100.0), 2);
  mes_total := round(mes * (1 + iva / 100.0), 2);
  return jsonb_build_object(
    'centavos', (round(total * 100))::int,
    'dolares', to_char(total, 'FM999990.00'),
    'base', to_char(round(compra, 2), 'FM999990.00'),
    'iva', to_char(round(total - round(compra, 2), 2), 'FM999990.00'),
    'iva_pct', regexp_replace(to_char(iva, 'FM990.00'), '\.00$', ''),
    'mes_base', to_char(round(mes, 2), 'FM999990.00'),
    'mes_dolares', to_char(mes_total, 'FM999990.00'),
    'mes_centavos', (round(mes_total * 100))::int,
    'mes_iva', to_char(round(mes_total - round(mes, 2), 2), 'FM999990.00'),
    'nombre', case codigo when 'basic' then 'C-2Me Basic' when 'pro' then 'C-2Me Pro' else 'C-2Me Premium' end,
    'membresia', case codigo when 'basic' then 'Contact2me Basic' when 'pro' then 'Contact2me Pro' else 'Contact2me Premium' end
  );
end;
$$;

revoke all on function public.precio_plan(text) from public;

create or replace function public.avisar_compra(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  ped public.pedidos_pago%rowtype;
  precio jsonb;
  total numeric;
  base numeric;
  iva numeric;
  factura text;
  acceso text;
  ok_factura boolean := false;
  ok_acceso boolean := false;
begin
  select * into ped from public.pedidos_pago where id = p_id for update;
  if not found or ped.estado <> 'cuenta' or ped.correos_enviados or ped.usuario = '' or ped.clave_inicial = '' then
    return;
  end if;
  precio := public.precio_plan(ped.plan);
  if precio is null then
    return;
  end if;
  total := (precio->>'dolares')::numeric;
  base := coalesce((precio->>'base')::numeric, round(total / 1.13, 2));
  iva := coalesce((precio->>'iva')::numeric, round(total - base, 2));
  factura := concat(
    'BERCORP S.A.', E'\n',
    'San José, Costa Rica', E'\n\n',
    'Hola ', ped.nombre, '.', E'\n\n',
    'Factura de tu membresía ', precio->>'nombre', '.', E'\n\n',
    'Compra: USD ', to_char(base, 'FM999990.00'), E'\n',
    'IVA ', coalesce(precio->>'iva_pct', '13'), '%: USD ', to_char(iva, 'FM999990.00'), E'\n',
    'Total: USD ', to_char(total, 'FM999990.00'), E'\n\n',
    'Esta factura corresponde al pago de la compra.'
  );
  acceso := concat(
    'Hola ', ped.nombre, '.', E'\n\n',
    'Tu cuenta de C-2Me ya está lista.', E'\n\n',
    'ID: ', ped.codigo, E'\n',
    'Usuario: ', ped.usuario, E'\n',
    'Clave: ', ped.clave_inicial, E'\n\n',
    'Entra al panel: https://c2-me.app'
  );
  update public.pedidos_pago set correos_enviados = true where id = ped.id;
  ok_factura := public.enviar_correo(ped.correo, 'Factura ' || (precio->>'nombre'), factura);
  ok_acceso := public.enviar_correo(ped.correo, 'Tu acceso a C-2Me', acceso);
  if not (ok_factura and ok_acceso) then
    update public.pedidos_pago set correos_enviados = false where id = ped.id;
  end if;
end;
$$;

revoke all on function public.avisar_compra(uuid) from public;
