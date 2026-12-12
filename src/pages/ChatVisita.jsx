import { useState } from "react";
import { preguntarVisita } from "../lib/ia";

export default function ChatVisita({ slug, marca, ideas = [] }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [busy, setBusy] = useState(false);
  const [mensajes, setMensajes] = useState([
    { from: "ia", text: `Hola. Pregúntame lo que quieras sobre ${marca || "esta página"}.` },
  ]);

  const enviarTexto = async (pregunta) => {
    const limpia = String(pregunta || "").trim();
    if (!limpia || busy) return;
    const siguientes = [...mensajes, { from: "me", text: limpia }];
    setMensajes(siguientes);
    setTexto("");
    setBusy(true);
    try {
      const response = await preguntarVisita(slug, siguientes.map((item) => ({
        role: item.from === "me" ? "user" : "model",
        text: item.text,
      })));
      const payload = await response.json().catch(() => ({}));
      const respuesta = response.ok && payload.text ? payload.text : payload.error || "No pude responder. Intenta otra vez.";
      setMensajes((prev) => [...prev, { from: "ia", text: respuesta }]);
    } catch {
      setMensajes((prev) => [...prev, { from: "ia", text: "No pude conectar. Intenta otra vez." }]);
    }
    setBusy(false);
  };

  const enviar = (event) => {
    event.preventDefault();
    enviarTexto(texto);
  };

  return (
    <div className={abierto ? "visita-chat abierto" : "visita-chat"}>
      {abierto && (
        <section className="visita-panel" aria-label={`Chat de ${marca || "la página"}`}>
          <header>
            <strong>{marca || "Chat"}</strong>
            <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar chat">×</button>
          </header>
          <div className="visita-log">
            {mensajes.map((item, index) => (
              <p key={`${item.from}-${index}`} className={item.from === "me" ? "yo" : "ia"}>{item.text}</p>
            ))}
            {busy && <p className="ia">Escribiendo…</p>}
          </div>
          {ideas.length > 0 && (
            <div className="visita-ideas">
              {ideas.map((idea) => (
                <button key={idea} type="button" disabled={busy} onClick={() => enviarTexto(idea)}>{idea}</button>
              ))}
            </div>
          )}
          <form onSubmit={enviar}>
            <input
              value={texto}
              onChange={(event) => setTexto(event.target.value.slice(0, 500))}
              placeholder="Escribe tu pregunta"
              aria-label="Tu pregunta"
              disabled={busy}
            />
            <button type="submit" disabled={busy || !texto.trim()}>Enviar</button>
          </form>
        </section>
      )}
      <button type="button" className="visita-boton" onClick={() => setAbierto((valor) => !valor)}>
        {abierto ? "Cerrar" : "Habla con nosotros"}
      </button>
    </div>
  );
}
