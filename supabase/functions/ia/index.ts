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

  const header = req.headers.get("Authorization") || "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "No entendí el pedido." }, { status: 400, headers: cors });
  }

  const env = {
    VITE_SUPABASE_URL: llave("SUPABASE_URL"),
    VITE_SUPABASE_KEY: req.headers.get("apikey") || llave("SUPABASE_ANON_KEY") || desdeMapa(llave("SUPABASE_PUBLISHABLE_KEYS")),
    GEMINI_API_KEY: llave("GEMINI_API_KEY"),
    GEMINI_IMAGE_MODEL: llave("GEMINI_IMAGE_MODEL"),
    OPENAI_API_KEY: llave("OPENAI_API_KEY"),
    OPENAI_MODEL: llave("OPENAI_MODEL"),
    OPENAI_IMAGE_MODEL: llave("OPENAI_IMAGE_MODEL"),
    SUPABASE_SERVICE_ROLE: llave("SUPABASE_SERVICE_ROLE_KEY") || desdeMapa(llave("SUPABASE_SECRET_KEYS")),
    SUPABASE_SECRET_KEY: llave("SUPABASE_SECRET_KEY") || desdeMapa(llave("SUPABASE_SECRET_KEYS")),
  };

  const resultado = await atender(String(body.accion || ""), body, env, token);
  return Response.json(resultado.payload, { status: resultado.status, headers: cors });
});
