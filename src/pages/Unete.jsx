import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Mark } from "../icons";
import { PLANES_INFO, combinarPlanes } from "../lib/planes";
import { supabase } from "../lib/supabase";
import TelefonoPais from "../lib/TelefonoPais";

const BASE = PLANES_INFO.filter((plan) => !plan.soloAdmin);

const LOGOS = {
  demo: "/marca/plan-demo.png",
  basic: "/marca/plan-basic.png",
  pro: "/marca/plan-pro.png",
  premium: "/marca/plan-premium.png",
};

const TEXTOS = {
  demo: "Prueba la plataforma 30 días. Al registrarte se crea tu usuario y entras a c2-me.app. Si no pasas a un plan de pago, al cumplirse el tiempo solo puedes mirar.",
  basic: "Para publicar un par de páginas y ajustarlas.",
  pro: "Para varias campañas activas, con cambios de texto, color y fotos.",
  premium: "Para armar y personalizar muchas campañas a la vez.",
};

function idDe(plan) {
  return plan.label.toLowerCase();
}

function sinTokens(texto) {
  return String(texto || "")
    .replace(/\d[\d\s.]*tokens\.?\s*/gi, "")
    .replace(/hasta\s+\d+\s+campañas[^.]*(?:\.|$)/i, "")
    .replace(/\d+\s+campañas?[^.]*(?:\.|$)/i, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+\./g, ".")
    .replace(/^\.\s*/, "")
    .trim();
}

function cupoDe(plan) {
  const creadas = Number(plan.creadas) || 0;
  const publicadas = Number(plan.landings) || 0;
  if (!creadas) return "";
  if (creadas === 1 && publicadas <= 1) return "1 campaña y se puede publicar.";
  if (!publicadas || publicadas >= creadas) return `Hasta ${creadas} campañas y se pueden publicar todas.`;
  return `Hasta ${creadas} campañas, ${publicadas} publicadas a la vez.`;
}

