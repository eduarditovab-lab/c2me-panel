// Página de membresías. Únete del panel abre esta dirección.
export const ENLACE_UNETE = "https://c2-me.com";

export function enlaceMembresias(plan = "") {
  if (!ENLACE_UNETE) return "";
  const url = new URL(ENLACE_UNETE);
  if (plan) url.searchParams.set("plan", String(plan).toLowerCase());
  return url.toString();
}

export const ENLACE_MEMBRESIAS = enlaceMembresias();

export const PLANES_INFO = [
  {
    name: "Contact2me Demo",
    label: "Demo",
    description: "Para probar una landing y los cursos de inicio.",
    detail: "30 días. 1 campaña. 100 000 tokens. Academia Basic.",
    price: "Gratis 30 días",
    amount: "Gratis",
    period: "30 días",
    landings: 1,
    creadas: 1,
    tokens: 100000,
    link: ENLACE_MEMBRESIAS,
    video: "",
    features: [
      { ok: true, text: "1 campaña creada y publicada" },
      { ok: true, text: "100 000 tokens de referencia para crearla y personalizarla" },
      { ok: true, text: "Academia Basic" },
      { ok: false, text: "Academia Pro" },
      { ok: false, text: "Academia Premium" },
    ],
  },
  {
    name: "Contact2me Basic",
    label: "Basic",
    description: "Para quien publica un par de páginas y las va ajustando.",
    detail: "Compra USD 99 y USD 19.90 al mes. Hasta 5 campañas, 2 publicadas a la vez. Academia Basic.",
    price: "USD 99 + 19.90/mes",
    amount: "USD 99 + 19.90",
    compra: 99,
    mes: 19.9,
    iva: 13,
    period: "/mes",
    landings: 2,
    creadas: 5,
    tokens: 300000,
    link: ENLACE_MEMBRESIAS,
    video: "",
    features: [
      { ok: true, text: "Hasta 5 campañas creadas" },
      { ok: true, text: "2 campañas publicadas a la vez" },
      { ok: true, text: "300 000 tokens de referencia para crearlas y personalizarlas" },
      { ok: true, text: "Academia Basic" },
      { ok: false, text: "Academia Pro" },
      { ok: false, text: "Academia Premium" },
    ],
  },
  {
    name: "Contact2me Pro",
    label: "Pro",
    description: "Para varias campañas activas, con cambios de texto, color y fotos.",
    detail: "Compra USD 299 y USD 29.90 al mes. Hasta 10 campañas, 7 publicadas a la vez. Academia Basic y Pro. Incluye la IA de prospectos.",
    price: "USD 299 + 29.90/mes",
    amount: "USD 299 + 29.90",
    compra: 299,
    mes: 29.9,
    iva: 13,
    period: "/mes",
    landings: 7,
    creadas: 10,
    tokens: 500000,
    link: ENLACE_MEMBRESIAS,
    video: "",
    features: [
      { ok: true, text: "Hasta 10 campañas creadas" },
      { ok: true, text: "7 campañas publicadas a la vez" },
      { ok: true, text: "IA de prospectos" },
      { ok: true, text: "500 000 tokens de referencia para crearlas y personalizarlas" },
      { ok: true, text: "Academia Basic y Pro" },
      { ok: false, text: "Academia Premium" },
    ],
  },
  {
    name: "Contact2me Premium",
    label: "Premium",
    description: "Para quien arma y personaliza muchas campañas a la vez.",
    detail: "Compra USD 599 y USD 49.90 al mes. Hasta 20 campañas, 15 publicadas a la vez. Todas las academias. Incluye la IA de prospectos y el CRM externo.",
    price: "USD 599 + 49.90/mes",
    amount: "USD 599 + 49.90",
    compra: 599,
    mes: 49.9,
    iva: 13,
    period: "/mes",
    landings: 15,
    creadas: 20,
    tokens: 1000000,
    link: ENLACE_MEMBRESIAS,
    video: "",
    features: [
      { ok: true, text: "Hasta 20 campañas creadas" },
      { ok: true, text: "15 campañas publicadas a la vez" },
      { ok: true, text: "IA de prospectos y CRM externo" },
      { ok: true, text: "1 000 000 tokens de referencia para crearlas y personalizarlas" },
      { ok: true, text: "Academia Basic, Pro y Premium" },
    ],
  },
  {
    name: "Equipo",
    label: "Equipo",
    description: "Etiqueta del equipo interno. No es un plan de venta.",
    detail: "Ver y editar a todos depende del rol administrador.",
    price: "Interno",
    amount: "Interno",
    period: "",
    landings: null,
    creadas: null,
    tokens: null,
    link: "",
    soloAdmin: true,
    features: [
      { ok: true, text: "Uso del equipo" },
      { ok: true, text: "El acceso a todas las cuentas depende del rol" },
    ],
  },
];

let planesActivos = PLANES_INFO;

function clonarPlan(plan) {
  return {
    ...plan,
    features: Array.isArray(plan.features) ? plan.features.map((item) => ({ ok: Boolean(item.ok), text: String(item.text || "") })) : [],
  };
}

