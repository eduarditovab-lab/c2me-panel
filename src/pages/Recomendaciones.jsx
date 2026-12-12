import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { enlacePlan, planesEditables } from "../lib/planes";
import { useStore } from "../store";
import { fechaHora } from "./Soporte";
import TelefonoPais from "../lib/TelefonoPais";

function corto(plan) {
  return String(plan || "").replace(/^Contact2me /i, "");
}

function enlaceRecomendacion(item, planes) {
  const base = enlacePlan(item.plan, planes);
  if (!base) return "";
  const separador = base.includes("?") ? "&" : "?";
  return `${base}${separador}ref=${encodeURIComponent(item.codigo)}&plan=${encodeURIComponent(corto(item.plan).toLowerCase())}`;
}

function mensajeRecomendacion(item, user, planes) {
  const saludo = item.nombre ? `Hola ${item.nombre.split(" ")[0]}.` : "Hola.";
  return [
    `${saludo} ${user.nombre} (ID ${user.codigo || "C-2Me"}) te recomienda la membresía ${corto(item.plan)} de C-2Me, la plataforma IA para prospectar mejor y vender más.`,
    enlaceRecomendacion(item, planes)
      ? `Mira el video de la membresía y únete aquí: ${enlaceRecomendacion(item, planes)}`
      : "Mira el video de la membresía. El enlace de la página se coloca cuando esté la otra web.",
    `Tu código de recomendación es ${item.codigo}.`,
  ].join("\n");
}

function soloNumeros(valor) {
  return String(valor || "").replace(/[^\d]/g, "");
}

