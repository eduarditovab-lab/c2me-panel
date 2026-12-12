import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { pedirIa } from "../lib/ia";
import { useStore } from "../store";
import { cuentaVencida, mensajePago } from "../lib/planes";

const SALUDO = {
  ayuda: "Pregúntame cómo crear una campaña o cómo se usa el panel.",
  datos: "Pregúntame por las campañas, los contactos y las cuentas del panel.",
};

async function hablar(accion, mensajes) {
  const response = await pedirIa(accion, {
    messages: mensajes.map((item) => ({
      role: item.from === "me" ? "user" : "model",
      text: item.text,
      image: item.image || "",
    })),
  });
  const payload = await response.json().catch(() => ({}));
  return {
    text: response.ok && payload.text ? payload.text : payload.error || "No pude responder. Intenta otra vez.",
    actualizada: Boolean(payload.actualizada),
  };
}

export default function Asistente() {
  const { user, reload } = useStore();
  const admin = user?.rol === "admin";
  const [abierto, setAbierto] = useState(false);
  const [modo, setModo] = useState("ayuda");
  const [texto, setTexto] = useState("");
  const [busy, setBusy] = useState(false);
  const [chats, setChats] = useState({
    ayuda: [{ from: "ia", text: SALUDO.ayuda }],
    datos: [{ from: "ia", text: SALUDO.datos }],
  });
  const [docs, setDocs] = useState([]);
  const [nota, setNota] = useState({ nombre: "", texto: "" });
  const [enlace, setEnlace] = useState("");
  const [aviso, setAviso] = useState("");
  const [foto, setFoto] = useState("");
  const [pos, setPos] = useState(() => {
    try {
      const guardado = localStorage.getItem("c2m-ayuda-pos");
      return guardado ? JSON.parse(guardado) : null;
    } catch {
      return null;
    }
  });
  const posRef = useRef(pos);
  const arrastre = useRef(null);
  const movido = useRef(false);

  const empezarArrastre = (event) => {
    const caja = event.currentTarget.getBoundingClientRect();
    arrastre.current = { dx: event.clientX - caja.left, dy: event.clientY - caja.top, w: caja.width, h: caja.height };
    movido.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const moverBoton = (event) => {
    if (!arrastre.current) return;
    movido.current = true;
    const x = Math.min(Math.max(8, event.clientX - arrastre.current.dx), window.innerWidth - arrastre.current.w - 8);
    const y = Math.min(Math.max(8, event.clientY - arrastre.current.dy), window.innerHeight - arrastre.current.h - 8);
    const nuevo = { x, y };
    posRef.current = nuevo;
    setPos(nuevo);
  };

  const soltarBoton = () => {
    if (!arrastre.current) return;
    arrastre.current = null;
    try {
      if (posRef.current) localStorage.setItem("c2m-ayuda-pos", JSON.stringify(posRef.current));
    } catch {}
  };

  const alternar = () => {
    if (movido.current) {
      movido.current = false;
      return;
    }
    setAbierto((valor) => !valor);
  };

  const cargarDocs = async () => {
    const { data } = await supabase.from("documentos_ia").select("id,nombre,created_at").order("created_at", { ascending: false }).limit(1000);
    setDocs(data || []);
  };

  useEffect(() => {
    if (abierto && admin && modo === "fuentes") cargarDocs();
  }, [abierto, admin, modo]);

  const prepararFoto = (file) => new Promise((resolve) => {
    if (!file || !file.type.startsWith("image/")) {
      resolve("");
      return;
    }
    const url = URL.createObjectURL(file);
    const imagen = new Image();
    imagen.onload = () => {
      const escala = Math.min(1, 1280 / Math.max(imagen.width, imagen.height));
      const lienzo = document.createElement("canvas");
      lienzo.width = Math.max(1, Math.round(imagen.width * escala));
      lienzo.height = Math.max(1, Math.round(imagen.height * escala));
      lienzo.getContext("2d").drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
      URL.revokeObjectURL(url);
      resolve(lienzo.toDataURL("image/jpeg", 0.82));
    };
    imagen.onerror = () => {
      URL.revokeObjectURL(url);
      resolve("");
    };
    imagen.src = url;
  });

  const elegirFoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    const lista = await prepararFoto(file);
    if (!lista) {
      setAviso("Sube una imagen.");
      return;
    }
    setAviso("");
    setFoto(lista);
  };

  const enviar = async (event) => {
    event.preventDefault();
    const pregunta = texto.trim();
    if ((!pregunta && !foto) || busy || modo === "fuentes") return;
    const actuales = chats[modo];
    const siguientes = [...actuales, { from: "me", text: pregunta || "Mira esta imagen.", image: foto }].slice(-20);
    setChats((prev) => ({ ...prev, [modo]: siguientes }));
    setTexto("");
    setFoto("");
    setBusy(true);
    try {
      const respuesta = cuentaVencida(user) ? { text: mensajePago(user) } : await hablar(modo, siguientes);
      if (respuesta.actualizada) reload().catch(() => {});
      setChats((prev) => ({ ...prev, [modo]: [...prev[modo], { from: "ia", text: respuesta.text }].slice(-20) }));
    } catch {
      setChats((prev) => ({ ...prev, [modo]: [...prev[modo], { from: "ia", text: "No pude conectar. Intenta otra vez." }].slice(-20) }));
    }
    setBusy(false);
  };

  const guardarNota = async (event) => {
    event.preventDefault();
    const nombre = nota.nombre.trim();
    const contenido = nota.texto.trim();
    if (!nombre || !contenido) return;
    setAviso("");
    const { error } = await supabase.from("documentos_ia").insert({ user_id: user.id, nombre: nombre.slice(0, 80), texto: contenido.slice(0, 6000) });
    if (error) {
      setAviso("No se pudo guardar.");
      return;
    }
    setNota({ nombre: "", texto: "" });
    cargarDocs();
  };

  const guardarArchivo = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setAviso("El archivo pasa de 1 MB. Pega el texto.");
      return;
    }
    const contenido = (await file.text()).trim().slice(0, 6000);
    if (contenido.length < 20) {
      setAviso("Ese archivo no trae texto.");
      return;
    }
    const { error } = await supabase.from("documentos_ia").insert({
      user_id: user.id,
      nombre: file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "Archivo",
      texto: contenido,
    });
    setAviso(error ? "No se pudo guardar el archivo." : "");
    if (!error) cargarDocs();
  };

  const guardarEnlace = async (event) => {
    event.preventDefault();
    if (!enlace.trim() || busy) return;
    setBusy(true);
    setAviso("");
    try {
      const response = await pedirIa("aprender", { tipo: "enlace", url: enlace.trim() });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.texto) {
        setAviso(payload.error || "No pude leer ese enlace.");
      } else {
        const { error } = await supabase.from("documentos_ia").insert({ user_id: user.id, nombre: payload.nombre, texto: payload.texto });
        setAviso(error ? "Lo leí, pero no pude guardarlo." : "");
        if (!error) {
          setEnlace("");
          cargarDocs();
        }
      }
    } catch {
      setAviso("No pude conectar.");
    }
    setBusy(false);
  };

  const guardarAudio = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy) return;
    if (file.size > 12 * 1024 * 1024) {
      setAviso("El audio pasa de 12 MB.");
      return;
    }
    setBusy(true);
    setAviso("Transcribiendo el audio…");
    const ruta = `${user.id}/ia-${Date.now()}-${file.name.replace(/[^\w.\-]+/g, "-").slice(-40)}`;
    const subida = await supabase.storage.from("medios").upload(ruta, file, { contentType: file.type || "audio/webm", upsert: false });
    if (subida.error) {
      setBusy(false);
      setAviso("No se pudo subir el audio.");
      return;
    }
    const url = supabase.storage.from("medios").getPublicUrl(ruta).data.publicUrl;
    try {
      const response = await pedirIa("aprender", { tipo: "audio", url });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.texto) {
        setAviso(payload.error || "No pude transcribir el audio.");
      } else {
        const { error } = await supabase.from("documentos_ia").insert({ user_id: user.id, nombre: payload.nombre, texto: payload.texto });
        setAviso(error ? "Lo transcribí, pero no pude guardarlo." : "El audio ya quedó como texto para la ayuda.");
        if (!error) cargarDocs();
      }
    } catch {
      setAviso("No pude conectar.");
    }
    setBusy(false);
  };

  const guardarImagen = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    const imagen = await prepararFoto(file);
    if (!imagen || busy) {
      if (!imagen) setAviso("Sube una imagen.");
      return;
    }
    setBusy(true);
    setAviso("Leyendo la imagen…");
    try {
      const response = await pedirIa("aprender", { tipo: "imagen", imagen });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.texto) {
        setAviso(payload.error || "No pude leer esa imagen.");
      } else {
        const { error } = await supabase.from("documentos_ia").insert({ user_id: user.id, nombre: payload.nombre, texto: payload.texto });
        setAviso(error ? "La leí, pero no pude guardarla." : "La imagen ya quedó como texto para la ayuda.");
        if (!error) cargarDocs();
      }
    } catch {
      setAviso("No pude conectar.");
    }
    setBusy(false);
  };

  const borrar = async (id) => {
    await supabase.from("documentos_ia").delete().eq("id", id);
    cargarDocs();
  };

  const mensajes = chats[modo] || [];

  return (
    <div className={abierto ? "asistente abierto" : "asistente"}>
      {abierto && (
        <section className="visita-panel" aria-label="Ayuda de la plataforma">
          <header>
            <strong>{modo === "datos" ? "Datos del panel" : modo === "fuentes" ? "Lo que sabe la ayuda" : "Ayuda"}</strong>
            <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar ayuda">×</button>
          </header>
          {admin && (
            <div className="asistente-modos">
              <button type="button" className={modo === "ayuda" ? "on" : ""} onClick={() => setModo("ayuda")}>Ayuda</button>
              <button type="button" className={modo === "datos" ? "on" : ""} onClick={() => setModo("datos")}>Datos</button>
              <button type="button" className={modo === "fuentes" ? "on" : ""} onClick={() => setModo("fuentes")}>Enseñarle</button>
            </div>
          )}
          {modo === "fuentes" ? (
            <div className="asistente-fuentes">
              <form onSubmit={guardarNota}>
                <input value={nota.nombre} onChange={(event) => setNota({ ...nota, nombre: event.target.value })} placeholder="Nombre" aria-label="Nombre del documento" />
                <textarea value={nota.texto} onChange={(event) => setNota({ ...nota, texto: event.target.value })} placeholder="Pega aquí el texto que la ayuda debe conocer" rows={4} aria-label="Texto para la ayuda" />
                <button type="submit">Guardar texto</button>
              </form>
              <label className="asistente-archivo">
                Subir archivo de texto
                <input type="file" accept=".txt,.md,.csv,text/plain" onChange={guardarArchivo} />
              </label>
              <form onSubmit={guardarEnlace}>
                <input value={enlace} onChange={(event) => setEnlace(event.target.value)} placeholder="https://enlace-para-leerlo" aria-label="Enlace para la ayuda" />
                <button type="submit" disabled={busy}>Leer enlace</button>
              </form>
              <label className="asistente-archivo">
                Subir audio
                <input type="file" accept="audio/*" onChange={guardarAudio} disabled={busy} />
              </label>
              <label className="asistente-archivo">
                Subir imagen
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={guardarImagen} disabled={busy} />
              </label>
              {aviso && <p className="asistente-aviso">{aviso}</p>}
              <ul>
                {docs.map((item) => (
                  <li key={item.id}>
                    <span>{item.nombre}</span>
                    <button type="button" onClick={() => borrar(item.id)} aria-label={`Quitar ${item.nombre}`}>Quitar</button>
                  </li>
                ))}
                {docs.length === 0 && <li className="vacio">Todavía no hay documentos.</li>}
              </ul>
            </div>
          ) : (
            <>
              <div className="visita-log">
                {mensajes.map((item, index) => (
                  <p key={`${item.from}-${index}`} className={item.from === "me" ? "yo" : "ia"}>
                {item.image && <img src={item.image} alt="" />}
                {item.text}
              </p>
                ))}
                {busy && <p className="ia">Escribiendo…</p>}
              </div>
              <div className="visita-ideas">
                {(modo === "datos"
                  ? ["¿Cuántos contactos nuevos hay?", "¿Qué campaña trajo más gente?"]
                  : ["¿Cómo creo una campaña?", "¿Qué pasa si no pago?", "¿Dónde pongo Brevo?"]
                ).map((idea) => (
                  <button key={idea} type="button" disabled={busy} onClick={() => setTexto(idea)}>{idea}</button>
                ))}
              </div>
              <form onSubmit={enviar}>
                {foto && (
                  <p className="asistente-foto">
                    <img src={foto} alt="" />
                    <button type="button" onClick={() => setFoto("")}>Quitar</button>
                  </p>
                )}
                <input value={texto} onChange={(event) => setTexto(event.target.value.slice(0, 800))} placeholder="Escribe tu pregunta" aria-label="Tu pregunta" disabled={busy} />
                <label className="asistente-clip" aria-label="Adjuntar imagen">
                  Foto
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={elegirFoto} disabled={busy} />
                </label>
                <button type="submit" disabled={busy || (!texto.trim() && !foto)}>Enviar</button>
              </form>
            </>
          )}
        </section>
      )}
      <button
        type="button"
        className="visita-boton"
        onPointerDown={empezarArrastre}
        onPointerMove={moverBoton}
        onPointerUp={soltarBoton}
        onPointerCancel={soltarBoton}
        onClick={alternar}
        style={pos ? { position: "fixed", left: pos.x, top: pos.y, right: "auto", bottom: "auto" } : undefined}
      >
        {abierto ? "Cerrar" : "Ayuda"}
      </button>
    </div>
  );
}
