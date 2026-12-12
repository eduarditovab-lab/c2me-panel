import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { supabase } from "./lib/supabase";
import { demoDaysLeft, useStore } from "./store";
import { cicloDelPlan, cuentaVencida, fechaCorta } from "./lib/planes";
import { Icon, Mark } from "./icons";
import { useTema } from "./tema";
import { useI18n } from "./i18n";
import { AjustesCuenta, MenuCuenta } from "./pages/Cuenta";
import Asistente from "./pages/Asistente";

const TABS = [
  { to: "/app", key: "tablero", icon: "chart", end: true },
  { to: "/app/campanas", key: "sitios", icon: "megaphone" },
  { to: "/app/leads", key: "contactos", icon: "users" },
  { to: "/app/mas", key: "cuenta", icon: "more" },
];

const TABS_ADMIN = [
  { to: "/app", key: "tablero", icon: "chart", end: true },
  { to: "/app/usuarios", key: "cuentas", icon: "users" },
  { to: "/app/academia", key: "educacion", icon: "academy" },
  { to: "/app/mas", key: "cuenta", icon: "more" },
];

const ADMIN = [
  { to: "/app", key: "tablero", icon: "chart", end: true },
  { to: "/app/chat", key: "chat", icon: "sparkle" },
  { to: "/app/campanas", key: "sitios", icon: "megaphone" },
  { to: "/app/leads", key: "contactos", icon: "users" },
  { to: "/app/usuarios", key: "cuentas", icon: "users" },
  { to: "/app/planes", key: "planes", icon: "card" },
  { to: "/app/pagos", key: "pagos", icon: "card" },
  { to: "/app/academia", key: "educacion", icon: "academy" },
  { to: "/app/avisos", key: "avisos", icon: "bell" },
  { to: "/app/documentos", key: "documentos", icon: "card" },
  { to: "/app/calendarios", key: "calendarios", icon: "calendar" },
  { to: "/app/soporte", key: "bandejaSoporte", icon: "chat" },
  { to: "/app/recomendaciones", key: "recomendaciones", icon: "userplus" },
  { to: "/app/comentarios", key: "comentarios", icon: "chat" },
];

const MODULES = [
  { to: "/app", key: "tablero", icon: "chart", end: true },
  { to: "/app/chat", key: "chat", icon: "sparkle" },
  { to: "/app/campanas", key: "sitios", icon: "megaphone" },
  { to: "/app/leads", key: "contactos", icon: "users" },
  { to: "/app/suscripciones", key: "suscripciones", icon: "repeat" },
  { to: "/app/academia", key: "educacion", icon: "academy" },
  { to: "/app/seguimiento", key: "seguimiento", icon: "link" },
  { to: "/app/contacto", key: "contacto", icon: "chat" },
  { to: "/app/recomienda", key: "recomienda", icon: "userplus" },
  { to: "/app/avisos", key: "avisos", icon: "bell" },
  { to: "/app/pagos", key: "pagos", icon: "card" },
  { to: "/app/reportes", key: "informes", icon: "chart" },
  { to: "/app/datos", key: "datos", icon: "settings" },
];

const TOOLS = [
  { to: "/app/inicio", key: "launchpad", icon: "launchpad", end: true },
  { to: "/app/calendarios", key: "calendarios", icon: "calendar" },
  { to: "/app/clientes-potenciales", key: "clientes", icon: "userplus" },
  { to: "/app/automatizacion", key: "automatizacion", icon: "flow" },
  { to: "/app/multimedia", key: "multimedia", icon: "image" },
  { to: "/app/conversaciones", key: "conversaciones", icon: "chat" },
  { to: "/app/integraciones", key: "marketing", icon: "link" },
  { to: "/app/reputacion", key: "reputacion", icon: "star" },
];

export function menuGroups(user) {
  if (user?.rol === "admin") {
    return [
      { label: "plataforma", items: ADMIN },
      { label: "tuCuenta", items: [{ to: "/app/mas", key: "cuenta", icon: "more" }] },
    ];
  }
  const cuenta = [{ to: "/app/mas", key: "cuenta", icon: "more" }];
  return [
    { label: "plataforma", items: MODULES },
    { label: "herramientas", items: TOOLS },
    { label: "tuCuenta", items: cuenta },
  ];
}

