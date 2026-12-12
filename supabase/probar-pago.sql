select case
  when public.abrir_pago('basic', 'stripe', 'http://127.0.0.1:4174') like 'https://checkout.stripe.com/%' then 'stripe-ok'
  else 'stripe-no'
end as stripe;
select case
  when public.abrir_pago('basic', 'paypal', 'http://127.0.0.1:4174') like 'https://www.sandbox.paypal.com/%' then 'paypal-ok'
  else 'paypal-no'
end as paypal;