function textoMonto(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n)) return "0";
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

function partesMonto(amount) {
  const lista = String(amount || "").match(/\d+(?:[.,]\d+)?/g) || [];
  const valores = lista.map((item) => Number(item.replace(",", "."))).filter((n) => Number.isFinite(n));
  return { compra: valores[0], mes: valores[1] };
}

function leerNumero(valor, respaldo) {
  if (valor === null || valor === undefined || valor === "") return respaldo;
  const n = Number(String(valor).replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : respaldo;
}

function armarPrecio(amount, period, fallback) {
  const monto = String(amount ?? "").trim();
  const periodo = String(period ?? "").trim();
  if (!monto) return fallback || "";
  if (!periodo) return monto;
  return periodo.startsWith("/") ? `${monto}${periodo}` : `${monto} ${periodo}`;
}

export function combinarPlanes(raw) {
  let lista = raw;
  if (typeof raw === "string") {
    try {
      lista = raw.trim() ? JSON.parse(raw) : null;
    } catch {
      lista = null;
    }
  }
  if (!Array.isArray(lista)) return PLANES_INFO.map(clonarPlan);

  return PLANES_INFO.map((base) => {
    if (base.soloAdmin) return clonarPlan(base);
    const editado = lista.find((item) => item && (item.name === base.name || item.label === base.label));
    if (!editado) return clonarPlan(base);
    const partes = partesMonto(editado.amount ?? base.amount);
    const esPago = base.label !== "Demo";
    const compra = esPago ? leerNumero(editado.compra, partes.compra ?? base.compra ?? 0) : 0;
    const mes = esPago ? leerNumero(editado.mes, partes.mes ?? base.mes ?? 0) : 0;
    const iva = esPago ? Math.min(100, leerNumero(editado.iva, base.iva ?? 13)) : 0;
    const amount = esPago
      ? `USD ${textoMonto(compra)} + ${textoMonto(mes)}`
      : (editado.amount !== undefined ? String(editado.amount) : base.amount);
    const period = editado.period !== undefined ? String(editado.period) : base.period;
    const tokensNum = Number(editado.tokens);
    const landingsNum = Number(editado.landings);
    const creadasNum = Number(editado.creadas);
    const landings = Number.isFinite(landingsNum) && landingsNum >= 0 ? landingsNum : base.landings;
    const creadas = Number.isFinite(creadasNum) && creadasNum >= 0 && editado.creadas !== null && editado.creadas !== ""
      ? creadasNum
      : base.creadas;
    const link = String(editado.link || "").trim();
    const video = String(editado.video || "").trim();
    const features = Array.isArray(editado.features)
      ? editado.features
          .map((item) => ({ ok: Boolean(item?.ok), text: String(item?.text || "").trim() }))
          .filter((item) => item.text)
      : base.features;

    return {
      ...base,
      description: editado.description !== undefined ? String(editado.description) : base.description,
      detail: editado.detail !== undefined ? String(editado.detail) : base.detail,
      amount,
      compra,
      mes,
      iva,
      period,
      price: armarPrecio(amount, period, base.price),
      landings,
      creadas: creadas != null && landings != null ? Math.max(creadas, landings) : creadas,
      tokens: Number.isFinite(tokensNum) && tokensNum >= 0 ? tokensNum : base.tokens,
      link: /^https?:\/\//i.test(link) ? link : base.link,
      video: /^https?:\/\//i.test(video) ? video : "",
      features,
    };
  });
}

export function aplicarPlanesConfig(raw) {
  planesActivos = combinarPlanes(raw);
  return planesActivos;
}

export function obtenerPlanes() {
  return planesActivos;
}

export function planesEditables(lista = planesActivos) {
  return (lista || planesActivos).filter((plan) => !plan.soloAdmin).map(clonarPlan);
}

export function planesVisibles(user, lista = planesActivos) {
  return (lista || planesActivos).filter((plan) => !plan.soloAdmin || user?.rol === "admin");
}

function buscarPlan(user, lista = planesActivos) {
  const nombre = String(user?.membresia || "");
  const corto = nombre.replace(/^Contact2me /i, "");
  return (lista || planesActivos).find((item) => item.name === nombre || item.label === corto);
}

export function planPorNombre(nombre, lista = planesActivos) {
  return buscarPlan({ membresia: nombre }, lista) || null;
}

export function enlacePlan(nombre, lista = planesActivos) {
  const plan = planPorNombre(nombre, lista);
  const propio = String(plan?.link || "");
  if (/^https?:\/\//i.test(propio) && !/c2-me\.com/i.test(propio)) return propio;
  return enlaceMembresias(plan?.label || nombre);
}

export function topeTokens(user, lista = planesActivos) {
  if (!user || user.rol === "admin") return null;
  const plan = buscarPlan(user, lista);
  if (!plan || plan.tokens == null) return null;
  return plan.tokens;
}

export function tokensDeCampana(campaign) {
  return Number(campaign?.landing?.tokens?.gastado ?? campaign?.landing?.tokens?.total ?? 0);
}

export function tokensGastados(campaigns, userId) {
  return (campaigns || [])
    .filter((item) => !userId || item.userId === userId)
    .reduce((suma, item) => suma + tokensDeCampana(item), 0);
}

export function saldoTokens(person, campaigns, lista = planesActivos) {
  const gastado = tokensGastados(campaigns, person?.id);
  const cupo = topeTokens(person, lista);
  return { gastado, cupo, queda: cupo == null ? null : Math.max(0, cupo - gastado) };
}

export function formatoTokens(valor) {
  return Number(valor || 0).toLocaleString("es-CR");
}

function porNombre(user, porPlan) {
  const nombre = String(user?.membresia || "");
  if (/premium/i.test(nombre)) return porPlan.premium;
  if (/pro/i.test(nombre)) return porPlan.pro;
  if (/basic/i.test(nombre)) return porPlan.basic;
  if (/demo/i.test(nombre)) return porPlan.demo;
  return null;
}

export function topePublicadas(user, lista = planesActivos) {
  if (!user || user.rol === "admin") return null;
  const plan = buscarPlan(user, lista);
  if (plan && plan.landings != null) return plan.landings;
  return porNombre(user, { premium: 15, pro: 7, basic: 2, demo: 1 });
}

export function topeCampanas(user, lista = planesActivos) {
  if (!user || user.rol === "admin") return null;
  const plan = buscarPlan(user, lista);
  if (plan && plan.creadas != null) return plan.creadas;
  return porNombre(user, { premium: 20, pro: 10, basic: 5, demo: 1 });
}

export function campanasPropias(user, campaigns) {
  if (!user) return 0;
  return (campaigns || []).filter((item) => item.userId === user.id).length;
}

export function campanasPublicadas(user, campaigns) {
  if (!user) return 0;
  return (campaigns || []).filter((item) => item.userId === user.id && item.estado === "activa").length;
}

function fechaLocal(valor) {
  const texto = String(valor || "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    const [anio, mes, dia] = texto.split("-").map(Number);
    return new Date(anio, mes - 1, dia, 0, 0, 0);
  }
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

export const DIAS_DEMO = 30;
export const DIAS_GRACIA = 3;

export function hoyCostaRica(ahora = new Date()) {
  const texto = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora);
  const [anio, mes, dia] = texto.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

export function sinVencimiento(user) {
  return !user || user.rol === "admin" || user.rol === "soporte" || /equipo/i.test(String(user.membresia || ""));
}

export function cicloDelPlan(user, ahora = new Date()) {
  if (!user) return null;
  if (sinVencimiento(user)) {
    return { tipo: "sin", inicio: null, fin: null, dias: null, vencida: false };
  }
  const demo = /demo/i.test(String(user.membresia || ""));
  const base = fechaLocal(user.fechaCreacion);
  const pagado = fechaLocal(user.pagadoHasta);

  let fin = pagado;
  if (!fin && base) {
    fin = demo
      ? new Date(base.getFullYear(), base.getMonth(), base.getDate() + DIAS_DEMO, 0, 0, 0)
      : new Date(base.getFullYear(), base.getMonth() + 1, base.getDate(), 0, 0, 0);
  }
  if (!fin) return null;
  const inicio = demo
    ? base || new Date(fin.getFullYear(), fin.getMonth(), fin.getDate() - DIAS_DEMO, 0, 0, 0)
    : new Date(fin.getFullYear(), fin.getMonth() - 1, fin.getDate(), 0, 0, 0);
  const hoy = hoyCostaRica(ahora);
  const finDia = new Date(fin.getFullYear(), fin.getMonth(), fin.getDate());
  const atraso = Math.round((hoy.getTime() - finDia.getTime()) / 86400000);
  const gracia = atraso >= 0 && atraso < DIAS_GRACIA;
  return {
    tipo: demo ? "demo" : "mensual",
    inicio,
    fin,
    dias: Math.max(0, Math.ceil((fin - ahora) / 86400000)),
    gracia,
    diasGracia: gracia ? DIAS_GRACIA - atraso : 0,
    vencida: atraso >= DIAS_GRACIA,
  };
}

export function cuentaVencida(user, ahora = new Date()) {
  return Boolean(cicloDelPlan(user, ahora)?.vencida);
}

export function mensajePago(user) {
  const ciclo = cicloDelPlan(user);
  const cuando = ciclo?.fin ? ` el ${fechaCorta(ciclo.fin)}` : "";
  const que = ciclo?.tipo === "demo" ? `Tu prueba de ${DIAS_DEMO} días terminó${cuando}.` : `Tu plan venció${cuando} y está pendiente de pago.`;
  return `${que} Pasaron los 3 días de aviso: puedes mirar el panel, pero no crear, cambiar ni publicar, y tus páginas dejan de verse. Entra a Suscripciones y paga ahí: al confirmarse el pago, el mes queda activo.`;
}

export function fechaCorta(fecha) {
  if (!fecha) return "";
  return fecha.toLocaleDateString("es-CR", { day: "numeric", month: "long", year: "numeric" });
}
