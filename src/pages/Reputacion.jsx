import { Link } from "react-router-dom";
import { useStore } from "../store";
import { useI18n } from "../i18n";

export default function Reputacion() {
  const { user, leadsFor } = useStore();
  const { t } = useI18n();
  const leads = leadsFor(user);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t("reputacion")}</h1>
          <p className="muted">Pedir la reseña en Google queda pendiente hasta conectar el perfil del negocio.</p>
        </div>
      </header>
      <section className="sheet lined">
        {leads.length === 0 ? (
          <p className="sheet-empty">No hay contactos para pedirles una reseña.</p>
        ) : (
          leads.map((lead) => (
            <Link key={lead.id} to={`/app/leads/${lead.id}`} className="sheet-row pair">
              <span>
                <strong>{lead.nombre}</strong>
                <small>{[lead.telefono, lead.correo].filter(Boolean).join(" · ")}</small>
              </span>
              <em className="pendiente">Falta conectar</em>
            </Link>
          ))
        )}
      </section>
    </div>
  );
}
