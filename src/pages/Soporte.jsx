import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useStore } from "../store";

const MAX_ARCHIVOS = 5;
const MAX_PESO = 10 * 1024 * 1024;

export function fechaHora(valor, zona) {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "";
  try {
    return fecha.toLocaleString("es-CR", { timeZone: zona || undefined, dateStyle: "medium", timeStyle: "short" });
  } catch {
    return fecha.toLocaleString("es-CR", { dateStyle: "medium", timeStyle: "short" });
  }
}

function zonaDelEquipo() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
}

function Archivos({ lista }) {
  if (!Array.isArray(lista) || !lista.length) return null;
  return (
    <div className="soporte-archivos">
      {lista.map((item) =>
        /^image\//.test(item.tipo || "") ? (
          <a key={item.url} href={item.url} target="_blank" rel="noreferrer" className="soporte-foto">
            <img src={item.url} alt={item.nombre || ""} loading="lazy" />
          </a>
        ) : (
          <a key={item.url} href={item.url} target="_blank" rel="noreferrer" className="pill">
            {item.nombre || "Archivo"}
          </a>
        )
      )}
    </div>
  );
}

export default function Soporte() {
  const { user } = useStore();
  const [asunto, setAsunto] = useState("");
  const [texto, setTexto] = useState("");
  const [archivos, setArchivos] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");
  const [mios, setMios] = useState([]);
  const zona = user?.zonaHoraria || zonaDelEquipo() || "America/Costa_Rica";

  const cargar = async () => {
    const { data } = await supabase
      .from("mensajes_soporte")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30);
    setMios(data || []);
  };

  useEffect(() => {
    if (user && user.rol !== "admin") cargar();
  }, [user?.id]);

  if (user.rol === "admin") return <Navigate to="/app/soporte" replace />;

  const elegir = (event) => {
    const nuevos = [...(event.target.files || [])];
    event.target.value = "";
    setError("");
    const pesados = nuevos.filter((file) => file.size > MAX_PESO);
    if (pesados.length) setError(`${pesados.length === 1 ? "Un archivo pasa" : `${pesados.length} archivos pasan`} de 10 MB y no se agregó.`);
    setArchivos((prev) => [...prev, ...nuevos.filter((file) => file.size <= MAX_PESO)].slice(0, MAX_ARCHIVOS));
  };

  const enviar = async (event) => {
    event.preventDefault();
    const limpio = texto.trim();
    if (!limpio || enviando) return;
    setEnviando(true);
    setAviso("");
    setError("");
    const subidos = [];
    for (const file of archivos) {
      const nombre = file.name.replace(/[^\w.\-]+/g, "-").slice(-80) || "archivo";
      const ruta = `${user.id}/soporte/${Date.now()}-${nombre}`;
      const { error: fallo } = await supabase.storage.from("medios").upload(ruta, file, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });
      if (!fallo) {
        subidos.push({
          nombre: file.name.slice(0, 120),
          tipo: file.type || "",
          url: supabase.storage.from("medios").getPublicUrl(ruta).data.publicUrl,
        });
      }
    }
    const { error: fallo } = await supabase.from("mensajes_soporte").insert({
      user_id: user.id,
      asunto: asunto.trim().slice(0, 120),
      texto: limpio.slice(0, 5000),
      archivos: subidos,
      zona_horaria: zona,
    });
    setEnviando(false);
    if (fallo) {
      setError("No se pudo enviar el mensaje. Intenta otra vez.");
      return;
    }
    const perdidos = archivos.length - subidos.length;
    setAsunto("");
    setTexto("");
    setArchivos([]);
    setAviso(
      perdidos > 0
        ? `Mensaje enviado. ${perdidos === 1 ? "Un archivo no se pudo subir" : `${perdidos} archivos no se pudieron subir`}.`
        : "Mensaje enviado. El equipo de soporte lo recibe en su bandeja."
    );
    cargar();
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Soporte</p>
          <h1>Escríbenos</h1>
          <p className="muted">
            Tu mensaje llega a la bandeja del administrador con tu ID {user.codigo ? <strong>{user.codigo}</strong> : null}, la fecha y la hora.
          </p>
        </div>
      </header>

      <form className="panel stack" onSubmit={enviar}>
        <label className="field">
          <span>Asunto</span>
          <input value={asunto} onChange={(event) => setAsunto(event.target.value)} placeholder="Ej. No puedo publicar mi campaña" maxLength={120} disabled={enviando} />
        </label>
        <label className="field">
          <span>Mensaje</span>
          <textarea rows={6} value={texto} onChange={(event) => setTexto(event.target.value)} placeholder="Cuéntanos qué pasa o qué necesitas." required disabled={enviando} />
        </label>
        <div className="soporte-subir">
          <label className="btn line slim">
            <input type="file" multiple hidden onChange={elegir} disabled={enviando || archivos.length >= MAX_ARCHIVOS} />
            Adjuntar archivos o imágenes
          </label>
          <small className="muted">Hasta {MAX_ARCHIVOS} archivos de 10 MB.</small>
        </div>
        {archivos.length > 0 && (
          <div className="soporte-archivos">
            {archivos.map((file, index) => (
              <span key={`${file.name}-${index}`} className="pill">
                {file.name}
                <button type="button" className="soporte-quitar" aria-label={`Quitar ${file.name}`} onClick={() => setArchivos((prev) => prev.filter((_, i) => i !== index))} disabled={enviando}>
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        {error && <p className="form-error">{error}</p>}
        {aviso && <p className="muted">{aviso}</p>}
        <div className="actions">
          <button className="btn primary" type="submit" disabled={enviando || !texto.trim()}>
            {enviando ? "Enviando…" : "Enviar mensaje"}
          </button>
        </div>
      </form>

      {mios.length > 0 && (
        <section className="panel stack">
          <h2>Tus mensajes</h2>
          <div className="soporte-lista">
            {mios.map((item) => (
              <article key={item.id} className="soporte-item">
                <header>
                  <strong>{item.asunto || "Sin asunto"}</strong>
                  <span className="muted">{fechaHora(item.created_at, zona)}</span>
                </header>
                <p>{item.texto}</p>
                <Archivos lista={item.archivos} />
                <small className="muted">{item.leido ? "Leído por soporte" : "Enviado"}</small>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function BandejaSoporte() {
  const { user } = useStore();
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [filtro, setFiltro] = useState("todos");
  const zona = user?.zonaHoraria || zonaDelEquipo() || "America/Costa_Rica";

  const cargar = async () => {
    const { data } = await supabase.from("mensajes_soporte").select("*").order("created_at", { ascending: false }).limit(300);
    setFilas(data || []);
    setCargando(false);
  };

  useEffect(() => {
    if (user?.rol === "admin") cargar();
  }, [user?.rol]);

  if (user.rol !== "admin") return <Navigate to="/app/contacto" replace />;

  const marcar = async (item, leido) => {
    setFilas((prev) => prev.map((fila) => (fila.id === item.id ? { ...fila, leido } : fila)));
    await supabase.from("mensajes_soporte").update({ leido }).eq("id", item.id);
    window.dispatchEvent(new Event("c2m-soporte"));
  };

  const borrar = async (item) => {
    if (!window.confirm("¿Borrar este mensaje?")) return;
    await supabase.from("mensajes_soporte").delete().eq("id", item.id);
    setFilas((prev) => prev.filter((fila) => fila.id !== item.id));
    window.dispatchEvent(new Event("c2m-soporte"));
  };

  const sinLeer = filas.filter((item) => !item.leido).length;
  const lista = filtro === "nuevos" ? filas.filter((item) => !item.leido) : filas;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Administrador</p>
          <h1>Bandeja de soporte</h1>
          <p className="muted">Mensajes de las cuentas, con su ID, la fecha y la hora. {sinLeer > 0 ? `${sinLeer} sin leer.` : "Todo leído."}</p>
        </div>
      </header>
      <div className="type-switch">
        <button type="button" className={filtro === "todos" ? "on" : ""} onClick={() => setFiltro("todos")}>
          Todos ({filas.length})
        </button>
        <button type="button" className={filtro === "nuevos" ? "on" : ""} onClick={() => setFiltro("nuevos")}>
          Sin leer ({sinLeer})
        </button>
      </div>
      {cargando ? (
        <section className="panel"><p className="muted">Cargando…</p></section>
      ) : lista.length === 0 ? (
        <section className="panel"><p>No hay mensajes.</p></section>
      ) : (
        <section className="soporte-lista">
          {lista.map((item) => (
            <article key={item.id} className={item.leido ? "panel soporte-item" : "panel soporte-item nuevo"}>
              <header>
                <div>
                  <span className="pill">{item.codigo || "Sin ID"}</span>
                  <strong>{item.nombre || "Cuenta"}</strong>
                </div>
                <span className="muted">{fechaHora(item.created_at, zona)}</span>
              </header>
              {item.zona_horaria && item.zona_horaria !== zona && (
                <small className="muted">
                  Hora de la cuenta: {fechaHora(item.created_at, item.zona_horaria)} ({item.zona_horaria})
                </small>
              )}
              {item.asunto && <h3>{item.asunto}</h3>}
              <p>{item.texto}</p>
              <Archivos lista={item.archivos} />
              <div className="actions">
                <button type="button" className="btn line slim" onClick={() => marcar(item, !item.leido)}>
                  {item.leido ? "Marcar sin leer" : "Marcar leído"}
                </button>
                <button type="button" className="btn ghost slim" onClick={() => borrar(item)}>
                  Borrar
                </button>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
