import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import { useI18n } from "../i18n";
import { Icon } from "../icons";
import { contarPaises, paisDeTelefono } from "../lib/paises";

const FILTERS = [
  { id: "todos", label: "Todos" },
  { id: "nuevo", label: "Nuevos" },
  { id: "contactado", label: "Contactados" },
  { id: "cerrado", label: "Cerrados" },
];

export default function Leads() {
  const { user, leadsFor, db } = useStore();
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("todos");
  const [campanaId, setCampanaId] = useState("");
  const [paisId, setPaisId] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [abiertos, setAbiertos] = useState(false);
  const leads = leadsFor(user);
  const campanas = db.campaigns.filter((item) => user.rol === "admin" || user.rol === "soporte" || item.userId === user.id);
  const zonaDe = (lead) => db.users.find((item) => item.id === lead.userId)?.zonaHoraria || user.zonaHoraria;
  const paisDe = (lead) => paisDeTelefono(lead.telefono, zonaDe(lead)).nombre;

  const visible = useMemo(() => {
    return leads.filter((lead) => {
      const matchesFilter = filter === "todos" || lead.estado === filter;
      const campana = db.campaigns.find((item) => item.id === lead.campaignId)?.nombre || "";
      const pais = paisDe(lead);
      const dia = String(lead.fecha || "").slice(0, 10);
      const haystack = `${lead.nombre} ${lead.correo} ${lead.telefono} ${campana}`.toLowerCase();
      return matchesFilter
        && haystack.includes(query.trim().toLowerCase())
        && (!campanaId || lead.campaignId === campanaId)
        && (!paisId || pais === paisId)
        && (!desde || dia >= desde)
        && (!hasta || dia <= hasta);
    });
  }, [leads, filter, query, campanaId, paisId, desde, hasta, db.campaigns, db.users]);

  const descargar = () => {
    const celda = (valor) => `"${String(valor || "").replace(/"/g, '""')}"`;
    const lineas = [["nombre", "correo", "telefono", "pais", "estado", "origen", "campana", "fecha"].join(",")];
    visible.forEach((lead) => {
      const campana = db.campaigns.find((item) => item.id === lead.campaignId)?.nombre || "";
      const origen = lead.campaignId || lead.respuestas?.origen === "landing" ? "De landing" : "";
      lineas.push([lead.nombre, lead.correo, lead.telefono, paisDe(lead), lead.estado, origen, campana, lead.fecha].map(celda).join(","));
    });
    const blob = new Blob([lineas.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = "contactos.csv";
    enlace.click();
    URL.revokeObjectURL(url);
  };

  const paises = useMemo(() => contarPaises(leads, zonaDe), [leads, db.users]);
  const topPais = Math.max(1, ...paises.map((item) => item.total));
  const limpiar = () => {
    setFilter("todos");
    setQuery("");
    setCampanaId("");
    setPaisId("");
    setDesde("");
    setHasta("");
  };
  const activos = [
    campanaId && { id: "campana", texto: campanas.find((item) => item.id === campanaId)?.nombre || "Campaña", quitar: () => setCampanaId("") },
    paisId && { id: "pais", texto: paisId, quitar: () => setPaisId("") },
    desde && { id: "desde", texto: `Desde ${desde}`, quitar: () => setDesde("") },
    hasta && { id: "hasta", texto: `Hasta ${hasta}`, quitar: () => setHasta("") },
  ].filter(Boolean);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t("contactos")}</h1>
          <p className="muted">{leads.length} en total. {visible.length} en esta vista.</p>
        </div>
        <button type="button" className="btn line slim" onClick={descargar}>
          Descargar CSV
        </button>
      </header>

      <div className="toolbar">
        <div className="tabs">
          {FILTERS.map((item) => (
            <button key={item.id} type="button" className={filter === item.id ? "on" : ""} onClick={() => setFilter(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <label className="search">
          <Icon name="search" size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por nombre, correo, teléfono o campaña"
          />
        </label>
        <button
          type="button"
          className={abiertos ? "btn line slim filters-toggle on" : "btn line slim filters-toggle"}
          aria-expanded={abiertos}
          onClick={() => setAbiertos((valor) => !valor)}
        >
          Filtros{activos.length > 0 ? ` (${activos.length})` : ""}
        </button>
      </div>

      <div className={abiertos ? "filters open" : "filters"}>
        <label className="field">
          Campaña
          <select value={campanaId} onChange={(event) => setCampanaId(event.target.value)}>
            <option value="">Todas</option>
            {campanas.map((item) => (
              <option key={item.id} value={item.id}>{item.nombre}</option>
            ))}
          </select>
        </label>
        <label className="field">
          País
          <select value={paisId} onChange={(event) => setPaisId(event.target.value)}>
            <option value="">Todos</option>
            {paises.map((pais) => (
              <option key={pais.nombre} value={pais.nombre}>{pais.nombre}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Desde
          <input type="date" value={desde} onChange={(event) => setDesde(event.target.value)} />
        </label>
        <label className="field">
          Hasta
          <input type="date" value={hasta} onChange={(event) => setHasta(event.target.value)} />
        </label>
      </div>

      {activos.length > 0 && (
        <div className="filter-chips">
          {activos.map((item) => (
            <button key={item.id} type="button" className="chip on" onClick={item.quitar} aria-label={`Quitar ${item.texto}`}>
              {item.texto} <span aria-hidden="true">×</span>
            </button>
          ))}
          <button type="button" className="btn ghost slim" onClick={limpiar}>Limpiar</button>
        </div>
      )}

      {visible.length === 0 ? (
        <section className="panel blank">
          <h2>{leads.length === 0 ? "Todavía no hay contactos" : "Nada con este filtro"}</h2>
          <p className="muted">
            {leads.length === 0
              ? "Comparte el enlace de una campaña para que dejen sus datos."
              : "Prueba otro filtro o borra la búsqueda."}
          </p>
          {leads.length === 0 ? (
            <Link to="/app/campanas" className="btn primary slim">Ir a campañas</Link>
          ) : (
            <button type="button" className="btn line slim" onClick={limpiar}>
              Ver todos
            </button>
          )}
        </section>
      ) : (
        <section className="sheet cards">
          <div className="sheet-head cols-5">
            <span>Nombre</span>
            <span>Teléfono</span>
            <span>Correo</span>
            <span>Fecha</span>
            <span>Estado</span>
          </div>
          {visible.map((lead) => (
            <Link key={lead.id} to={`/app/leads/${lead.id}`} className="sheet-row cols-5">
              <span>
                <strong>{lead.nombre}</strong>
                <small>
                  {lead.campaignId || lead.respuestas?.origen === "landing" ? "De landing" : "Contacto"}
                  {db.campaigns.find((item) => item.id === lead.campaignId)?.nombre
                    ? ` · ${db.campaigns.find((item) => item.id === lead.campaignId).nombre}`
                    : ""}
                </small>
              </span>
              <span data-label="Teléfono">{lead.telefono || "—"}</span>
              <span data-label="Correo">{lead.correo || "—"}</span>
              <span data-label="Fecha">{new Date(lead.fecha).toLocaleDateString("es-CR")}</span>
              <span data-label="Estado" className={lead.estado}>{lead.estado}</span>
            </Link>
          ))}
        </section>
      )}

      {paises.length > 0 && (
        <section className="panel stack tight">
          <div className="panel-head">
            <h2>De dónde te escriben</h2>
            <span className="muted">{paises.length} {paises.length === 1 ? "país" : "países"}</span>
          </div>
          {paises.map((pais) => (
            <div className="bar-row" key={pais.nombre}>
              <span>{pais.nombre}</span>
              <div className="bar">
                <span style={{ width: `${(pais.total / topPais) * 100}%` }} />
              </div>
              <strong>{pais.total}</strong>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
