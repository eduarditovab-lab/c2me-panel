import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useStore } from "../store";
import { Icon } from "../icons";
import { moneda } from "../lib/moneda";
import { formatoTokens, tokensGastados, topeTokens } from "../lib/planes";
import CicloPlan from "../lib/CicloPlan";
import { embedDe } from "../lib/video";
import Linea, { serieDe } from "../lib/Linea";
import { LandingsDeUsuario, TokensDe, planCorto } from "./Users";

const VIDEO_INICIO = "https://www.youtube.com/watch?v=rryQmSdWW6g";

const RANGES = [
  { id: "7", label: "Últimos 7 días", days: 7 },
  { id: "30", label: "Últimos 30 días", days: 30 },
  { id: "90", label: "Últimos 90 días", days: 90 },
  { id: "todo", label: "Todo el tiempo", days: null },
];

const STAGES = [
  { id: "nuevo", label: "Nuevos" },
  { id: "contactado", label: "Contactados" },
  { id: "cerrado", label: "Cerrados" },
];

function Donut({ value }) {
  const size = 112;
  const stroke = 12;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const filled = (Math.min(100, Math.max(0, value)) / 100) * circumference;

  return (
    <svg className="donut" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="var(--track)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${filled} ${circumference - filled}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="50%" className="donut-value">
        {value}%
      </text>
    </svg>
  );
}

