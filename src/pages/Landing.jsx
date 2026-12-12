import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { embedDe } from "../lib/video";
import { LogoApp } from "../lib/aplicaciones";

function digits(value) {
  return String(value || "").replace(/[^\d]/g, "");
}

function enlaceRed(valor) {
  const texto = String(valor || "").trim();
  if (!texto) return "";
  return /^https?:\/\//i.test(texto) ? texto : `https://${texto}`;
}

function colorHex(valor) {
  const texto = String(valor || "").trim();
  return /^#([\da-f]{3}|[\da-f]{6})$/i.test(texto) ? texto : "";
}

function brillo(color) {
  const hex = String(color || "").replace("#", "");
  if (!/^[\da-f]{3}$|^[\da-f]{6}$/i.test(hex)) return null;
  const full = hex.length === 3 ? hex.split("").map((item) => item + item).join("") : hex;
  const valor = Number.parseInt(full, 16);
  const rojo = (valor >> 16) & 255;
  const verde = (valor >> 8) & 255;
  const azul = valor & 255;
  return (rojo * 299 + verde * 587 + azul * 114) / 1000;
}

function fondoOscuro(color) {
  const valor = brillo(color);
  return valor !== null && valor < 160;
}

const SECCIONES = ["datos", "intro", "catalogo", "paraQuien", "logos", "beneficios", "pasos", "estadisticas", "sobre", "galeria", "testimonios", "precios", "faq", "prueba", "franja", "bloques"];

function Carrusel({ imagenes }) {
  const [indice, setIndice] = useState(0);
  useEffect(() => {
    if (!imagenes || imagenes.length < 2) return undefined;
    const reloj = setInterval(() => setIndice((valor) => (valor + 1) % imagenes.length), 4000);
    return () => clearInterval(reloj);
  }, [imagenes.length]);
  if (!imagenes || !imagenes.length) return null;
  return (
    <section className="landing-carrusel" aria-label="Galería">
      <div className="landing-carrusel-pista" style={{ transform: `translateX(-${indice * 100}%)` }}>
        {imagenes.map((item) => (
          <figure key={item.url}>
            <img src={item.url} alt="" loading="lazy" />
          </figure>
        ))}
      </div>
      <div className="landing-carrusel-puntos">
        {imagenes.map((item, posicion) => (
          <button
            key={item.url}
            type="button"
            className={posicion === indice ? "on" : ""}
            onClick={() => setIndice(posicion)}
            aria-label={`Foto ${posicion + 1}`}
          />
        ))}
      </div>
    </section>
  );
}

