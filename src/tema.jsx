import { useEffect, useState } from "react";

const CLAVE = "c2m-tema";

export const TEMAS = [
  ["sistema", "Dispositivo"],
  ["claro", "Claro"],
  ["oscuro", "Oscuro"],
];

export function leerTema() {
  const guardado = localStorage.getItem(CLAVE);
  return TEMAS.some(([id]) => id === guardado) ? guardado : "sistema";
}

export function temaResuelto(preferencia) {
  if (preferencia === "oscuro") return "oscuro";
  if (preferencia === "claro") return "claro";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "oscuro" : "claro";
}

export function aplicarTema(preferencia) {
  localStorage.setItem(CLAVE, preferencia);
  window.dispatchEvent(new Event("c2m-tema"));
}

export function useTema() {
  const [preferencia, setPreferencia] = useState(leerTema);
  const [sistema, setSistema] = useState(() => temaResuelto("sistema"));

  useEffect(() => {
    const medio = window.matchMedia("(prefers-color-scheme: dark)");
    const alCambiar = () => setSistema(medio.matches ? "oscuro" : "claro");
    const alGuardar = () => setPreferencia(leerTema());
    medio.addEventListener("change", alCambiar);
    window.addEventListener("c2m-tema", alGuardar);
    return () => {
      medio.removeEventListener("change", alCambiar);
      window.removeEventListener("c2m-tema", alGuardar);
    };
  }, []);

  const resuelto = preferencia === "sistema" ? sistema : preferencia;
  return { preferencia, resuelto, elegir: aplicarTema };
}

export function ThemeSwitch({ compact = false }) {
  const { preferencia, elegir } = useTema();
  return (
    <div className={compact ? "tema compact" : "tema"} role="group" aria-label="Tema">
      {TEMAS.map(([id, label]) => (
        <button key={id} type="button" className={preferencia === id ? "on" : ""} onClick={() => elegir(id)}>
          {compact && id === "sistema" ? "Auto" : label}
        </button>
      ))}
    </div>
  );
}
