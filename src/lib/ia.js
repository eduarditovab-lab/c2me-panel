import { supabase } from "./supabase";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_KEY;

export async function preguntarVisita(slug, messages) {
  const headers = { "Content-Type": "application/json", apikey: key };
  const payload = JSON.stringify({ accion: "visita", slug, messages });
  if (url) {
    try {
      const remoto = await fetch(`${url}/functions/v1/visita`, { method: "POST", headers, body: payload });
      if (remoto.status !== 404) return remoto;
    } catch {
      // Si la función pública no responde, sigue el respaldo del servidor.
    }
  }
  return fetch("/api/ia.php", { method: "POST", headers, body: payload });
}

export async function pedirIa(accion, body) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token || "";
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
    apikey: key,
  };
  const payload = JSON.stringify({ accion, token, ...body });
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), 600000);
  const pedir = (destino) =>
    fetch(destino, { method: "POST", headers, body: payload, signal: control.signal });

  try {
    if (url) {
      try {
        const remoto = await pedir(`${url}/functions/v1/ia`);
        if (remoto.status !== 404) return remoto;
      } catch (error) {
        if (error?.name === "AbortError") throw error;
        // Si la función todavía no está publicada, en esta computadora sigue el servidor local.
      }
    }

    if (!import.meta.env.DEV) return pedir("/api/ia.php");

    const local = accion === "chat" ? "ia" : accion;
    return pedir(`/api/${local}`);
  } finally {
    clearTimeout(reloj);
  }
}
