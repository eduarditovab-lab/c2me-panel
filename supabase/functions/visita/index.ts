import { atender } from "../_shared/logica.mjs";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function llave(nombre: string) {
  return Deno.env.get(nombre) || "";
}

function desdeMapa(texto: string) {
  try {
    const mapa = JSON.parse(texto || "{}");
    if (mapa && typeof mapa === "object" && mapa.default) return String(mapa.default);
    const primero = mapa && typeof mapa === "object" ? Object.values(mapa)[0] : "";
    return primero ? String(primero) : "";
  } catch {
    return "";
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "No entendí la pregunta." }, { status: 400, headers: cors });
  }
  const env = {
    VITE_SUPABASE_URL: llave("SUPABASE_URL"),
    VITE_SUPABASE_KEY: req.headers.get("apikey") || llave("SUPABASE_ANON_KEY") || desdeMapa(llave("SUPABASE_PUBLISHABLE_KEYS")),
    OPENAI_API_KEY: llave("OPENAI_API_KEY"),
    OPENAI_MODEL: llave("OPENAI_MODEL"),
  };
  const resultado = await atender("visita", body, env, "");
  return Response.json(resultado.payload, { status: resultado.status, headers: cors });
});
