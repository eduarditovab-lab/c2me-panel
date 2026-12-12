import { supabase } from "./supabase";

function mensaje(error, respaldo) {
  return String(error?.message || respaldo).replace(/^.*ERROR:\s*/, "").split("\n")[0];
}

async function pedir(nombre, args) {
  const { data, error } = await supabase.rpc(nombre, args);
  if (error) throw new Error(mensaje(error, "No se pudo usar Google Calendar."));
  return data || {};
}

function cargarGoogle() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("No se pudo abrir Google."));
    document.head.appendChild(script);
  });
}

export function estadoCalendario() {
  return pedir("google_calendario_estado");
}

export function desconectarCalendario() {
  return pedir("google_calendario_desconectar");
}

export function publicarCita(citaId) {
  return pedir("google_calendario_publicar", { p_cita: citaId });
}

export function quitarCita(citaId) {
  return pedir("google_calendario_quitar", { p_cita: citaId });
}

export async function conectarCalendario(clientId) {
  await cargarGoogle();
  return new Promise((resolve, reject) => {
    const cliente = window.google.accounts.oauth2.initCodeClient({
      client_id: clientId,
      scope: "openid email https://www.googleapis.com/auth/calendar.events",
      ux_mode: "popup",
      callback: async (respuesta) => {
        if (!respuesta?.code) {
          reject(new Error("Google no devolvió la autorización."));
          return;
        }
        try {
          resolve(await pedir("google_calendario_conectar", { p_code: respuesta.code }));
        } catch (error) {
          reject(error);
        }
      },
      error_callback: (error) => {
        if (String(error?.type || "") === "popup_closed") {
          reject(new Error("Se cerró la ventana de Google."));
          return;
        }
        reject(new Error("Google no dejó autorizar este sitio. En el cliente hay que agregar el origen https://c2-me.app."));
      },
    });
    cliente.requestCode();
  });
}
