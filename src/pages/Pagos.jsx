import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useStore } from "../store";
import { useI18n } from "../i18n";

const TIPOS = { compra: "Compra", mes: "Mensualidad", subir: "Cambio de plan" };
const MEDIOS = { stripe: "Stripe", paypal: "PayPal" };

function fecha(valor) {
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("es-CR", { day: "2-digit", month: "short", year: "numeric" });
}

function hora(valor) {
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("es-CR", { hour: "2-digit", minute: "2-digit" });
}

export default function Pagos() {
  const { t } = useI18n();
  const { user, db } = useStore();
  const [params] = useSearchParams();
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const admin = user?.rol === "admin";
  const filtro = admin ? params.get("usuario") || "" : "";
  const filtroValido = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(filtro);
  const filtroMal = Boolean(filtro) && !filtroValido;
  const cliente = filtroValido ? db.users.find((item) => item.id === filtro) : null;

  useEffect(() => {
    let vivo = true;
    setCargando(true);
    setError("");
    if (filtroMal) {
      setFilas([]);
      setError("El cliente del enlace no es válido.");
      setCargando(false);
      return undefined;
    }
    const consulta = filtro ? supabase.rpc("mis_pagos", { p_usuario: filtro }) : supabase.rpc("mis_pagos");
    consulta.then(({ data, error: fallo }) => {
      if (!vivo) return;
      setFilas(fallo ? [] : Array.isArray(data) ? data : []);
      if (fallo) setError("No se pudieron cargar los pagos.");
      setCargando(false);
    });
    return () => {
      vivo = false;
    };
  }, [filtro]);

  const cols = admin ? "cols-pagos con-cliente" : "cols-pagos";

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t("pagos")}</h1>
          <p className="muted">
            {admin
              ? filtro
                ? "Historial de pagos de este cliente."
                : "Pagos confirmados de todas las cuentas, con el nombre y el plan."
              : "La fecha y el detalle de los pagos de tu plan."}
          </p>
        </div>
      </header>

      {admin && filtro && (
        <div className="panel-head">
          <div>
            <strong>{cliente?.nombre || "Cliente"}</strong>
            <p className="muted">
              {cliente ? `@${cliente.username} · ${String(cliente.membresia || "").replace("Contact2me ", "")}` : ""}
            </p>
          </div>
          <Link to="/app/pagos" className="btn line slim">Ver todos los pagos</Link>
        </div>
      )}

      {error ? <p className="form-error">{error}</p> : null}

      <section className="sheet cards">
        <div className={`sheet-head ${cols}`}>
          {admin && <span>Cliente</span>}
          <span>Fecha</span>
          <span>Plan</span>
          <span>Tipo</span>
          <span>Monto</span>
          <span>Estado</span>
        </div>
        {cargando ? (
          <p className="sheet-empty">Cargando pagos…</p>
        ) : filas.length === 0 ? (
          <p className="sheet-empty">
            {filtro
              ? "Este cliente todavía no tiene pagos registrados."
              : admin
                ? "Todavía no hay pagos registrados."
                : "Todavía no hay pagos. Cuando pagues tu mensualidad, aquí aparece la fecha y el monto."}
          </p>
        ) : (
          filas.map((fila) => (
            <div className={`sheet-row ${cols}`} key={fila.id}>
              {admin && (
                <span data-label="Cliente">
                  <strong>{fila.nombre || "Sin nombre"}</strong>
                  <small>{fila.usuario ? `@${fila.usuario}` : "Sin usuario"}</small>
                </span>
              )}
              <span data-label="Fecha">
                <strong>{fecha(fila.creado)}</strong>
                <small>{hora(fila.creado)} · {MEDIOS[fila.medio] || fila.medio}</small>
              </span>
              <span data-label="Plan">{fila.plan_nombre}</span>
              <span data-label="Tipo">{TIPOS[fila.tipo] || fila.tipo}</span>
              <span data-label="Monto">USD {fila.monto || "0.00"}</span>
              <span data-label="Estado" className="activa">Pagado</span>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
