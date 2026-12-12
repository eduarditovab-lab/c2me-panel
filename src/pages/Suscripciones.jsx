import { useEffect, useState } from "react";
import { useStore } from "../store";
import { useI18n } from "../i18n";
import { supabase } from "../lib/supabase";
import { formatoTokens, planesVisibles } from "../lib/planes";
import CicloPlan from "../lib/CicloPlan";

function total(base, iva) {
  const valor = Number(base);
  const porcentaje = Number(iva);
  if (!Number.isFinite(valor) || !Number.isFinite(porcentaje)) return "0.00";
  return (Math.round(valor * (1 + porcentaje / 100) * 100) / 100).toFixed(2);
}

function textoError(error, respaldo) {
  return (error?.message || respaldo).replace(/^.*ERROR:\s*/, "").split("\n")[0];
}

function fechaLarga(iso) {
  const texto = String(iso || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return "";
  const [anio, mes, dia] = texto.split("-").map(Number);
  return new Date(anio, mes - 1, dia).toLocaleDateString("es-CR", { day: "numeric", month: "long", year: "numeric" });
}

export default function Suscripciones() {
  const { user, planes, refreshPlanes, reload } = useStore();
  const { t } = useI18n();
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");
  const [abriendo, setAbriendo] = useState("");
  const [acepto, setAcepto] = useState(false);

  useEffect(() => {
    refreshPlanes?.().catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pago = params.get("pago");
    if (!pago) return;
    const sesion = params.get("session_id") || "";
    const token = params.get("token") || "";
    window.history.replaceState({}, "", "/app/suscripciones");
    if (pago === "cancelado") {
      setAviso("El pago se canceló. El mes no cambió.");
      return;
    }
    if (pago !== "ok" || (!sesion && !token)) {
      setError("No se pudo confirmar el pago.");
      return;
    }
    let vivo = true;
    setAviso("Confirmando el pago…");
    supabase.rpc("cerrar_pago", { p_medio: sesion ? "stripe" : "paypal", p_ref: sesion || token }).then(async ({ data, error: fallo }) => {
      if (!vivo) return;
      if (fallo || !data?.al_dia) {
        setAviso("");
        setError(textoError(fallo, "No se pudo confirmar el pago."));
        return;
      }
      await reload?.().catch(() => {});
      if (!vivo) return;
      const cuando = fechaLarga(data.hasta);
      const fecha = cuando ? ` hasta el ${cuando}` : "";
      setAviso(data.tipo === "subir"
        ? `El plan quedó activo${fecha}.${data.codigo ? ` Tu ID es ${data.codigo}.` : ""}`
        : `La mensualidad quedó pagada${fecha}.`);
    });
    return () => {
      vivo = false;
    };
  }, []);

  const actuales = planesVisibles(user, planes);
  const actual = actuales.find((plan) => plan.name === user.membresia);
  const demo = /demo/i.test(user?.membresia || "");
  const cliente = user?.rol === "cliente";
  const mio = String(actual?.label || "").toLowerCase();

  const pagar = async (plan, tipo, medio) => {
    setError("");
    setAviso("");
    if (!acepto) {
      setError("Marca que aceptas los términos y la privacidad para pagar.");
      return;
    }
    const marca = `${tipo}-${plan.label}-${medio}`;
    setAbriendo(marca);
    const { data, error: fallo } = await supabase.rpc("iniciar_cobro_panel", {
      p_plan: String(plan.label || "").toLowerCase(),
      p_medio: medio,
      p_regreso: `${window.location.origin}/app/suscripciones`,
      p_tipo: tipo,
    });
    setAbriendo("");
    if (fallo || !data) {
      setError(textoError(fallo, "No se pudo abrir el pago."));
      return;
    }
    window.location.assign(data);
  };

  const botones = (plan) => {
    if (!cliente) return <span className={plan.name === user.membresia ? "btn primary" : "btn line"}>{plan.name === user.membresia ? "Plan actual" : "Lo asigna el administrador"}</span>;
    const id = String(plan.label || "").toLowerCase();
    const iva = plan.iva ?? 13;
    if (demo && id !== "demo") {
      return (
        <div className="plan-pago">
          <p className="plan-pago-precio">USD {total(plan.compra, iva)} <small>pago único · IVA incluido</small></p>
          <div className="plan-pago-botones">
            <button type="button" className="btn primary" disabled={Boolean(abriendo)} onClick={() => pagar(plan, "subir", "stripe")}>
              {abriendo === `subir-${plan.label}-stripe` ? "Abriendo…" : "Pagar con Stripe"}
            </button>
            <button type="button" className="btn line" disabled={Boolean(abriendo)} onClick={() => pagar(plan, "subir", "paypal")}>
              {abriendo === `subir-${plan.label}-paypal` ? "Abriendo…" : "Pagar con PayPal"}
            </button>
          </div>
          <p className="plan-nota">Al confirmarse, este plan queda activo un mes.</p>
        </div>
      );
    }
    if (!demo && id === mio) {
      return (
        <div className="plan-pago">
          <p className="plan-pago-precio">USD {total(plan.mes, iva)} <small>mensualidad · IVA incluido</small></p>
          <div className="plan-pago-botones">
            <button type="button" className="btn primary" disabled={Boolean(abriendo)} onClick={() => pagar(plan, "mes", "stripe")}>
              {abriendo === `mes-${plan.label}-stripe` ? "Abriendo…" : "Pagar con Stripe"}
            </button>
            <button type="button" className="btn line" disabled={Boolean(abriendo)} onClick={() => pagar(plan, "mes", "paypal")}>
              {abriendo === `mes-${plan.label}-paypal` ? "Abriendo…" : "Pagar con PayPal"}
            </button>
          </div>
          <p className="plan-nota">Al confirmarse el pago, se suma un mes.</p>
        </div>
      );
    }
    return <span className={plan.name === user.membresia ? "btn primary" : "btn line"}>{plan.name === user.membresia ? "Plan actual" : "Lo asigna el administrador"}</span>;
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t("suscripciones")}</h1>
          <p className="muted">
            {cliente
              ? (demo
                ? "Estás en Demo. Elige Basic, Pro o Premium y paga aquí. Al confirmarse, ese plan queda activo un mes."
                : "La mensualidad de tu plan se paga aquí. Al confirmarse el pago, se suma un mes.")
              : "El precio es mensual e incluye crear y personalizar las landings del plan."}
          </p>
        </div>
      </header>

      {aviso ? <p className="muted">{aviso}</p> : null}
      {error ? <p className="form-error">{error}</p> : null}

      <CicloPlan user={user} />

      {cliente && (
        <label className="plan-acepto">
          <input type="checkbox" checked={acepto} onChange={(event) => setAcepto(event.target.checked)} />
          <span>
            Acepto los <a href="https://c2-me.com/legal.html#terminos" target="_blank" rel="noreferrer">términos</a> y la{" "}
            <a href="https://c2-me.com/legal.html#privacidad" target="_blank" rel="noreferrer">privacidad</a>.
          </span>
        </label>
      )}

      <section className="plan-card">
        <div>
          <p className="eyebrow">{t("membresia")}</p>
          <h2>{String(user.membresia || "").replace("Contact2me ", "")}</h2>
          {actual && (
            <p className="muted">
              {actual.price}
              {actual.tokens != null ? ` · ${formatoTokens(actual.tokens)} tokens de referencia` : ""}
            </p>
          )}
        </div>
      </section>

      <div className="plan-grid">
        {actuales.map((plan) => (
          <article key={plan.name} className={plan.name === user.membresia ? "plan-offer on" : "plan-offer"}>
            <div>
              <h2>{plan.label}</h2>
              <p className="plan-lead">{plan.description}</p>
            </div>
            <p className="plan-price">
              <strong>{plan.amount}</strong>
              {plan.period ? <span>{plan.period}</span> : null}
            </p>
            {botones(plan)}
            <ul className="plan-features">
              {plan.features.map((item) => (
                <li key={item.text} className={item.ok ? "si" : "no"}>
                  <span className="plan-mark" aria-hidden="true">{item.ok ? "✓" : "–"}</span>
                  {item.text}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}
