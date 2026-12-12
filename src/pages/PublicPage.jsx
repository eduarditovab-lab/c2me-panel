import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useStore } from "../store";
import Landing, { fondoPagina } from "./Landing";
import FormularioLanding from "./FormularioLanding";
import { embedDe } from "../lib/video";
import { instalarMedicion } from "../lib/medicion";
import ChatVisita from "./ChatVisita";

function PaginasPublicas({ paginas, tipo }) {
  if (!paginas) return null;
  const orden = tipo === "audiencia"
    ? [["bienvenida", "Bienvenida"], ["agradecimiento", "Agradecimiento"]]
    : [["bienvenida", "Bienvenida"], ["producto", "Producto"], ["negocio", "Negocio"]];
  const bloques = orden
    .map(([clave, etiqueta]) => {
      const pagina = paginas[clave];
      if (!pagina) return null;
      const servicios = String(pagina.servicios || "").split("\n").map((item) => item.trim()).filter(Boolean);
      const extras = clave === "producto"
        ? [pagina.revelacion1, pagina.revelacion2, pagina.revelacion3, pagina.graciasVideo]
        : clave === "negocio"
          ? [pagina.exito1, pagina.exito2, pagina.exito3, pagina.graciasVideo]
          : [];
      const tiene = pagina.titulo || pagina.subtitulo || pagina.videoUrl || pagina.imagenBanner || pagina.imagenIzquierda || pagina.imagenDerecha || servicios.length || extras.some(Boolean);
      if (!tiene) return null;
      const src = embedDe(pagina.videoUrl);
      const fotos = [pagina.imagenBanner, pagina.imagenIzquierda, pagina.imagenDerecha].filter(Boolean);
      return (
        <section className="panel stack" key={clave}>
          <p className="eyebrow">{etiqueta}</p>
          {pagina.titulo && <h2>{pagina.titulo}</h2>}
          {pagina.subtitulo && <p>{pagina.subtitulo}</p>}
          {fotos.length > 0 && (
            <div className="landing-photos">
              {fotos.map((url) => (
                <img key={url} src={url} alt="" />
              ))}
            </div>
          )}
          {src && <iframe className="home-video" src={src} title={pagina.titulo || etiqueta} allowFullScreen />}
          {servicios.length > 0 && (
            <ul>
              {servicios.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
          {extras.filter(Boolean).map((item) => {
            const video = embedDe(item);
            return video ? <iframe key={item} className="home-video" src={video} title="" allowFullScreen /> : null;
          })}
          {pagina.boton && pagina.botonUrl && (
            <a className="btn primary landing-cta" href={pagina.botonUrl}>{pagina.boton}</a>
          )}
        </section>
      );
    })
    .filter(Boolean);
  if (!bloques.length) return null;
  return <div className="public-sections">{bloques}</div>;
}

export default function PublicPage() {
  const { slug } = useParams();
  const { addLead } = useStore();
  const [page, setPage] = useState(null);
  const [status, setStatus] = useState("loading");
  const [form, setForm] = useState({ nombre: "", correo: "", telefono: "", mensaje: "", pais: "", privacidad: false });
  const [cookiesOk, setCookiesOk] = useState(() => {
    try { return localStorage.getItem("c2m-cookies") === "si"; } catch { return false; }
  });
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setStatus("loading");
    setDone(false);
    supabase.rpc("pagina_publica", { p_slug: slug }).then(({ data, error: rpcError }) => {
      if (!active) return;
      if (data?.apagada) {
        setPage({ apagada: true });
        setStatus("apagada");
        return;
      }
      if (data?.campaign?.estado === "pausada") {
        setPage(data);
        setStatus("pausada");
        return;
      }
      if (rpcError || !data?.person) {
        setPage(null);
        setStatus("missing");
        return;
      }
      setPage(data);
      setStatus("ready");
    });
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    const campaignId = page?.campaign?.id;
    if (!campaignId) return;
    const key = `c2m-visit-${campaignId}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    supabase.rpc("sumar_visita", { p_id: campaignId });
  }, [page]);

  useEffect(() => {
    const alCambio = () => {
      try { setCookiesOk(localStorage.getItem("c2m-cookies") === "si"); } catch { setCookiesOk(false); }
    };
    window.addEventListener("c2m-cookies", alCambio);
    return () => window.removeEventListener("c2m-cookies", alCambio);
  }, []);

  useEffect(() => {
    const landingLista = page?.campaign?.landing;
    if (!landingLista?.titulo) return undefined;
    const tituloPrevio = document.title;
    document.title = landingLista.titulo;
    const descripcion = landingLista.subtitulo || "";
    let meta = document.querySelector('meta[name="description"]');
    const creada = !meta;
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "description");
      document.head.appendChild(meta);
    }
    const descripcionPrevia = meta.getAttribute("content") || "";
    if (descripcion) meta.setAttribute("content", descripcion);
    return () => {
      document.title = tituloPrevio;
      if (creada) meta.remove();
      else meta.setAttribute("content", descripcionPrevia);
    };
  }, [page]);

  useEffect(() => {
    const landingLista = page?.campaign?.landing;
    const pideCookies = Boolean(landingLista?.extras?.cookies);
    if (pideCookies && !cookiesOk) return undefined;
    instalarMedicion({
      pixel: page?.campaign?.pixel || page?.person?.pixel || "",
      brevo: page?.campaign?.brevo || "",
    });
    const medicion = String(landingLista?.extras?.medicion || "");
    if (/^G-[A-Z0-9]{4,}$/.test(medicion) && !document.getElementById("c2m-ga")) {
      const carga = document.createElement("script");
      carga.id = "c2m-ga";
      carga.async = true;
      carga.src = `https://www.googletagmanager.com/gtag/js?id=${medicion}`;
      document.head.appendChild(carga);
      const inline = document.createElement("script");
      inline.id = "c2m-ga-inline";
      inline.text = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${medicion}');`;
      document.head.appendChild(inline);
    }
  }, [page, cookiesOk]);

  if (status === "loading") {
    return (
      <div className="public missing">
        <h1>Cargando…</h1>
      </div>
    );
  }

  if (status === "pausada") {
    return (
      <div className="public missing">
        <h1>Esta página está en pausa</h1>
        <p>El dueño la pausó por ahora. Vuelve a intentarlo más tarde.</p>
      </div>
    );
  }

  if (status === "apagada") {
    return (
      <div className="public missing">
        <h1>Esta página no está disponible</h1>
        <p>Vuelve a intentar más tarde.</p>
      </div>
    );
  }

  if (status === "missing" || !page?.person) {
    return (
      <div className="public missing">
        <h1>Este enlace no existe</h1>
        <Link to="/">Ir a c2-me.app</Link>
      </div>
    );
  }

  const { person, campaign } = page;
  const landing = campaign?.landing;
  const deCampana = (campo, personal) => {
    const valor = String(campaign?.[campo] || "").trim();
    return valor || personal || "";
  };
  const profile = campaign
    ? {
        ...person,
        titular: campaign.titular || person.titular,
        whatsapp: campaign.whatsapp || person.whatsapp,
        correo: deCampana("correoCampana", person.correo),
        instagram: deCampana("instagram", person.instagram),
        facebook: deCampana("facebook", person.facebook),
        linkedin: deCampana("linkedin", person.linkedin),
        tiktok: deCampana("tiktok", person.tiktok),
        calendly: deCampana("calendly", person.calendly),
        web: deCampana("web", person.web),
        empresa: campaign.empresa || "",
        direccionEmpresa: campaign.direccionEmpresa || "",
        resenas: campaign.resenas || "",
        pagoUrl: campaign.pagoUrl || "",
      }
    : person;
  const enlaceSeguro = (valor) => /^https?:\/\//i.test(String(valor || "").trim()) ? String(valor).trim() : "";

  const submit = async (event) => {
    event.preventDefault();
    const tipo = landing?.extras?.formulario || "contacto";
    const soloCorreo = tipo === "newsletter" || tipo === "descarga";
    const nombre = form.nombre.trim() || (soloCorreo ? form.correo.split("@")[0] : "");
    const telefono = form.telefono.trim() || (soloCorreo ? "sin teléfono" : "");
    if (!nombre || !form.correo.trim() || !telefono) {
      setError(soloCorreo ? "Escribe un correo." : "Completa nombre, correo y teléfono.");
      return;
    }
    if (landing?.extras?.privacidad && !form.privacidad) {
      setError("Acepta el uso de tus datos para continuar.");
      return;
    }
    if (!campaign) {
      setError("Esta tarjeta todavía no tiene una campaña activa.");
      return;
    }
    const result = await addLead({
      campaignId: campaign.id,
      nombre,
      correo: form.correo.trim(),
      telefono,
      respuestas: {
        mensaje: form.mensaje.trim(),
        pais: form.pais,
        origen: "landing",
        formulario: tipo,
      },
    });
    if (!result.ok) {
      setError("No se pudo enviar. Intenta de nuevo.");
      return;
    }
    setError("");
    setDone(true);
  };

  const formulario = (
    <FormularioLanding
      landing={landing}
      value={form}
      onChange={setForm}
      onSubmit={submit}
      error={error}
      pausada={campaign?.estado === "pausada"}
      done={done}
      nombreListo={(form.nombre || form.correo).split("@")[0].split(" ")[0]}
      whatsapp={profile.whatsapp}
    />
  );
  const ficha = campaign && (profile.empresa || enlaceSeguro(profile.resenas) || enlaceSeguro(profile.pagoUrl)) ? (
    <section className="panel stack ficha-campana">
      {profile.empresa && <strong>{profile.empresa}</strong>}
      {profile.direccionEmpresa && <p className="muted">{profile.direccionEmpresa}</p>}
      {enlaceSeguro(profile.resenas) && <a className="btn line" href={enlaceSeguro(profile.resenas)} target="_blank" rel="noreferrer">Ver reseñas en Google</a>}
      {enlaceSeguro(profile.pagoUrl) && <a className="btn line" href={enlaceSeguro(profile.pagoUrl)} target="_blank" rel="noreferrer">Pagar</a>}
    </section>
  ) : null;

  if (landing?.titulo) {
    return (
      <div className="public with-landing" style={fondoPagina(landing) ? { background: fondoPagina(landing) } : undefined}>
        <div className="public-wrap">
          <Landing landing={landing} person={profile} whatsapp={profile.whatsapp}>
            {formulario}
          </Landing>
          {ficha}
          <PaginasPublicas paginas={campaign?.landing?.paginas} tipo={campaign?.tipo} />
        </div>
        {campaign?.slug && (
          <ChatVisita
            slug={campaign.slug}
            marca={landing.marca || profile.empresa || person?.nombre || campaign.nombre}
            ideas={["¿Qué ofrecen?", "¿Cómo los contacto?", profile.whatsapp ? "¿Cuál es el WhatsApp?" : ""].filter(Boolean)}
          />
        )}
      </div>
    );
  }

  const telefono = String(profile.whatsapp || "").replace(/[^\d]/g, "");
  const enlaces = [
    ["Instagram", profile.instagram],
    ["Facebook", profile.facebook],
    ["LinkedIn", profile.linkedin],
    ["TikTok", profile.tiktok],
    ["Agendar una llamada", profile.calendly],
    ["Sitio web", profile.web],
    ["Reseñas en Google", enlaceSeguro(profile.resenas)],
    ["Pagar", enlaceSeguro(profile.pagoUrl)],
  ].filter(([, valor]) => String(valor || "").trim());
  const enArmado = {
    marca: person.nombre || "",
    kicker: profile.titular || "",
    titulo: campaign ? campaign.titular || campaign.nombre || person.nombre : person.nombre,
    subtitulo: campaign
      ? campaign.mensaje || "Estamos terminando esta página. Deja tus datos y te escribimos."
      : person.bio || "",
    cta: campaign ? "Quiero que me contacten" : "Hablemos",
    tituloCierre: campaign ? "Deja tus datos" : "Hablemos",
    extras: {},
  };

  return (
    <div className="public with-landing">
      <div className="public-wrap">
        <Landing landing={enArmado} person={person} whatsapp={profile.whatsapp}>
          {campaign ? formulario : (
            <div className="landing-contactos">
              {telefono && (
                <a className="btn primary" href={`https://wa.me/${telefono}`} target="_blank" rel="noreferrer">Escribir por WhatsApp</a>
              )}
              {profile.correo && <a className="btn line" href={`mailto:${profile.correo}`}>{profile.correo}</a>}
              {enlaces.map(([etiqueta, valor]) => (
                <a key={etiqueta} className="btn line" href={/^https?:\/\//i.test(valor) ? valor : `https://${valor}`} target="_blank" rel="noreferrer">{etiqueta}</a>
              ))}
              {!telefono && !person.correo && !enlaces.length && <p className="muted">Pronto vas a poder escribir desde aquí.</p>}
            </div>
          )}
        </Landing>
        <PaginasPublicas paginas={campaign?.landing?.paginas} tipo={campaign?.tipo} />
      </div>
      {campaign?.slug && (
        <ChatVisita slug={campaign.slug} marca={person?.nombre || campaign.nombre} />
      )}
    </div>
  );
}
