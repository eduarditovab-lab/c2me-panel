import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import CicloPlan from "../lib/CicloPlan";
import { botonWhatsappActivo, guardarBotonWhatsapp, guardarNumeroWhatsapp, soloDigitos } from "../lib/whatsappFlotante";
import TelefonoPais from "../lib/TelefonoPais";

export default function Launchpad() {
  const { user, db, saveCampaign, updateProfile } = useStore();
  const guardado = soloDigitos(user.whatsapp);
  const propias = db.campaigns.filter((item) => item.userId === user.id);
  const yaActivo = botonWhatsappActivo() || propias.some((item) => item.landing?.extras?.whatsappFlotante);
  const [activo, setActivo] = useState(yaActivo);
  const [guardando, setGuardando] = useState(false);
  const [numero, setNumero] = useState(guardado);
  const [nota, setNota] = useState("");

  useEffect(() => {
    setNumero(guardado);
  }, [guardado]);

  const guardarNumero = async () => {
    if (soloDigitos(numero) === guardado) return;
    setNota("");
    const result = await guardarNumeroWhatsapp({
      anterior: guardado,
      nuevo: numero,
      campaigns: propias,
      userId: user.id,
      saveCampaign,
      updateProfile,
      flotante: activo,
    });
    setNota(result?.ok ? "Número guardado." : "No se pudo guardar el número.");
  };

  const cambiar = async (encendido) => {
    if (!guardado || guardando) return;
    setGuardando(true);
    guardarBotonWhatsapp(encendido);
    for (const campaign of propias) {
      if (!campaign.landing?.titulo) continue;
      await saveCampaign({
        ...campaign,
        whatsapp: campaign.whatsapp || guardado,
        landing: {
          ...campaign.landing,
          extras: { ...(campaign.landing.extras || {}), whatsappFlotante: encendido },
        },
      });
    }
    setActivo(encendido);
    setGuardando(false);
  };

  const items = [
    {
      to: "/app/pagos",
      title: "Pagos",
      text: "Cobros con Stripe y PayPal, y el historial de cada cuenta.",
      estado: "Listo",
    },
    {
      to: "/app/reputacion",
      title: "Reseñas de Google",
      text: "Ver y pedir reseñas pide el perfil de Google Business.",
      estado: "Falta conectar",
    },
    {
      to: "/app/integraciones",
      title: "Redes",
      text: "Si agregas Facebook, Instagram o TikTok, sus iconos salen en la landing.",
      estado: user.facebook || user.instagram || user.tiktok ? "En la landing" : "Falta el enlace",
    },
    user.rol === "admin"
      ? {
          to: "/app/usuarios",
          title: "Equipo",
          text: "Desde aquí ves las cuentas de la plataforma.",
          estado: "Listo",
        }
      : {
          to: "/app/suscripciones",
          title: "Tu plan",
          text: "Demo, Basic, Pro o Premium. El pago se hace con Stripe o PayPal.",
          estado: "Listo",
        },
  ];

  return (
    <div className="page">
      <CicloPlan user={user} />
      <header className="page-head">
        <div>
          <h1>Launchpad</h1>
          <p className="muted">Lo que ya puedes usar y lo que falta conectar.</p>
        </div>
      </header>
      <section className="panel stack">
        <div className="panel-head">
          <h2>WhatsApp</h2>
          <em className={guardado && activo ? "activa" : "pendiente"}>{guardado && activo ? "En la web" : guardado ? "Listo para activar" : "Falta el número"}</em>
        </div>
        <p className="muted">Cambia el número igual que el correo. Si el botón está activo, tus landings usan este número.</p>
        <label className="field">
          Número de WhatsApp
          <TelefonoPais value={numero} onChange={setNumero} onBlur={guardarNumero} />
        </label>
        <button type="button" className="btn line slim" onClick={guardarNumero}>Guardar número</button>
        {nota && <p className="muted">{nota}</p>}
        <label className="check-line">
          <input type="checkbox" checked={activo} disabled={guardando || !guardado} onChange={(event) => cambiar(event.target.checked)} />
          Mostrar el botón flotante de WhatsApp
        </label>
      </section>
      <section className="sheet">
        {items.map((item) => (
          <Link key={item.title} to={item.to} className="sheet-row launch-row">
            <span>
              <strong>{item.title}</strong>
              <small>{item.text}</small>
            </span>
            <em className={item.estado === "Listo" || item.estado === "En la landing" ? "activa" : "pendiente"}>{item.estado}</em>
          </Link>
        ))}
      </section>
    </div>
  );
}
