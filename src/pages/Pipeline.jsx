import { useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import { useI18n } from "../i18n";
import { moneda } from "../lib/moneda";

const STAGES = [
  { id: "nuevo", label: "Nuevos", hint: "Todavía nadie les ha escrito" },
  { id: "contactado", label: "Contactados", hint: "Ya hubo un primer mensaje" },
  { id: "cerrado", label: "Cerrados", hint: "Terminaron en venta" },
];

export default function Pipeline() {
  const { user, db, leadsFor, updateLead } = useStore();
  const { t } = useI18n();
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState("");
  const [campanaId, setCampanaId] = useState("");
  const leads = leadsFor(user).filter((lead) => !campanaId || lead.campaignId === campanaId);
  const campanas = user.rol === "admin" || user.rol === "soporte"
    ? db.campaigns
    : db.campaigns.filter((item) => item.userId === user.id);

  const move = (lead, stage) => {
    if (!lead || lead.estado === stage) return;
    updateLead(lead.id, { estado: stage });
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t("clientes")}</h1>
          <p className="muted">{leads.length} en el embudo. Arrastra una tarjeta para cambiarla de etapa.</p>
        </div>
        <label className="field">
          Campaña
          <select value={campanaId} onChange={(event) => setCampanaId(event.target.value)}>
            <option value="">Todas</option>
            {campanas.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
          </select>
        </label>
      </header>

      {leads.length === 0 ? (
        <div className="empty">
          <h2>Todavía no hay clientes potenciales</h2>
          <p className="muted">Cuando alguien deje sus datos en una campaña, aparece aquí.</p>
        </div>
      ) : (
        <div className="board">
          {STAGES.map((stage) => {
            const column = leads.filter((lead) => lead.estado === stage.id);
            return (
              <section
                key={stage.id}
                className={`column stage-${stage.id}${over === stage.id ? " over" : ""}`}
                onDragOver={(event) => {
                  event.preventDefault();
                  setOver(stage.id);
                }}
                onDragLeave={() => setOver((prev) => (prev === stage.id ? "" : prev))}
                onDrop={(event) => {
                  event.preventDefault();
                  setOver("");
                  move(dragging, stage.id);
                  setDragging(null);
                }}
              >
                <header className="column-head">
                  <div>
                    <strong>{stage.label}</strong>
                    <small>{stage.hint}</small>
                  </div>
                  <span className="column-count">{column.length}</span>
                </header>
                {stage.id === "cerrado" && column.some((lead) => lead.monto > 0) && (
                  <p className="column-total">
                    {moneda(column.reduce((total, lead) => total + (lead.monto || 0), 0))}
                  </p>
                )}

                <div className="column-body">
                  {column.map((lead) => (
                      <article
                        key={lead.id}
                        className="lead-card"
                        draggable
                        onDragStart={() => setDragging(lead)}
                        onDragEnd={() => {
                          setDragging(null);
                          setOver("");
                        }}
                      >
                        <Link to={`/app/leads/${lead.id}`}>
                          <strong>{lead.nombre}</strong>
                          <small>{new Date(lead.fecha).toLocaleDateString("es-CR")}</small>
                          {lead.monto > 0 && <em className="lead-monto">{moneda(lead.monto)}</em>}
                        </Link>
                      </article>
                  ))}
                  {column.length === 0 && <p className="muted small">Nadie en esta etapa.</p>}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
