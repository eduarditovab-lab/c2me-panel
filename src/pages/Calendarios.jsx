import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { conectarCalendario, desconectarCalendario, estadoCalendario, publicarCita, quitarCita } from "../lib/calendario";
import { useStore } from "../store";
import { useI18n } from "../i18n";

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function clave(fecha) {
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

function celdas(anio, mes) {
  const primero = new Date(anio, mes, 1);
  const inicio = new Date(primero);
  inicio.setDate(1 - ((primero.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, index) => {
    const fecha = new Date(inicio);
    fecha.setDate(inicio.getDate() + index);
    return fecha;
  });
}

export default function Calendarios() {
  const { user, leadsFor } = useStore();
  const { t } = useI18n();
  const leads = leadsFor(user);
  const hoy = new Date();
  const [cursor, setCursor] = useState(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
  const [elegida, setElegida] = useState(hoy);
  const [citas, setCitas] = useState([]);
  const [titulo, setTitulo] = useState("");
  const [hora, setHora] = useState("09:00");
  const [leadId, setLeadId] = useState("");
  const [nota, setNota] = useState("");
  const [error, setError] = useState("");
  const [google, setGoogle] = useState({ listo: false, clientId: "", conectado: false, correo: "" });
  const [ocupado, setOcupado] = useState(false);

  const cargar = async () => {
    const { data, error: readError } = await supabase.from("citas").select("*").order("inicio", { ascending: true });
    if (readError) {
      setError("No se pudo cargar el calendario.");
      return;
    }
    setCitas(data || []);
  };

  useEffect(() => {
    cargar();
    estadoCalendario()
      .then((dato) => setGoogle({ listo: true, clientId: dato.clientId || "", conectado: Boolean(dato.conectado), correo: dato.correo || "" }))
      .catch(() => setGoogle({ listo: false, clientId: "", conectado: false, correo: "" }));
  }, []);

  const dias = useMemo(() => celdas(cursor.getFullYear(), cursor.getMonth()), [cursor]);
  const delDia = citas.filter((cita) => clave(new Date(cita.inicio)) === clave(elegida));

  const guardar = async (event) => {
    event.preventDefault();
    if (!user || titulo.trim().length < 2) {
      setError("Escribe de qué es la cita.");
      return;
    }
    const [hh, mm] = hora.split(":");
    const inicio = new Date(elegida.getFullYear(), elegida.getMonth(), elegida.getDate(), Number(hh), Number(mm));
    const { data: creada, error: insertError } = await supabase.from("citas").insert({
      user_id: user.id,
      lead_id: leadId || null,
      titulo: titulo.trim(),
      inicio: inicio.toISOString(),
      nota: nota.trim(),
    }).select("id").single();
    if (insertError || !creada) {
      setError("No se pudo guardar la cita.");
      return;
    }
    setTitulo("");
    setNota("");
    setLeadId("");
    setError("");
    if (google.conectado) {
      try {
        await publicarCita(creada.id);
      } catch (fallo) {
        setError(fallo.message || "La cita quedó aquí, pero Google no la recibió.");
      }
    }
    cargar();
  };

  const conectar = async () => {
    if (!google.clientId || ocupado) return;
    setOcupado(true);
    setError("");
    try {
      const dato = await conectarCalendario(google.clientId);
      setGoogle((prev) => ({ ...prev, conectado: true, correo: dato.correo || "" }));
    } catch (fallo) {
      setError(fallo.message || "No se pudo conectar Google.");
    }
    setOcupado(false);
  };

  const desconectar = async () => {
    setOcupado(true);
    setError("");
    try {
      await desconectarCalendario();
      setGoogle((prev) => ({ ...prev, conectado: false, correo: "" }));
    } catch (fallo) {
      setError(fallo.message || "No se pudo desconectar Google.");
    }
    setOcupado(false);
  };

  const borrar = async (cita) => {
    if (!window.confirm("¿Eliminar esta cita?")) return;
    if (cita.google_event_id) {
      try {
        await quitarCita(cita.id);
      } catch {
        /* La cita se borra aquí aunque Google no responda. */
      }
    }
    await supabase.from("citas").delete().eq("id", cita.id);
    setCitas((prev) => prev.filter((item) => item.id !== cita.id));
  };

  const mover = (delta) => {
    const siguiente = new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1);
    setCursor(siguiente);
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t("calendarios")}</h1>
          <p className="muted">Las citas se guardan en esta cuenta. Si conectas tu Gmail, también salen en tu Google Calendar.</p>
        </div>
        <div className="row-actions">
          <button type="button" className="btn ghost slim" onClick={() => mover(-1)}>Anterior</button>
          <button type="button" className="btn ghost slim" onClick={() => mover(1)}>Siguiente</button>
        </div>
      </header>

      <p className="month-name">
        {cursor.toLocaleDateString("es-CR", { month: "long", year: "numeric" })}
      </p>
      <div className="month">
        {DIAS.map((dia) => (
          <span key={dia} className="month-name">{dia}</span>
        ))}
        {dias.map((fecha) => {
          const total = citas.filter((cita) => clave(new Date(cita.inicio)) === clave(fecha)).length;
          const clase = [
            clave(fecha) === clave(elegida) ? "on" : "",
            fecha.getMonth() !== cursor.getMonth() ? "out" : "",
          ].filter(Boolean).join(" ");
          return (
            <button
              key={clave(fecha)}
              type="button"
              className={clase}
              onClick={() => {
                setElegida(fecha);
                if (fecha.getMonth() !== cursor.getMonth()) {
                  setCursor(new Date(fecha.getFullYear(), fecha.getMonth(), 1));
                }
              }}
            >
              {fecha.getDate()}
              {total > 0 && <small>{total}</small>}
            </button>
          );
        })}
      </div>

      <section className="panel stack">
        <h2>Google Calendar</h2>
        <p>Cada persona conecta el Gmail de su cuenta. La cita que guarda aquí también sale en ese calendario y Google le avisa.</p>
        {google.conectado ? (
          <p className="muted">Conectado{google.correo ? ` como ${google.correo}` : ""}. Las citas nuevas duran 30 minutos en Google.</p>
        ) : (
          <p className="muted">Autoriza el Gmail con el que quieres recibir las citas. No es un calendario único para todos.</p>
        )}
        {google.conectado ? (
          <button type="button" className="btn line" onClick={desconectar} disabled={ocupado}>Desconectar</button>
        ) : (
          <button type="button" className="btn line" onClick={conectar} disabled={!google.listo || ocupado}>
            {ocupado ? "Conectando…" : "Conectar con Google"}
          </button>
        )}
      </section>

      <form className="panel stack" onSubmit={guardar}>
        <h2>{elegida.toLocaleDateString("es-CR", { weekday: "long", day: "numeric", month: "long" })}</h2>
        <label className="field">
          Cita
          <input value={titulo} onChange={(event) => setTitulo(event.target.value)} placeholder="Llamada, reunión, seguimiento" />
        </label>
        <label className="field">
          Hora
          <input type="time" value={hora} onChange={(event) => setHora(event.target.value)} />
        </label>
        <label className="field">
          Contacto
          <select value={leadId} onChange={(event) => setLeadId(event.target.value)}>
            <option value="">Sin contacto</option>
            {leads.map((lead) => (
              <option key={lead.id} value={lead.id}>{lead.nombre}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Nota
          <textarea rows={2} value={nota} onChange={(event) => setNota(event.target.value)} />
        </label>
        <button className="btn primary" type="submit">Guardar cita</button>
        {error && <p className="form-error">{error}</p>}
      </form>

      <section className="sheet">
        <div className="sheet-head cols-4">
          <span>Cita</span>
          <span>Hora</span>
          <span>Contacto</span>
          <span></span>
        </div>
        {delDia.length === 0 ? (
          <p className="sheet-empty">No hay citas este día.</p>
        ) : (
          delDia.map((cita) => (
            <div className="sheet-row cols-4" key={cita.id}>
              <span>
                <strong>{cita.titulo}</strong>
                {cita.nota && <small>{cita.nota}</small>}
              </span>
              <span>{new Date(cita.inicio).toLocaleTimeString("es-CR", { hour: "2-digit", minute: "2-digit" })}</span>
              <span>{leads.find((lead) => lead.id === cita.lead_id)?.nombre || "—"}</span>
              <button type="button" className="btn slim danger" onClick={() => borrar(cita)}>Eliminar</button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