function Bloques({ lista }) {
  if (!lista || !lista.length) return null;
  return (
    <div className="landing-bloques">
      {lista.map((bloque, index) => {
        const alineacion =
          bloque.alineacion === "centro"
            ? { textAlign: "center", justifyItems: "center" }
            : bloque.alineacion === "derecha"
              ? { textAlign: "right", justifyItems: "end" }
              : undefined;
        return (
          <section
            className="landing-bloque"
            key={`${bloque.titulo || "bloque"}-${index}`}
            style={bloque.fondo ? { background: bloque.fondo } : undefined}
          >
            <div className={`landing-bloque-caja${bloque.animacion ? ` anim-${bloque.animacion}` : ""}`} style={alineacion}>
              {bloque.titulo && <h2>{bloque.titulo}</h2>}
              {bloque.texto && <p>{bloque.texto}</p>}
              {Array.isArray(bloque.imagenes) && bloque.imagenes.length > 0 && (
                bloque.carrusel ? (
                  <Carrusel imagenes={bloque.imagenes.map((url) => ({ url }))} />
                ) : (
                  <div className="landing-bloque-fotos">
                    {bloque.imagenes.map((url) => (
                      <img key={url} src={url} alt="" loading="lazy" />
                    ))}
                  </div>
                )
              )}
              {bloque.boton && bloque.boton.texto && bloque.boton.url && (
                <a className="btn primary landing-cta" href={bloque.boton.url}>{bloque.boton.texto}</a>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function fondoPagina(landing) {
  const degradado = String(landing?.extras?.degradado || "");
  const partes = degradado.match(/^(#[\da-f]{3}|#[\da-f]{6})\s*,\s*(#[\da-f]{3}|#[\da-f]{6})$/i);
  if (partes) return `linear-gradient(160deg, ${partes[1]}, ${partes[2]})`;
  return landing?.fondo || "";
}

function estrellas(cantidad) {
  const total = Math.max(1, Math.min(5, Number(cantidad) || 5));
  return "★★★★★".slice(0, total);
}

function Contador({ valor }) {
  const destino = Number(String(valor || "").replace(/[^\d]/g, "")) || 0;
  const sufijo = String(valor || "").replace(/[\d\s.,]/g, "");
  const nodo = useRef(null);
  const [activo, setActivo] = useState(false);
  const [numero, setNumero] = useState(0);
  useEffect(() => {
    const elemento = nodo.current;
    if (!elemento || typeof IntersectionObserver === "undefined") {
      setActivo(true);
      return undefined;
    }
    const observador = new IntersectionObserver(([entrada]) => {
      if (!entrada?.isIntersecting) return;
      setActivo(true);
      observador.disconnect();
    });
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);
  useEffect(() => {
    if (!destino || !activo) return undefined;
    const paso = Math.max(1, Math.round(destino / 40));
    const id = window.setInterval(() => {
      setNumero((actual) => (actual + paso >= destino ? destino : actual + paso));
    }, 30);
    return () => window.clearInterval(id);
  }, [destino, activo]);
  if (!destino) return valor;
  return <span ref={nodo}>{numero.toLocaleString("es-CR")}{sufijo}</span>;
}

function CuentaAtras({ hasta }) {
  const meta = new Date(hasta).getTime();
  const [ahora, setAhora] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  if (!Number.isFinite(meta)) return null;
  const resta = Math.max(0, meta - ahora);
  const partes = [
    Math.floor(resta / 86400000),
    Math.floor(resta / 3600000) % 24,
    Math.floor(resta / 60000) % 60,
    Math.floor(resta / 1000) % 60,
  ];
  return (
    <p className="landing-count" aria-label="Cuenta regresiva">
      {partes.map((item, index) => (
        <span key={["días", "horas", "min", "seg"][index]}>
          <strong>{String(item).padStart(2, "0")}</strong>
          {["días", "horas", "min", "seg"][index]}
        </span>
      ))}
    </p>
  );
}

function sinMovimiento() {
  return typeof window === "undefined"
    || typeof IntersectionObserver === "undefined"
    || Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

export default function Landing({ landing, person, whatsapp, children }) {
  const raiz = useRef(null);
  const extras = landing.extras || {};
  const phone = digits(whatsapp);
  const beneficios = landing.beneficios || [];
  const pasos = landing.pasos || [];
  const paraQuien = (Array.isArray(landing.paraQuien) ? landing.paraQuien : [])
    .map((item) => (typeof item === "string" ? item : item?.texto || item?.titulo || ""))
    .map((item) => String(item || "").trim())
    .filter(Boolean);
  const datos = (Array.isArray(landing.datos) ? landing.datos : [])
    .map((item) => ({ etiqueta: String(item?.etiqueta || "").trim(), valor: String(item?.valor || "").trim() }))
    .filter((item) => item.etiqueta && item.valor)
    .slice(0, 4);
  const imagenes = Array.isArray(landing.imagenes) ? landing.imagenes.filter((item) => item?.url) : [];
  const bloquesLibres = Array.isArray(landing.bloques)
    ? landing.bloques.filter((item) => item && (item.titulo || item.texto || (Array.isArray(item.imagenes) && item.imagenes.length) || (item.boton && item.boton.url)))
    : [];
  const bloquesAntes = bloquesLibres.filter((item) => item.posicion !== "despues");
  const bloquesDespues = bloquesLibres.filter((item) => item.posicion === "despues");
  const hero = imagenes[0];
  const extrasFotos = imagenes.slice(1);
  const fotoIntro = imagenes[1]?.url || "";
  const fotoSobre = (imagenes[2] || hero)?.url || "";
  const fotoAncha = !extras.sobre?.titulo && !extras.galeria ? imagenes[2]?.url || "" : "";
  const catalogo = (Array.isArray(landing.catalogo) ? landing.catalogo : [])
    .filter((item) => String(item?.nombre || "").trim())
    .slice(0, 9);
  const catalogoConFotos = catalogo.some((item) => item.imagen);
  const testimonios = Array.isArray(extras.testimonios) ? extras.testimonios : [];
  const logos = Array.isArray(extras.logos) ? extras.logos : [];
  const faq = Array.isArray(extras.faq) ? extras.faq : [];
  const precios = Array.isArray(extras.precios) ? extras.precios : [];
  const estadisticas = Array.isArray(extras.estadisticas) ? extras.estadisticas : [];
  const badges = Array.isArray(extras.badges) ? extras.badges : [];
  const fondo = fondoPagina(landing);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [oscuroManual, setOscuroManual] = useState(false);
  const [oferta, setOferta] = useState(extras.oferta || "");
  const [cookies, setCookies] = useState("");
  const [revela, setRevela] = useState(false);
  const [zoom, setZoom] = useState("");

  const abrirZoom = (event) => {
    const img = event.target.closest(".landing-mosaic img, .landing-carrusel-pista img, .landing-bloque-fotos img, .landing-catalogo img, .landing-banner img, .landing-hero-figure img");
    if (!img) return;
    setZoom(img.getAttribute("src") || "");
  };
  const video = embedDe(extras.video);
  const modo = extras.hero || (landing.banner && hero ? "ancho" : "portada");
  const clara = (modo === "columnas" || modo === "ancho") && Boolean(hero);
  const conVideo = !clara && modo === "video" && Boolean(video);
  const fotoFondo = !clara && !conVideo && hero ? hero.url : "";
  const oscuro = oscuroManual || fondoOscuro(landing.fondo);
  const marca = String(landing.marca || "").trim() || person?.nombre || "";
  const inicial = (marca.trim()[0] || "C").toUpperCase();
  const logo = /^https?:\/\//i.test(String(landing.logo || "")) ? landing.logo : "";
  const soloLogo = Boolean(logo) && Boolean(extras.soloLogo);
  const acento = colorHex(landing.acento);
  const acentoClaro = Boolean(acento) && !fondoOscuro(acento);
  const acentoNegro = Boolean(acento) && brillo(acento) < 56;
  const ocultas = new Set(Array.isArray(landing.ocultar) ? landing.ocultar : []);
  const orden = [...new Set([...(Array.isArray(landing.orden) ? landing.orden : []), ...SECCIONES])]
    .filter((clave) => SECCIONES.includes(clave) && !ocultas.has(clave));
  const textoAcento = !acento
    ? ""
    : oscuro
      ? (acentoClaro ? "" : `color-mix(in srgb, ${acento} 55%, #fff)`)
      : (acentoClaro ? `color-mix(in srgb, ${acento} 55%, #000)` : "");
  const fondoBase = colorHex(landing.fondo);
  const estilo = {
    ...(fondo ? { background: fondo } : {}),
    ...(fondoBase ? { "--l-fondo": fondoBase } : {}),
    ...(acento ? { "--l-acento": acento } : {}),
    ...(acentoClaro ? { "--l-sobre-acento": "#12141a" } : {}),
    ...(textoAcento ? { "--l-acento-texto": textoAcento } : {}),
  };
  const anclas = {
    catalogo: catalogo.length ? ["#catalogo", "Catálogo"] : null,
    paraQuien: paraQuien.length ? ["#para-quien", "Para quién"] : null,
    beneficios: beneficios.length ? ["#beneficios", "Beneficios"] : null,
    pasos: pasos.length ? ["#pasos", "Pasos"] : null,
    sobre: extras.sobre?.titulo ? ["#nosotros", "Nosotros"] : null,
    precios: precios.length ? ["#precios", "Precios"] : null,
    faq: faq.length ? ["#faq", "Preguntas"] : null,
  };
  const enlaces = [
    ["#inicio", "Inicio"],
    ...orden.map((clave) => anclas[clave]).filter(Boolean),
    ["#contacto", "Contacto"],
  ];
  const redes = [
    ["instagram", person?.instagram],
    ["facebook", person?.facebook],
    ["tiktok", person?.tiktok],
  ].filter(([, valor]) => enlaceRed(valor));

  useEffect(() => {
    setOferta(extras.oferta || "");
  }, [extras.oferta]);

  useEffect(() => {
    const alScroll = () => setScrolled(window.scrollY > 12);
    alScroll();
    window.addEventListener("scroll", alScroll, { passive: true });
    return () => window.removeEventListener("scroll", alScroll);
  }, []);

  useLayoutEffect(() => {
    if (extras.animacion === false || sinMovimiento()) {
      setRevela(false);
      return;
    }
    setRevela(true);
  }, [extras.animacion]);

  useEffect(() => {
    const nodo = raiz.current;
    if (!revela || !nodo) return undefined;
    const piezas = [...nodo.querySelectorAll(".rv:not(.visto)")];
    if (!piezas.length) return undefined;
    const observador = new IntersectionObserver((entradas) => {
      entradas.forEach((entrada) => {
        if (!entrada.isIntersecting) return;
        entrada.target.classList.add("visto");
        observador.unobserve(entrada.target);
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.08 });
    piezas.forEach((pieza) => observador.observe(pieza));
    return () => observador.disconnect();
  }, [revela, landing]);

  const aceptarCookies = (valor) => {
    setCookies(valor);
    try {
      localStorage.setItem("c2m-cookies", valor);
      window.dispatchEvent(new Event("c2m-cookies"));
    } catch {
      /* la vista previa puede bloquear el almacenamiento */
    }
  };

  const cta = (landing.cta || "Quiero que me contacten");
  const ctaUrl = /^https?:\/\//i.test(String(landing.ctaUrl || "")) ? landing.ctaUrl : "";
  const ctaHref = ctaUrl || "#contacto";
  const ctaCorta = cta.length <= 24 ? cta : "Contacto";
  const repetir = extras.ctaRepetido ? <p className="landing-repeat rv"><a className="btn primary landing-cta" href={ctaHref}>{cta}</a></p> : null;
  const claseHero = clara
    ? `landing-hero ${modo}`
    : `landing-hero portada${fotoFondo || conVideo ? "" : " sin-foto"}`;
  const ctaProducto = String(landing.ctaCatalogo || "").trim() || (phone ? "Pedir" : "Lo quiero");
  const sello = logo
    ? <img className="landing-logo" src={logo} alt={soloLogo ? marca : ""} />
    : <span className="landing-sello" aria-hidden="true">{inicial}</span>;

  const bloques = {
    datos: datos.length > 0 && (
      <section className="landing-datos" aria-label="Datos clave">
        {datos.map((item, index) => (
          <p className="rv" style={{ "--i": index }} key={`${item.etiqueta}-${index}`}>
            <span>{item.etiqueta}</span>
            <strong>{item.valor}</strong>
          </p>
        ))}
      </section>
    ),
    intro: landing.introduccion && (
      <section className={fotoIntro ? "landing-intro-bloque con-foto" : "landing-intro-bloque"}>
        <p className="landing-intro rv">{landing.introduccion}</p>
        {fotoIntro && (
          <figure className="landing-intro-foto rv" style={{ "--i": 1 }}>
            <img src={fotoIntro} alt="" loading="lazy" />
          </figure>
        )}
      </section>
    ),
    catalogo: catalogo.length > 0 && (
      <section className="landing-block" id="catalogo">
        <div className="landing-head rv">
          <p className="landing-kicker">Catálogo</p>
          <h2>{landing.tituloCatalogo || "Lo que tenemos para ti"}</h2>
        </div>
        <div className={catalogoConFotos ? "landing-catalogo con-fotos" : "landing-catalogo"}>
          {catalogo.map((item, index) => {
            const caracteristicas = (Array.isArray(item.caracteristicas) ? item.caracteristicas : []).filter(Boolean);
            const mensaje = `Hola, me interesa ${item.nombre}${item.precio ? ` (${item.precio})` : ""}. ¿Está disponible?`;
            return (
              <article className="landing-producto rv" style={{ "--i": index % 3 }} key={`${item.nombre}-${index}`}>
                {catalogoConFotos && (
                  <figure className={item.imagen ? "" : "vacia"}>
                    {item.imagen ? <img src={item.imagen} alt={item.nombre} loading="lazy" /> : <span aria-hidden="true">{item.nombre.slice(0, 1)}</span>}
                  </figure>
                )}
                <div className="landing-producto-cuerpo">
                  <strong>{item.nombre}</strong>
                  {item.detalle && <p>{item.detalle}</p>}
                  {caracteristicas.length > 0 && (
                    <ul>
                      {caracteristicas.map((rasgo) => <li key={rasgo}>{rasgo}</li>)}
                    </ul>
                  )}
                  <div className="landing-producto-pie">
                    <b className={item.precio ? "" : "sin-precio"}>{item.precio || "Precio a consultar"}</b>
                    {phone ? (
                      <a className="btn primary slim" href={`https://wa.me/${phone}?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noreferrer">{ctaProducto}</a>
                    ) : (
                      <a className="btn primary slim" href="#contacto">{ctaProducto}</a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    ),
    paraQuien: paraQuien.length > 0 && (
      <section className="landing-block landing-split" id="para-quien">
        <div className="landing-head rv">
          <p className="landing-kicker">Para quién</p>
          <h2>{landing.tituloParaQuien || "A quién va dirigida"}</h2>
        </div>
        <ul className="landing-who">
          {paraQuien.map((item, index) => <li className="rv" style={{ "--i": index }} key={item}>{item}</li>)}
        </ul>
      </section>
    ),
    logos: logos.length > 0 && (
      <div className="landing-logos" aria-label="Marcas">
        <div>{[...logos, ...logos].map((item, index) => <span key={`${item}-${index}`}>{item}</span>)}</div>
      </div>
    ),
    beneficios: (beneficios.length > 0 || fotoAncha) && (
      <>
        {beneficios.length > 0 && (
          <section className="landing-block" id="beneficios">
            <div className="landing-head rv">
              <p className="landing-kicker">Lo que recibes</p>
              <h2>{landing.tituloBeneficios || "Qué incluye"}</h2>
            </div>
            <div className={extras.zigzag ? "landing-zigzag" : "landing-grid"}>
              {beneficios.map((item, index) => (
                <article className="landing-point rv" style={{ "--i": index % 3 }} key={`${item.titulo}-${index}`}>
                  {extras.zigzag && extrasFotos[index] ? <img src={extrasFotos[index].url} alt="" loading="lazy" /> : <b>{String(index + 1).padStart(2, "0")}</b>}
                  <div>
                    <strong>{item.titulo}</strong>
                    {item.texto && <p>{item.texto}</p>}
                  </div>
                </article>
              ))}
            </div>
            {repetir}
          </section>
        )}
        {fotoAncha && (
          <figure className="landing-ancha rv">
            <img src={fotoAncha} alt="" loading="lazy" />
          </figure>
        )}
      </>
    ),
    pasos: pasos.length > 0 && (
      <section className="landing-block" id="pasos">
        <div className="landing-head rv">
          <p className="landing-kicker">Paso a paso</p>
          <h2>{landing.tituloPasos || "Cómo sigue"}</h2>
        </div>
        <ol className="landing-steps">
          {pasos.map((item, index) => (
            <li className="rv" style={{ "--i": index }} key={`${item.titulo}-${index}`}>
              <em>{String(index + 1).padStart(2, "0")}</em>
              <strong>{item.titulo}</strong>
              {item.texto && <span>{item.texto}</span>}
            </li>
          ))}
        </ol>
        {repetir}
      </section>
    ),
    estadisticas: estadisticas.length > 0 && (
      <section className="landing-stats">
        {estadisticas.map((item, index) => (
          <p className="rv" style={{ "--i": index }} key={item.etiqueta}>
            <strong><Contador valor={item.numero} /></strong>
            <span>{item.etiqueta}</span>
          </p>
        ))}
      </section>
    ),
    sobre: extras.sobre?.titulo && (
      <section className="landing-about" id="nosotros">
        {fotoSobre && (
          <figure className="landing-about-foto rv">
            <img src={fotoSobre} alt="" loading="lazy" />
          </figure>
        )}
        <div className="rv" style={{ "--i": 1 }}>
          <p className="landing-kicker">Sobre nosotros</p>
          <h2>{extras.sobre.titulo}</h2>
          {extras.sobre.texto && <p>{extras.sobre.texto}</p>}
        </div>
      </section>
    ),
    galeria: extras.galeria && imagenes.length > 0 && (
      extras.carrusel ? (
        <Carrusel imagenes={imagenes} />
      ) : (
        <section className="landing-mosaic" aria-label="Galería">
          {imagenes.map((item, index) => (
            <figure className="rv" style={{ "--i": index % 3 }} key={item.url}>
              <img src={item.url} alt="" loading="lazy" />
            </figure>
          ))}
        </section>
      )
    ),
    testimonios: testimonios.length > 0 && (
      <section className="landing-block" id="testimonios">
        <div className="landing-head rv">
          <p className="landing-kicker">Voces</p>
          <h2>Testimonios</h2>
        </div>
        <div className="landing-grid">
          {testimonios.map((item, index) => (
            <article className="landing-point landing-voz rv" style={{ "--i": index % 3 }} key={`${item.nombre}-${item.texto}`}>
              <span className="landing-stars">{estrellas(item.estrellas)}</span>
              {item.texto && <p>{item.texto}</p>}
              <div className="landing-autor">
                <b aria-hidden="true">{(item.nombre || "?").slice(0, 1)}</b>
                <strong>{item.nombre}</strong>
              </div>
            </article>
          ))}
        </div>
      </section>
    ),
    precios: precios.length > 0 && (
      <section className="landing-block" id="precios">
        <div className="landing-head rv">
          <p className="landing-kicker">Planes</p>
          <h2>Precios</h2>
        </div>
        <div className="landing-prices">
          {precios.map((item, index) => (
            <article key={item.nombre} className={`${item.destacado ? "landing-price on" : "landing-price"} rv`} style={{ "--i": index }}>
              <strong>{item.nombre}</strong>
              <b>{item.precio}</b>
              {item.detalle && <p>{item.detalle}</p>}
              <a className="btn primary" href={ctaHref}>{cta}</a>
            </article>
          ))}
        </div>
      </section>
    ),
    faq: faq.length > 0 && (
      <section className="landing-block landing-split" id="faq">
        <div className="landing-head rv">
          <p className="landing-kicker">Dudas</p>
          <h2>Preguntas frecuentes</h2>
        </div>
        <div className="landing-faq">
          {faq.map((item, index) => (
            <details className="rv" style={{ "--i": index }} key={item.pregunta}>
              <summary>{item.pregunta}</summary>
              <p>{item.respuesta}</p>
            </details>
          ))}
        </div>
      </section>
    ),
    prueba: landing.prueba && <blockquote className="landing-proof"><p className="rv">{landing.prueba}</p></blockquote>,
    franja: extras.franja && (
      <p className="landing-band">
        <span>{extras.franja}</span>
        <a className="btn primary" href={ctaHref}>{cta}</a>
      </p>
    ),
    bloques: bloquesAntes.length > 0 && <Bloques lista={bloquesAntes} />,
  };

  return (
    <article
      ref={raiz}
      onClick={abrirZoom}
      className={[
        "landing",
        revela ? "revela" : "",
        oscuro ? "tono-oscuro" : "",
        acentoNegro ? "acento-negro" : "",
        extras.impacto ? "impacto" : "",
        extras.minimalista ? "minimal" : "",
        extras.animacion ? "animada" : "",
        extras.fuente && extras.fuente !== "moderna" ? `fuente-${extras.fuente}` : "",
      ].filter(Boolean).join(" ")}
      style={estilo}
    >
      {oferta && (
        <p className="landing-offer">
          <span>{oferta}</span>
          <button type="button" onClick={() => setOferta("")} aria-label="Cerrar oferta">×</button>
        </p>
      )}
      <header className={`landing-nav fija${scrolled ? " scrolled" : ""}${menu ? " open" : ""}`}>
        <a className={logo ? "landing-marca con-logo" : "landing-marca"} href="#inicio" onClick={() => setMenu(false)} aria-label={marca}>
          {sello}
          {!soloLogo && <strong>{marca}</strong>}
        </a>
        <button type="button" className="landing-burger" aria-label="Menú" aria-expanded={menu} onClick={() => setMenu((valor) => !valor)}>
          <span />
          <span />
          <span />
        </button>
        <nav>
          {enlaces.slice(1, -1).slice(0, 5).map(([href, etiqueta]) => (
            <a key={href} href={href} onClick={() => setMenu(false)}>{etiqueta}</a>
          ))}
          {redes.map(([id, valor]) => (
            <a key={id} className="landing-social" href={enlaceRed(valor)} target="_blank" rel="noreferrer" aria-label={id}>
              <LogoApp id={id} />
            </a>
          ))}
          {extras.oscuroToggle && (
            <button type="button" className="btn line slim" onClick={() => setOscuroManual((valor) => !valor)}>
              {oscuro ? "Claro" : "Oscuro"}
            </button>
          )}
          <a className="btn primary slim landing-nav-cta" href={ctaHref} onClick={() => setMenu(false)}>{ctaCorta}</a>
        </nav>
      </header>

      <section id="inicio" className={claseHero}>
        {fotoFondo && <div className="landing-hero-bg" style={{ backgroundImage: `url(${fotoFondo})` }} aria-hidden="true" />}
        {conVideo && (
          <iframe className="landing-video" src={`${video}?autoplay=1&mute=1&loop=1&background=1`} title="" allow="autoplay" />
        )}
        {!clara && !fotoFondo && !conVideo && (
          <>
            <span className="landing-glow uno" aria-hidden="true" />
            <span className="landing-glow dos" aria-hidden="true" />
          </>
        )}
        {modo === "ancho" && clara && (
          <figure className="landing-banner">
            <img src={hero.url} alt="" />
          </figure>
        )}
        <div className="landing-hero-copy">
          {landing.kicker && <p className="landing-kicker">{landing.kicker}</p>}
          <h1>{landing.titulo}</h1>
          {landing.subtitulo && <p className={extras.impacto ? "landing-lead escribe" : "landing-lead"}>{landing.subtitulo}</p>}
          {extras.countdown && <CuentaAtras hasta={extras.countdown} />}
          <div className="landing-acciones">
            <a className="btn primary landing-cta" href={ctaHref}>{cta}</a>
            {phone && (
              <a className="btn landing-cta-sec" href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer">Escribir por WhatsApp</a>
            )}
          </div>
          {badges.length > 0 && (
            <ul className="landing-badges">
              {badges.map((item) => <li key={item}>{item}</li>)}
            </ul>
          )}
        </div>
        {modo === "columnas" && clara && (
          <figure className="landing-hero-figure">
            <img src={hero.url} alt="" />
          </figure>
        )}
      </section>

      {orden.map((clave) => (bloques[clave] ? <Fragment key={clave}>{bloques[clave]}</Fragment> : null))}

      <section className="landing-close" id="contacto">
        <div className="landing-close-copy rv">
          <p className="landing-kicker">Contacto</p>
          <h2>{landing.tituloCierre || "Deja tus datos"}</h2>
          {landing.cierre && <p className="landing-lead">{landing.cierre}</p>}
          <p className="landing-nota">{phone ? "Te escribimos por WhatsApp apenas recibamos tus datos." : "Te respondemos apenas recibamos tus datos."}</p>
        </div>
        <div className="landing-form rv" style={{ "--i": 1 }}>{children}</div>
      </section>

      {bloquesDespues.length > 0 && <Bloques lista={bloquesDespues} />}

      <footer className="landing-footer columnas" id="pie">
        <div>
          <strong className={logo ? "landing-pie-marca con-logo" : "landing-pie-marca"}>
            {sello}
            {!soloLogo && marca}
          </strong>
          {landing.footer && <p>{landing.footer}</p>}
          {extras.redes && <p>{extras.redes}</p>}
          {redes.length > 0 && (
            <span className="landing-pie-redes">
              {redes.map(([id, valor]) => (
                <a key={id} className="landing-social" href={enlaceRed(valor)} target="_blank" rel="noreferrer" aria-label={id}>
                  <LogoApp id={id} />
                </a>
              ))}
            </span>
          )}
          {extras.newsletter && <a href="#contacto">Suscribirme</a>}
        </div>
        <div>
          <strong>En esta página</strong>
          {enlaces.map(([href, etiqueta]) => <a key={href} href={href}>{etiqueta}</a>)}
        </div>
        {(phone || extras.mapa) && (
          <div>
            <strong>Contacto</strong>
            {phone && <a href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer">WhatsApp</a>}
            {extras.mapa && <p>{extras.mapa}</p>}
          </div>
        )}
        {extras.legales && (
          <div>
            <strong>Legal</strong>
            <a href="#privacidad">Privacidad</a>
            <a href="#aviso">Aviso</a>
            <a href="#cookies">Cookies</a>
            <p id="privacidad">Usamos los datos solo para responderte.</p>
            <p id="aviso">La oferta y los plazos los confirma quien publica esta página.</p>
            <p id="cookies">Las cookies de medición se activan si las aceptas.</p>
          </div>
        )}
        {extras.mapa && (
          <iframe
            className="landing-map"
            title="Mapa"
            loading="lazy"
            src={`https://maps.google.com/maps?q=${encodeURIComponent(extras.mapa)}&output=embed`}
          />
        )}
        <p className="landing-copy">
          <span>{extras.copyright || `© ${new Date().getFullYear()} ${marca}`}</span>
          <span>Página hecha con c2-me.app</span>
        </p>
      </footer>

      {(extras.whatsappFlotante && phone) || extras.volverArriba ? (
        <div className="landing-dock">
          {extras.volverArriba && <a className="landing-top" href="#inicio">Arriba</a>}
          {extras.whatsappFlotante && phone && (
            <a className="landing-wa" href={`https://wa.me/${phone}`} target="_blank" rel="noreferrer">WhatsApp</a>
          )}
        </div>
      ) : null}

      {extras.cookies && !cookies && (
        <div className="landing-cookies">
          <p>Esta página puede medir visitas. Tú decides.</p>
          <button type="button" className="btn line slim" onClick={() => aceptarCookies("no")}>Rechazar</button>
          <button type="button" className="btn primary slim" onClick={() => aceptarCookies("si")}>Aceptar</button>
        </div>
      )}

      {zoom && (
        <div className="landing-zoom" role="dialog" aria-modal="true" onClick={() => setZoom("")}>
          <button type="button" className="landing-zoom-cerrar" onClick={() => setZoom("")} aria-label="Cerrar">×</button>
          <img src={zoom} alt="" onClick={(event) => event.stopPropagation()} />
        </div>
      )}
    </article>
  );
}
