import { readFileSync } from "node:fs";
import pg from "pg";

const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index), line.slice(index + 1)];
    })
);

const pares = [
  ["stripe_secret", process.env.STRIPE_SECRET || ""],
  ["paypal_client_id", process.env.PAYPAL_ID || ""],
  ["paypal_secret", process.env.PAYPAL_SECRET || ""],
];
if (pares.some(([, valor]) => !valor)) {
  console.log("faltan-llaves");
  process.exit(1);
}

const client = new pg.Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();

for (const [nombre, valor] of pares) {
  const ya = await client.query("select id from vault.secrets where name = $1", [nombre]);
  if (ya.rows[0]) {
    await client.query("select vault.update_secret($1, $2, $3, $4)", [ya.rows[0].id, valor, nombre, "Pago de prueba"]);
  } else {
    await client.query("select vault.create_secret($1, $2, $3)", [valor, nombre, "Pago de prueba"]);
  }
}

const stripe = await client.query(`
  select status from public.http((
    'GET',
    'https://api.stripe.com/v1/balance',
    array[row('Authorization', 'Bearer ' || public.google_app_secreto('stripe_secret'))::public.http_header],
    null,
    null
  )::public.http_request)
`);
console.log(`stripe ${stripe.rows[0].status}`);

const paypal = await client.query(`
  select (public.http((
    'POST',
    'https://api-m.sandbox.paypal.com/v1/oauth2/token',
    array[
      row('Authorization', 'Basic ' || encode(convert_to(public.google_app_secreto('paypal_client_id') || ':' || public.google_app_secreto('paypal_secret'), 'UTF8'), 'base64'))::public.http_header,
      row('Content-Type', 'application/x-www-form-urlencoded')::public.http_header
    ],
    'application/x-www-form-urlencoded',
    'grant_type=client_credentials'
  )::public.http_request)).content as content
`);
const datos = JSON.parse(paypal.rows[0].content || "{}");
console.log(datos.access_token ? "paypal ok" : `paypal ${datos.error || "fallo"}`);
await client.end();
