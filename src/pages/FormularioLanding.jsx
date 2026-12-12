import { useState } from "react";
import TelefonoPais from "../lib/TelefonoPais";

const PAISES = [
  ["🇨🇷", "Costa Rica"],
  ["🇲🇽", "México"],
  ["🇨🇴", "Colombia"],
  ["🇪🇸", "España"],
  ["🇺🇸", "Estados Unidos"],
  ["🇵🇦", "Panamá"],
  ["🇦🇷", "Argentina"],
  ["🇨🇱", "Chile"],
  ["🇵🇪", "Perú"],
  ["🇩🇴", "República Dominicana"],
];

function vacio() {
  return { nombre: "", correo: "", telefono: "", mensaje: "", pais: "", privacidad: false };
}

export default function FormularioLanding({
  landing,
  value,
  onChange,
  onSubmit,
  error,
  disabled,
  pausada,
  done,
  nombreListo,
  whatsapp,
}) {
  const extras = landing?.extras || {};
  const tipo = extras.formulario || "contacto";
  const datos = value || vacio();
  const [paso, setPaso] = useState(0);
  const [tocado, setTocado] = useState({});
  const poner = (campo, valor) => onChange?.({ ...datos, [campo]: valor });
  const marcar = (campo) => setTocado((prev) => ({ ...prev, [campo]: true }));
  const fallo = (campo, mensaje) => (extras.validacion && tocado[campo] ? mensaje : "");
  const correoMal = datos.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.correo) ? "Revisa el correo." : "";
  const cta = landing?.cta || (tipo === "descarga" ? "Quiero la guía" : tipo === "newsletter" ? "Suscribirme" : "Quiero que me contacten");

  if (done) {
    const numero = String(whatsapp || "").replace(/[^\d]/g, "");
    const texto = `Hola, acabo de dejar mis datos en la página. Me llamo ${nombreListo || ""}.`;
    return (
      <div className="thanks">
        <strong>Listo{nombreListo ? `, ${nombreListo}` : ""}.</strong>
        <p>{tipo === "descarga" ? "Te escribimos con la guía." : "Ya tenemos tus datos. Quedaron guardados en Contactos de esta campaña."}</p>
        {numero && (
          <a className="btn primary" href={`https://wa.me/${numero}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer">
            Escribir por WhatsApp
          </a>
        )}
      </div>
    );
  }

  const nombre = (
    <label className="field">
      <span>Nombre</span>
      <input disabled={disabled} value={datos.nombre} placeholder="Nombre" onBlur={() => marcar("nombre")} onChange={(event) => poner("nombre", event.target.value)} />
      {fallo("nombre", datos.nombre.trim() ? "" : "Falta el nombre.") && <small className="form-error">{fallo("nombre", datos.nombre.trim() ? "" : "Falta el nombre.")}</small>}
    </label>
  );
  const correo = (
    <label className="field">
      <span>Correo</span>
      <input disabled={disabled} type="email" value={datos.correo} placeholder="Correo" onBlur={() => marcar("correo")} onChange={(event) => poner("correo", event.target.value)} />
      {fallo("correo", correoMal || (datos.correo.trim() ? "" : "Falta el correo.")) && <small className="form-error">{fallo("correo", correoMal || "Falta el correo.")}</small>}
    </label>
  );
  const telefono = (
    <label className="field">
      <span>Teléfono</span>
      <TelefonoPais disabled={disabled} value={datos.telefono} onBlur={() => marcar("telefono")} onChange={(telefono) => poner("telefono", telefono)} />
      {fallo("telefono", datos.telefono.trim() ? "" : "Falta el teléfono.") && <small className="form-error">{fallo("telefono", datos.telefono.trim() ? "" : "Falta el teléfono.")}</small>}
    </label>
  );
  const mensaje = (tipo === "mensaje" || tipo === "pasos") && (
    <label className="field">
      <span>Mensaje</span>
      <textarea disabled={disabled} rows={3} value={datos.mensaje} placeholder="Mensaje" onChange={(event) => poner("mensaje", event.target.value)} />
    </label>
  );
  const pais = extras.pais && (
    <label className="field">
      <span>País</span>
      <select disabled={disabled} value={datos.pais} onChange={(event) => poner("pais", event.target.value)}>
        <option value="">Elige un país</option>
        {PAISES.map(([bandera, nombrePais]) => (
          <option key={nombrePais} value={nombrePais}>{bandera} {nombrePais}</option>
        ))}
      </select>
    </label>
  );
  const privacidad = extras.privacidad && (
    <label className="landing-check">
      <input disabled={disabled} type="checkbox" checked={Boolean(datos.privacidad)} onChange={(event) => poner("privacidad", event.target.checked)} />
      <span>Acepto que usen mis datos para contactarme.</span>
    </label>
  );
  const boton = (
    <button className="btn primary" type="submit" disabled={disabled || pausada}>
      {cta}
    </button>
  );

  const enviar = (event) => {
    event.preventDefault();
    if (disabled) return;
    onSubmit?.(event);
  };

  let cuerpo = (
    <>
      {tipo !== "newsletter" && nombre}
      {correo}
      {tipo !== "newsletter" && tipo !== "descarga" && telefono}
      {mensaje}
      {pais}
      {privacidad}
      {boton}
    </>
  );
  if (tipo === "pasos" && !disabled) {
    const partes = [
      <>{nombre}{pais}</>,
      <>{correo}{telefono}</>,
      <>{mensaje}{privacidad}{boton}</>,
    ];
    cuerpo = (
      <>
        <p className="landing-kicker">Paso {paso + 1} de {partes.length}</p>
        {partes[paso]}
        <div className="landing-wizard">
          {paso > 0 && <button className="btn line" type="button" onClick={() => setPaso((actual) => actual - 1)}>Atrás</button>}
          {paso < partes.length - 1 && <button className="btn primary" type="button" onClick={() => setPaso((actual) => actual + 1)}>Seguir</button>}
        </div>
      </>
    );
  }

  return (
    <form className="stack" onSubmit={enviar}>
      {tipo === "descarga" && <p className="muted">Deja tu correo y te enviamos la guía.</p>}
      {tipo === "newsletter" && <p className="muted">Novedades, sin ruido.</p>}
      {cuerpo}
      {error && <p className="form-error">{error}</p>}
      {pausada && <p className="form-error">Esta campaña está en pausa.</p>}
    </form>
  );
}
