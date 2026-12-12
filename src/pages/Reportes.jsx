import { useMemo, useState } from "react";
import { useStore } from "../store";
import { useI18n } from "../i18n";
import { moneda } from "../lib/moneda";
import { Referidos } from "./Pantallas";
import Linea, { serieDe } from "../lib/Linea";

const STATES = [
  { id: "nuevo", label: "Nuevos" },
  { id: "contactado", label: "Contactados" },
  { id: "cerrado", label: "Cerrados" },
];

export default function Reportes() {
  const { user, leadsFor, campaignsFor } = useStore();
  const { t } = useI18n();
  const [campanaId, setCampanaId] = useState("");
  const leads = leadsFor(user).filter((lead) => !campanaId || lead.campaignId === campanaId);
  const campaigns = campaignsFor(user).filter((item) => !campanaId || item.id === campanaId);
  const todas = campaignsFor(user);
  const max = Math.max(1, ...STATES.map((state) => leads.filter((lead) => lead.estado === state.id).length));

  const rows = useMemo(() => {
    return campaigns
      .map((campaign) => {
        const own = leads.filter((lead) => lead.campaignId === campaign.id);
        const ventas = own.filter((lead) => lead.estado === "cerrado");
        const cerrados = ventas.length;
        const vendido = ventas.reduce((total, lead) => total + (lead.monto || 0), 0);
        return {
          vendido,
          id: campaign.id,
          nombre: campaign.nombre,
          tipo: campaign.tipo,
          estado: campaign.estado,
          visitas: campaign.visitas,
          contactos: own.length,
          cerrados,
          conversion: own.length ? Math.round((cerrados / own.length) * 100) : 0,
          captura: campaign.visitas ? Math.round((own.length / campaign.visitas) * 100) : 0,
        };
      })
      .sort((a, b) => b.vendido - a.vendido || b.contactos - a.contactos || b.visitas - a.visitas);
  }, [campaigns, leads]);

  const best = rows[0];
  const totalVendido = rows.reduce((total, row) => total + row.vendido, 0);
  const cerrados = leads.filter((lead) => lead.estado === "cerrado").length;
  const abiertos = leads.length - cerrados;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t("informes")}</h1>
          <p className="muted">{user.rol === "admin" ? t("todasCuentas") : t("tuActividad")}</p>
        </div>
        <label className="field">
          Campaña
          <select value={campanaId} onChange={(event) => setCampanaId(event.target.value)}>
            <option value="">Todas</option>
            {todas.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
          </select>
        </label>
      </header>

      <section className="dash-top">
        <article className="panel metric">
          <h2>Contactos</h2>
          <strong>{leads.length}</strong>
          <small>{abiertos} abiertos</small>
        </article>
        <article className="panel metric">
          <h2>Cerrados</h2>
          <strong>{cerrados}</strong>
          <small>{leads.length ? Math.round((cerrados / leads.length) * 100) : 0}% de cierre</small>
        </article>
        <article className="panel metric">
          <h2>Vendido</h2>
          <strong>{moneda(totalVendido)}</strong>
          <small>{best && best.contactos > 0 ? best.nombre : "Sin campañas con contactos"}</small>
        </article>
      </section>

      <Linea puntos={serieDe(leads, 30)} titulo="Contactos por día" />

      <section className="panel stack tight">
        <h2>Por estado</h2>
        {STATES.map((state) => {
          const count = leads.filter((lead) => lead.estado === state.id).length;
          return (
            <div className="bar-row" key={state.id}>
              <span>{state.label}</span>
              <div className="bar">
                <span style={{ width: `${(count / max) * 100}%` }} />
              </div>
              <strong>{count}</strong>
            </div>
          );
        })}
      </section>

      {rows.length === 0 ? (
        <section className="panel">
          <h2>Sin campañas</h2>
          <p className="muted">Todavía no hay páginas para comparar.</p>
        </section>
      ) : (
        <section className="sheet">
          <div className="sheet-head cols-report">
            <span>Campaña</span>
            <span>Visitas</span>
            <span>Contactos</span>
            <span>Dejan datos</span>
            <span>Cerrados</span>
            <span>Cierre</span>
            <span>Vendido</span>
          </div>
          {rows.map((row) => (
            <div className="sheet-row cols-report" key={row.id}>
              <span>
                <strong>{row.nombre}</strong>
                <small>{row.tipo === "video" ? "Video" : "Audiencia"} · {row.estado}</small>
              </span>
              <span>{row.visitas}</span>
              <span>{row.contactos}</span>
              <span>{row.captura}%</span>
              <span>{row.cerrados}</span>
              <span>{row.conversion}%</span>
              <span>{row.vendido > 0 ? moneda(row.vendido) : "—"}</span>
            </div>
          ))}
        </section>
      )}
      <Referidos />
    </div>
  );
}
