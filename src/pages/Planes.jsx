import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useStore } from "../store";
import { Back } from "../shell";
import { PLANES_INFO, formatoTokens, planesEditables, saldoTokens } from "../lib/planes";
import { embedDe } from "../lib/video";
import { planCorto } from "./Users";

function usd(valor) {
  return `USD ${Number(valor || 0).toFixed(2)}`;
}

function totalConIva(base, iva) {
  const n = Number(base);
  const p = Number(iva);
  if (!Number.isFinite(n) || !Number.isFinite(p)) return 0;
  return Math.round(n * (1 + p / 100) * 100) / 100;
}

export default function Planes() {
  const { user, db, planes, savePlanes } = useStore();
  const [filas, setFilas] = useState(() => planesEditables(planes));
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");
  const [buscar, setBuscar] = useState("");

  useEffect(() => {
    setFilas(planesEditables(planes));
  }, [planes]);

  if (user.rol !== "admin") return <Navigate to="/app" replace />;

  const cambiar = (index, campo, valor) => {
    setAviso("");
    setError("");
    setFilas((prev) => prev.map((plan, idx) => (idx === index ? { ...plan, [campo]: valor } : plan)));
  };

  const cambiarDetalle = (planIndex, featIndex, campo, valor) => {
    setAviso("");
    setError("");
    setFilas((prev) =>
      prev.map((plan, idx) => {
        if (idx !== planIndex) return plan;
        const features = plan.features.map((item, fIdx) =>
          fIdx === featIndex ? { ...item, [campo]: valor } : item
        );
        return { ...plan, features };
      })
    );
  };

  const agregarDetalle = (planIndex) => {
    setAviso("");
    setFilas((prev) =>
      prev.map((plan, idx) =>
        idx === planIndex
          ? { ...plan, features: [...plan.features, { ok: true, text: "" }] }
          : plan
      )
    );
  };

  const quitarDetalle = (planIndex, featIndex) => {
    setAviso("");
    setFilas((prev) =>
      prev.map((plan, idx) =>
        idx === planIndex
          ? { ...plan, features: plan.features.filter((_, fIdx) => fIdx !== featIndex) }
          : plan
      )
    );
  };

  const guardar = async (event) => {
    event.preventDefault();
    setGuardando(true);
    setError("");
    setAviso("");
    const result = await savePlanes(filas);
    setGuardando(false);
    if (!result.ok) {
      setError("No se pudieron guardar los planes.");
      return;
    }
    setAviso("Planes guardados. El video se ve en la tarjeta de la página de membresías.");
  };

  const restaurar = async () => {
    if (!window.confirm("¿Restaurar los precios, detalles y tokens iniciales de los 4 planes?")) return;
    const base = planesEditables(PLANES_INFO);
    setFilas(base);
    setGuardando(true);
    setError("");
    setAviso("");
    const result = await savePlanes(base);
    setGuardando(false);
    if (!result.ok) {
      setError("No se pudieron restaurar los planes.");
      return;
    }
    setAviso("Planes restaurados a los valores iniciales.");
  };

  const filtro = buscar.trim().toLowerCase();
  const cuentas = [...db.users]
    .filter((person) => {
      if (!filtro) return true;
      return `${person.nombre} ${person.username} ${person.membresia}`.toLowerCase().includes(filtro);
    })
    .sort((a, b) => {
      if (a.rol === "admin" && b.rol !== "admin") return 1;
      if (b.rol === "admin" && a.rol !== "admin") return -1;
      return String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" });
    });

  return (
    <div className="page">
      <Back to="/app/usuarios" label="Cuentas" />
      <header className="page-head">
        <div>
          <p className="eyebrow">Administrador</p>
          <h1>Planes y tokens</h1>
          <p className="muted">
            Edita el precio, los detalles, lo que incluye cada plan, los topes de campañas, la página y el video de cada membresía.
            Los tokens son de referencia y no bloquean.
          </p>
        </div>
        <div className="actions">
          <button type="button" className="btn line slim" onClick={restaurar} disabled={guardando}>
            Restaurar valores
          </button>
        </div>
      </header>

      <form className="panel stack" onSubmit={guardar}>
        <div className="panel-head">
          <h2>Tabla de los 4 planes</h2>
          <span className="muted">Los topes de campañas sí se aplican · Los tokens no bloquean</span>
        </div>

        <div className="planes-lista">
          {filas.map((plan, index) => {
            const video = embedDe(plan.video);
            return (
              <article className="planes-bloque" key={plan.name}>
                <div className="planes-nombre">
                  <strong>{plan.label}</strong>
                  <small className="muted">{plan.name}</small>
                </div>
                <div className="planes-campos">
                  {plan.label === "Demo" ? (
                    <label className="field">
                      <span>Monto</span>
                      <input
                        value={plan.amount}
                        onChange={(event) => cambiar(index, "amount", event.target.value)}
                        placeholder="Gratis"
                        required
                      />
                    </label>
                  ) : (
                    <>
                      <label className="field">
                        <span>Compra (USD)</span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={plan.compra ?? 0}
                          onChange={(event) => cambiar(index, "compra", event.target.value)}
                          required
                        />
                      </label>
                      <label className="field">
                        <span>Mensualidad (USD)</span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={plan.mes ?? 0}
                          onChange={(event) => cambiar(index, "mes", event.target.value)}
                        />
                      </label>
                      <label className="field">
                        <span>IVA (%)</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.01"
                          value={plan.iva ?? 13}
                          onChange={(event) => cambiar(index, "iva", event.target.value)}
                        />
                      </label>
                      <div className="planes-cobro">
                        <span>IVA de la compra: {usd(totalConIva(plan.compra, plan.iva) - Number(plan.compra || 0))}</span>
                        <strong>Total con IVA: {usd(totalConIva(plan.compra, plan.iva))}</strong>
                        <span>Mensual con IVA: {usd(totalConIva(plan.mes, plan.iva))}</span>
                        <small>Este total es el que cobran Stripe y PayPal. La mensualidad no entra en ese pago. El mínimo para abrir el cobro es USD 0.50.</small>
                      </div>
                    </>
                  )}
                  <label className="field">
                    <span>Periodo</span>
                    <input
                      value={plan.period}
                      onChange={(event) => cambiar(index, "period", event.target.value)}
                      placeholder="/mes"
                    />
                  </label>
                  <label className="field">
                    <span>Tokens (referencia)</span>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={plan.tokens ?? 0}
                      onChange={(event) => cambiar(index, "tokens", event.target.value)}
                    />
                    <small className="muted">{formatoTokens(plan.tokens)} tokens</small>
                  </label>
                  <label className="field">
                    <span>Creadas (total). Se ve en Únete.</span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={plan.creadas ?? 1}
                      onChange={(event) => cambiar(index, "creadas", event.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span>Publicadas a la vez. Se ve en Únete.</span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={plan.landings ?? 1}
                      onChange={(event) => cambiar(index, "landings", event.target.value)}
                    />
                  </label>
                  <label className="field planes-ancho">
                    <span>Descripción</span>
                    <textarea
                      rows={3}
                      value={plan.description}
                      onChange={(event) => cambiar(index, "description", event.target.value)}
                    />
                  </label>
                  <label className="field planes-ancho">
                    <span>Resumen</span>
                    <input
                      value={plan.detail}
                      onChange={(event) => cambiar(index, "detail", event.target.value)}
                    />
                  </label>
                  <label className="field planes-ancho">
                    <span>Página de la membresía</span>
                    <input
                      type="url"
                      value={plan.link || ""}
                      onChange={(event) => cambiar(index, "link", event.target.value)}
                      placeholder="https://www.c2-me.com"
                    />
                  </label>
                  <label className="field planes-ancho">
                    <span>Video de la membresía (Panda o Vimeo)</span>
                    <input
                      type="url"
                      value={plan.video || ""}
                      onChange={(event) => cambiar(index, "video", event.target.value)}
                      placeholder="https://vimeo.com/…"
                    />
                  </label>
                  {video ? (
                    <iframe className="clase-frame planes-video" src={video} title={`Vista del video de ${plan.label}`} allow="fullscreen" allowFullScreen />
                  ) : plan.video ? (
                    <p className="muted planes-ancho">Ese enlace no se puede reproducir.</p>
                  ) : null}
                </div>
                <div className="planes-detalles">
                  <span>Lo que trae el plan</span>
                  {plan.features.map((item, fIndex) => (
                    <div className="planes-detalle-fila" key={fIndex}>
                      <button
                        type="button"
                        className={item.ok ? "planes-check on" : "planes-check"}
                        title={item.ok ? "Incluido (clic para cambiar)" : "No incluido (clic para cambiar)"}
                        onClick={() => cambiarDetalle(index, fIndex, "ok", !item.ok)}
                      >
                        {item.ok ? "✓" : "–"}
                      </button>
                      <input
                        value={item.text}
                        onChange={(event) => cambiarDetalle(index, fIndex, "text", event.target.value)}
                        placeholder="Ej. Hasta 5 landings"
                      />
                      <button
                        type="button"
                        className="planes-quitar"
                        aria-label="Quitar detalle"
                        onClick={() => quitarDetalle(index, fIndex)}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="btn ghost slim"
                    onClick={() => agregarDetalle(index)}
                  >
                    + Agregar detalle
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {error && <p className="form-error">{error}</p>}
        {aviso && !error && <p className="muted">{aviso}</p>}

        <div className="actions">
          <button type="submit" className="btn primary" disabled={guardando}>
            {guardando ? "Guardando..." : "Guardar cambios"}
          </button>
        </div>
      </form>

      <section className="panel stack">
        <div className="panel-head">
          <div>
            <h2>Tokens por cliente</h2>
            <p className="muted">Consumo y cupo de referencia según el plan asignado a cada cuenta.</p>
          </div>
          {db.users.length > 4 && (
            <label className="search planes-buscar">
              <input
                value={buscar}
                onChange={(event) => setBuscar(event.target.value)}
                placeholder="Buscar cliente o plan"
              />
            </label>
          )}
        </div>

        <div className="tabla-scroll">
          <table className="planes-tabla clientes">
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Plan</th>
                <th>Tokens del plan</th>
                <th>Gastados</th>
                <th>Disponibles (ref.)</th>
                <th>Landings</th>
              </tr>
            </thead>
            <tbody>
              {cuentas.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted">Ninguna cuenta coincide.</td>
                </tr>
              ) : (
                cuentas.map((person) => {
                  const { gastado, cupo, queda } = saldoTokens(person, db.campaigns, filas);
                  const landings = db.campaigns.filter((item) => item.userId === person.id && item.landing?.titulo).length;
                  return (
                    <tr key={person.id}>
                      <td data-label="Cliente">
                        <strong>{person.nombre}</strong>
                        <small className="muted">@{person.username}</small>
                      </td>
                      <td data-label="Plan">
                        <span className="pill">{person.rol === "admin" ? "Admin" : planCorto(person.membresia)}</span>
                      </td>
                      <td data-label="Tokens del plan">
                        {cupo == null ? "Sin tope" : formatoTokens(cupo)}
                      </td>
                      <td data-label="Gastados">
                        {formatoTokens(gastado)}
                      </td>
                      <td data-label="Disponibles (ref.)">
                        {queda == null ? "Sin tope" : formatoTokens(queda)}
                      </td>
                      <td data-label="Landings">
                        {landings}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
