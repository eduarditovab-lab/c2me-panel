const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ZONA = "America/Costa_Rica";

function env(nombre: string) {
  return Deno.env.get(nombre) || "";
}

function responder(payload: unknown, status = 200) {
  return Response.json(payload, { status, headers: cors });
}

async function usuarioDe(auth: string) {
  const url = env("SUPABASE_URL");
  const anon = env("SUPABASE_ANON_KEY");
  if (!url || !anon || !auth) return "";
  const res = await fetch(`${url}/auth/v1/user`, {
    headers: { Authorization: auth, apikey: anon },
  });
  if (!res.ok) return "";
  const data = await res.json();
  return String(data?.id || "");
}

async function rest(ruta: string, method: string, body?: unknown, prefer?: string) {
  const headers: Record<string, string> = {
    apikey: env("SUPABASE_SERVICE_ROLE_KEY"),
    Authorization: `Bearer ${env("SUPABASE_SERVICE_ROLE_KEY")}`,
    "Content-Type": "application/json",
  };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/${ruta}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const texto = await res.text();
  let data: unknown = null;
  try {
    data = texto ? JSON.parse(texto) : null;
  } catch {
    data = texto;
  }
  return { ok: res.ok, status: res.status, data };
}

async function cuentaDe(userId: string) {
  const { data } = await rest(`google_cuentas?user_id=eq.${userId}&select=refresh_token,correo`, "GET");
  return Array.isArray(data) ? data[0] : null;
}

async function accessDe(refresh: string) {
  const cuerpo = new URLSearchParams({
    client_id: env("GOOGLE_CLIENT_ID"),
    client_secret: env("GOOGLE_CLIENT_SECRET"),
    refresh_token: refresh,
    grant_type: "refresh_token",
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: cuerpo,
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) return "";
  return String(data.access_token);
}

async function correoDe(access: string) {
  const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${access}` },
  });
  if (!res.ok) return "";
  const data = await res.json();
  return String(data.email || "");
}

async function evento(access: string, method: string, eventId: string, body?: unknown) {
  const ruta = eventId
    ? `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`
    : "https://www.googleapis.com/calendar/v3/calendars/primary/events";
  const res = await fetch(ruta, {
    method,
    headers: {
      Authorization: `Bearer ${access}`,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const texto = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = texto ? JSON.parse(texto) : {};
  } catch {
    data = {};
  }
  return { ok: res.ok, status: res.status, id: String(data.id || "") };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return responder({ error: "No se pudo usar el calendario." }, 405);

  const clientId = env("GOOGLE_CLIENT_ID");
  const clientSecret = env("GOOGLE_CLIENT_SECRET");
  if (!clientId || !clientSecret) return responder({ error: "Falta la aplicación de Google." }, 503);

  const auth = req.headers.get("Authorization") || "";
  const userId = await usuarioDe(auth);
  if (!userId) return responder({ error: "Entra a tu cuenta para conectar el calendario." }, 401);

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const accion = String(body.accion || "estado");

  if (accion === "estado") {
    const cuenta = await cuentaDe(userId);
    return responder({ clientId, conectado: Boolean(cuenta?.refresh_token), correo: cuenta?.correo || "" });
  }

  if (accion === "conectar") {
    const code = String(body.code || "").trim();
    if (!code) return responder({ error: "Google no devolvió la autorización." }, 400);
    const cambio = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: "postmessage",
      grant_type: "authorization_code",
    });
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: cambio,
    });
    const token = await tokenRes.json();
    const anterior = await cuentaDe(userId);
    const refresh = String(token.refresh_token || anterior?.refresh_token || "");
    if (!tokenRes.ok || !refresh) {
      return responder({ error: "Google no aceptó la conexión. Vuelve a autorizar el permiso." }, 400);
    }
    const correo = token.access_token ? await correoDe(String(token.access_token)) : "";
    const guardado = await rest("google_cuentas?on_conflict=user_id", "POST", {
      user_id: userId,
      refresh_token: refresh,
      correo: correo || anterior?.correo || "",
      actualizado: new Date().toISOString(),
    }, "resolution=merge-duplicates");
    if (!guardado.ok) return responder({ error: "No se pudo guardar la conexión." }, 500);
    return responder({ conectado: true, correo: correo || anterior?.correo || "" });
  }

  if (accion === "desconectar") {
    await rest(`google_cuentas?user_id=eq.${userId}`, "DELETE");
    return responder({ conectado: false, correo: "" });
  }

  const cuenta = await cuentaDe(userId);
  if (!cuenta?.refresh_token) return responder({ error: "Primero conecta tu Gmail." }, 400);
  const access = await accessDe(String(cuenta.refresh_token));
  if (!access) return responder({ error: "La conexión con Google venció. Vuelve a conectar tu Gmail." }, 400);

  if (accion === "quitar") {
    const citaId = String(body.citaId || "");
    const { data } = await rest(`citas?id=eq.${citaId}&user_id=eq.${userId}&select=google_event_id`, "GET");
    const cita = Array.isArray(data) ? data[0] : null;
    if (cita?.google_event_id) await evento(access, "DELETE", String(cita.google_event_id));
    return responder({ ok: true });
  }

  if (accion === "publicar") {
    const citaId = String(body.citaId || "");
    const { data } = await rest(`citas?id=eq.${citaId}&user_id=eq.${userId}&select=id,titulo,inicio,nota,google_event_id`, "GET");
    const cita = Array.isArray(data) ? data[0] : null;
    if (!cita) return responder({ error: "No encontré la cita." }, 404);
    const inicio = new Date(String(cita.inicio));
    const fin = new Date(inicio.getTime() + 30 * 60 * 1000);
    const cuerpo = {
      summary: String(cita.titulo || "Cita"),
      description: String(cita.nota || ""),
      start: { dateTime: inicio.toISOString(), timeZone: ZONA },
      end: { dateTime: fin.toISOString(), timeZone: ZONA },
    };
    const previo = String(cita.google_event_id || "");
    const hecho = await evento(access, previo ? "PATCH" : "POST", previo, cuerpo);
    if (!hecho.ok) return responder({ error: "La cita quedó aquí, pero Google no la recibió." }, 502);
    if (hecho.id && hecho.id !== previo) {
      await rest(`citas?id=eq.${citaId}&user_id=eq.${userId}`, "PATCH", { google_event_id: hecho.id });
    }
    return responder({ ok: true });
  }

  return responder({ error: "No reconocí la acción." }, 400);
});
