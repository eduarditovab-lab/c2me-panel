import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { pedirIa } from "../lib/ia";
import { slugify, useStore } from "../store";
import { useI18n } from "../i18n";
import { Back } from "../shell";
import { Icon } from "../icons";
import Landing from "./Landing";
import PhoneCard from "./PhoneCard";
import { nombreSugerido, revisarImagen, subirMedio, urlMedio } from "../lib/medios";
import { campanasPropias, topeCampanas } from "../lib/planes";
import TelefonoPais from "../lib/TelefonoPais";

function paginaVacia() {
  return {
    titulo: "",
    subtitulo: "",
    servicios: "",
    videoUrl: "",
    boton: "",
    botonUrl: "",
    imagenBanner: "",
    imagenIzquierda: "",
    imagenDerecha: "",
  };
}

function paginasBase() {
  return {
    bienvenida: paginaVacia(),
    agradecimiento: paginaVacia(),
    producto: { ...paginaVacia(), revelacion1: "", revelacion2: "", revelacion3: "", revelacionBoton: "", graciasVideo: "" },
    negocio: { ...paginaVacia(), exito1: "", exito2: "", exito3: "", exitoBoton: "", graciasVideo: "" },
  };
}

function unirPaginas(guardadas) {
  const base = paginasBase();
  if (!guardadas || typeof guardadas !== "object") return base;
  Object.keys(base).forEach((clave) => {
    base[clave] = { ...base[clave], ...(guardadas[clave] || {}) };
  });
  return base;
}

function leerBorrador(clave) {
  try {
    return JSON.parse(localStorage.getItem(clave) || "null");
  } catch {
    return null;
  }
}

const empty = {
  tipo: "video",
  nombre: "",
  slug: "",
  titular: "",
  mensaje: "",
  whatsapp: "",
  estado: "activa",
  pixel: "",
  brevo: "",
  brevoLista: "",
  resenas: "",
  correoCampana: "",
  empresa: "",
  direccionEmpresa: "",
  pagoUrl: "",
  instagram: "",
  facebook: "",
  linkedin: "",
  tiktok: "",
  calendly: "",
  web: "",
  landing: null,
  paginas: paginasBase(),
};

function Secciones({ hoja, setHoja, tipo, paginas, setPagina }) {
  const hojas = tipo === "audiencia"
    ? [["bienvenida", "Bienvenida"], ["agradecimiento", "Agradecimiento"]]
    : [["bienvenida", "Bienvenida"], ["producto", "Producto"], ["negocio", "Negocio"]];
  const activa = hojas.some(([clave]) => clave === hoja) ? hoja : "bienvenida";
  const pagina = { ...paginaVacia(), ...(paginas?.[activa] || {}) };
  const campo = (nombre, etiqueta, extra) => (
    <label className="field" key={nombre}>
      {etiqueta}
      <input value={pagina[nombre] || ""} onChange={(event) => setPagina(activa, nombre, event.target.value)} {...extra} />
    </label>
  );

  return (
    <div className="stack">
      <div className="type-switch">
        {hojas.map(([clave, etiqueta]) => (
          <button key={clave} type="button" className={activa === clave ? "on" : ""} onClick={() => setHoja(clave)}>
            {etiqueta}
          </button>
        ))}
      </div>
      <div className="settings-grid">
        {campo("titulo", "Título del banner")}
        {campo("subtitulo", "Subtítulo")}
        <label className="field wide">
          Servicios, uno por línea
          <textarea rows={3} value={pagina.servicios || ""} onChange={(event) => setPagina(activa, "servicios", event.target.value)} />
        </label>
        {campo("videoUrl", "Video", { placeholder: "YouTube o Vimeo" })}
        {campo("boton", "Texto del botón")}
        {campo("botonUrl", "Enlace del botón", { placeholder: "https://" })}
        {campo("imagenBanner", "Imagen del banner", { placeholder: "https://" })}
        {campo("imagenIzquierda", "Imagen columna izquierda", { placeholder: "https://" })}
        {campo("imagenDerecha", "Imagen columna derecha", { placeholder: "https://" })}
        {activa === "producto" && (
          <>
            {campo("revelacion1", "Video 1 de la zona de revelación")}
            {campo("revelacion2", "Video 2")}
            {campo("revelacion3", "Video 3")}
            {campo("revelacionBoton", "Enlace del botón de revelación")}
            {campo("graciasVideo", "Video de agradecimiento")}
          </>
        )}
        {activa === "negocio" && (
          <>
            {campo("exito1", "Video 1 de la zona de éxito")}
            {campo("exito2", "Video 2")}
            {campo("exito3", "Video 3")}
            {campo("exitoBoton", "Enlace del botón de éxito")}
            {campo("graciasVideo", "Video de agradecimiento")}
          </>
        )}
      </div>
    </div>
  );
}

function CampaignForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, db, saveCampaign, removeCampaign } = useStore();
  const { t } = useI18n();
  const existing = id ? db.campaigns.find((item) => String(item.id) === id) : null;
  const [form, setForm] = useState(() => {
    if (existing) {
      return {
        ...empty,
        ...existing,
        pixel: existing.pixel || "",
        brevo: existing.brevo || "",
        paginas: unirPaginas(existing.landing?.paginas),
      };
    }
    const borrador = leerBorrador("c2m-borrador-nueva");
    return {
      ...empty,
      ...(borrador?.form || {}),
      paginas: unirPaginas(borrador?.form?.paginas),
    };
  });
  const [pedido, setPedido] = useState(() => existing?.landing?.pedido || (!existing ? leerBorrador("c2m-borrador-nueva")?.pedido : "") || "");
  const [armando, setArmando] = useState(false);
  const [copied, setCopied] = useState(false);
  const [comoCliente, setComoCliente] = useState(false);
  const [error, setError] = useState("");
  const [guardado, setGuardado] = useState(false);
  const [biblioteca, setBiblioteca] = useState([]);
  const [fotos, setFotos] = useState(() => existing?.landing?.imagenes || (!existing ? leerBorrador("c2m-borrador-nueva")?.fotos : []) || []);
  const [hoja, setHoja] = useState("bienvenida");
  const [fotoPendiente, setFotoPendiente] = useState(null);
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const [sueltas, setSueltas] = useState([]);
  const [marcaFotos, setMarcaFotos] = useState(0);
  const duenoId = form.userId || user?.id;

  useEffect(() => {
    if (!duenoId) return undefined;
    let activo = true;
    supabase
      .from("archivos")
      .select("*")
      .eq("user_id", duenoId)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        if (!activo) return;
        setBiblioteca(
          (data || []).filter((item) => (form.id ? item.campaign_id === form.id : sueltas.includes(item.id)))
        );
      });
    return () => {
      activo = false;
    };
  }, [duenoId, form.id, sueltas, marcaFotos]);

  useEffect(() => {
    const clave = `c2m-borrador-${id || "nueva"}`;
    const timer = window.setTimeout(() => {
      localStorage.setItem(clave, JSON.stringify({ form, pedido, fotos }));
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [form, pedido, fotos, id]);

  if (id && !existing) {
    return (
      <div className="page">
        <Back to="/app/campanas" label="Campañas" />
        <div className="empty">
          <h2>No encontramos esa campaña</h2>
        </div>
      </div>
    );
  }

  if (existing && user.rol === "cliente" && existing.userId !== user.id) {
    return (
      <div className="page">
        <Back to="/app/campanas" label="Campañas" />
        <div className="empty">
          <h2>Esta campaña no es tuya</h2>
        </div>
      </div>
    );
  }

  const set = (key, value) => {
    setGuardado(false);
    setForm((prev) => ({ ...prev, [key]: value }));
  };
  const setPagina = (clave, campo, valor) => {
    setGuardado(false);
    setForm((prev) => ({
      ...prev,
      paginas: {
        ...(prev.paginas || paginasBase()),
        [clave]: { ...(prev.paginas?.[clave] || {}), [campo]: valor },
      },
    }));
  };
  const owner = db.users.find((person) => person.id === (form.userId || user.id)) || user;
  const cambioElPedido = Boolean(form.landing) && pedido.trim() !== (form.landing.pedido || "");

  const aplicarFotos = (next) => {
    const elegidas = next.slice(0, 4);
    setFotos(elegidas);
    setForm((prev) =>
      prev.landing
        ? { ...prev, landing: { ...prev.landing, imagenes: elegidas, imagenNota: elegidas.length ? "" : prev.landing.imagenNota } }
        : prev
    );
  };

  const elegirFoto = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    const aviso = revisarImagen(file);
    if (aviso && aviso !== "Elige una imagen.") {
      setError(aviso);
      return;
    }
    if (!file) return;
    setError("");
    setFotoPendiente({ file, nombre: nombreSugerido(file) });
  };

  const confirmarFoto = async () => {
    if (!fotoPendiente?.file) return;
    setSubiendoFoto(true);
    setError("");
    const result = await subirMedio(duenoId, fotoPendiente.file, fotoPendiente.nombre, form.id || null);
    setSubiendoFoto(false);
    if (!result.ok) {
      setError("No se pudo subir la foto.");
      return;
    }
    if (!form.id && result.id) setSueltas((prev) => [...prev, result.id]);
    aplicarFotos([...fotos, { url: result.url, nombre: result.nombre, origen: "subida" }]);
    setFotoPendiente(null);
    setMarcaFotos((valor) => valor + 1);
  };

  const armar = async () => {
    if (pedido.trim().length < 8) {
      setError("Escribe un poco más. Con «vendo motos» alcanza para armar la página.");
      return;
    }
    setArmando(true);
    setError("");
    try {
      const response = await pedirIa("landing", {
        pedido: pedido.trim(),
        persona: owner.nombre || user.nombre,
        userId: duenoId,
        campaignId: form.id || null,
        fotos,
        plan: { nombre: String(owner.membresia || user.membresia || "Demo").replace("Contact2me ", "") },
        actual: form.landing?.titulo ? { ...form.landing, imagenes: fotos } : null,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.landing) {
        setError(payload.error || "No se pudo armar la página.");
        return;
      }
      const landing = payload.landing;
      const imagenes = Array.isArray(landing.imagenes) ? landing.imagenes : [];
      setFotos(imagenes);
      if (!form.id) {
        const ids = imagenes.map((item) => item.id).filter(Boolean);
        if (ids.length) setSueltas((prev) => [...new Set([...prev, ...ids])]);
      }
      setMarcaFotos((valor) => valor + 1);
      setForm((prev) => ({
        ...prev,
        landing,
        titular: landing.titulo,
        mensaje: landing.subtitulo || prev.mensaje,
        nombre: prev.nombre || landing.titulo.slice(0, 48),
        slug: prev.slug || slugify(prev.nombre || landing.titulo),
      }));
    } catch {
      setError("No se pudo conectar para armar la página.");
    } finally {
      setArmando(false);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    const propias = campanasPropias(user, db.campaigns);
    const tope = topeCampanas(user);
    if (!form.id && tope !== null && propias >= tope) {
      setError(`Este plan permite ${tope} ${tope === 1 ? "campaña" : "campañas"}.`);
      return;
    }
    if (form.id && user.rol !== "admin" && form.userId && form.userId !== user.id) {
      setError("Solo puedes editar tus campañas.");
      return;
    }
    const tieneSeccion = Object.values(form.paginas || {}).some((pagina) => String(pagina?.titulo || "").trim());
    const nombre = form.nombre.trim() || form.landing?.titulo || "";
    let slug = slugify(form.slug || nombre);
    if (!nombre || !slug) {
      setError("Ponle un nombre a la campaña.");
      return;
    }
    if (!form.landing && !form.titular.trim() && !tieneSeccion) {
      setError("Arma la página, escribe un titular o completa una sección.");
      return;
    }
    const mismoNombre = db.campaigns.some((item) => item.userId === (form.userId || user.id) && item.id !== form.id && item.nombre.trim().toLowerCase() === nombre.trim().toLowerCase());
    if (mismoNombre) {
      setError("Ya tienes una campaña con ese nombre.");
      return;
    }
    const taken = db.campaigns.some((item) => item.slug === slug && item.id !== form.id);
    if (taken) slug = `${slug}-${String(user.id).slice(0, 4)}`;
    setError("");
    const paginas = form.paginas || paginasBase();
    const landing = form.landing?.titulo
      ? { ...form.landing, pedido: pedido.trim() || form.landing.pedido, imagenes: fotos, paginas }
      : { ...(form.landing || {}), paginas, pedido: pedido.trim() };
    const result = await saveCampaign({
      id: form.id,
      userId: form.userId || user.id,
      tipo: form.tipo || "video",
      nombre,
      slug,
      titular: landing?.titulo || form.titular || form.paginas?.bienvenida?.titulo || "",
      mensaje: landing?.subtitulo || form.mensaje || form.paginas?.bienvenida?.subtitulo || "",
      whatsapp: form.whatsapp,
      estado: form.estado,
      visitas: form.visitas || 0,
      pixel: form.pixel || "",
      brevo: form.brevo || "",
      brevoLista: form.brevoLista || "",
      resenas: form.resenas || "",
      correoCampana: form.correoCampana || "",
      empresa: form.empresa || "",
      direccionEmpresa: form.direccionEmpresa || "",
      pagoUrl: form.pagoUrl || "",
      instagram: form.instagram || "",
      facebook: form.facebook || "",
      linkedin: form.linkedin || "",
      tiktok: form.tiktok || "",
      calendly: form.calendly || "",
      web: form.web || "",
      landing,
    });
    if (!result.ok) {
      setGuardado(false);
      setError("No se pudo guardar. Prueba con otro enlace.");
      return;
    }
    if (sueltas.length) {
      await supabase.from("archivos").update({ campaign_id: result.campaign.id }).in("id", sueltas);
      setSueltas([]);
    }
    setForm((prev) => ({ ...prev, id: result.campaign.id, slug: result.campaign.slug, landing }));
    if (!form.id) localStorage.removeItem("c2m-borrador-nueva");
    setGuardado(true);
    if (!form.id) navigate(`/app/campanas/${result.campaign.id}`);
  };

  const copy = async () => {
    const url = `${window.location.origin}/c/${form.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="page">
      <Back to="/app/campanas" label="Campañas" />
      <header className="page-head">
        <div>
          <p className="eyebrow">{existing ? t("editar") : t("nuevaCampana")}</p>
          <h1>{form.nombre || t("laPagina")}</h1>
          {topeCampanas(user) !== null && (
            <p className="muted">
              {campanasPropias(user, db.campaigns)}/{topeCampanas(user)}
            </p>
          )}
        </div>
        {existing?.slug && (
          <button type="button" className="btn line slim" onClick={() => setComoCliente(true)}>
            Ver como cliente
          </button>
        )}
      </header>

      {comoCliente && (
        <div className="client-view" role="dialog" aria-label="Vista del cliente" onClick={() => setComoCliente(false)}>
          <div className="client-view-box" onClick={(event) => event.stopPropagation()}>
            <iframe src={`/c/${existing.slug}`} title="Página como la ve el cliente" />
            <div className="client-view-bar">
              <a className="btn line slim" href={`/c/${existing.slug}`} target="_blank" rel="noreferrer">Abrir en otra pestaña</a>
              <button type="button" className="btn primary slim" onClick={() => setComoCliente(false)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}

      <form className="stack campaign-work" onSubmit={save}>
        <section className="panel stack">
          <div>
            <h2>Qué vendes</h2>
            <p className="muted">
              Escríbelo como se lo dirías a un cliente: qué es, para quién y qué pasa cuando te escriben.
            </p>
          </div>
          <label className="field">
            Descripción
            <textarea
              rows={5}
              value={pedido}
              onChange={(event) => setPedido(event.target.value)}
              placeholder="Doy una clase de una hora para vendedores que no cierran. Son 20 dólares, por Zoom, y al final les escribo por WhatsApp."
            />
          </label>
          <div className="stack">
            <div>
              <h2>Fotos</h2>
              <p className="muted">
                Carpeta en Multimedia: <span className="folder-name">{form.nombre.trim() || "Esta página"}</span>. Solo se ven las de esta página. Si no eliges ninguna, la IA crea la portada y la guarda en esa carpeta.
              </p>
            </div>
            {biblioteca.length > 0 && (
              <div className="photo-pick">
                {biblioteca.map((archivo) => {
                  const url = urlMedio(archivo.ruta);
                  const activa = fotos.some((item) => item.url === url);
                  return (
                    <button
                      key={archivo.id}
                      type="button"
                      className={activa ? "on" : ""}
                      onClick={() =>
                        aplicarFotos(
                          activa
                            ? fotos.filter((item) => item.url !== url)
                            : [...fotos, { url, nombre: archivo.nombre, origen: "subida" }]
                        )
                      }
                    >
                      <img src={url} alt="" />
                      <small>{archivo.nombre}</small>
                    </button>
                  );
                })}
              </div>
            )}
            {fotoPendiente ? (
              <div className="stack">
                <label className="field">
                  Nombre de la foto
                  <input
                    value={fotoPendiente.nombre}
                    onChange={(event) =>
                      setFotoPendiente((prev) => ({ ...prev, nombre: event.target.value.slice(0, 80) }))
                    }
                  />
                </label>
                <div className="actions">
                  <button className="btn primary" type="button" onClick={confirmarFoto} disabled={subiendoFoto}>
                    {subiendoFoto ? "Subiendo..." : "Guardar en Multimedia"}
                  </button>
                  <button className="btn line" type="button" onClick={() => setFotoPendiente(null)} disabled={subiendoFoto}>
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <label className="btn line">
                <Icon name="image" size={18} />
                Subir foto
                <input type="file" accept="image/*" hidden onChange={elegirFoto} />
              </label>
            )}
          </div>
          <button className="btn primary" type="button" onClick={armar} disabled={armando || subiendoFoto}>
            {armando ? "Armando la página..." : form.landing ? "Armar de nuevo" : "Armar la página"}
          </button>
          {error && <p className="form-error">{error}</p>}
          {cambioElPedido && (
            <p className="muted">Cambiaste el texto. Arma la página otra vez para actualizar la vista.</p>
          )}
        </section>

        <aside className="campaign-preview">
          <div className="panel-head">
            <h2>Así se verá</h2>
            <span className="muted">{form.landing?.titulo ? "Se publica al guardar" : "La tarjeta"}</span>
          </div>
          {form.landing?.imagenNota && <p className="muted">{form.landing.imagenNota}</p>}
          {form.landing?.titulo ? (
            <div className="landing-frame" style={form.landing?.fondo ? { background: form.landing.fondo } : undefined}>
              <Landing landing={form.landing} person={owner} whatsapp={form.whatsapp || owner.whatsapp}>
                <div className="stack">
                  <label className="field">
                    Nombre
                    <input disabled placeholder="El visitante escribe aquí" />
                  </label>
                  <label className="field">
                    Correo
                    <input disabled placeholder="correo@ejemplo.com" />
                  </label>
                  <label className="field">
                    Teléfono
                    <TelefonoPais disabled value="" onChange={() => {}} />
                  </label>
                  <button className="btn primary landing-cta" type="button" disabled>
                    {form.landing.cta || "Quiero que me contacten"}
                  </button>
                </div>
              </Landing>
            </div>
          ) : (
            <PhoneCard
              person={{
                ...owner,
                titular: form.titular || owner.titular,
                whatsapp: form.whatsapp || owner.whatsapp,
              }}
            >
              {form.mensaje && <p className="campaign-note">{form.mensaje}</p>}
            </PhoneCard>
          )}
        </aside>

        <section className="panel stack">
          <h2>El enlace</h2>
          <div className="type-switch">
            <button type="button" className={form.tipo === "video" ? "on" : ""} onClick={() => { set("tipo", "video"); setHoja("bienvenida"); }}>
              Video
            </button>
            <button
              type="button"
              className={form.tipo === "audiencia" ? "on" : ""}
              onClick={() => { set("tipo", "audiencia"); setHoja("bienvenida"); }}
            >
              Audiencia
            </button>
          </div>
          <p className="muted">
            {form.tipo === "audiencia"
              ? "Audiencia: bienvenida y agradecimiento."
              : "Video: bienvenida, producto y negocio."}{" "}
            El borrador se guarda en este navegador.
          </p>
          <Secciones hoja={hoja} setHoja={setHoja} tipo={form.tipo} paginas={form.paginas} setPagina={setPagina} />
          <div className="settings-grid">
            <label className="field">
              Nombre interno
              <input
                value={form.nombre}
                onChange={(event) => {
                  const nombre = event.target.value;
                  setForm((prev) => ({
                    ...prev,
                    nombre,
                    slug: prev.id ? prev.slug : slugify(nombre),
                  }));
                }}
                required
              />
            </label>
            <label className="field">
              Enlace
              <input value={form.slug} onChange={(event) => set("slug", slugify(event.target.value))} required />
            </label>
            {!form.landing && (
              <>
                <label className="field">
                  Titular público
                  <input value={form.titular} onChange={(event) => set("titular", event.target.value)} />
                </label>
                <label className="field wide">
                  Mensaje
                  <textarea rows={3} value={form.mensaje} onChange={(event) => set("mensaje", event.target.value)} />
                </label>
              </>
            )}
            <label className="field">
              WhatsApp
              <TelefonoPais value={form.whatsapp} onChange={(telefono) => set("whatsapp", telefono)} />
            </label>
            <label className="field">
              Pixel de esta campaña
              <input value={form.pixel || ""} onChange={(event) => set("pixel", event.target.value.replace(/\D/g, ""))} />
            </label>
            <label className="field">
              Correo de esta campaña
              <input type="email" value={form.correoCampana || ""} onChange={(event) => set("correoCampana", event.target.value)} placeholder="El de este negocio" />
            </label>
            <label className="field">
              Empresa
              <input value={form.empresa || ""} onChange={(event) => set("empresa", event.target.value)} />
            </label>
            <label className="field wide">
              Dirección
              <input value={form.direccionEmpresa || ""} onChange={(event) => set("direccionEmpresa", event.target.value)} />
            </label>
            <label className="field">
              Instagram
              <input value={form.instagram || ""} onChange={(event) => set("instagram", event.target.value)} />
            </label>
            <label className="field">
              Facebook
              <input value={form.facebook || ""} onChange={(event) => set("facebook", event.target.value)} />
            </label>
            <label className="field">
              LinkedIn
              <input value={form.linkedin || ""} onChange={(event) => set("linkedin", event.target.value)} />
            </label>
            <label className="field">
              TikTok
              <input value={form.tiktok || ""} onChange={(event) => set("tiktok", event.target.value)} />
            </label>
            <label className="field">
              Calendly
              <input value={form.calendly || ""} onChange={(event) => set("calendly", event.target.value)} />
            </label>
            <label className="field">
              Sitio web
              <input value={form.web || ""} onChange={(event) => set("web", event.target.value)} />
            </label>
            <label className="field">
              Enlace de pago
              <input value={form.pagoUrl || ""} onChange={(event) => set("pagoUrl", event.target.value)} placeholder="https://" />
            </label>
            <label className="field">
              Reseñas de Google
              <input value={form.resenas || ""} onChange={(event) => set("resenas", event.target.value)} placeholder="Enlace de las reseñas de este negocio" />
            </label>
            <label className="field">
              Brevo, clave API
              <input value={form.brevo || ""} onChange={(event) => set("brevo", event.target.value)} placeholder="La copia el dueño desde su Brevo" />
            </label>
            <label className="field">
              Brevo, número de lista
              <input value={form.brevoLista || ""} onChange={(event) => set("brevoLista", event.target.value.replace(/[^\d]/g, ""))} placeholder="Ejemplo: 12" />
            </label>
            <p className="muted wide">Estos datos son de esta campaña. Brevo mete al contacto en esa lista cuando la clave esté puesta. El calendario de Google se conecta en Calendarios, con el Gmail de cada persona.</p>
            <label className="field">
              Estado
              <select value={form.estado} onChange={(event) => set("estado", event.target.value)}>
                <option value="activa">Activa</option>
                <option value="pausada">Pausada</option>
              </select>
            </label>
          </div>
        </section>

        <div className="actions">
          <button className="btn primary" type="submit" disabled={armando}>
            {guardado ? "Guardado" : "Guardar"}
          </button>
          {form.slug && (
            <button className="btn ghost" type="button" onClick={copy}>
              {copied ? "Enlace copiado" : "Copiar enlace"}
            </button>
          )}
          {form.slug && existing && (
            <a className="btn ghost" href={`/c/${form.slug}`} target="_blank" rel="noreferrer">
              Ver publicada
            </a>
          )}
          {existing && (
            <button
              className="btn danger"
              type="button"
              onClick={() => {
                if (window.confirm("¿Eliminar esta campaña?")) {
                  removeCampaign(existing.id);
                  navigate("/app/campanas");
                }
              }}
            >
              Eliminar
            </button>
          )}
        </div>
        {guardado && (
          <p className="muted">
            Quedó publicada en /c/{form.slug}.
            {form.estado === "pausada" ? " Está en pausa: se ve, pero nadie puede dejar sus datos hasta ponerla Activa." : ""}
          </p>
        )}
      </form>
    </div>
  );
}

export default function CampaignFormRoute() {
  const { id } = useParams();
  return <CampaignForm key={id || "nueva"} />;
}
