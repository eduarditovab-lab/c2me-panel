import { useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import { useI18n } from "../i18n";

export default function Conversaciones() {
  const { user, leadsFor } = useStore();
  const { t } = useI18n();
  const leads = leadsFor(user);
  const [elegido, setElegido] = useState(null);
  const lead = leads.find((item) => item.id === elegido) || null;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t("conversaciones")}</h1>
          <p className="muted">
            WhatsApp no está conectado. Los mensajes van a aparecer aquí cuando la cuenta de Meta esté lista.
          </p>
        </div>
      </header>

      <div className="split">
        <section className="sheet">
          {leads.length === 0 ? (
            <p className="sheet-empty">Nadie ha escrito todavía.</p>
          ) : (
            leads.map((item) => (
              <button
                key={item.id}
                type="button"
                className={item.id === lead?.id ? "sheet-row on" : "sheet-row"}
                onClick={() => setElegido(item.id)}
              >
                <span>
                  <strong>{item.nombre}</strong>
                  <small>{item.telefono || item.correo || "Sin teléfono"}</small>
                </span>
              </button>
            ))
          )}
        </section>

        <section className="panel stack">
          {lead ? (
            <>
              <div>
                <h2>{lead.nombre}</h2>
                <p className="muted">{[lead.telefono, lead.correo].filter(Boolean).join(" · ") || "Sin datos de contacto"}</p>
              </div>
              <p>No hay mensajes con {lead.nombre}.</p>
              <Link to={`/app/leads/${lead.id}`}>Ver contacto</Link>
            </>
          ) : (
            <p className="muted">Elige un contacto de la lista.</p>
          )}
        </section>
      </div>
    </div>
  );
}