export default function Recomienda() {
  const { user, planes } = useStore();
  const opciones = planesEditables(planes);
  const [plan, setPlan] = useState("Contact2me Basic");
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [telefono, setTelefono] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [hecha, setHecha] = useState(null);
  const [copiado, setCopiado] = useState(false);
  const [mias, setMias] = useState([]);

  const cargar = async () => {
    const { data } = await supabase
      .from("recomendaciones")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);
    setMias(data || []);
  };

  useEffect(() => {
    if (user && user.rol !== "admin") cargar();
  }, [user?.id]);

  if (user.rol === "admin") return <Navigate to="/app/recomendaciones" replace />;

  const generar = async (event) => {
    event.preventDefault();
    setError("");
    if (!nombre.trim() && !correo.trim() && !telefono.trim()) {
      setError("Escribe al menos el nombre, el correo o el WhatsApp de la persona.");
      return;
    }
    setEnviando(true);
    const { data, error: fallo } = await supabase
      .from("recomendaciones")
      .insert({
        user_id: user.id,
        plan,
        nombre: nombre.trim().slice(0, 80),
        correo: correo.trim().slice(0, 120),
        telefono: telefono.trim().slice(0, 30),
      })
      .select("*")
      .single();
    setEnviando(false);
    if (fallo || !data) {
      setError("No se pudo generar el código. Intenta otra vez.");
      return;
    }
    setHecha(data);
    setCopiado(false);
    setNombre("");
    setCorreo("");
    setTelefono("");
    cargar();
  };

  const texto = hecha ? mensajeRecomendacion(hecha, user, planes) : "";
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  };

  const activas = mias.filter((item) => item.estado === "activo").length;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Recomienda</p>
          <h1>Recomienda C-2Me</h1>
          <p className="muted">
            Elige el plan que quieres recomendar. Se genera un código y un mensaje con tu ID y el enlace de esa membresía.
            Recomendar no da cupones ni dinero.
          </p>
        </div>
      </header>

      <form className="panel stack" onSubmit={generar}>
        <div className="field">
          <span>Plan que recomiendas</span>
          <div className="recomienda-planes">
            {opciones.map((item) => (
              <button
                key={item.name}
                type="button"
                className={plan === item.name ? "on" : ""}
                onClick={() => setPlan(item.name)}
                disabled={enviando}
              >
                <strong>{item.label}</strong>
                <small>{item.creadas ? `${item.creadas} campañas, ${item.landings} publicadas` : item.label}</small>
              </button>
            ))}
          </div>
        </div>
        <div className="settings-grid">
          <label className="field">
            <span>Nombre</span>
            <input value={nombre} onChange={(event) => setNombre(event.target.value)} placeholder="Nombre de la persona" disabled={enviando} />
          </label>
          <label className="field">
            <span>Correo</span>
            <input type="email" value={correo} onChange={(event) => setCorreo(event.target.value)} placeholder="correo@ejemplo.com" disabled={enviando} />
          </label>
          <label className="field">
            <span>WhatsApp</span>
            <TelefonoPais value={telefono} onChange={setTelefono} disabled={enviando} />
          </label>
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="actions">
          <button className="btn primary" type="submit" disabled={enviando}>
            {enviando ? "Generando…" : "Generar código de recomendación"}
          </button>
        </div>
      </form>

      {hecha && (
        <section className="panel stack recomienda-hecha">
          <div className="panel-head">
            <h2>Código {hecha.codigo}</h2>
            <span className="pill">{corto(hecha.plan)}</span>
          </div>
          <p className="muted">Envía este mensaje a la persona:</p>
          <pre className="recomienda-mensaje">{texto}</pre>
          <div className="actions">
            {soloNumeros(hecha.telefono) && (
              <a className="btn primary slim" href={`https://wa.me/${soloNumeros(hecha.telefono)}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer">
                Enviar por WhatsApp
              </a>
            )}
            {hecha.correo && (
              <a className="btn line slim" href={`mailto:${hecha.correo}?subject=${encodeURIComponent("Te recomiendo C-2Me")}&body=${encodeURIComponent(texto)}`}>
                Enviar por correo
              </a>
            )}
            <button type="button" className="btn line slim" onClick={copiar}>
              {copiado ? "Copiado" : "Copiar mensaje"}
            </button>
          </div>
        </section>
      )}

      <section className="panel stack">
        <div className="panel-head">
          <h2>Tus recomendaciones</h2>
          <span className="muted">{mias.length} en total · {activas} activas</span>
        </div>
        {mias.length === 0 ? (
          <p className="muted">Todavía no recomiendas a nadie.</p>
        ) : (
          <div className="tabla-scroll">
            <table className="planes-tabla">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Persona</th>
                  <th>Plan</th>
                  <th>Fecha</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {mias.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Código"><strong>{item.codigo}</strong></td>
                    <td data-label="Persona">{item.nombre || item.correo || item.telefono}</td>
                    <td data-label="Plan">{corto(item.plan)}</td>
                    <td data-label="Fecha">{fechaHora(item.created_at, user.zonaHoraria)}</td>
                    <td data-label="Estado">
                      <span className={item.estado === "activo" ? "estado-rec activo" : "estado-rec"}>{item.estado === "activo" ? "ACTIVO" : "INACTIVO"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function ReporteRecomendaciones() {
  const { user, db } = useStore();
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [estado, setEstado] = useState("todos");
  const [buscar, setBuscar] = useState("");

  const cargar = async () => {
    const { data } = await supabase.from("recomendaciones").select("*").order("created_at", { ascending: false }).limit(1000);
    setFilas(data || []);
    setCargando(false);
  };

  useEffect(() => {
    if (user?.rol === "admin") cargar();
  }, [user?.rol]);

  if (user.rol !== "admin") return <Navigate to="/app/recomienda" replace />;

  const cambiarEstado = async (item, nuevo) => {
    const patch = { estado: nuevo, ...(nuevo === "inactivo" ? { cuenta_id: null } : {}) };
    setFilas((prev) => prev.map((fila) => (fila.id === item.id ? { ...fila, ...patch } : fila)));
    await supabase.from("recomendaciones").update(patch).eq("id", item.id);
  };

  const exportar = () => {
    const comillas = (valor) => `"${String(valor ?? "").replace(/"/g, '""')}"`;
    const lineas = [
      ["fecha", "recomienda_id", "recomienda", "nombre", "correo", "whatsapp", "plan", "codigo", "estado"].join(","),
      ...lista.map((item) =>
        [item.created_at, item.recomienda_codigo, item.recomienda_nombre, item.nombre, item.correo, item.telefono, corto(item.plan), item.codigo, item.estado.toUpperCase()]
          .map(comillas)
          .join(",")
      ),
    ];
    const blob = new Blob(["\ufeff" + lineas.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = "recomendaciones.csv";
    enlace.click();
    URL.revokeObjectURL(url);
  };

  const filtro = buscar.trim().toLowerCase();
  const lista = filas.filter((item) => {
    if (estado !== "todos" && item.estado !== estado) return false;
    if (!filtro) return true;
    return `${item.codigo} ${item.recomienda_codigo} ${item.recomienda_nombre} ${item.nombre} ${item.correo} ${item.telefono}`.toLowerCase().includes(filtro);
  });
  const activas = filas.filter((item) => item.estado === "activo").length;
  const cuentaDe = (id) => db.users.find((person) => person.id === id);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Administrador</p>
          <h1>Reportes de recomendación y estados</h1>
          <p className="muted">
            Quién recomienda, a quién, el código y el estado. INACTIVO: todavía no tiene credenciales. ACTIVO: ya tiene su cuenta.
          </p>
        </div>
        <div className="actions">
          <button type="button" className="btn line slim" onClick={exportar} disabled={!lista.length}>
            Exportar a Excel
          </button>
        </div>
      </header>

      <section className="dash-top rec-metricas">
        <article className="panel metric"><h2>Total</h2><strong>{filas.length}</strong><small>Personas recomendadas</small></article>
        <article className="panel metric"><h2>Activas</h2><strong>{activas}</strong><small>Ya tienen cuenta</small></article>
        <article className="panel metric"><h2>Inactivas</h2><strong>{filas.length - activas}</strong><small>Sin credenciales</small></article>
      </section>

      <section className="panel stack">
        <div className="panel-head rec-barra">
          <div className="type-switch rec-filtros">
            {[["todos", "Todas"], ["inactivo", "Inactivas"], ["activo", "Activas"]].map(([id, label]) => (
              <button key={id} type="button" className={estado === id ? "on" : ""} onClick={() => setEstado(id)}>
                {label}
              </button>
            ))}
          </div>
          <label className="search">
            <input value={buscar} onChange={(event) => setBuscar(event.target.value)} placeholder="Buscar ID, código, nombre o correo" />
          </label>
        </div>
        {cargando ? (
          <p className="muted">Cargando…</p>
        ) : lista.length === 0 ? (
          <p className="muted">No hay recomendaciones.</p>
        ) : (
          <div className="tabla-scroll">
            <table className="planes-tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Recomienda</th>
                  <th>A quién</th>
                  <th>Plan</th>
                  <th>Código</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((item) => {
                  const cuenta = cuentaDe(item.cuenta_id);
                  return (
                    <tr key={item.id}>
                      <td data-label="Fecha">{fechaHora(item.created_at, user.zonaHoraria)}</td>
                      <td data-label="Recomienda">
                        <strong>{item.recomienda_codigo || "Sin ID"}</strong>
                        <small className="muted">{item.recomienda_nombre}</small>
                      </td>
                      <td data-label="A quién">
                        <strong>{item.nombre || "Sin nombre"}</strong>
                        <small className="muted">{[item.correo, item.telefono].filter(Boolean).join(" · ")}</small>
                      </td>
                      <td data-label="Plan">{corto(item.plan)}</td>
                      <td data-label="Código"><strong>{item.codigo}</strong></td>
                      <td data-label="Estado">
                        <select
                          className={item.estado === "activo" ? "estado-rec activo" : "estado-rec"}
                          value={item.estado}
                          onChange={(event) => cambiarEstado(item, event.target.value)}
                          aria-label={`Estado de ${item.codigo}`}
                        >
                          <option value="inactivo">INACTIVO</option>
                          <option value="activo">ACTIVO</option>
                        </select>
                        {cuenta && <small className="muted">{cuenta.codigo || cuenta.nombre}</small>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
