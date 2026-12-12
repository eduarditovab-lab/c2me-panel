import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { pedirIa } from "../lib/ia";
import { useStore } from "../store";
import { moneda } from "../lib/moneda";
import { nombreSugerido, revisarImagen, subirMedio, urlMedio } from "../lib/medios";
import { Icon, Mark } from "../icons";
import {
  campanasPropias,
  campanasPublicadas,
  cuentaVencida,
  formatoTokens,
  mensajePago,
  tokensGastados,
  topeCampanas,
  topePublicadas,
  topeTokens,
} from "../lib/planes";
import { slugify } from "../store";
import { conBotonWhatsapp, botonWhatsappActivo } from "../lib/whatsappFlotante";
import Landing, { fondoPagina } from "./Landing";
import FormularioLanding from "./FormularioLanding";

function claveDe(userId) {
  return `c2m-chats:${userId}`;
}

function leerChats(userId) {
  try {
    const data = JSON.parse(localStorage.getItem(claveDe(userId)) || "[]");
    return Array.isArray(data) ? data.filter((item) => item?.id && Array.isArray(item.messages)) : [];
  } catch {
    return [];
  }
}

function tituloDe(messages, modo) {
  const primera = messages.find((item) => item.from === "me" && item.text);
  const base = primera?.text || (modo === "campana" ? "Nueva campaña" : "Chat");
  const texto = String(base).replace(/\s+/g, " ").trim();
  return texto.length > 64 ? `${texto.slice(0, 64)}…` : texto;
}

function textoEdicion(campaign) {
  const titulo = campaign.landing?.titulo || campaign.nombre;
  const enlace = `${window.location.origin}/c/${campaign.slug}`;
  return `Vamos a editar «${titulo}». El enlace es ${enlace}. Dime qué quieres cambiar del texto, las fotos o el botón. Lo guardo en esta misma campaña.`;
}

function sinLineaTokens(text) {
  return String(text || "").replace(/\n*Esta consulta usó[^\n]*/g, "").trim();
}

function acumularTokens(previos, nuevos) {
  const suma = Number(nuevos?.total || 0);
  if (!suma) return previos || null;
  const antes = Number(previos?.gastado ?? previos?.total ?? 0);
  return {
    entrada: Number(nuevos.entrada || 0),
    salida: Number(nuevos.salida || 0),
    total: suma,
    gastado: antes + suma,
  };
}

function planDeCuenta(user) {
  const nombre = String(user?.membresia || "Demo").replace("Contact2me ", "") || "Demo";
  return { nombre, landings: topeCampanas(user) };
}

function explicarCampana(landing, slug) {
  const lista = (items) => (items || []).map((item) => item.titulo).filter(Boolean);
  const beneficios = lista(landing.beneficios);
  const pasos = lista(landing.pasos);
  const enlace = `${window.location.origin}/c/${slug}`;
  return [
    `La campaña «${landing.titulo}» ya está guardada en Campañas.`,
    landing.subtitulo ? `Va dirigida a: ${landing.subtitulo}` : "",
    landing.introduccion ? `Cuenta esto: ${String(landing.introduccion).slice(0, 220)}` : "",
    beneficios.length ? `Se compone de: ${beneficios.join(", ")}.` : "",
    pasos.length ? `El recorrido es: ${pasos.join(", ")}.` : "",
    landing.cta ? `El botón dice: ${landing.cta}.` : "",
    `El enlace es ${enlace}.`,
  ].filter(Boolean).join("\n");
}

