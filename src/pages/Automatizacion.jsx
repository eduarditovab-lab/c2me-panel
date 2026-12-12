import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { pedirIa } from "../lib/ia";
import { useStore } from "../store";
import { useI18n } from "../i18n";

const IDEAS = [
  "Si dejan sus datos, avísame al día siguiente si nadie les escribió.",
  "Si un contacto sigue en nuevo después de dos días, déjame un recordatorio.",
  "Cuando una venta se cierra, avisa en el panel.",
];

export default function Automatizacion() {
  const { user, db } = useStore();
  const { t } = useI18n();
  const [reglas, setReglas] = useState([]);
  const [cargada, setCargada] = useState(false);
  const [pedido, setPedido] = useState("");
  const [borrador, setBorrador] = useState(null);
  const [armando, setArmando] = useState(false);
  const [error, setError] = useState("");
  const [abierta, setAbierta] = useState(false);

  const cargar = async () => {
    const { data } = await supabase
      .from("automatizaciones")
      .select("*")
      .order("created_at", { ascending: false });
    setReglas(data || []);
    setCargada(true);
  };

  useEffect(() => {
    cargar();
  }, []);

  const armar = async () => {
    if (pedido.trim().length < 8) {
      setError("Describe qué tiene que pasar.");
      return;
    }
    setArmando(true);
    setError("");
    try {
      const response = await pedirIa("flujo", { pedido: pedido.trim() });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.flujo) {
        setError(payload.error || "No se pudo armar la regla.");
        return;
      }
      setBorrador(payload.flujo);
    } catch {
      setError("No se pudo conectar para armar la regla.");
    } finally {
      setArmando(false);
    }
  };

  const guardar = async () => {
    if (!borrador) return;
    const { error: insertError } = await supabase.from("automatizaciones").insert({
      user_id: user.id,
      nombre: borrador.nombre,
      pedido: borrador.pedido,
      pasos: borrador.pasos,
    });
    if (insertError) {
      setError("No se pudo guardar la regla.");
      return;
    }
    setBorrador(null);
    setPedido("");
    setAbierta(false);
    cargar();
  };

  const cambiar = async (regla, activa) => {
    await supabase.from("automatizaciones").update({ activa }).eq("id", regla.id);
    setReglas((prev) => prev.map((item) => (item.id === regla.id ? { ...item, activa } : item)));
  };

  const borrar = async (regla) => {
    if (!window.confirm("¿Eliminar esta regla?")) return;
    await supabase.from("automatizaciones").delete().eq("id", regla.id);
    setReglas((prev) => prev.filter((item) => item.id !== regla.id));
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t("automatizacion")}</h1>
          <p className="muted">La regla avisa dentro del panel. No envía WhatsApp ni correo.</p>
        </div>
        <button type="button" className="btn primary slim" onClick={() => setAbierta((prev) => !prev)}>
          Nueva
        </button>
      </header>

      {cargada && reglas.length === 0 && !abierta && (
        <section className="panel blank">
          <h2>Todavía no hay reglas</h2>
          <p className="muted">La regla avisa dentro del panel. No envía WhatsApp ni correo.</p>
          <button type="button" className="btn primary slim" onClick={() => setAbierta(true)}>
            Nueva regla
          </button>
        </section>
      )}

      {cargada && abierta && (
        <section className="panel stack">
          <div>
            <h2>Qué quieres automatizar</h2>
          </div>
          <div className="ideas">
            {IDEAS.map((idea) => (
              <button key={idea} type="button" className="chip" onClick={() => setPedido(idea)}>
                {idea}
              </button>
            ))}
          </div>
          <label className="field">
            La regla
            <textarea rows={3} value={pedido} onChange={(event) => setPedido(event.target.value)} />
          </label>
          <button type="button" className="btn primary" onClick={armar} disabled={armando}>
            {armando ? "Armando..." : "Armar la regla"}
          </button>
          {borrador && (
            <div className="stack">
              <h2>{borrador.nombre}</h2>
              <ol className="flow">
                {borrador.pasos.map((paso, index) => (
                  <li key={`${paso.cuando}-${index}`}>
                    <strong>{paso.cuando}</strong>
                    <span>{paso.entonces}</span>
                  </li>
                ))}
              </ol>
              <button type="button" className="btn primary" onClick={guardar}>
                Guardar
              </button>
            </div>
          )}
          {error && <p className="form-error">{error}</p>}
        </section>
      )}

      {cargada && reglas.length > 0 && (
        <section className="sheet rules cards">
          <div className="sheet-head cols-4">
            <span>Nombre</span>
            <span>Creada</span>
            <span>Pasos</span>
            <span>Estado</span>
          </div>
          {reglas.map((regla) => {
            const dueno = user.rol === "admin" ? db.users.find((item) => item.id === regla.user_id) : null;
            return (
            <div className="sheet-row cols-4" key={regla.id}>
              <span>
                <strong>{regla.nombre}</strong>
                <small>
                  {regla.pedido}
                  {dueno ? ` · ${dueno.nombre}` : ""}
                </small>
              </span>
              <span data-label="Creada">{new Date(regla.created_at).toLocaleDateString("es-CR")}</span>
              <span data-label="Pasos">{Array.isArray(regla.pasos) ? regla.pasos.length : 0}</span>
              <span className="row-actions">
                <button type="button" className={regla.activa ? "btn slim line" : "btn slim ghost"} onClick={() => cambiar(regla, !regla.activa)}>
                  {regla.activa ? "Activa" : "Pausada"}
                </button>
                <button type="button" className="btn slim danger" onClick={() => borrar(regla)}>
                  Eliminar
                </button>
              </span>
            </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