function bajarAlFormulario() {
  window.requestAnimationFrame(() => {
    document.getElementById("unete-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

export default function Unete() {
  const [params] = useSearchParams();
  const ref = params.get("ref") || "";
  const pedido = (params.get("plan") || "").toLowerCase();
  const [precios, setPrecios] = useState(BASE);
  const [elegido, setElegido] = useState(pedido || "demo");
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [lista, setLista] = useState(false);
  const [demo, setDemo] = useState({ nombre: "", usuario: "", correo: "", clave: "" });
  const [pago, setPago] = useState({ nombre: "", correo: "", telefono: "" });

  useEffect(() => {
    supabase.rpc("precios_unete").then(({ data }) => {
      if (!data) return;
      try {
        const guardados = JSON.parse(data);
        if (!Array.isArray(guardados)) return;
        setPrecios(combinarPlanes(guardados).filter((plan) => !plan.soloAdmin));
      } catch {
        /* se quedan los precios de respaldo */
      }
    });
  }, []);

  useEffect(() => {
    if (!pedido) return;
    setElegido(pedido);
    bajarAlFormulario();
  }, [pedido]);

  const actual = useMemo(
    () => precios.find((plan) => idDe(plan) === elegido) || precios[0],
    [precios, elegido]
  );
  const esDemo = idDe(actual) === "demo";

  const elegir = (id) => {
    setElegido(id);
    setLista(false);
    setError("");
    setAviso("");
    bajarAlFormulario();
  };

  const crearDemo = async (event) => {
    event.preventDefault();
    if (enviando) return;
    setError("");
    setAviso("");
    setEnviando(true);
    const { data, error: fallo } = await supabase.rpc("unirse_demo", {
      p_usuario: demo.usuario.trim(),
      p_nombre: demo.nombre.trim(),
      p_correo: demo.correo.trim(),
      p_clave: demo.clave,
      p_ref: ref,
    });
    setEnviando(false);
    if (fallo) {
      setError((fallo.message || "No se pudo crear la prueba.").replace(/^.*ERROR:\s*/, "").split("\n")[0]);
      return;
    }
    setLista(true);
    setAviso(`Listo${data ? `. Tu ID es ${data}` : ""}. Entra con el usuario ${demo.usuario.trim()}. La prueba dura 30 días.`);
  };

  const pedir = async (event) => {
    event.preventDefault();
    if (enviando) return;
    setError("");
    setAviso("");
    setEnviando(true);
    const { error: fallo } = await supabase.rpc("pedir_plan", {
      p_nombre: pago.nombre.trim(),
      p_correo: pago.correo.trim(),
      p_telefono: pago.telefono.trim(),
      p_plan: idDe(actual),
      p_ref: ref,
    });
    setEnviando(false);
    if (fallo) {
      setError((fallo.message || "No se pudo enviar.").replace(/^.*ERROR:\s*/, "").split("\n")[0]);
      return;
    }
    setLista(true);
    setAviso(`Recibimos tu pedido de ${actual.label}. El administrador lo ve en soporte y te crea la cuenta cuando confirme el pago.`);
  };

  return (
    <div className="unete">
      <header className="unete-top">
        <Link to="/" className="portada-logo">
          <Mark size={48} />
          <span>C-2Me</span>
        </Link>
        <h1>Elige tu membresía</h1>
        <p>Cada plan tiene su video. Debajo está el botón para probar o comprar.</p>
        {ref && <p className="unete-ref">Te recomendaron con el código {ref}.</p>}
      </header>

      <div className="unete-grid">
        {precios.map((plan) => {
          const id = idDe(plan);
          return (
            <article key={plan.name} id={`plan-${id}`} className={elegido === id ? `unete-card on ${id}` : `unete-card ${id}`}>
              <div className="unete-video" aria-label={`Membresía ${plan.label}`}>
                <img src={LOGOS[id]} alt="" />
                <small>El video de esta membresía se publica aquí.</small>
              </div>
              <h2>{plan.label}</h2>
              <strong>{plan.price}</strong>
              <p>{TEXTOS[id] || plan.description}</p>
              <p className="muted">{[cupoDe(plan), sinTokens(plan.detail)].filter(Boolean).join(" ")}</p>
              <button type="button" className={id === "demo" ? "btn primary" : "btn line"} onClick={() => elegir(id)}>
                {id === "demo" ? "PRUEBE C-2Me ahora" : "Comprar"}
              </button>
            </article>
          );
        })}
      </div>

      <section id="unete-form" className="unete-form login-card">
        <h2>{esDemo ? "Prueba C-2Me 30 días" : `Comprar ${actual.label}`}</h2>
        {lista ? (
          <>
            <p>{aviso}</p>
            <Link to="/" className="btn primary">Entrar al panel</Link>
          </>
        ) : esDemo ? (
          <form className="stack" onSubmit={crearDemo}>
            <p className="muted">Se crea tu usuario al instante. Dura 30 días.</p>
            <label className="field"><span>Nombre</span><input value={demo.nombre} onChange={(event) => setDemo({ ...demo, nombre: event.target.value })} required /></label>
            <label className="field"><span>Usuario</span><input value={demo.usuario} autoCapitalize="none" spellCheck="false" onChange={(event) => setDemo({ ...demo, usuario: event.target.value })} required /></label>
            <label className="field"><span>Correo</span><input type="email" value={demo.correo} onChange={(event) => setDemo({ ...demo, correo: event.target.value })} required /></label>
            <label className="field"><span>Clave</span><input type="password" minLength={6} value={demo.clave} onChange={(event) => setDemo({ ...demo, clave: event.target.value })} required /></label>
            {error && <p className="form-error">{error}</p>}
            <button className="btn primary" type="submit" disabled={enviando}>{enviando ? "Creando…" : "PRUEBE C-2Me ahora"}</button>
          </form>
        ) : (
          <form className="stack" onSubmit={pedir}>
            <p className="muted">Deja tus datos. El administrador confirma el pago y te crea la cuenta.</p>
            <label className="field"><span>Nombre</span><input value={pago.nombre} onChange={(event) => setPago({ ...pago, nombre: event.target.value })} required /></label>
            <label className="field"><span>Correo</span><input type="email" value={pago.correo} onChange={(event) => setPago({ ...pago, correo: event.target.value })} required /></label>
            <label className="field">
              <span>WhatsApp</span>
              <TelefonoPais value={pago.telefono} onChange={(telefono) => setPago({ ...pago, telefono })} />
            </label>
            {error && <p className="form-error">{error}</p>}
            <button className="btn primary" type="submit" disabled={enviando}>{enviando ? "Enviando…" : `Comprar ${actual.label}`}</button>
          </form>
        )}
      </section>
    </div>
  );
}
