create or replace function public.abrir_pago(p_plan text, p_medio text, p_regreso text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  plan text := lower(trim(coalesce(p_plan, '')));
  medio text := lower(trim(coalesce(p_medio, '')));
  regreso text := trim(coalesce(p_regreso, ''));
  centavos int;
  dolares text;
  nombre text;
  respuesta public.http_response;
  datos jsonb;
  secreto text;
  paypal_id text;
  paypal_secret text;
  token text;
  url text;
begin
  if plan = 'basic' then
    centavos := 11187; dolares := '111.87'; nombre := 'C-2Me Basic';
  elsif plan = 'pro' then
    centavos := 33787; dolares := '337.87'; nombre := 'C-2Me Pro';
  elsif plan = 'premium' then
    centavos := 67687; dolares := '676.87'; nombre := 'C-2Me Premium';
  else
    raise exception 'Elige Basic, Pro o Premium';
  end if;
  if medio not in ('stripe', 'paypal') then
    raise exception 'Elige Stripe o PayPal';
  end if;
  if regreso !~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?(/[A-Za-z0-9._~/-]*)?$'
     and regreso !~ '^http://(127\.0\.0\.1|localhost)(:[0-9]+)?(/[A-Za-z0-9._~/-]*)?$' then
    raise exception 'La página de regreso no es válida';
  end if;

  if medio = 'stripe' then
    secreto := public.google_app_secreto('stripe_secret');
    if coalesce(secreto, '') = '' then
      raise exception 'Falta la llave de Stripe';
    end if;
    respuesta := public.http((
      'POST',
      'https://api.stripe.com/v1/checkout/sessions',
      array[
        row('Authorization', 'Bearer ' || secreto)::public.http_header,
        row('Content-Type', 'application/x-www-form-urlencoded')::public.http_header
      ],
      'application/x-www-form-urlencoded',
      'mode=payment'
        || '&success_url=' || public.urlencode(regreso || '?pago=ok&session_id=') || '{CHECKOUT_SESSION_ID}'
        || '&cancel_url=' || public.urlencode(regreso || '?pago=cancelado')
        || '&line_items[0][quantity]=1'
        || '&line_items[0][price_data][currency]=usd'
        || '&line_items[0][price_data][unit_amount]=' || centavos::text
        || '&line_items[0][price_data][product_data][name]=' || public.urlencode(nombre)
    )::public.http_request);
    datos := respuesta.content::jsonb;
    url := coalesce(datos->>'url', '');
  else
    paypal_id := public.google_app_secreto('paypal_client_id');
    paypal_secret := public.google_app_secreto('paypal_secret');
    if coalesce(paypal_id, '') = '' or coalesce(paypal_secret, '') = '' then
      raise exception 'Faltan las llaves de PayPal';
    end if;
    respuesta := public.http((
      'POST',
      'https://api-m.sandbox.paypal.com/v1/oauth2/token',
      array[
        row('Authorization', 'Basic ' || replace(encode(convert_to(paypal_id || ':' || paypal_secret, 'UTF8'), 'base64'), E'\n', ''))::public.http_header,
        row('Content-Type', 'application/x-www-form-urlencoded')::public.http_header
      ],
      'application/x-www-form-urlencoded',
      'grant_type=client_credentials'
    )::public.http_request);
    token := coalesce((respuesta.content::jsonb)->>'access_token', '');
    if token = '' then
      raise exception 'PayPal no aceptó las llaves de prueba';
    end if;
    respuesta := public.http((
      'POST',
      'https://api-m.sandbox.paypal.com/v2/checkout/orders',
      array[
        row('Authorization', 'Bearer ' || token)::public.http_header,
        row('Content-Type', 'application/json')::public.http_header
      ],
      'application/json',
      jsonb_build_object(
        'intent', 'CAPTURE',
        'purchase_units', jsonb_build_array(jsonb_build_object(
          'description', nombre,
          'amount', jsonb_build_object('currency_code', 'USD', 'value', dolares)
        )),
        'application_context', jsonb_build_object(
          'brand_name', 'C-2Me',
          'user_action', 'PAY_NOW',
          'return_url', regreso || '?pago=ok',
          'cancel_url', regreso || '?pago=cancelado'
        )
      )::text
    )::public.http_request);
    select item->>'href' into url
    from jsonb_array_elements(coalesce(respuesta.content::jsonb->'links', '[]'::jsonb)) item
    where item->>'rel' in ('approve', 'payer-action')
    limit 1;
  end if;

  if coalesce(respuesta.status, 0) >= 400 or coalesce(url, '') = '' then
    raise exception 'No se pudo abrir el pago de prueba';
  end if;
  return url;
end;
$$;

revoke all on function public.abrir_pago(text, text, text) from public;
grant execute on function public.abrir_pago(text, text, text) to anon, authenticated;
