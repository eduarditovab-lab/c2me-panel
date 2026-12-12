-- Cierra el acceso público a funciones internas.
-- No toca las que usan la web o el panel para pagar, crear cuentas o mandar correos:
-- esas se ejecutan por dentro como dueñas de la base.

revoke all on function public.google_app_secreto(text) from public, anon, authenticated;
revoke all on function public.enviar_correo(text, text, text) from public, anon, authenticated;
revoke all on function public.google_access(uuid) from public, anon, authenticated;
revoke all on function public.precio_plan(text) from public, anon, authenticated;
revoke all on function public.avisar_compra(uuid) from public, anon, authenticated;
revoke all on function public.mis_pagos(uuid) from public, anon;
revoke all on function public.abrir_pago(text, text, text) from public, anon, authenticated;
revoke all on function public.http(public.http_request) from public, anon, authenticated;
revoke all on function public.http_get(character varying) from public, anon, authenticated;
revoke all on function public.http_get(character varying, jsonb) from public, anon, authenticated;
revoke all on function public.http_post(character varying, jsonb) from public, anon, authenticated;
revoke all on function public.http_post(character varying, character varying, character varying) from public, anon, authenticated;
