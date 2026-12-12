import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useStore } from "../store";
import { Back } from "../shell";
import { moneda } from "../lib/moneda";
import { numeroWhatsapp, paisDeTelefono } from "../lib/paises";

const STATES = [
  { id: "nuevo", label: "Nuevo" },
  { id: "contactado", label: "Contactado" },
  { id: "cerrado", label: "Cerrado" },
];

export default function LeadDetail() {
  const { id } = useParams();
  const { db, user, updateLead } = useStore();
  const lead = db.leads.find((item) => String(item.id) === id);
  const [monto, setMonto] = useState("");
  const [guardado, setGuardado] = useState(false);

  useEffect(() => {
    setMonto(lead?.monto ? String(lead.monto) : "");
    setGuardado(false);
  }, [lead?.id]);

  const equipo = user.rol === "admin" || user.rol === "soporte";
  if (!lead || (!equipo && lead.userId !== user.id)) {
    return (
      <div className="page">
        <Back to="/app/leads" label="Contactos" />
        <div className="empty">
          <h2>No encontramos ese lead</h2>
        </div>
      </div>
    );
  }

  const campaign = db.campaigns.find((item) => item.id === lead.campaignId);
  const dueno = db.users.find((item) => item.id === lead.userId);
  const pais = paisDeTelefono(lead.telefono, dueno?.zonaHoraria || user.zonaHoraria);
  const phone = numeroWhatsapp(lead.telefono, pais.codigo);
  const editable = user.rol === "admin" || lead.userId === user.id;

  const guardarMonto = async () => {
    const { ok } = await updateLead(lead.id, { monto });
    setGuardado(ok);
  };

  return (
    <div className="page">
      <Back to="/app/leads" label="Contactos" />
      <header className="page-head">
        <div>
          <p className="eyebrow">{campaign?.nombre || "Contacto"}</p>
          <h1>{lead.nombre}</h1>
        </div>
      </header>
      <section className="panel stack">
        <div className="detail-facts">
          <p>
            <span className="muted">Correo</span>
            <br />
            <a href={`mailto:${lead.correo}`}>{lead.correo}</a>
          </p>
          <p>
            <span className="muted">Teléfono</span>
            <br />
            {lead.telefono}
            {pais.codigo && <span className="muted"> · {pais.nombre}{pais.supuesto ? " (por la zona de la cuenta)" : ""}</span>}
          </p>
          <p>
            <span className="muted">Origen</span>
            <br />
            {lead.campaignId || lead.respuestas?.origen === "landing" ? "De landing" : "Contacto"}
            {campaign?.nombre ? ` · ${campaign.nombre}` : ""}
          </p>
          <p>
            <span className="muted">Llegó el</span>
            <br />
            {new Date(lead.fecha).toLocaleString("es-CR")}
          </p>
        </div>
        <div className="chips">
          {STATES.map((state) => (
            <button
              key={state.id}
              type="button"
              className={lead.estado === state.id ? `chip on stage-${state.id}` : "chip"}
              disabled={!editable}
              onClick={() => updateLead(lead.id, { estado: state.id })}
            >
              {state.label}
            </button>
          ))}
        </div>
        {!editable && <p className="muted">Soporte puede ver este contacto. La etapa la cambia su dueño o el administrador.</p>}
        <a className="btn whatsapp fit" href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer">
          Escribir por WhatsApp
        </a>
      </section>

      {lead.estado === "cerrado" && editable && (
        <section className="panel stack">
          <div className="panel-head">
            <h2>La venta</h2>
            {lead.monto > 0 && <strong>{moneda(lead.monto)}</strong>}
          </div>
          <p className="muted">
            Escribe cuánto dejó este contacto. Con eso Informes calcula cuánto dinero trajo cada campaña.
          </p>
          <label className="field">
            Monto de la venta
            <input
              type="number"
              min="0"
              step="1"
              inputMode="decimal"
              placeholder="0"
              value={monto}
              onChange={(event) => {
                setMonto(event.target.value);
                setGuardado(false);
              }}
            />
          </label>
          <button type="button" className="btn primary" onClick={guardarMonto}>
            {guardado ? "Guardado" : "Guardar monto"}
          </button>
        </section>
      )}
    </div>
  );
}