function PanelContactos({ leads }) {
  const recientes = [...leads].sort((a, b) => new Date(b.fecha) - new Date(a.fecha)).slice(0, 8);
  return (
    <section className="panel tablero-contactos">
      <div className="panel-head">
        <h2>Contactos</h2>
        <Link to="/app/leads">Ver todos</Link>
      </div>
      {recientes.length === 0 ? (
        <p className="muted">Cuando alguien deje sus datos, aparece aquí.</p>
      ) : (
        <div className="stack tight">
          {recientes.map((lead) => (
            <Link key={lead.id} to={`/app/leads/${lead.id}`} className="tablero-contacto">
              <strong>{lead.nombre}</strong>
              <span>{new Date(lead.fecha).toLocaleDateString("es-CR")}</span>
              <em className={lead.estado}>{lead.estado}</em>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function AdminCuentas({ gente, campaigns }) {
  const [busca, setBusca] = useState("");
  const texto = busca.trim().toLowerCase();
  const lista = texto
    ? gente.filter((person) => `${person.nombre} ${person.username} ${person.correo} ${person.membresia}`.toLowerCase().includes(texto))
    : gente;

  return (
    <section className="stack">
      <label className="proyecto-search">
        <Icon name="search" size={16} />
        <input value={busca} onChange={(event) => setBusca(event.target.value)} placeholder="Buscar cuenta" aria-label="Buscar cuenta" />
      </label>
      {lista.length === 0 && <p className="muted">Ninguna cuenta coincide.</p>}
      {lista.map((person) => {
        const total = campaigns.filter((item) => item.userId === person.id && item.landing?.titulo).length;
        return (
          <article className="panel admin-cuenta" key={person.id}>
            <div>
              <strong>{person.nombre}</strong>
              <p className="muted">@{person.username}{person.correo ? ` · ${person.correo}` : ""}</p>
            <TokensDe person={person} campaigns={campaigns} />
            </div>
            <span className="pill">{planCorto(person.membresia)}</span>
            <span className="muted">{total} {total === 1 ? "landing" : "landings"}</span>
            <LandingsDeUsuario personId={person.id} campaigns={campaigns} />
          </article>
        );
      })}
    </section>
  );
}

export default function Home() {
  const { user, planes, campaignsFor, leadsFor, db } = useStore();
  const [range, setRange] = useState("30");
  const [campanaFiltro, setCampanaFiltro] = useState("");
  const [video, setVideo] = useState(VIDEO_INICIO);
  const [cuentas, setCuentas] = useState(0);
  const [videoGuardado, setVideoGuardado] = useState(false);
  const [referidos, setReferidos] = useState(0);

  useEffect(() => {
    supabase
      .from("ajustes")
      .select("valor")
      .eq("clave", "video_inicio")
      .maybeSingle()
      .then(({ data }) => setVideo(data?.valor?.trim() || VIDEO_INICIO));
    if (user.rol === "admin") {
      supabase
        .from("perfiles")
        .select("id", { count: "exact", head: true })
        .then(({ count }) => setCuentas(count || 0));
    } else {
      supabase
        .from("recomendaciones")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .then(({ count }) => setReferidos(count || 0));
    }
  }, [user.rol, user.id]);

  const guardarVideo = async (event) => {
    event.preventDefault();
    setVideoGuardado(false);
    const { error } = await supabase.from("ajustes").upsert({ clave: "video_inicio", valor: video.trim() });
    if (!error) setVideoGuardado(true);
  };

  const todasCampanas = campaignsFor(user);
  const campanaElegida = todasCampanas.find((item) => item.id === campanaFiltro) || null;
  const campaigns = campanaElegida ? [campanaElegida] : todasCampanas;
  const leadsCuenta = leadsFor(user);
  const allLeads = useMemo(
    () => (campanaElegida ? leadsCuenta.filter((lead) => lead.campaignId === campanaElegida.id) : leadsCuenta),
    [leadsCuenta, campanaElegida]
  );
  const activeRange = RANGES.find((item) => item.id === range) || RANGES[1];

  const leads = useMemo(() => {
    if (!activeRange.days) return allLeads;
    const limit = Date.now() - activeRange.days * 86400000;
    return allLeads.filter((lead) => new Date(lead.fecha).getTime() >= limit);
  }, [allLeads, activeRange]);

  const counts = useMemo(
    () =>
      STAGES.reduce((acc, stage) => {
        acc[stage.id] = leads.filter((lead) => lead.estado === stage.id).length;
        return acc;
      }, {}),
    [leads]
  );

  const planNombre = String(user.membresia || "").replace("Contact2me ", "");
  const visits = campaigns.reduce((sum, item) => sum + item.visitas, 0);
  const closed = counts.cerrado || 0;
  const vendido = leads.reduce((total, lead) => total + (lead.monto || 0), 0);
  const conversion = leads.length ? Math.round((closed / leads.length) * 100) : 0;

  const funnel = [
    { label: "Visitas a tus campañas", value: visits },
    { label: "Dejaron sus datos", value: leads.length },
    { label: "Ya contactados", value: (counts.contactado || 0) + closed },
    { label: "Cerrados", value: closed },
  ];
  const funnelTop = Math.max(1, ...funnel.map((step) => step.value));
  const stageTop = Math.max(1, ...STAGES.map((stage) => counts[stage.id] || 0));
  const propias = todasCampanas.filter((item) => item.userId === user.id);
  const gastadoTokens = tokensGastados(todasCampanas, user.id);
  const cupoTokens = topeTokens(user, planes);
  const nuevos = leadsCuenta.filter((lead) => lead.estado === "nuevo").length;
  const saludo = String(user.nombre || "").trim().split(" ")[0] || "hola";
  const videoListo = embedDe(video);
  const paso = user.rol === "admin" || user.rol === "soporte"
    ? null
    : propias.length === 0
      ? { titulo: "Crea tu primera campaña", texto: "Cuéntale a la IA qué ofreces. La página y el enlace se guardan en Campañas.", to: "/app/chat?nueva=1", boton: "Nueva campaña" }
      : leadsCuenta.length === 0
        ? { titulo: "Comparte tu enlace", texto: `Tu campaña está en /c/${propias[0].slug}. Cuando alguien deje sus datos, aparece aquí.`, to: `/c/${propias[0].slug}`, boton: "Ver mi campaña", afuera: true }
        : nuevos > 0
          ? { titulo: `Tienes ${nuevos} ${nuevos === 1 ? "contacto nuevo" : "contactos nuevos"}`, texto: "Escríbeles y márcalos como contactados.", to: "/app/leads", boton: "Ver contactos" }
          : null;

  if (user.rol === "admin") {
    const gente = [...db.users].sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es"));
    return (
      <div className="page tablero">
        <CicloPlan user={user} />
        <header className="tablero-hero">
          <div>
            <p className="tablero-kicker">Administrador</p>
            <h1>Cuentas</h1>
            <p className="muted">{gente.length} registradas</p>
          </div>
          <Link to="/app/planes" className="btn line slim">Planes y tokens</Link>
        </header>
        <section className="tablero-mosaico">
          <article className="tablero-pantalla" id="video-inicio">
            <div className="tablero-pantalla-top">
              <span>Video de inicio</span>
              <span>{cuentas} cuentas</span>
            </div>
            <div className="tablero-marco">
              {videoListo ? (
                <iframe className="home-video" src={videoListo} title="Video de inicio" allowFullScreen />
              ) : (
                <div className="tablero-sin-video">Todavía no hay video de inicio.</div>
              )}
            </div>
            <form className="stack" onSubmit={guardarVideo}>
              <label className="field">
                Editar video
                <input value={video} onChange={(event) => setVideo(event.target.value)} placeholder="https://www.youtube.com/watch?v=" />
              </label>
              {videoGuardado && <p className="muted">Guardado.</p>}
              <button className="btn line" type="submit">Guardar video</button>
            </form>
          </article>
          <PanelContactos leads={leadsCuenta} />
        </section>
        <AdminCuentas gente={gente} campaigns={db.campaigns} />
      </div>
    );
  }

  return (
    <div className="page tablero">
      <CicloPlan user={user} />
      <header className="tablero-hero">
        <div>
          <p className="tablero-kicker">Tablero</p>
          <h1>Hola, {saludo}</h1>
          <p className="token-count" title="Cupo del plan y tokens gastados">
            {cupoTokens != null ? `${formatoTokens(cupoTokens)} / ${formatoTokens(gastadoTokens)} tokens` : `${formatoTokens(gastadoTokens)} tokens`}
          </p>
          <div className="account-line">
            {planNombre && <span className="pill">{planNombre}</span>}
            <span className="pill">{referidos} {referidos === 1 ? "recomendación" : "recomendaciones"}</span>
          </div>
        </div>
        <div className="head-tools">
          {todasCampanas.length > 0 && (
            <label className="range" title="Filtro por campaña">
              <Icon name="megaphone" size={16} />
              <select value={campanaFiltro} onChange={(event) => setCampanaFiltro(event.target.value)} aria-label="Filtro por campaña">
                <option value="">Todas las campañas</option>
                {todasCampanas.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nombre}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="range">
            <Icon name="calendar" size={16} />
            <select value={range} onChange={(event) => setRange(event.target.value)}>
              {RANGES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <Link to="/app/chat?nueva=1" className="btn primary slim">
            <Icon name="plus" size={16} />
            Nueva campaña
          </Link>
        </div>
      </header>

      {paso && (
        <section className="panel next-step">
          <div>
            <p className="eyebrow">Lo siguiente</p>
            <h2>{paso.titulo}</h2>
            <p className="muted">{paso.texto}</p>
          </div>
          {paso.afuera ? (
            <a className="btn primary slim" href={paso.to} target="_blank" rel="noreferrer">{paso.boton}</a>
          ) : (
            <Link className="btn primary slim" to={paso.to}>{paso.boton}</Link>
          )}
        </section>
      )}

      <section className="tablero-mosaico">
        <article className="tablero-pantalla" id="video-inicio">
          <div className="tablero-pantalla-top">
            <span>Video de inicio</span>
            <span>{user.rol === "admin" ? `${cuentas} cuentas` : user.codigo || activeRange.label}</span>
          </div>
          <div className="tablero-marco">
            {videoListo ? (
              <iframe className="home-video" src={videoListo} title="Video de inicio" allowFullScreen />
            ) : (
              <div className="tablero-sin-video">Todavía no hay video de inicio.</div>
            )}
          </div>
          {user.rol === "admin" && (
            <form className="stack" onSubmit={guardarVideo}>
              <label className="field">
                Editar video
                <input value={video} onChange={(event) => setVideo(event.target.value)} placeholder="https://www.youtube.com/watch?v=" />
              </label>
              {videoGuardado && <p className="muted">Guardado.</p>}
              <button className="btn line" type="submit">Guardar video</button>
            </form>
          )}
        </article>

        <PanelContactos leads={leads} />
      </section>

      {user.rol === "admin" && (
        <div className="quick-grid">
          <button type="button" className="panel quick" onClick={() => document.getElementById("video-inicio")?.scrollIntoView({ behavior: "smooth" })}>
            <Icon name="sparkle" size={22} />
            <strong>Editar video de inicio</strong>
            <span>Pega el enlace de YouTube o Vimeo.</span>
          </button>
          <Link className="panel quick" to="/app/academia">
            <Icon name="academy" size={22} />
            <strong>Crear cursos</strong>
            <span>Publica lecciones según el plan.</span>
          </Link>
          <Link className="panel quick" to="/app/leads">
            <Icon name="users" size={22} />
            <strong>Leads</strong>
            <span>Revisa quién dejó sus datos.</span>
          </Link>
          <Link className="panel quick" to="/app/reportes">
            <Icon name="chart" size={22} />
            <strong>Informes</strong>
            <span>Compara visitas y cierres.</span>
          </Link>
        </div>
      )}

      <Linea puntos={serieDe(leads, activeRange.days || 30)} titulo="Contactos por día" />

      <section className="dash-top">
        <article className="panel">
          <div className="panel-head">
            <h2>Estado</h2>
            <Link to="/app/clientes-potenciales">Ver etapas</Link>
          </div>
          {leads.length === 0 ? (
            <p className="muted">No hay contactos en este periodo.</p>
          ) : (
            <div className="stack tight">
              {STAGES.map((stage) => {
                const count = counts[stage.id] || 0;
                return (
                  <div className={`bar-row stage-${stage.id}`} key={stage.id}>
                    <span>{stage.label}</span>
                    <div className="bar">
                      <span style={{ width: `${(count / stageTop) * 100}%` }} />
                    </div>
                    <em>{count}</em>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        <article className="panel metric">
          <h2>Conversión</h2>
          <Donut value={conversion} />
          <small>
            {closed} de {leads.length} llegaron al cierre
          </small>
        </article>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Embudo</h2>
          <span className="muted">{visits} visitas</span>
        </div>
        <div className="funnel">
          {funnel.map((step) => (
            <div className="funnel-step" key={step.label}>
              <span className="funnel-label">{step.label}</span>
              <div className="funnel-track">
                <span style={{ width: `${Math.max(4, (step.value / funnelTop) * 100)}%` }}>{step.value}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