function cuenta(user, days, t) {
  if (user.rol === "admin") return t("administrador");
  if (user.rol === "soporte") return t("soporte");
  const cicloCuenta = cicloDelPlan(user);
  if (cicloCuenta?.gracia) return `Aviso · ${cicloCuenta.diasGracia} ${cicloCuenta.diasGracia === 1 ? "día" : "días"}`;
  if (cuentaVencida(user)) return t("vencida");
  if (days !== null && days > 0) return `${t("demo")} · ${days} ${t("dias")}`;
  if (days === 0) return t("demoFin");
  return String(user.membresia || "").replace("Contact2me ", "");
}

export function Back({ to, label }) {
  const { t } = useI18n();
  return (
    <NavLink to={to} className="back">
      <Icon name="back" size={18} />
      {label || t("volver")}
    </NavLink>
  );
}

export default function Shell({ children }) {
  const { user, leadsFor } = useStore();
  const { resuelto } = useTema();
  const { t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const [avisos, setAvisos] = useState(0);
  const [soporte, setSoporte] = useState(0);
  const [menuCuenta, setMenuCuenta] = useState(null);
  const [ajustes, setAjustes] = useState("");
  const location = useLocation();
  const fresh = leadsFor(user).filter((lead) => lead.estado === "nuevo").length;
  const esAdmin = user.rol === "admin";
  useEffect(() => {
    let vivo = true;
    const contar = async () => {
      const [{ data }, leidos] = await Promise.all([
        supabase.from("notificaciones").select("id, destinatario_id").eq("activa", true),
        supabase.from("avisos_leidos").select("aviso_id").eq("user_id", user.id),
      ]);
      if (!vivo) return;
      const vistos = new Set((leidos.data || []).map((item) => item.aviso_id));
      const pendientes = (data || []).filter((item) => !vistos.has(item.id));
      setAvisos(pendientes.length);
    };
    contar();
    window.addEventListener("c2m-avisos", contar);
    return () => {
      vivo = false;
      window.removeEventListener("c2m-avisos", contar);
    };
  }, [user.id, location.pathname]);
  useEffect(() => {
    if (!esAdmin) return undefined;
    const contar = () =>
      supabase
        .from("mensajes_soporte")
        .select("id", { count: "exact", head: true })
        .eq("leido", false)
        .then(({ count }) => setSoporte(count || 0));
    contar();
    const reloj = window.setInterval(contar, 60000);
    window.addEventListener("c2m-soporte", contar);
    return () => {
      window.clearInterval(reloj);
      window.removeEventListener("c2m-soporte", contar);
    };
  }, [esAdmin, location.pathname]);
  const ciclo = cicloDelPlan(user);
  const vencida = Boolean(ciclo?.vencida);
  useEffect(() => {
    const abrir = (event) => setMenuCuenta(event.detail?.rect || { left: 16, top: window.innerHeight - 64, width: 240 });
    window.addEventListener("c2m-cuenta", abrir);
    return () => window.removeEventListener("c2m-cuenta", abrir);
  }, []);
  const days = demoDaysLeft(user);
  const groups = menuGroups(user);
  const tabs = user.rol === "admin" ? TABS_ADMIN : TABS;
  const closeMenu = () => setMenuOpen(false);
  const abrirCuenta = (event) => {
    closeMenu();
    setMenuCuenta(event.currentTarget.getBoundingClientRect());
  };

  return (
    <div className={location.pathname.startsWith("/app/chat") ? "shell shell-chat" : "shell"} data-tema={resuelto}>
      {menuOpen && <button type="button" className="scrim" aria-label={t("cerrarMenu")} onClick={closeMenu} />}
      <aside className={menuOpen ? "side open" : "side"}>
        <div className="side-brand">
          <Mark size={32} />
          <strong>c2-me.app</strong>
        </div>
        <nav className="side-nav">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="side-label">{t(group.label)}</p>
              {group.items.map((item) => (
                item.to === "/app/mas" ? (
                  <button key={item.to} type="button" className="side-link" onClick={abrirCuenta}>
                    <Icon name={item.icon} />
                    <span>{t(item.key)}</span>
                  </button>
                ) : (
                  <NavLink key={item.to} to={item.to} end={item.end} className="side-link" onClick={closeMenu}>
                    <Icon name={item.icon} />
                    <span>{t(item.key)}</span>
                    {item.to === "/app/leads" && fresh > 0 && <em className="count">{fresh}</em>}
                    {item.to === "/app/avisos" && avisos > 0 && <em className="count">{avisos}</em>}
                    {item.to === "/app/soporte" && soporte > 0 && <em className="count">{soporte}</em>}
                  </NavLink>
                )
              ))}
            </div>
          ))}
        </nav>
        <button type="button" className="side-user" onClick={abrirCuenta}>
          {user.fotoUrl ? <img className="who" src={user.fotoUrl} alt="" /> : <span className="who cuenta-inicial">{String(user.nombre || "?").trim().charAt(0).toUpperCase()}</span>}
          <span className="side-user-copy">
            <strong>{user.nombre}</strong>
            <small>{cuenta(user, days, t)}</small>
          </span>
          <Icon name="forward" size={16} />
        </button>
      </aside>

      <div className="stage">
        <header className="topbar">
          <div className="topbar-brand">
            <button type="button" className="menu-button" aria-label={t("abrirMenu")} onClick={() => setMenuOpen(true)}>
              <Icon name="menu" size={18} />
            </button>
            <Mark size={28} />
            <span>c2-me.app</span>
          </div>
          <NavLink to={esAdmin && soporte > 0 ? "/app/soporte" : "/app/avisos"} className="btn line slim bell" aria-label={t("avisos")}>
            <Icon name="bell" size={18} />
            {(avisos > 0 || soporte > 0) && <i className="dot" />}
          </NavLink>
        </header>
        {ciclo?.gracia && (
          <div className="aviso-vencida aviso-gracia" role="alert">
            <strong>{ciclo.diasGracia === 1 ? "Te queda 1 día" : `Te quedan ${ciclo.diasGracia} días`}</strong>
            <span>
              El plan venció el {fechaCorta(ciclo.fin)}. Tus páginas siguen publicadas. Paga en Suscripciones antes de que se acaben estos días y el mes queda activo al confirmarse.
            </span>
            <NavLink to="/app/suscripciones" className="btn primary slim">{ciclo.tipo === "demo" ? "Actualizar" : "Pagar"}</NavLink>
          </div>
        )}
        {vencida && (
          <div className="aviso-vencida" role="alert">
            <strong>{ciclo.tipo === "demo" ? "Tu prueba de 30 días terminó" : "Tu plan está pendiente de pago"}</strong>
            <span>
              Pasaron los 3 días de aviso desde el {fechaCorta(ciclo.fin)}. Puedes mirar, pero no crear ni publicar, y tus páginas ya no se ven. Paga en Suscripciones y el mes queda activo al confirmarse.
            </span>
            <NavLink to="/app/suscripciones" className="btn primary slim">
              {ciclo.tipo === "demo" ? "Actualizar" : "Pagar"}
            </NavLink>
          </div>
        )}
        <main className="content">{children}</main>
        <nav className="tabbar">
          {tabs.map((item) => (
            item.to === "/app/mas" ? (
              <button key={item.to} type="button" className="tab" onClick={abrirCuenta}>
                <span className="tab-icon">
                  <Icon name={item.icon} size={22} />
                </span>
                <span>{t(item.key)}</span>
              </button>
            ) : (
              <NavLink key={item.to} to={item.to} end={item.end} className="tab" onClick={closeMenu}>
                <span className="tab-icon">
                  <Icon name={item.icon} size={22} />
                  {item.to === "/app/leads" && fresh > 0 && <i className="dot" />}
                </span>
                <span>{t(item.key)}</span>
              </NavLink>
            )
          ))}
          <button type="button" className="tab" onClick={() => setMenuOpen(true)}>
            <span className="tab-icon">
              <Icon name="menu" size={22} />
            </span>
            <span>{t("menu")}</span>
          </button>
        </nav>
      </div>
      {menuCuenta && (
        <MenuCuenta
          ancla={menuCuenta}
          avisos={avisos}
          onClose={() => setMenuCuenta(null)}
          onAjustes={(seccion) => {
            setMenuCuenta(null);
            setAjustes(seccion);
          }}
        />
      )}
      {ajustes && <AjustesCuenta seccion={ajustes} onClose={() => setAjustes("")} />}
      <Asistente />
    </div>
  );
}