export default function Chat() {
  const { user, planes, db, campaignsFor, leadsFor, saveCampaign, removeCampaign } = useStore();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const salir = () => {
    setMenuAbierto(false);
    if (location.key !== "default") navigate(-1);
    else navigate("/app");
  };
  const [messages, setMessages] = useState([]);
  const [chats, setChats] = useState([]);
  const [activo, setActivo] = useState(null);
  const [modo, setModo] = useState(null);
  const [campaignId, setCampaignId] = useState(null);
  const [listo, setListo] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendiente, setPendiente] = useState(null);
  const [lote, setLote] = useState([]);
  const [subiendo, setSubiendo] = useState(false);
  const [carpeta, setCarpeta] = useState("");
  const [docs, setDocs] = useState([]);
  const [estudio, setEstudio] = useState(false);
  const [alta, setAlta] = useState(false);
  const [nombreCampana, setNombreCampana] = useState("");
  const [contexto, setContexto] = useState("");
  const [logoNuevo, setLogoNuevo] = useState(null);
  const [fotosNuevas, setFotosNuevas] = useState([]);
  const previaLogo = useMemo(() => (logoNuevo ? URL.createObjectURL(logoNuevo) : ""), [logoNuevo]);
  const previasFotos = useMemo(() => (fotosNuevas || []).map((file) => URL.createObjectURL(file)), [fotosNuevas]);
  useEffect(() => () => { if (previaLogo) URL.revokeObjectURL(previaLogo); }, [previaLogo]);
  useEffect(() => () => { previasFotos.forEach((url) => URL.revokeObjectURL(url)); }, [previasFotos]);
  const [salida, setSalida] = useState("");
  const [aviso, setAviso] = useState("");
  const [filtro, setFiltro] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [verPagina, setVerPagina] = useState(false);
  const [anchoMovil, setAnchoMovil] = useState(false);
  const [vistaClave, setVistaClave] = useState(0);
  const [notaBarra, setNotaBarra] = useState("");
  const [publicando, setPublicando] = useState(false);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [menuProyecto, setMenuProyecto] = useState("");
  const logRef = useRef(null);
  const areaRef = useRef(null);
  const volverSinSalir = useRef(false);
  const paginas = campaignsFor(user).filter((item) => item.userId === user?.id);
  const paginaIds = paginas.map((item) => item.id).join(",");
  const enCampana = modo === "campana" && Boolean(campaignId);

  useEffect(() => {
    const ids = paginaIds ? paginaIds.split(",") : [];
    if (ids.length && !ids.includes(carpeta)) setCarpeta(ids[0]);
  }, [paginaIds, carpeta]);

  useEffect(() => {
    supabase
      .from("documentos_ia")
      .select("nombre,texto")
      .order("created_at", { ascending: false })
      .limit(8)
      .then(({ data }) => setDocs(data || []));
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    setChats(leerChats(user.id));
    setListo(true);
  }, [user?.id]);

  useEffect(() => {
    if (!listo || !user?.id) return;
    localStorage.setItem(claveDe(user.id), JSON.stringify(chats.slice(0, 40)));
  }, [chats, listo, user?.id]);

  useEffect(() => {
    const caja = logRef.current;
    if (caja) caja.scrollTop = caja.scrollHeight;
  }, [messages, busy]);

  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    area.style.height = "auto";
    area.style.height = `${Math.min(area.scrollHeight, 220)}px`;
  }, [text, lote.length, pendiente]);

  useEffect(() => {
    if (!verPagina) return undefined;
    window.history.pushState({ c2mVista: true }, "");
    const alVolver = () => {
      setVerPagina(false);
      if (volverSinSalir.current) {
        volverSinSalir.current = false;
        return;
      }
      navigate("/app/campanas");
    };
    window.addEventListener("popstate", alVolver);
    return () => window.removeEventListener("popstate", alVolver);
  }, [verPagina, navigate]);

  const guardarTurno = (id, next, extra = {}) => {
    setChats((prev) => {
      const previo = prev.find((chat) => chat.id === id) || {};
      const modoChat = extra.modo ?? previo.modo ?? null;
      const item = {
        modo: modoChat,
        campaignId: Object.prototype.hasOwnProperty.call(extra, "campaignId") ? extra.campaignId : (previo.campaignId ?? null),
        id,
        title: tituloDe(next, modoChat),
        updated: Date.now(),
        messages: next,
      };
      return [item, ...prev.filter((chat) => chat.id !== id)].slice(0, 40);
    });
  };

  const irInicio = () => {
    if (busy || subiendo) return;
    setEstudio(false);
    setVerPagina(false);
    setActivo(null);
    setModo(null);
    setCampaignId(null);
    setMessages([]);
    setText("");
    setPendiente(null);
    setFiltro("");
    setBuscando(false);
    setAlta(false);
    setNombreCampana("");
    setContexto("");
    setLogoNuevo(null);
    setFotosNuevas([]);
    setSalida("");
    setAviso("");
  };

  const cerrarVista = () => {
    if (window.history.state && window.history.state.c2mVista) {
      volverSinSalir.current = true;
      window.history.back();
    } else {
      setVerPagina(false);
    }
  };

  const mediosDeCampana = async (id) => {
    if (!id) return [];
    const { data } = await supabase
      .from("archivos")
      .select("nombre,ruta,created_at")
      .eq("campaign_id", id)
      .order("created_at", { ascending: true })
      .limit(30);
    return (data || [])
      .filter((item) => /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(String(item.ruta || "")))
      .map((item) => ({ nombre: item.nombre, url: urlMedio(item.ruta) }));
  };

  const elegirLogo = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const problema = revisarImagen(file);
    if (problema) {
      setAviso(problema);
      return;
    }
    setAviso("");
    setLogoNuevo(file);
  };

  const elegirFotos = (event) => {
    const lista = [...(event.target.files || [])];
    event.target.value = "";
    const problema = lista.map((file) => revisarImagen(file)).find(Boolean);
    if (problema) {
      setAviso(problema);
      return;
    }
    setAviso("");
    setFotosNuevas((prev) => [...prev, ...lista].slice(0, 6));
  };

  const empezarNuevo = () => {
    if (busy || subiendo) return;
    setMenuAbierto(false);
    setEstudio(false);
    setVerPagina(false);
    setActivo(null);
    setModo(null);
    setCampaignId(null);
    setMessages([]);
    setText("");
    setPendiente(null);
    setAlta(true);
    setNombreCampana("");
    setContexto("");
    setLogoNuevo(null);
    setFotosNuevas([]);
    setSalida("");
    setAviso("");
  };

  const crearCampana = async (event) => {
    event.preventDefault();
    const nombreNuevo = nombreCampana.trim();
    if (!nombreNuevo || busy) return;
    if (cuentaVencida(user)) {
      setAviso(mensajePago(user));
      return;
    }
    if (salida !== "activa" && salida !== "pausada") {
      setAviso("Elige si la dejas publicada o pausada.");
      return;
    }
    const tope = topeCampanas(user);
    const usadas = campanasPropias(user, db.campaigns);
    if (tope !== null && usadas >= tope) {
      setAviso(`Tu plan permite crear ${tope} ${tope === 1 ? "campaña" : "campañas"}. No puedo guardar otra.`);
      return;
    }
    setBusy(true);
    setAviso("");
    const relato = contexto.trim();
    let slug = slugify(nombreNuevo) || `campana-${Date.now().toString(36)}`;
    if (db.campaigns.some((item) => item.slug === slug)) slug = `${slug}-${String(user.id).slice(0, 4)}`;
    const result = await saveCampaign({
      userId: user.id,
      tipo: "video",
      nombre: nombreNuevo.slice(0, 48),
      slug,
      titular: nombreNuevo.slice(0, 80),
      mensaje: "",
      whatsapp: user.whatsapp || "",
      estado: salida,
      landing: null,
    });
    if (!result.ok) {
      setBusy(false);
      const topeDb = /permite crear (\d+)/i.exec(result.error || "");
      setAviso(topeDb ? `Tu plan permite crear ${topeDb[1]} campañas. Borra una para crear otra.` : "No pude guardar la campaña. Intenta otra vez.");
      return;
    }
    const quedoPausada = salida === "activa" && result.campaign.estado === "pausada";
    const medios = [];
    const subidas = [
      ...(logoNuevo ? [[logoNuevo, "Logo"]] : []),
      ...fotosNuevas.map((file, index) => [file, `Imagen ${index + 1}`]),
    ];
    for (const [file, nombreFoto] of subidas) {
      const subida = await subirMedio(user.id, file, nombreFoto, result.campaign.id);
      if (subida.ok) medios.push({ nombre: subida.nombre, url: subida.url });
    }
    const fallidas = subidas.length - medios.length;
    let texto = `La campaña «${nombreNuevo}» ya está creada. Cuéntame qué ofreces, a quién va dirigida y qué quieres que haga quien entre. Con eso armo la página.`;
    if (medios.length) texto += `\nGuardé ${medios.length === 1 ? "la imagen que subiste" : `las ${medios.length} imágenes que subiste`} en esta campaña; las uso al armar la página.`;
    if (relato) {
      try {
        const response = await pedirIa("landing", {
          pedido: `Nombre de la campaña: ${nombreNuevo}. ${relato}`,
          persona: user.nombre,
          userId: user.id,
          campaignId: result.campaign.id,
          plan: planDeCuenta(user),
          medios,
        });
        const payload = await response.json().catch(() => ({}));
        const landing = payload.landing
          ? { ...payload.landing, tokens: acumularTokens(null, payload.tokens) }
          : null;
        const logoSubido = medios.find((item) => /logo/i.test(item.nombre))?.url;
        if (landing && logoSubido) landing.logo = logoSubido;
        if (!response.ok || !landing?.titulo) {
          texto = payload.error || "La campaña quedó creada, pero no pude armar la página. Cuéntame un poco más en el chat.";
        } else {
          const guardada = await saveCampaign({
            ...result.campaign,
            titular: landing.titulo,
            mensaje: landing.subtitulo || "",
            landing: conBotonWhatsapp(landing),
          });
          texto = guardada.ok
            ? explicarCampana(landing, result.campaign.slug)
            : "La página quedó lista, pero no pude guardarla. Intenta otra vez desde el chat.";
        }
      } catch {
        texto = "La campaña quedó creada, pero no pude conectar con la IA. Sigue en el chat.";
      }
    }
    if (fallidas > 0) texto += `\n${fallidas === 1 ? "Una imagen no se pudo subir" : `${fallidas} imágenes no se pudieron subir`}. Súbelas desde el chat con el clip.`;
    if (quedoPausada) texto += `\nLa dejé en pausa: usted solo puede publicar ${topePublicadas(user)} ${topePublicadas(user) === 1 ? "campaña" : "campañas"} en simultáneo. Pausa otra en Campañas para publicar esta.`;
    setBusy(false);
    const id = crypto.randomUUID();
    const inicio = [{ from: "ia", text: texto }];
    setActivo(id);
    setModo("campana");
    setCampaignId(result.campaign.id);
    setMessages(inicio);
    setAlta(false);
    setNombreCampana("");
    setContexto("");
    setLogoNuevo(null);
    setFotosNuevas([]);
    setSalida("");
    setEstudio(true);
    setVerPagina(false);
    guardarTurno(id, inicio, { modo: "campana", campaignId: result.campaign.id });
  };

  const abrir = (chat) => {
    if (busy || subiendo || (estudio && chat.id === activo)) return;
    setMenuAbierto(false);
    setActivo(chat.id);
    setModo(chat.modo || null);
    setCampaignId(chat.campaignId || null);
    setMessages(chat.messages);
    setText("");
    setPendiente(null);
    setEstudio(true);
    setVerPagina(false);
  };

  const abrirCampana = (campaign) => {
    if (!campaign) return;
    const previo = chats.find((chat) => chat.modo === "campana" && chat.campaignId === campaign.id);
    if (previo) {
      abrir(previo);
      return;
    }
    const id = crypto.randomUUID();
    const inicio = [{ from: "ia", text: textoEdicion(campaign) }];
    setMenuAbierto(false);
    setActivo(id);
    setModo("campana");
    setCampaignId(campaign.id);
    setMessages(inicio);
    setText("");
    setPendiente(null);
    setEstudio(true);
    setVerPagina(false);
    setChats((prev) => [{
      id,
      modo: "campana",
      campaignId: campaign.id,
      title: campaign.nombre || campaign.landing?.titulo || "Campaña",
      updated: Date.now(),
      messages: inicio,
    }, ...prev].slice(0, 40));
  };

  const borrarProyecto = async (item) => {
    const campaign = item?.campaign;
    if (!campaign) return;
    if (!window.confirm(`¿Borrar el proyecto «${item.title}»? También se borran sus contactos.`)) return;
    setMenuProyecto("");
    const result = await removeCampaign(campaign.id);
    if (!result.ok) {
      window.alert("No se pudo borrar el proyecto.");
      return;
    }
    setChats((prev) => prev.filter((chat) => chat.campaignId !== campaign.id));
    if (campaignId === campaign.id) irInicio();
  };

  useEffect(() => {
    if (!listo || params.get("nueva") !== "1") return;
    setParams({}, { replace: true });
    setAlta(true);
    setEstudio(false);
  }, [listo, params, setParams]);

  const campanaPedida = params.get("campana");
  const pedidoAtendido = useRef("");
  useEffect(() => {
    if (!listo || !user || !campanaPedida || pedidoAtendido.current === campanaPedida) return;
    const visibles = user.rol === "admin" || user.rol === "soporte"
      ? db.campaigns
      : db.campaigns.filter((item) => item.userId === user.id);
    const campaign = visibles.find((item) => item.id === campanaPedida);
    if (!campaign) {
      pedidoAtendido.current = campanaPedida;
      setParams({}, { replace: true });
      return;
    }
    pedidoAtendido.current = campanaPedida;
    setParams({}, { replace: true });
    abrirCampana(campaign);
  }, [listo, user, campanaPedida, db.campaigns, chats, setParams]);

  const context = useMemo(() => {
    const campaigns = campaignsFor(user);
    const leads = leadsFor(user);
    const count = (estado) => leads.filter((lead) => lead.estado === estado).length;
    const vendido = leads.reduce((total, lead) => total + (lead.monto || 0), 0);
    const sites = campaigns
      .map((campaign) => `${campaign.nombre}: ${campaign.visitas} visitas, ${campaign.estado}`)
      .join("; ");
    const plan =
      user?.rol === "admin"
        ? "Administrador. Ve los contactos de todas las cuentas."
        : user?.rol === "soporte"
          ? "Soporte. Ve las campañas y los contactos, sin editar cuentas."
          : `${String(user?.membresia || "Contact2me Demo").replace("Contact2me ", "")}. Solo ve sus propios contactos.${
              topeCampanas(user) !== null ? ` Su plan permite crear ${topeCampanas(user)} ${topeCampanas(user) === 1 ? "campaña" : "campañas"} y publicar ${topePublicadas(user)} a la vez. Ahora tiene ${campanasPropias(user, db.campaigns)} creadas y ${campanasPublicadas(user, db.campaigns)} publicadas.` : ""
            }${cuentaVencida(user) ? " Su plan está vencido y pendiente de pago." : ""}`;
    const people = leads
      .slice(0, 40)
      .map((lead) => {
        const campaign = campaigns.find((item) => item.id === lead.campaignId);
        const cuando = new Date(lead.fecha).toLocaleDateString("es-CR");
        const venta = lead.monto > 0 ? ` | venta ${moneda(lead.monto)}` : "";
        return `${lead.nombre} | ${lead.estado} | llegó ${cuando} | ${campaign?.nombre || "sin campaña"}${venta}`;
      })
      .join("\n");

    return [
      `Usuario: ${user?.nombre || "sin nombre"}. Plan: ${plan}`,
      `Campañas: ${sites || "ninguna"}.`,
      campaigns.length
        ? `Contactos por campaña: ${campaigns.slice(0, 12).map((campaign) => `${campaign.nombre} ${leads.filter((lead) => lead.campaignId === campaign.id).length}`).join("; ")}.`
        : "",
      `Contactos: ${leads.length}. Nuevos: ${count("nuevo")}. Contactados: ${count("contactado")}. Cerrados: ${count("cerrado")}.`,
      `Vendido: ${moneda(vendido)}.`,
      "Lista. La fecha es el día en que la persona dejó sus datos:",
      people || "Ninguno.",
      docs.length
        ? `Documentos internos:\n${docs.map((item) => `${item.nombre}: ${String(item.texto || "").slice(0, 1500)}`).join("\n").slice(0, 6000)}`
        : "Sin documentos internos.",
    ].join("\n");
  }, [campaignsFor, leadsFor, user, docs]);

  const elegir = (event) => {
    const lista = [...(event.target.files || [])];
    event.target.value = "";
    if (!lista.length) return;
    if (lista.length === 1) {
      const aviso = revisarImagen(lista[0]);
      if (aviso) return;
      setPendiente((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return { file: lista[0], nombre: nombreSugerido(lista[0]), url: URL.createObjectURL(lista[0]) };
      });
      return;
    }
    setLote((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.url));
      return lista.map((file) => ({ file, nombre: nombreSugerido(file), url: URL.createObjectURL(file) }));
    });
  };

  const quitarLote = (indice) => {
    setLote((prev) => {
      const item = prev[indice];
      if (item?.url) URL.revokeObjectURL(item.url);
      return prev.filter((_, i) => i !== indice);
    });
  };

  const subir = async () => {
    if (!pendiente?.file || subiendo) return;
    setSubiendo(true);
    const actual = enCampana ? db.campaigns.find((item) => item.id === campaignId) : null;
    const destino = actual || paginas.find((item) => item.id === carpeta) || paginas[0];
    const result = await subirMedio(user.id, pendiente.file, pendiente.nombre, destino?.id || null);
    setSubiendo(false);
    if (!result.ok) {
      setMessages((prev) => [...prev, { from: "ia", text: "No se pudo guardar la foto en Multimedia." }]);
      return;
    }
    const nombre = result.nombre;
    if (pendiente?.url) URL.revokeObjectURL(pendiente.url);
    setPendiente(null);
    const id = activo || crypto.randomUUID();
    const next = [
      ...messages,
      { from: "me", text: `Subí la foto «${nombre}».`, image: result.url },
      {
        from: "ia",
        text: actual
          ? `«${nombre}» quedó guardada en esta campaña. Dime qué hago con ella, por ejemplo: «úsala como logo», «ponla en la portada» o «ponla en el producto…».`
          : `«${nombre}» quedó en la carpeta ${destino?.nombre || "Sin página"} de Multimedia.`,
      },
    ];
    setActivo(id);
    setMessages(next);
    setEstudio(true);
    guardarTurno(id, next);
  };

  const subirVarias = async (files) => {
    if (subiendo) return;
    setSubiendo(true);
    const actual = enCampana ? db.campaigns.find((item) => item.id === campaignId) : null;
    const destino = actual || paginas.find((item) => item.id === carpeta) || paginas[0];
    const subidas = [];
    for (const file of files) {
      if (revisarImagen(file)) continue;
      const result = await subirMedio(user.id, file, nombreSugerido(file), destino?.id || null);
      if (result.ok) subidas.push(result.url);
    }
    setSubiendo(false);
    setLote((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.url));
      return [];
    });
    if (!subidas.length) {
      setMessages((prev) => [...prev, { from: "ia", text: "No se pudieron guardar las fotos." }]);
      return;
    }
    const id = activo || crypto.randomUUID();
    const next = [
      ...messages,
      ...subidas.map((url) => ({ from: "me", text: "Subí una foto.", image: url })),
      {
        from: "ia",
        text: actual
          ? `Quedaron ${subidas.length} fotos guardadas en esta campaña. Dime qué hago con ellas.`
          : `Quedaron ${subidas.length} fotos en la carpeta ${destino?.nombre || "Sin página"} de Multimedia.`,
      },
    ];
    setActivo(id);
    setMessages(next);
    setEstudio(true);
    guardarTurno(id, next);
  };

  const send = async (event, extra = {}) => {
    event.preventDefault();
    if (busy || subiendo) return;

    const adjuntas = [];
    const archivos = [...(pendiente ? [pendiente] : []), ...(lote || [])];
    if (archivos.length) {
      setSubiendo(true);
      for (const item of archivos) {
        const subida = await subirMedio(user.id, item.file, item.nombre, campaignId || null);
        if (subida.ok) adjuntas.push(subida.url);
      }
      setSubiendo(false);
      if (pendiente?.url) URL.revokeObjectURL(pendiente.url);
      setPendiente(null);
      setLote((prev) => {
        prev.forEach((item) => URL.revokeObjectURL(item.url));
        return [];
      });
    }

    const question = String(extra.texto ?? text).trim() || (adjuntas.length ? "Usa las imágenes que acabo de subir." : "");
    if (!question) return;

    const modoUsado = extra.modo !== undefined ? extra.modo : modo;
    const campanaUsada = Object.prototype.hasOwnProperty.call(extra, "campaignId") ? extra.campaignId : campaignId;
    if (extra.modo !== undefined) setModo(extra.modo);
    if (Object.prototype.hasOwnProperty.call(extra, "campaignId")) setCampaignId(extra.campaignId);
    setEstudio(true);
    setVerPagina(false);

    const id = activo || crypto.randomUUID();
    const history = [...messages, { from: "me", text: question, image: adjuntas[0] || "", images: adjuntas }];
    const creando = modoUsado === "campana" && !campanaUsada;
    setActivo(id);
    setMessages(history);
    guardarTurno(id, history, creando ? { modo: "campana", campaignId: null } : {});
    setText("");
    setBusy(true);

    let answer = "No pude conectar con el asistente. Intenta otra vez.";
    let creada = null;
    try {
      if (cuentaVencida(user)) {
        answer = mensajePago(user);
      } else if (creando) {
        const tope = topeCampanas(user);
        const usadas = campanasPropias(user, db.campaigns);
        if (tope !== null && usadas >= tope) {
          answer = `Tu plan permite crear ${tope} ${tope === 1 ? "campaña" : "campañas"}. No puedo guardar otra.`;
        } else {
          const response = await pedirIa("landing", {
            pedido: question,
            persona: user.nombre,
            userId: user.id,
            plan: planDeCuenta(user),
          });
          const payload = await response.json().catch(() => ({}));
          const landing = payload.landing
            ? { ...payload.landing, tokens: acumularTokens(null, payload.tokens) }
            : null;
          if (!response.ok || !landing?.titulo) {
            answer = payload.error || "No pude armar la campaña. Cuéntame un poco más qué ofreces.";
          } else {
            let slug = slugify(landing.titulo);
            if (db.campaigns.some((item) => item.slug === slug)) slug = `${slug}-${String(user.id).slice(0, 4)}`;
            const result = await saveCampaign({
              userId: user.id,
              tipo: "video",
              nombre: landing.titulo.slice(0, 48),
              slug,
              titular: landing.titulo,
              mensaje: landing.subtitulo || "",
              whatsapp: user.whatsapp || "",
              estado: "activa",
              landing: conBotonWhatsapp(landing),
            });
            if (!result.ok) {
              answer = /permite crear/i.test(result.error || "")
                ? `Tu plan permite crear ${topeCampanas(user)} campañas. Borra una para crear otra.`
                : "La página quedó lista, pero no pude guardarla en Campañas. Intenta otra vez.";
            } else {
              creada = result.campaign.id;
              answer = explicarCampana(landing, result.campaign.slug);
              if (landing.imagenNota) answer = `${answer}\n${landing.imagenNota}`;
              if (result.campaign.estado === "pausada") {
                answer = `${answer}\nLa dejé en pausa: usted solo puede publicar ${topePublicadas(user)} ${topePublicadas(user) === 1 ? "campaña" : "campañas"} en simultáneo. Pausa otra en Campañas para publicar esta.`;
              }
            }
          }
        }
      } else if (modoUsado === "campana" && campanaUsada) {
        const actual = db.campaigns.find((item) => item.id === campanaUsada);
        if (!actual) {
          answer = "No encontré esa campaña.";
        } else {
          const pideFotos = /foto|imagen|ilustr|visual|banner|hero|portada|galeria|mosaico|equipo/i.test(question);
          const sinPagina = !actual.landing?.titulo;
          const previas = actual.landing?.imagenes || [];
          const medios = await mediosDeCampana(actual.id).catch(() => []);
          const usaSubidas = medios.length > 0 && /subí|subi|subida|última|ultima|esta foto|esta imagen|esa foto|esa imagen|logo/i.test(question);
          const response = await pedirIa("landing", {
            pedido: sinPagina ? `Nombre de la campaña: ${actual.nombre}. ${question}` : question,
            persona: user.nombre,
            userId: user.id,
            campaignId: actual.id,
            regenerar: pideFotos && !usaSubidas,
            plan: planDeCuenta(user),
            medios,
            actual: sinPagina ? null : {
              pedido: actual.landing?.pedido || "",
              marca: actual.landing?.marca || "",
              acento: actual.landing?.acento || "",
              logo: actual.landing?.logo || "",
              orden: actual.landing?.orden || [],
              ocultar: actual.landing?.ocultar || [],
              catalogo: actual.landing?.catalogo || [],
              tituloCatalogo: actual.landing?.tituloCatalogo || "",
              ctaCatalogo: actual.landing?.ctaCatalogo || "",
              datos: actual.landing?.datos || [],
              imagenes: previas,
              kicker: actual.landing?.kicker || "",
              titulo: actual.landing?.titulo || actual.titular || actual.nombre,
              subtitulo: actual.landing?.subtitulo || actual.mensaje || "",
              introduccion: actual.landing?.introduccion || "",
              tituloBeneficios: actual.landing?.tituloBeneficios || "",
              tituloPasos: actual.landing?.tituloPasos || "",
              tituloParaQuien: actual.landing?.tituloParaQuien || "",
              tituloCierre: actual.landing?.tituloCierre || "",
              beneficios: actual.landing?.beneficios || [],
              pasos: actual.landing?.pasos || [],
              paraQuien: actual.landing?.paraQuien || [],
              cierre: actual.landing?.cierre || "",
              prueba: actual.landing?.prueba || "",
              cta: actual.landing?.cta || "",
              fondo: actual.landing?.fondo || "",
              footer: actual.landing?.footer || "",
              banner: Boolean(actual.landing?.banner),
              extras: actual.landing?.extras || {},
              fotosIa: actual.landing?.fotosIa || null,
              bloques: actual.landing?.bloques || [],
              ctaUrl: actual.landing?.ctaUrl || "",
              paginas: actual.landing?.paginas || [],
            },
          });
          const payload = await response.json().catch(() => ({}));
          let landing = payload.landing
            ? { ...payload.landing, tokens: acumularTokens(actual.landing?.tokens, payload.tokens) }
            : null;
          if (!landing && /carrusel/i.test(question) && medios.length && pideUltimas) {
            landing = { ...(actual.landing || {}) };
          }
          const urlPedida = (question.match(/https?:\/\/[^\s,;"']+/g) || [])
            .map((url) => url.replace(/[.,;:!?)]+$/, ""))
            .find((url) => !/youtube|youtu\.be|vimeo/i.test(url));
          const pideUltimas = /(últimas|ultimas|estas|esas|las que sub|acabo de subir|reci[eé]n sub)/i.test(question);
          if (landing) {
            if (/logo/i.test(question) && adjuntas.length && !/(quita|quitar|saca|sacar|elimina|sin)\b[^.]*\blogo/i.test(question)) {
              const primera = /primera/i.test(question);
              const segunda = /segunda/i.test(question);
              landing.logo = primera ? adjuntas[0] : segunda ? (adjuntas[1] || adjuntas[0]) : adjuntas[adjuntas.length - 1];
              if (Array.isArray(landing.imagenes)) {
                landing.imagenes = landing.imagenes.filter((item) => (item?.url || item) !== landing.logo);
              }
            }
            const quitarCarrusel = /(quita|quitar|elimina|saca|borra)\b[^.]*carrusel/i.test(question);
            if (quitarCarrusel) {
              landing.bloques = (Array.isArray(landing.bloques) ? landing.bloques : []).filter((item) => !item.carrusel);
            }
            if (/carrusel/i.test(question) && medios.length && !quitarCarrusel && pideUltimas) {
              const numero = Number((question.match(/(\d+)\s*(?:im[áa]genes|fotos)/i) || [])[1]) || 5;
              const ultimas = medios.slice(-Math.max(1, Math.min(numero, medios.length))).map((item) => item.url);
              const despues = /debajo|despu[eé]s|abajo/i.test(question);
              landing.bloques = [
                ...(Array.isArray(landing.bloques) ? landing.bloques.filter((item) => !item.carrusel) : []),
                {
                  titulo: "",
                  texto: "",
                  imagenes: ultimas,
                  carrusel: true,
                  posicion: despues ? "despues" : "antes",
                  animacion: "",
                  boton: null,
                  fondo: "",
                  alineacion: "",
                },
              ];
            }
            if (/(bot[oó]n|cta)/i.test(question) && urlPedida) landing.ctaUrl = urlPedida;
          }
          if (!landing?.titulo) {
            answer = payload.error || "No pude aplicar el cambio. Dímelo de otra forma.";
          } else {
            const imagenes = landing.imagenes?.length ? landing.imagenes : previas;
            const result = await saveCampaign({
              id: actual.id,
              userId: actual.userId,
              tipo: actual.tipo,
              nombre: actual.nombre || landing.titulo.slice(0, 48),
              slug: actual.slug,
              titular: landing.titulo,
              mensaje: landing.subtitulo || "",
              whatsapp: actual.whatsapp || (botonWhatsappActivo() ? user.whatsapp || "" : ""),
              estado: actual.estado || "activa",
              pixel: actual.pixel || "",
              brevo: actual.brevo || "",
              landing: conBotonWhatsapp({ ...landing, imagenes }),
            });
            const nota = landing.imagenNota ? `\n${landing.imagenNota}` : "";
            answer = !result.ok
              ? "Entendí el cambio, pero no pude guardarlo. Intenta otra vez."
              : sinPagina
                ? `${explicarCampana({ ...landing, imagenes }, actual.slug)}${nota}`
                : `Listo. Actualicé «${landing.titulo}» en Campañas.\nEl enlace sigue siendo ${window.location.origin}/c/${actual.slug}.${nota}\n\nSi algo no quedó como querías, dime el cambio con tus palabras. Por ejemplo: «pon la segunda foto de logo» o «mueve el carrusel debajo del formulario».`;
          }
        }
      } else {
        const response = await pedirIa("chat", {
          context,
          messages: history.map((message) => ({ role: message.from === "me" ? "user" : "model", text: message.text })),
        });
        const payload = await response.json().catch(() => ({}));
        answer = response.ok && payload.text ? payload.text : payload.error || "No pude responder ahora.";
      }
    } catch {
      answer = "No pude conectar con el asistente. Intenta otra vez.";
    }
    if (creada) setCampaignId(creada);
    const next = [...history, { from: "ia", text: answer }];
    setMessages(next);
    guardarTurno(id, next, creada ? { modo: "campana", campaignId: creada } : {});
    setBusy(false);
  };

  const consulta = filtro.trim().toLowerCase();
  const proyectosLista = (() => {
    const conChat = new Map(chats.filter((chat) => chat.campaignId).map((chat) => [chat.campaignId, chat]));
    const items = db.campaigns.filter((campaign) => campaign.userId === user?.id).map((campaign) => ({
      key: `campana-${campaign.id}`,
      title: campaign.landing?.titulo || campaign.nombre || "Campaña",
      slug: campaign.slug || "",
      updated: new Date(campaign.createdAt || 0).getTime() || 0,
      campaign,
      chat: conChat.get(campaign.id) || null,
    }));
    for (const chat of chats) {
      if (!chat.campaignId) {
        items.push({ key: `chat-${chat.id}`, title: chat.title, slug: "", updated: chat.updated || 0, campaign: null, chat });
      }
    }
    return items
      .filter((item) => !consulta || `${item.title} ${item.slug}`.toLowerCase().includes(consulta))
      .sort((a, b) => b.updated - a.updated);
  })();
  const nombre = (user?.nombre || "").split(" ")[0] || "";
  const campanaVista = db.campaigns.find((item) => item.id === campaignId) || null;
  const gastadoTokens = tokensGastados(db.campaigns, user?.id);
  const cupoTokens = topeTokens(user, planes);
  const marcaTokens = (
    <span className="studio-tokens" title="Cupo del plan y tokens gastados">
      {cupoTokens != null ? `${formatoTokens(cupoTokens)} / ${formatoTokens(gastadoTokens)} tokens` : `${formatoTokens(gastadoTokens)} tokens`}
    </span>
  );
  const alTecla = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };
  const fotoPendiente = pendiente && (
    <div className="chat-file">
      {pendiente.url && <img className="chat-file-img" src={pendiente.url} alt="" />}
      <span className="chat-file-nombre">{pendiente.nombre}</span>
      <button
        type="button"
        className="chat-file-quitar"
        onClick={() => {
          if (pendiente.url) URL.revokeObjectURL(pendiente.url);
          setPendiente(null);
        }}
      >
        Quitar
      </button>
    </div>
  );
  const clip = (
    <label className="chat-clip" aria-label="Adjuntar foto">
      <Icon name="image" size={18} />
      <input type="file" accept="image/*" hidden multiple onChange={elegir} disabled={subiendo || busy} />
    </label>
  );
  const enviar = pendiente ? (
    <button className="chat-send" type="button" onClick={subir} disabled={subiendo} aria-label="Subir foto">
      {subiendo ? "…" : "↑"}
    </button>
  ) : null;

  const proyectos = (
    <div className="lovable-projects">
      {proyectosLista.length === 0 ? (
        <p className="lovable-empty">{consulta ? "Ningún proyecto coincide." : "Tus páginas aparecen aquí."}</p>
      ) : (
        proyectosLista.map((item) => {
          const activoItem = item.chat?.id === activo || (item.campaign && item.campaign.id === campaignId);
          return (
            <div key={item.key} className={`lovable-project${activoItem ? " on" : ""}`}>
              <button
                type="button"
                className="lovable-project-open"
                title={item.title}
                onClick={() => {
                  setMenuProyecto("");
                  if (item.chat) abrir(item.chat);
                  else abrirCampana(item.campaign);
                }}
              >
                {item.title}
              </button>
              {item.campaign && (
                <button
                  type="button"
                  className="lovable-project-dots"
                  aria-label={`Opciones de ${item.title}`}
                  onClick={() => setMenuProyecto((actual) => (actual === item.key ? "" : item.key))}
                >
                  ⋯
                </button>
              )}
              {item.campaign && menuProyecto === item.key && (
                <div className="lovable-project-drop" role="menu">
                  <button type="button" role="menuitem" onClick={() => borrarProyecto(item)}>
                    Borrar proyecto
                  </button>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );

  const enlacePublico = campanaVista?.slug ? `${window.location.origin}/c/${campanaVista.slug}` : "";
  const marcarNota = (texto) => {
    setNotaBarra(texto);
    window.setTimeout(() => setNotaBarra((actual) => (actual === texto ? "" : actual)), 1600);
  };
  const copiarEnlace = async () => {
    if (!enlacePublico) return;
    try {
      await navigator.clipboard.writeText(enlacePublico);
      marcarNota("Enlace copiado");
    } catch {
      marcarNota("No se pudo copiar");
    }
  };
  const compartir = async () => {
    if (!enlacePublico) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: campanaVista?.nombre || "Campaña", url: enlacePublico });
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }
    copiarEnlace();
  };
  const publicar = async () => {
    if (!campanaVista?.landing?.titulo || publicando) return;
    if (campanaVista.estado === "pausada") {
      setPublicando(true);
      const result = await saveCampaign({
        id: campanaVista.id,
        userId: campanaVista.userId,
        tipo: campanaVista.tipo,
        nombre: campanaVista.nombre,
        slug: campanaVista.slug,
        titular: campanaVista.titular || "",
        mensaje: campanaVista.mensaje || "",
        whatsapp: campanaVista.whatsapp || "",
        estado: "activa",
        pixel: campanaVista.pixel || "",
        brevo: campanaVista.brevo || "",
        landing: campanaVista.landing,
      });
      setPublicando(false);
      if (!result.ok) {
        marcarNota("No se pudo publicar");
        return;
      }
    }
    if (enlacePublico) window.open(enlacePublico, "_blank", "noopener");
    marcarNota("Publicada");
  };

  if (!estudio) {
    return (
      <div className={`page chat-page lovable${alta ? " creando" : ""}${menuAbierto ? " menu-abierto" : ""}`}>
        {menuAbierto && (
          <button type="button" className="lovable-scrim" aria-label="Cerrar proyectos" onClick={() => setMenuAbierto(false)} />
        )}
        <aside className="lovable-side" aria-label="Proyectos">
          <Link to="/app" className="lovable-brand">
            <Mark size={28} />
            <strong>c2-me.app</strong>
          </Link>
          <nav className="lovable-nav">
            <button type="button" onClick={salir}>
              <Icon name="back" size={16} />
              Volver
            </button>
            <button type="button" className={alta ? "on" : ""} onClick={empezarNuevo}>
              <Icon name="plus" size={16} />
              Nuevo
            </button>
            <button type="button" className={buscando ? "on" : ""} onClick={() => setBuscando((valor) => !valor)}>
              <Icon name="search" size={16} />
              Buscar
            </button>
          </nav>
          {buscando && (
            <input
              className="lovable-search"
              value={filtro}
              onChange={(event) => setFiltro(event.target.value)}
              placeholder="Buscar proyecto"
              aria-label="Buscar proyecto"
              autoFocus
            />
          )}
          <p className="lovable-label">Proyectos</p>
          {proyectos}
          <button
            type="button"
            className="lovable-user"
            onClick={(event) => {
              window.dispatchEvent(new CustomEvent("c2m-cuenta", { detail: { rect: event.currentTarget.getBoundingClientRect() } }));
            }}
          >
            {user?.fotoUrl ? <img src={user.fotoUrl} alt="" /> : <Mark size={28} />}
            <span>{user?.nombre || "Tu cuenta"}</span>
          </button>
        </aside>

        <main className="lovable-main">
          <button type="button" className="lovable-menu" onClick={() => setMenuAbierto(true)} aria-label="Abrir proyectos">
            <Icon name="menu" size={20} />
          </button>
          {alta ? (
            <>
              <h1>¿Estás listo para CREAR TU CAMPAÑA?</h1>
              <p className="lovable-lead">Listo, entonces vamos…</p>
              {cuentaVencida(user) && <p className="lovable-aviso">{mensajePago(user)}</p>}
              <form className="lovable-box" onSubmit={crearCampana}>
                <label className="lovable-field">
                  <span>Nombre</span>
                  <input
                    value={nombreCampana}
                    onChange={(event) => setNombreCampana(event.target.value.slice(0, 48))}
                    placeholder="Nombre de la campaña"
                    aria-label="Nombre de la campaña"
                    autoFocus
                    disabled={busy}
                  />
                </label>
                <label className="lovable-field">
                  <span>Escribe aquí el prompt más detallado según tu idea de landing</span>
                  <div className="lovable-guia">
                    <p>¿Qué quieres que tenga tu landing, cómo quieres que se vea? ¿Tienes alguna landing de referencia?</p>
                    <p>
                      Sé específico, tómate tu tiempo y detalla: qué objetivo tiene tu landing, qué esperas como resultado, qué vendes,
                      qué quieres convertir, cuáles son los colores que representan tu marca o los que deseas en tu landing, cuáles son
                      los links de pago. ¿Quieres publicar videos? Menciónalo también y coloca los links de los videos que deseas publicar.
                    </p>
                    <p>Es decir, sé muy específico. <strong>Recuerda que de esto depende el éxito de tu landing y tu campaña.</strong></p>
                  </div>
                  <textarea
                    value={contexto}
                    onChange={(event) => setContexto(event.target.value)}
                    placeholder="Ej.: Quiero una landing para vender mi curso de repostería. Objetivo: que dejen sus datos y paguen. Colores: rosado y café. Link de pago: https://… Video: https://youtube.com/… Referencia: https://…"
                    aria-label="Prompt de tu landing"
                    rows={8}
                    disabled={busy}
                  />
                  <small>Sin límite de caracteres. Si lo dejas vacío, la campaña se crea igual y sigues en el chat.</small>
                </label>
                <div className="lovable-subidas">
                  <label className={logoNuevo ? "lovable-subir on" : "lovable-subir"}>
                    <input type="file" accept="image/*" onChange={elegirLogo} disabled={busy} />
                    <Icon name="plus" size={14} />
                    <span>{logoNuevo ? `Logo: ${logoNuevo.name}` : "Subir logo"}</span>
                  </label>
                  <label className={fotosNuevas.length ? "lovable-subir on" : "lovable-subir"}>
                    <input type="file" accept="image/*" multiple onChange={elegirFotos} disabled={busy} />
                    <Icon name="plus" size={14} />
                    <span>
                      {fotosNuevas.length
                        ? `${fotosNuevas.length} ${fotosNuevas.length === 1 ? "foto elegida" : "fotos elegidas"}`
                        : "Subir fotos"}
                    </span>
                  </label>
                  {(previaLogo || previasFotos.length > 0) && (
                    <div className="lovable-prevs">
                      {previaLogo && <img className="lovable-prev" src={previaLogo} alt="Logo" />}
                      {previasFotos.map((url, index) => (
                        <img key={index} className="lovable-prev" src={url} alt="" />
                      ))}
                    </div>
                  )}
                  {(logoNuevo || fotosNuevas.length > 0) && (
                    <button type="button" className="lovable-quitar" onClick={() => { setLogoNuevo(null); setFotosNuevas([]); }} disabled={busy}>
                      Quitar
                    </button>
                  )}
                  <small>Opcional. Las fotos quedan como Imagen 1, Imagen 2… para que las nombres en el texto. Sin fotos, la IA las crea.</small>
                </div>
                <div className="lovable-salida">
                  <span>¿La dejas publicada o pausada?</span>
                  <div>
                    <button type="button" className={salida === "activa" ? "on" : ""} onClick={() => setSalida("activa")} disabled={busy}>
                      Publicada
                    </button>
                    <button type="button" className={salida === "pausada" ? "on" : ""} onClick={() => setSalida("pausada")} disabled={busy}>
                      Pausada
                    </button>
                  </div>
                </div>
                {aviso && <p className="lovable-aviso">{aviso}</p>}
                <div className="lovable-actions">
                  <button className="lovable-cancel" type="button" onClick={irInicio} disabled={busy}>
                    Cancelar
                  </button>
                  <button className="lovable-start" type="submit" disabled={busy || !nombreCampana.trim() || (salida !== "activa" && salida !== "pausada")}>
                    {busy ? (contexto.trim() ? "Armando la página…" : "Guardando…") : "Crear campaña"}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <>
              <h1>{nombre ? `¿Qué creamos, ${nombre}?` : "¿Qué creamos?"}</h1>
              <p className="lovable-lead">Pulsa Nuevo y crea la campaña. Después seguimos en el chat.</p>
              <button type="button" className="lovable-start" onClick={empezarNuevo}>
                <Icon name="plus" size={18} />
                Nuevo
              </button>
            </>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className={verPagina ? "page chat-page chat-studio ver-pagina" : "page chat-page chat-studio"}>
      <section className="studio-chat" aria-label="Chat">
        <header className="studio-chat-head">
          <button type="button" className="studio-back" onClick={irInicio}>
            <Icon name="back" size={18} />
            Volver
          </button>
          {marcaTokens}
          <button type="button" className="studio-switch" onClick={() => setVerPagina(true)}>
            Vista previa
          </button>
        </header>
        <div className="chat-log" ref={logRef}>
          {messages.map((message, index) => (
            <p key={index} className={message.from === "me" ? "bubble mine" : "bubble"}>
              {Array.isArray(message.images) && message.images.length > 0
                ? message.images.map((url) => <img key={url} src={url} alt="" />)
                : message.image && <img src={message.image} alt="" />}
              {sinLineaTokens(message.text)}
            </p>
          ))}
          {busy && <p className="bubble pending">Generando… si pide imágenes puede tardar.</p>}
        </div>
        <form className="chat-composer" onSubmit={send}>
          {fotoPendiente}
          {lote.length > 0 && (
            <div className="chat-lote">
              {lote.map((item, index) => (
                <span key={index} className="chat-lote-item">
                  <img src={item.url} alt="" />
                  <button type="button" onClick={() => quitarLote(index)} aria-label="Quitar foto">×</button>
                </span>
              ))}
              <button type="button" className="chat-lote-subir" onClick={() => subirVarias(lote.map((item) => item.file))} disabled={subiendo}>
                {subiendo ? "Subiendo…" : `Subir ${lote.length}`}
              </button>
            </div>
          )}
          {subiendo && <span className="chat-subiendo">Subiendo…</span>}
          <div className="chat-dock">
            {clip}
            <textarea
              ref={areaRef}
              rows={1}
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={alTecla}
              placeholder={campaignId ? "Dime qué quieres cambiar" : "Describe la página"}
              disabled={busy || subiendo}
            />
            <button
              className="chat-send"
              type="submit"
              disabled={busy || subiendo || (!text.trim() && !pendiente && lote.length === 0)}
              aria-label="Enviar"
            >
              ↑
            </button>
          </div>
        </form>
      </section>

      <section
        className="studio-preview"
        aria-label="Vista previa"
        style={fondoPagina(campanaVista?.landing) ? { background: fondoPagina(campanaVista.landing) } : undefined}
      >
        <header className="studio-preview-bar">
          <div className="preview-left">
            <button type="button" className="studio-back" onClick={cerrarVista}>
              <Icon name="back" size={16} />
              Volver
            </button>
            <span className="preview-pill">
              <Icon name="globe" size={15} />
              Vista previa
            </span>
            <button type="button" className="preview-icon" onClick={copiarEnlace} disabled={!enlacePublico} aria-label="Copiar enlace">
              <Icon name="copy" size={16} />
            </button>
            <button type="button" className="studio-switch" onClick={cerrarVista}>
              Chat
            </button>
            {marcaTokens}
          </div>
          <div className="preview-center">
            <button
              type="button"
              className={anchoMovil ? "preview-icon on" : "preview-icon"}
              onClick={() => setAnchoMovil((valor) => !valor)}
              aria-label={anchoMovil ? "Ver en escritorio" : "Ver en teléfono"}
            >
              <Icon name="monitor" size={16} />
            </button>
            <button type="button" className="preview-icon" onClick={() => setVistaClave((valor) => valor + 1)} aria-label="Actualizar vista">
              <Icon name="refresh" size={16} />
            </button>
            <select className="preview-page" aria-label="Página" value="inicio" onChange={() => {}}>
              <option value="inicio">{campanaVista?.landing?.titulo || campanaVista?.nombre || "Página de inicio"}</option>
            </select>
            <a
              className="preview-icon"
              href={enlacePublico || undefined}
              target="_blank"
              rel="noreferrer"
              aria-label="Abrir la página"
              aria-disabled={!enlacePublico}
              onClick={(event) => { if (!enlacePublico) event.preventDefault(); }}
            >
              <Icon name="external" size={15} />
            </a>
          </div>
          <div className="preview-actions">
            <button type="button" className="preview-share" onClick={compartir} disabled={!enlacePublico}>
              {notaBarra || "Compartir"}
            </button>
            <Link className="preview-upgrade" to="/app/suscripciones">
              <Icon name="bolt" size={14} />
              Mejorar plan
            </Link>
            <button type="button" className="preview-publish" onClick={publicar} disabled={!campanaVista?.landing?.titulo || publicando}>
              {publicando ? "Publicando…" : campanaVista?.landing?.titulo && campanaVista.estado !== "pausada" ? "Publicada" : "Publicar"}
            </button>
          </div>
        </header>
        <div className={anchoMovil ? "studio-frame movil" : "studio-frame"} key={vistaClave}>
          {campanaVista?.landing?.titulo ? (
            <div
              className="public with-landing studio-public"
              style={fondoPagina(campanaVista.landing) ? { background: fondoPagina(campanaVista.landing) } : undefined}
            >
              <div className="public-wrap">
                <Landing
                  landing={campanaVista.landing}
                  person={{
                    nombre: user?.nombre || "",
                    instagram: user?.instagram || "",
                    facebook: user?.facebook || "",
                    tiktok: user?.tiktok || "",
                  }}
                  whatsapp={campanaVista.whatsapp || user?.whatsapp || ""}
                >
                  <FormularioLanding landing={campanaVista.landing} disabled />
                </Landing>
              </div>
            </div>
          ) : (
            <div className="studio-wait">
              <p>{busy ? "Estoy armando la página. La vista previa aparece aquí." : "La vista previa de la página aparece aquí en cuanto quede lista."}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
