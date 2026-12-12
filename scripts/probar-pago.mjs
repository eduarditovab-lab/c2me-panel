const stripe = process.env.STRIPE_SECRET || "";
const paypalId = process.env.PAYPAL_ID || "";
const paypalSecret = process.env.PAYPAL_SECRET || "";

const saldo = await fetch("https://api.stripe.com/v1/balance", {
  headers: { Authorization: `Bearer ${stripe}` },
});
console.log(`stripe ${saldo.status}`);

const cuerpo = new URLSearchParams({ grant_type: "client_credentials" });
const token = await fetch("https://api-m.paypal.com/v1/oauth2/token", {
  method: "POST",
  headers: {
    Authorization: `Basic ${Buffer.from(`${paypalId}:${paypalSecret}`).toString("base64")}`,
    "Content-Type": "application/x-www-form-urlencoded",
  },
  body: cuerpo,
});
const datos = await token.json().catch(() => ({}));
console.log(`paypal-sandbox ${token.status} ${datos.error || "ok"}`);
