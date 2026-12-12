import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import { useI18n } from "../i18n";
import { Icon } from "../icons";
import {
  campanasPropias,
  campanasPublicadas,
  cuentaVencida,
  formatoTokens,
  tokensDeCampana,
  tokensGastados,
  topeCampanas,
  topePublicadas,
  topeTokens,
} from "../lib/planes";
import Landing from "./Landing";

function editado(fecha) {
  if (!fecha) return "Sin fecha";
  const texto = new Date(fecha).toLocaleDateString("es-CR", { day: "numeric", month: "short", year: "numeric" });
  return `Editado ${texto.replace(".", "")}`;
}

export default function Campaigns() {
  const { user, planes, campaignsFor, db, saveCampaign, removeCampaign } = useStore();
  const { t } = useI18n();
  const campaigns = campaignsFor(user);
  const tope = topeCampanas(user, planes);
  const usadas = campanasPropias(user, db.campaigns);
  const topePub = topePublicadas(user, planes);
  const activasPropias = campanasPublicadas(user, db.campaigns);
  const gastadoTokens = tokensGastados(db.campaigns, user.id);
  const cupoTokens = topeTokens(user, planes);
  const vencida = cuentaVencida(user);
  const lleno = vencida || (tope !== null && usadas >= tope);
  const escala = Math.max(1, tope || 1);
  const azul = Math.min(usadas, topePub ?? usadas);
  const rojo = Math.max(0, usadas - azul);
  const [vista, setVista] = useState("todas");
  const [busca, setBusca] = useState("");
  const [cuentaId, setCuentaId] = useState("");
  const [menuId, setMenuId] = useState("");
  const [aviso, setAviso] = useState("");
  const menuRef = useRef(null);
  const veCuentas = user.rol === "admin" || user.rol === "soporte";
  const cuentas = veCuentas
    ? [...campaigns.reduce((mapa, item) => {
        const owner = db.users.find((person) => person.id === item.userId);
        const actual = mapa.get(item.userId) || {
          id: item.userId,
          nombre: owner?.nombre || "Sin nombre",
          total: 0,
        };
        actual.total += 1;
        if (owner?.nombre) actual.nombre = owner.nombre;
        mapa.set(item.userId, actual);
        return mapa;
      }, new Map()).values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
    : [];
  const cuentaElegida = cuentas.find((cuenta) => cuenta.id === cuentaId) || null;
  const deLaCuenta = cuentaElegida ? campaigns.filter((item) => item.userId === cuentaElegida.id) : campaigns;
  const publicadas = deLaCuenta.filter((item) => item.estado !== "pausada");
  const pausadas = deLaCuenta.filter((item) => item.estado === "pausada");
  const porVista = vista === "publicadas" ? publicadas : vista === "pausadas" ? pausadas : deLaCuenta;
  const consulta = busca.trim().toLowerCase();
  const lista = consulta
    ? porVista.filter((item) => {
        const owner = db.users.find((person) => person.id === item.userId);
        return `${item.nombre} ${owner?.nombre || ""} ${owner?.username || ""} ${owner?.codigo || ""}`.toLowerCase().includes(consulta);
      })
    : porVista;

  useEffect(() => {
    if (cuentaId && !campaigns.some((item) => item.userId === cuentaId)) setCuentaId("");
  }, [cuentaId, campaigns]);

  useEffect(() => {
    if (!menuId) return undefined;
    const cerrar = (event) => {
      if (!menuRef.current?.contains(event.target)) setMenuId("");
    };
    document.addEventListener("pointerdown", cerrar);
    return () => document.removeEventListener("pointerdown", cerrar);
  }, [menuId]);

  const cambiarEstado = async (item) => {
    setMenuId("");
    setAviso("");
    if (vencida) {
      setAviso("Tu plan está pendiente de pago. Paga tu membresía para publicar o pausar campañas.");
      return;
    }
    const result = await saveCampaign({
      ...item,
      estado: item.estado === "pausada" ? "activa" : "pausada",
    });
    if (!result.ok) {
      const tope = /solo puede publicar (\d+)/i.exec(result.error || "");
      setAviso(tope
        ? `Usted solo puede publicar ${tope[1]} campañas en simultáneo. Pausa otra para publicar esta.`
        : "No se pudo cambiar el estado de la campaña.");
    }
  };

  const eliminar = async (item) => {
    if (vencida) {
      setMenuId("");
      setAviso("Tu plan está pendiente de pago. Paga tu membresía para cambiar tus campañas.");
      return;
    }
    if (!window.confirm(`¿Eliminar «${item.nombre}»?`)) return;
    setMenuId("");
    setAviso("");
    const result = await removeCampaign(item.id);
    if (!result.ok) setAviso("No se pudo eliminar la campaña.");
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t("sitios")}</h1>
          <p className="muted">
            Páginas para recibir contactos. Ábrela para cambiarla con la IA. El icono de configuración edita, pausa o elimina.{tope === null ? (cuentaElegida ? ` ${deLaCuenta.length} de ${cuentaElegida.nombre}.` : ` ${campaigns.length} en todas las cuentas.`) : ""}
          </p>
          <p className="token-count" title="Cupo del plan y tokens gastados">
            {cupoTokens != null ? `${formatoTokens(cupoTokens)} / ${formatoTokens(gastadoTokens)} tokens` : `${formatoTokens(gastadoTokens)} tokens`}
          </p>
        </div>
        {lleno ? (
          <span
            className="btn primary slim disabled"
            aria-disabled="true"
            title={vencida ? "Tu plan está pendiente de pago." : `Tu plan permite crear ${tope} ${tope === 1 ? "campaña" : "campañas"}.`}
          >
            <Icon name="plus" size={16} />
            Nuevo
          </span>
        ) : (
          <Link to="/app/chat?nueva=1" className="btn primary slim">
            <Icon name="plus" size={16} />
            Nueva campaña
          </Link>
        )}
      </header>

      {tope !== null && (
        <section className="cap-meter">
          <div className="cap-meter-text">
            <strong>Usted tiene {usadas} de {tope} {tope === 1 ? "campaña creada" : "campañas creadas"}</strong>
            {topePub !== null && (
              <span className="muted">
                Usted solo puede publicar {topePub} {topePub === 1 ? "campaña" : "campañas"} en simultáneo · {activasPropias} publicadas ahora
              </span>
            )}
            {vencida ? (
              <span className="muted">Tu plan está pendiente de pago.</span>
            ) : lleno ? (
              <span className="muted">
                Llegaste al tope de tu plan. <Link to="/app/suscripciones">Ver planes</Link>
              </span>
            ) : null}
          </div>
          <div className="bar cap-bar" role="img" aria-label={`${usadas} de ${tope} campañas`}>
            <span className="cap-azul" style={{ width: `${Math.min(100, (azul / escala) * 100)}%` }} />
            {rojo > 0 && <span className="cap-rojo" style={{ width: `${Math.min(100, (rojo / escala) * 100)}%` }} />}
            {topePub !== null && topePub < tope && (
              <i className="cap-marca" style={{ left: `${(topePub / escala) * 100}%` }} title={`${topePub} publicadas a la vez`} />
            )}
          </div>
        </section>
      )}

      <div className="proyecto-tools">
        <label className="proyecto-search">
          <Icon name="search" size={16} />
          <input
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            placeholder="Buscar campañas"
            aria-label="Buscar campañas"
          />
        </label>
        <div className="type-switch">
          <button type="button" className={vista === "todas" ? "on" : ""} onClick={() => setVista("todas")}>
            Todas ({deLaCuenta.length})
          </button>
          <button type="button" className={vista === "publicadas" ? "on" : ""} onClick={() => setVista("publicadas")}>
            Publicadas ({publicadas.length})
          </button>
          <button type="button" className={vista === "pausadas" ? "on" : ""} onClick={() => setVista("pausadas")}>
            Pausadas ({pausadas.length})
          </button>
        </div>
      </div>

      {veCuentas && cuentas.length > 0 && (
        <div className="proyecto-cuentas">
          <p>Ver las de</p>
          <div className="type-switch">
            <button type="button" className={cuentaId === "" ? "on" : ""} onClick={() => setCuentaId("")}>
              Todas las cuentas ({campaigns.length})
            </button>
            {cuentas.map((cuenta) => (
              <button
                key={cuenta.id}
                type="button"
                className={cuentaId === cuenta.id ? "on" : ""}
                onClick={() => setCuentaId(cuenta.id)}
              >
                {cuenta.nombre} ({cuenta.total})
              </button>
            ))}
          </div>
        </div>
      )}

      {aviso && <p className="form-error">{aviso}</p>}

      {lista.length === 0 ? (
        <section className="panel blank">
          <h2>{campaigns.length === 0 ? "Todavía no hay campañas" : "Nada en esta vista"}</h2>
          <p className="muted">
            {campaigns.length === 0
              ? "Pulsa Nueva campaña, ponle nombre y después sigue en el chat."
              : consulta
                ? "Ninguna campaña coincide con la búsqueda."
                : vista === "pausadas"
                  ? "No hay campañas pausadas."
                  : "No hay campañas publicadas."}
          </p>
          {campaigns.length === 0 && !lleno ? (
            <Link to="/app/chat?nueva=1" className="btn primary slim">Nueva campaña</Link>
          ) : campaigns.length === 0 ? (
            <Link to="/app/suscripciones" className="btn line slim">Ver planes</Link>
          ) : (
            <button type="button" className="btn line slim" onClick={() => { setVista("todas"); setBusca(""); }}>Ver todas</button>
          )}
        </section>
      ) : (
        <section className="proyecto-grid">
          {lista.map((item) => {
            const owner = db.users.find((person) => person.id === item.userId);
            const persona = owner?.nombre || user.nombre || "";
            return (
              <article key={item.id} className={menuId === item.id ? "proyecto-card menu-abierto" : "proyecto-card"}>
                <div className="proyecto-shot" style={item.landing?.fondo ? { background: item.landing.fondo } : undefined}>
                  {item.landing?.titulo ? (
                    <div className="proyecto-shot-scale" aria-hidden="true">
                      <Landing
                        landing={item.landing}
                        person={{
                          nombre: persona,
                          instagram: owner?.instagram || "",
                          facebook: owner?.facebook || "",
                          tiktok: owner?.tiktok || "",
                        }}
                        whatsapp={item.whatsapp || owner?.whatsapp || ""}
                      />
                    </div>
                  ) : (
                    <div className="proyecto-shot-empty">
                      <strong>{item.nombre}</strong>
                      <span>La página se arma en el chat</span>
                    </div>
                  )}
                  <em className={item.estado === "activa" ? "activa" : "pendiente"}>
                    {item.estado === "pausada" ? "Pausada" : "Publicada"}
                  </em>
                  {item.slug ? (
                    <a
                      className="proyecto-shot-hit"
                      href={`/c/${item.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Abrir ${item.nombre}`}
                    />
                  ) : null}
                </div>
                <div className="proyecto-meta">
                  <Link to={`/app/chat?campana=${item.id}`}>
                    <strong>{item.nombre}</strong>
                    {user.rol === "admin" && owner ? <small>{owner.nombre}</small> : null}
                    <span>
                      {editado(item.createdAt)}
                      {tokensDeCampana(item) ? ` · ${formatoTokens(tokensDeCampana(item))} tokens` : ""}
                    </span>
                  </Link>
                  <div className="proyecto-menu" ref={menuId === item.id ? menuRef : null}>
                    <button
                      type="button"
                      className="proyecto-gear"
                      aria-label={`Configurar ${item.nombre}`}
                      aria-expanded={menuId === item.id}
                      onClick={() => setMenuId((actual) => (actual === item.id ? "" : item.id))}
                    >
                      <Icon name="settings" size={16} />
                    </button>
                    {menuId === item.id && (
                      <div className="proyecto-drop">
                        <Link to={`/app/chat?campana=${item.id}`} onClick={() => setMenuId("")}>Editar</Link>
                        <button type="button" onClick={() => cambiarEstado(item)}>
                          {item.estado === "pausada" ? "Publicar" : "Pausar"}
                        </button>
                        <button type="button" className="peligro" onClick={() => eliminar(item)}>Eliminar</button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
