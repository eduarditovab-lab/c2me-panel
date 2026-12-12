function bytesDe(base64) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function sesionValida(env, token) {
  if (!token || !env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_KEY) return false;
  const response = await fetch(`${env.VITE_SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: env.VITE_SUPABASE_KEY,
      Authorization: `Bearer ${token}`,
    },
  });
  return response.ok;
}

async function responderChat(body, env, token) {
  if (!env.OPENAI_API_KEY) {
    return { status: 500, payload: { error: "Falta la llave de la IA." } };
  }
  if (!(await sesionValida(env, token))) {
    return { status: 401, payload: { error: "Tu sesión venció. Entra otra vez." } };
  }

  const messages = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
  const chat = messages
    .filter((item) => item && (item.role === "user" || item.role === "model") && String(item.text || "").trim())
    .map((item) => ({
      role: item.role === "model" ? "assistant" : "user",
      content: String(item.text).slice(0, 1500),
    }));

  while (chat.length && chat[0].role !== "user") chat.shift();
  if (!chat.length) {
    return { status: 400, payload: { error: "Escribe una pregunta." } };
  }

  const context = String(body.context || "").slice(0, 8000);
  const system = [
    "Eres el asistente de c2-me.app, un panel para campañas, contactos y ventas.",
    "Respondes en español, en frases cortas y concretas.",
    "Sabes usar el panel. Respondes con los datos del contexto. Si una cifra no está escrita, dices en qué pantalla se ve y sigues con lo que sí está. Nunca digas «no lo tengo», «no sé», «no tengo esa información» ni «eso no está cargado». No inventes cifras.",
    "Si preguntan la fecha de un contacto, usa la fecha de la lista. Es el día en que dejó sus datos. No digas que te falta si está escrita.",
    "Una cuenta Demo o Pro solo tiene sus contactos. No hables de contactos de otra cuenta.",
    "No menciones el modelo ni hables de llaves o de servidores.",
    "Puedes explicar Campañas, Contactos, Clientes Potenciales, Informes, Marketing y Educación.",
    context ? `Datos actuales del panel:\n${context}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0.4,
      max_tokens: 800,
      messages: [{ role: "system", content: system }, ...chat],
    }),
  });

  const payload = await response.json().catch(() => ({}));
  const text = String(payload.choices?.[0]?.message?.content || "").trim();

  if (!response.ok || !text) {
    return { status: 502, payload: { error: "La IA no respondió. Intenta otra vez en un momento." } };
  }

  return { status: 200, payload: { text } };
}

async function pedirTexto(env, system, userText, maxTokens, opciones = {}) {
  if (!env.OPENAI_API_KEY) throw new Error("sin clave");
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: opciones.temperatura ?? 0.4,
      max_tokens: maxTokens,
      ...(opciones.json ? { response_format: { type: "json_object" } } : {}),
      messages: [
        { role: "system", content: system },
        { role: "user", content: userText },
      ],
    }),
  });
  const payload = await response.json().catch(() => ({}));
  const text = String(payload.choices?.[0]?.message?.content || "").trim();
  if (!response.ok || !text) throw new Error(payload.error?.message || "vacio");
  const uso = payload.usage || {};
  const entrada = Number(uso.prompt_tokens || uso.input_tokens || 0);
  const salida = Number(uso.completion_tokens || uso.output_tokens || 0);
  const total = Number(uso.total_tokens || entrada + salida);
  return { text, tokens: { entrada, salida, total } };
}

function limpiar(value, max) {
  return String(value || "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function puntos(value, count, tituloMax = 72, textoMax = 280) {
  const list = Array.isArray(value) ? value : [];
  return list
    .slice(0, count)
    .map((item) => {
      if (typeof item === "string") return { titulo: limpiar(item, tituloMax), texto: "" };
      return { titulo: limpiar(item?.titulo, tituloMax), texto: limpiar(item?.texto, textoMax) };
    })
    .filter((item) => item.titulo);
}

function frases(value, count, max) {
  const list = Array.isArray(value) ? value : [];
  return list
    .slice(0, count)
    .map((item) => limpiar(typeof item === "string" ? item : item?.texto || item?.titulo, max))
    .filter(Boolean);
}

function textoOpcional(nuevo, previo, max) {
  const pedido = String(nuevo ?? "").trim();
  if (/^(quitar|ninguno|none)$/i.test(pedido)) return "";
  const limpio = limpiar(pedido, max);
  return limpio || limpiar(previo, max);
}

function banderaDe(nuevo, previo) {
  if (typeof nuevo === "boolean") return nuevo;
  const texto = String(nuevo ?? "").trim().toLowerCase();
  if (["1", "si", "sí", "true", "yes"].includes(texto)) return true;
  if (["0", "no", "quitar", "false"].includes(texto)) return false;
  return Boolean(previo);
}

function colorDe(nuevo, previo = "") {
  const pedido = String(nuevo ?? "").trim();
  if (/^(quitar|ninguno|none|transparente)$/i.test(pedido)) return "";
  if (/^#([\da-f]{3}|[\da-f]{6})$/i.test(pedido)) return pedido.toLowerCase();
  const nombres = {
    azul: "#1d4e89",
    marino: "#122a44",
    blanco: "#ffffff",
    negro: "#16181d",
    rojo: "#aa151b",
    verde: "#0f8f5b",
    dorado: "#c4a46a",
    gris: "#eef1f6",
    rosa: "#f4d7e3",
  };
  if (nombres[pedido.toLowerCase()]) return nombres[pedido.toLowerCase()];
  return /^#([\da-f]{3}|[\da-f]{6})$/i.test(previo) ? String(previo).toLowerCase() : "";
}

function conservarLista(nueva, previa, pedido, palabra) {
  const quita = new RegExp(`quita|eliminar|elimina|borra|saca|sin ${palabra}`, "i").test(String(pedido || ""));
  if (quita) return nueva;
  if (!Array.isArray(previa) || !previa.length) return nueva;
  if (!nueva.length || nueva.length < previa.length) return previa;
  return nueva;
}

function leerJson(text) {
  const trimmed = String(text || "")
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/, "")
    .replace(/```$/, "");
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("json");
  return JSON.parse(trimmed.slice(start, end + 1));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function usuarioActual(env, token) {
  const response = await fetch(`${env.VITE_SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: env.VITE_SUPABASE_KEY,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) return null;
  const user = await response.json().catch(() => null);
  if (!user?.id) return null;
  const perfil = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/perfiles?id=eq.${user.id}&select=rol`, {
    headers: {
      apikey: env.VITE_SUPABASE_KEY,
      Authorization: `Bearer ${token}`,
    },
  });
  const rows = await perfil.json().catch(() => []);
  return { id: user.id, rol: Array.isArray(rows) ? rows[0]?.rol || "" : "" };
}

function fotosElegidas(env, value) {
  const base = `${env.VITE_SUPABASE_URL}/storage/v1/object/public/medios/`;
  const list = Array.isArray(value) ? value : [];
  return list
    .filter((item) => item && typeof item.url === "string" && item.url.startsWith(base))
    .slice(0, 16)
    .map((item) => ({
      url: item.url,
      nombre: limpiar(item.nombre, 80) || "Foto",
      origen: "subida",
    }));
}

const ENCUADRES = [
  "Plano general horizontal, con espacio libre a un lado para poner texto encima.",
  "Plano medio o detalle cercano del trabajo, con el fondo desenfocado.",
  "Resultado terminado en su lugar real, encuadre amplio y ordenado.",
  "El lugar de trabajo visto desde la entrada, con luz natural.",
  "Manos en el proceso, sin mostrar la cara completa si no hace falta.",
  "El producto o el servicio listo para el cliente, en primer plano.",
  "Un rincón del local o del taller, ordenado y real.",
  "Detalle del material, la herramienta o el acabado.",
];

function promptFoto(pedido, negocio, escena = "", indice = 0) {
  return [
    "Fotografía profesional y realista para el sitio web de un negocio real, como la haría un fotógrafo de marca.",
    escena ? `Escena: ${limpiar(escena, 200)}.` : "",
    ENCUADRES[indice % ENCUADRES.length],
    "Luz natural suave, colores fieles, nitidez alta y profundidad de campo cuidada.",
    "Sin texto, sin letras, sin logos, sin marcas de agua, sin collage, sin bordes y sin aspecto de foto de stock.",
    `Negocio: ${limpiar(negocio, 80) || "un negocio local"}.`,
    `Contexto: ${limpiar(pedido, 400)}.`,
  ].filter(Boolean).join(" ");
}

function mimeDe(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return "image/webp";
  return "image/png";
}

function notaFoto(error) {
  const text = String(error?.message || error || "");
  if (/429|quota|RESOURCE_EXHAUSTED|limit: 0|billing/i.test(text)) {
    return "La página quedó lista. La clave actual no tiene saldo para crear fotos. Puedes subir una en Multimedia.";
  }
  return "La página quedó lista. No pude crear la foto esta vez. Pide «cambia la foto» o súbela en Multimedia.";
}

async function pedirGeminiImagen(env, prompt) {
  const model = env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
  const pedir = (conFormato) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY,
      },
      signal: AbortSignal.timeout(50000),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: conFormato
          ? { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "16:9" } }
          : { responseModalities: ["IMAGE"] },
      }),
    });

  let response = await pedir(true);
  if (response.status === 400) response = await pedir(false);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error?.message || `gemini ${response.status}`);
  }
  const parts = payload.candidates?.[0]?.content?.parts || [];
  const image = parts.find((part) => part.inlineData?.data || part.inline_data?.data);
  const blob = image?.inlineData || image?.inline_data;
  if (!blob?.data) throw new Error("sin imagen");
  return { bytes: bytesDe(blob.data), mime: blob.mimeType || blob.mime_type || "image/png" };
}

async function pedirOpenAiImagen(env, prompt) {
  const model = env.OPENAI_IMAGE_MODEL || "gpt-image-2";
  const pedir = (extra) =>
    fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.OPENAI_API_KEY}`,
    },
      signal: AbortSignal.timeout(90000),
    body: JSON.stringify({
      model,
      prompt,
      size: "1536x1024",
        quality: "medium",
      n: 1,
        ...extra,
    }),
  });
  let response = await pedir({ output_format: "jpeg", output_compression: 84 });
  if (response.status === 400) response = await pedir({});
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error?.message || `openai ${response.status}`);
  }
  const encoded = payload.data?.[0]?.b64_json;
  if (!encoded) throw new Error("sin imagen");
  const bytes = bytesDe(encoded);
  return { bytes, mime: mimeDe(bytes) };
}

async function crearImagen(env, prompt) {
  if (env.OPENAI_API_KEY) return pedirOpenAiImagen(env, prompt);
  if (!env.GEMINI_API_KEY) throw new Error("sin clave");
  return pedirGeminiImagen(env, prompt);
}

async function campanaDe(env, token, usuario, campaignId) {
  if (!UUID.test(String(campaignId || ""))) return null;
  const response = await fetch(
    `${env.VITE_SUPABASE_URL}/rest/v1/campanas?id=eq.${campaignId}&select=id,user_id`,
    {
      headers: {
        apikey: env.VITE_SUPABASE_KEY,
        Authorization: `Bearer ${token}`,
      },
    }
  );
  const rows = await response.json().catch(() => []);
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) return null;
  if (usuario.rol !== "admin" && row.user_id !== usuario.id) return null;
  return row;
}

async function publicarFoto(env, userId, bytes, mime, nombre, campaignId) {
  const key = env.SUPABASE_SERVICE_ROLE || env.SUPABASE_SECRET_KEY;
  if (!key || !UUID.test(userId)) throw new Error("sin almacenamiento");
  const ext = mime.includes("jpeg") ? "jpg" : mime.includes("webp") ? "webp" : "png";
  const ruta = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-pagina.${ext}`;
  const up = await fetch(`${env.VITE_SUPABASE_URL}/storage/v1/object/medios/${ruta}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      apikey: key,
      "Content-Type": mime,
      "x-upsert": "false",
    },
    body: bytes,
  });
  if (!up.ok) throw new Error("no se guardó la foto");
  const row = { user_id: userId, nombre, ruta };
  if (UUID.test(String(campaignId || ""))) row.campaign_id = campaignId;
  const saved = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/archivos`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      apikey: key,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(row),
  });
  const inserted = await saved.json().catch(() => []);
  if (!saved.ok || !inserted?.[0]?.id) throw new Error("no se registró la foto");
  return {
    id: inserted[0].id,
    url: `${env.VITE_SUPABASE_URL}/storage/v1/object/public/medios/${ruta}`,
    nombre,
    origen: "ia",
  };
}

function mesFotos() {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const valor = (tipo) => partes.find((item) => item.type === tipo)?.value || "";
  return `${valor("year")}-${valor("month")}`;
}

async function reglasFotos(env, token, usuario) {
  if (usuario?.rol === "admin" || usuario?.rol === "soporte") {
    return { max: null, base: 3, galeria: 5 };
  }
  const response = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/perfiles?id=eq.${usuario.id}&select=rol,membresia`, {
    headers: {
      apikey: env.VITE_SUPABASE_KEY,
      Authorization: `Bearer ${token}`,
    },
  });
  const rows = await response.json().catch(() => []);
  const row = Array.isArray(rows) ? rows[0] : null;
  if (row?.rol === "admin" || row?.rol === "soporte") return { max: null, base: 3, galeria: 5 };
  const nombre = limpiar(row?.membresia, 40);
  if (/premium/i.test(nombre)) return { max: 10, base: 3, galeria: 5 };
  if (/\bpro\b/i.test(nombre)) return { max: 6, base: 3, galeria: 3 };
  if (/basic/i.test(nombre)) return { max: 4, base: 3, galeria: 3 };
  return { max: 2, base: 2, galeria: 2 };
}

function intencionFotos(pedido) {
  const plano = planoDe(pedido);
  const habla = /\b(foto|fotos|imagen|imagenes|galeria|portada|banner)\b/.test(plano);
  if (!habla) return { habla: false, numero: null, mas: false, reemplazo: false, galeria: false };
  let numero = null;
  const delante = plano.match(/\b(\d{1,2})\s*(foto|imagen)/);
  const detras = plano.match(/\b(foto|imagen\w*|galeria)\b\D{0,20}(\d{1,2})\b/);
  if (delante) numero = Number(delante[1]);
  else if (detras) numero = Number(detras[2]);
  else {
    const suelto = plano.match(/\b(\d{1,2})\b/);
    if (suelto) numero = Number(suelto[1]);
  }
  return {
    habla: true,
    numero,
    mas: /\b(mas|otra|otras|agrega|agregar|suma|anade|anadir)\b/.test(plano),
    reemplazo: /\b(cambia|cambiar|reemplaza|no sirven|no sirve|nuevas|otra vez|de nuevo|regenera)\b/.test(plano),
    galeria: /\bgaleria\b/.test(plano),
  };
}

function notaCupoFotos(max, usadas, numero, sinNumero) {
  if (max == null) return "";
  const quedan = Math.max(0, max - usadas);
  if (quedan === 0) {
    return `Te quedaste sin imágenes de la IA en esta landing este mes. El máximo es ${max}. Ya estás usando ${usadas}. Continúa con imágenes tuyas: súbelas al chat.`;
  }
  if (numero != null && numero > max) {
    return `Solo tienes ${max} imágenes de la IA por landing al mes. Ya estás usando ${usadas}. Puedes usar más imágenes que tú subas al chat.`;
  }
  if (sinNumero || (numero != null && numero > quedan)) {
    return `El máximo es ${max} imágenes de la IA por landing al mes. Ya estás usando ${usadas}. Te quedan ${quedan}. Puedes subir las tuyas al chat.`;
  }
  return "";
}

function usadasDelMes(actual, previas) {
  const mes = mesFotos();
  const guardado = actual?.fotosIa;
  if (guardado && guardado.mes === mes) return { mes, usadas: Math.max(0, Number(guardado.usadas) || 0) };
  if (guardado && guardado.mes && guardado.mes !== mes) return { mes, usadas: 0 };
  const ya = previas.filter((item) => item?.origen === "ia").length;
  return { mes, usadas: ya };
}

async function imagenParaLanding({ env, pedido, persona, titulo, userId, fotos, campaignId, escenas = [], cantidad = 1 }) {
  const elegidas = fotosElegidas(env, fotos);
  if (elegidas.length) return { imagenes: elegidas, imagenNota: "", generadas: 0 };
  const total = Math.max(0, Math.min(8, Number(cantidad) || 0));
  if (!total) return { imagenes: [], imagenNota: "", generadas: 0 };
  const lote = Array.from({ length: total }, (_, indice) => indice);
  const resultados = await Promise.allSettled(
    lote.map(async (indice) => {
      const foto = await crearImagen(env, promptFoto(pedido, persona, escenas[indice] || "", indice));
      const nombre = `Foto ${indice + 1} ${limpiar(titulo, 40)}`.trim();
      return publicarFoto(env, userId, foto.bytes, foto.mime, nombre, campaignId);
    })
  );
  const imagenes = resultados.filter((item) => item.status === "fulfilled").map((item) => item.value);
  const fallo = resultados.find((item) => item.status === "rejected");
  if (imagenes.length) return { imagenes, imagenNota: "", generadas: imagenes.length };
  return { imagenes: [], imagenNota: notaFoto(fallo?.reason), generadas: 0 };
}

function filasDe(nuevo, base, clave, campos, max) {
  if (!Object.prototype.hasOwnProperty.call(nuevo, clave)) {
    return Array.isArray(base[clave]) ? base[clave] : [];
  }
  if (typeof nuevo[clave] === "string" && /^(quitar|ninguno|none)$/i.test(nuevo[clave].trim())) return [];
  const salida = [];
  for (const item of (Array.isArray(nuevo[clave]) ? nuevo[clave] : []).slice(0, max)) {
    if (!item || typeof item !== "object") continue;
    const fila = {};
    let tiene = false;
    for (const [campo, largo] of Object.entries(campos)) {
      if (campo === "estrellas") {
        fila.estrellas = Math.max(1, Math.min(5, Number(item.estrellas) || 5));
        continue;
      }
      if (campo === "destacado") {
        fila.destacado = banderaDe(item.destacado, false);
        continue;
      }
      fila[campo] = limpiar(item[campo], largo);
      if (fila[campo]) tiene = true;
    }
    if (tiene) salida.push(fila);
  }
  return salida;
}

function frasesDe(nuevo, base, clave, max, largo) {
  if (!Object.prototype.hasOwnProperty.call(nuevo, clave)) {
    return Array.isArray(base[clave]) ? base[clave] : [];
  }
  if (typeof nuevo[clave] === "string" && /^(quitar|ninguno|none)$/i.test(nuevo[clave].trim())) return [];
  return frases(nuevo[clave], max, largo);
}

function extrasDe(datos, actual) {
  const base = actual && typeof actual.extras === "object" && actual.extras ? actual.extras : {};
  const nuevo = datos && typeof datos.extras === "object" && datos.extras ? datos.extras : {};
  const texto = (clave, max) => {
    if (!Object.prototype.hasOwnProperty.call(nuevo, clave)) return typeof base[clave] === "string" ? base[clave] : "";
    return textoOpcional(nuevo[clave], base[clave], max);
  };
  const bandera = (clave) => {
    if (!Object.prototype.hasOwnProperty.call(nuevo, clave)) return Boolean(base[clave]);
    return banderaDe(nuevo[clave], base[clave]);
  };
  const enumDe = (clave, opciones, defecto) => {
    const previo = String(base[clave] || "");
    if (!Object.prototype.hasOwnProperty.call(nuevo, clave)) return opciones.includes(previo) ? previo : defecto;
    const valor = String(nuevo[clave] || "").trim().toLowerCase();
    if (opciones.includes(valor)) return valor;
    return opciones.includes(previo) ? previo : defecto;
  };
  let degradado = typeof base.degradado === "string" ? base.degradado : "";
  if (Object.prototype.hasOwnProperty.call(nuevo, "degradado")) {
    const pedido = String(nuevo.degradado || "").trim();
    const colores = pedido.match(/^(#[\da-f]{3}|#[\da-f]{6})\s*,\s*(#[\da-f]{3}|#[\da-f]{6})$/i);
    if (/^(quitar|ninguno|none)$/i.test(pedido)) degradado = "";
    else if (colores) degradado = `${colores[1].toLowerCase()},${colores[2].toLowerCase()}`;
  }
  let video = typeof base.video === "string" ? base.video : "";
  if (Object.prototype.hasOwnProperty.call(nuevo, "video")) {
    const pedido = String(nuevo.video || "").trim();
    if (/^(quitar|ninguno|none)$/i.test(pedido)) video = "";
    else if (/youtu\.be|youtube\.com|vimeo\.com/i.test(pedido)) video = pedido.slice(0, 200);
  }
  let countdown = typeof base.countdown === "string" ? base.countdown : "";
  if (Object.prototype.hasOwnProperty.call(nuevo, "countdown")) {
    const pedido = String(nuevo.countdown || "").trim();
    if (/^(quitar|ninguno|none)$/i.test(pedido)) countdown = "";
    else if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(pedido)) countdown = pedido;
  }
  let medicion = typeof base.medicion === "string" ? base.medicion : "";
  if (Object.prototype.hasOwnProperty.call(nuevo, "medicion")) {
    const pedido = String(nuevo.medicion || "").trim();
    if (/^(quitar|ninguno|none)$/i.test(pedido)) medicion = "";
    else if (/^G-[A-Z0-9]{4,}$/.test(pedido)) medicion = pedido;
  }
  const sobrePrevio = base.sobre && typeof base.sobre === "object" ? base.sobre : {};
  let sobre = {
    titulo: typeof sobrePrevio.titulo === "string" ? sobrePrevio.titulo : "",
    texto: typeof sobrePrevio.texto === "string" ? sobrePrevio.texto : "",
  };
  if (Object.prototype.hasOwnProperty.call(nuevo, "sobre")) {
    if (typeof nuevo.sobre === "string" && /^(quitar|ninguno|none)$/i.test(nuevo.sobre.trim())) {
      sobre = { titulo: "", texto: "" };
    } else {
      const sobreNuevo = nuevo.sobre && typeof nuevo.sobre === "object" ? nuevo.sobre : {};
      sobre = {
        titulo: textoOpcional(sobreNuevo.titulo, sobrePrevio.titulo, 80),
        texto: textoOpcional(sobreNuevo.texto, sobrePrevio.texto, 520),
      };
    }
  }
  return {
    ...base,
    hero: enumDe("hero", ["portada", "columnas", "completo", "imagen", "video", "ancho"], ""),
    soloLogo: bandera("soloLogo"),
    degradado,
    video,
    overlay: bandera("overlay"),
    countdown,
    badges: frasesDe(nuevo, base, "badges", 4, 40),
    impacto: bandera("impacto"),
    navFija: bandera("navFija"),
    zigzag: bandera("zigzag"),
    testimonios: filasDe(nuevo, base, "testimonios", { nombre: 48, texto: 280, estrellas: 1 }, 4),
    logos: frasesDe(nuevo, base, "logos", 8, 32),
    faq: filasDe(nuevo, base, "faq", { pregunta: 120, respuesta: 420 }, 8),
    precios: filasDe(nuevo, base, "precios", { nombre: 36, precio: 28, detalle: 160, destacado: 1 }, 3),
    galeria: bandera("galeria"),
    estadisticas: filasDe(nuevo, base, "estadisticas", { numero: 16, etiqueta: 40 }, 4),
    sobre,
    franja: texto("franja", 120),
    formulario: enumDe("formulario", ["contacto", "mensaje", "newsletter", "descarga", "pasos"], "contacto"),
    validacion: bandera("validacion"),
    privacidad: bandera("privacidad"),
    pais: bandera("pais"),
    ctaRepetido: bandera("ctaRepetido"),
    footerColumnas: bandera("footerColumnas"),
    mapa: texto("mapa", 140),
    legales: bandera("legales"),
    newsletter: bandera("newsletter"),
    copyright: texto("copyright", 90),
    redes: texto("redes", 140),
    whatsappFlotante: bandera("whatsappFlotante"),
    volverArriba: bandera("volverArriba"),
    cookies: bandera("cookies"),
    oferta: texto("oferta", 110),
    fuente: enumDe("fuente", ["moderna", "clasica", "impacto"], "moderna"),
    animacion: bandera("animacion"),
    minimalista: bandera("minimalista"),
    ilustracion: bandera("ilustracion"),
    oscuroToggle: bandera("oscuroToggle"),
    medicion,
  };
}

function instruccionPlan(plan) {
  const nombre = limpiar(plan?.nombre, 40) || "Demo";
  const cupo = Number(plan?.landings);
  const cupoTexto = Number.isFinite(cupo) && cupo > 0
    ? `Plan ${nombre}: esta cuenta puede tener hasta ${cupo} ${cupo === 1 ? "landing" : "landings"}. Esta página ocupa uno de esos lugares y tiene que poder publicarse hoy.`
    : `Plan ${nombre}: la página tiene que poder publicarse hoy.`;
  let piso = "Aunque el pedido sea de una línea, la página sale completa: introducción, 4 datos, 6 beneficios, 4 pasos, para quién es, 4 preguntas en faq, cierre y botón.";
  if (/premium|equipo/i.test(nombre)) {
    piso = "Aunque el pedido sea de una línea, Premium sale completa: introducción, 4 datos, 6 beneficios, 5 pasos, para quién es, 4 preguntas en faq, cierre y botón. Si hay historia o forma de trabajar, va en sobre.";
  } else if (/\bpro\b/i.test(nombre)) {
    piso = "Aunque el pedido sea de una línea, Pro sale completa: introducción, 4 datos, 6 beneficios, 4 pasos, para quién es, 4 preguntas en faq, cierre y botón.";
  } else if (/basic/i.test(nombre)) {
    piso = "Aunque el pedido sea de una línea, Basic sale completa: introducción, 4 datos, 5 beneficios, 4 pasos, para quién es, 3 preguntas en faq, cierre y botón.";
  } else if (/demo/i.test(nombre)) {
    piso = "Aunque el pedido sea de una línea, Demo sale completa, no un borrador: introducción, 4 datos, 5 beneficios, 4 pasos, para quién es, 3 preguntas en faq, cierre y botón.";
  }
  return `${cupoTexto} ${piso}`;
}

const VOZ = [
  "Escribe como una persona del oficio hablándole a un cliente, en español llano y con datos concretos.",
  "Varía el largo de las frases. No empieces tres oraciones seguidas con la misma palabra.",
  "Prohibido: lleva tu negocio al siguiente nivel, descubre el secreto, solución integral, experiencia única, resultados garantizados, potencia tu, transforma tu, revolucionario, de primer nivel, no busques más, diseñado para ti, calidad y estilo, Contáctanos ahora, Más información, Ventajas de elegirnos, Ideal para quienes buscan calidad.",
  "No uses emojis ni signos de exclamación.",
  "Si no te dieron precio, fecha, garantía, testimonio o cifra, no los inventes.",
  "El titulo no es una categoría genérica: dice qué hace este negocio y qué lo distingue, con un dato del pedido como el lugar, el plazo, el material, el método o el tipo de cliente. Ejemplo de otro oficio: en vez de «Pasteles deliciosos para cada ocasión», «Pasteles por encargo en Heredia, listos en 48 horas».",
  "tituloBeneficios, tituloPasos, tituloParaQuien y tituloCierre salen del oficio y suenan a ese negocio. No uses Qué incluye, Cómo sigue, Nuestros servicios ni Por qué elegirnos.",
  "El cta es una acción concreta del oficio, como «Pedir cotización», «Reservar mi cita» o «Ver disponibilidad».",
].join(" ");

const ORDEN_PAGINA = [
  "La página se lee como el sitio de un negocio real y serio, hecho por una agencia, no como un folleto genérico.",
  "Cada beneficio y cada paso se explica en dos frases, solo con lo que te contaron o con lo que es cierto en ese oficio.",
  "El largo lo decides tú según el oficio, no según cuántas líneas escribió la persona. Un pedido de una sola línea se arma igual de completo: introducción, datos, beneficios, pasos, para quién es, preguntas, cierre y botón, y catálogo si el oficio vende algo con nombre. No lo dejes corto por ser breve. Un pedido largo, además, incluye cada producto, precio, zona, horario o historia que nombraron. Puedes llegar a 10 beneficios, 7 pasos, 8 preguntas, 6 datos y un catálogo con cada producto nombrado.",
  "No resumas ni dejes fuera nada que te dieron: servicios, productos, precios, zonas, horarios, materiales, garantías, formas de pago o entrega tienen que quedar escritos en alguna sección.",
  "Devuelve solo JSON con estas llaves:",
  "marca (nombre del negocio tal como lo dieron, hasta 40; si no lo dieron, el nombre de la campaña; nunca inventes uno),",
  "acento (color de marca en hex que tú eliges según el oficio y que se lea con texto blanco encima; si no te dicen colores, decides tú; si te piden blanco, negro, gris, dorado o un hex, usa esos aunque no sean vivos),",
  "fondo (color hex de la página que combine con el acento; lo eliges tú si no te lo piden; si piden blanco y negro, fondo claro y acento negro, o fondo oscuro si piden la página en negro),",
  "kicker (hasta 42, concreto, por ejemplo el oficio y la zona), titulo (hasta 80), subtitulo (dos frases, hasta 300),",
  "datos (de 3 a 4 objetos con etiqueta y valor: hechos cortos para una barra bajo la portada, como zona, horario, entrega, modalidad, experiencia o precio desde; etiqueta hasta 22 y valor hasta 40; solo hechos del pedido o propios del servicio, sin cifras inventadas),",
  "introduccion (3 a 6 frases; hasta 700 si el pedido es corto y hasta 1400 si es largo, con el problema del cliente y la oferta en concreto),",
  "tituloBeneficios, tituloPasos, tituloParaQuien, tituloCierre (cada uno hasta 48),",
  "beneficios (de 4 a 10 objetos según cuánta información haya; titulo hasta 60; texto de dos frases, hasta 420),",
  "pasos (de 3 a 7 objetos, con el mismo largo),",
  "paraQuien (de 3 a 4 frases cortas, hasta 110, cada una describe a un cliente real del negocio),",
  "catalogo (los productos, modelos, platos, planes o servicios concretos que nombra el pedido, hasta 9; cada uno con nombre hasta 60, detalle de una frase hasta 180, caracteristicas de 2 a 4 frases cortas hasta 70, precio tal como lo dieron o vacío, e imagen con la url exacta de una foto subida que le corresponda o vacío; si piden un catálogo sin decir los productos, usa productos típicos de ese negocio con nombre descriptivo, sin marcas ni precios inventados; si el negocio no vende productos o servicios con nombre propio, lista vacía), tituloCatalogo (hasta 48), ctaCatalogo (botón de cada producto, hasta 20, como «Comprar», «Reservar» o «Pedir»; nunca «Ver detalles» ni «Más información», porque el botón abre WhatsApp para pedir ese producto),",
  "faq (lista de objetos con pregunta y respuesta: dudas que un cliente de este oficio tiene de verdad, respondidas solo con lo que te contaron; si la respuesta depende de algo que no sabes, invita a escribir para confirmarlo),",
  "sobre (objeto con titulo y texto sobre la historia o la forma de trabajar, solo si el pedido la trae; si no, vacío),",
  "cierre (2 a 4 frases, hasta 480, invita a dejar los datos sin exagerar),",
  "prueba (una frase que te hayan dado, o vacía), cta (hasta 30), footer (hasta 180),",
  "fotos (las fotos que esta página necesita, las que tú decidas, hasta 20 descripciones de hasta 160 caracteres; la primera es la portada y las demás cubren proceso, detalle, resultado, lugar o productos; no uses 3 por costumbre; si piden un número, devuelve exactamente ese número; nunca texto dentro de la foto),",
  "extras solo si pidieron un cambio de diseño. No inventes testimonios, precios, estadísticas, logos, fechas ni garantías.",
].join(" ");

const DISENO = [
  "Cambios de diseño que puedes hacer cuando te los pidan:",
  "fondo (color hex de toda la página: #ffffff blanco, #f6f4f0 hueso, #f5efe6 crema, #eef3f8 gris azulado, #101216 oscuro; quitar vuelve al de siempre),",
  "acento (color hex de botones, números y detalles),",
  "marca (nombre que se ve en el menú y en el pie),",
  "logo (url exacta de una foto subida, se ve en el menú y en el pie; quitar lo saca),",
  "imagenes (lista de urls exactas de fotos subidas, la primera es la portada; solo si piden poner fotos subidas),",
  "orden (lista completa con el orden de las secciones usando estas claves: datos, intro, catalogo, paraQuien, beneficios, pasos, estadisticas, sobre, galeria, testimonios, precios, faq, prueba, franja, logos, bloques; la portada siempre va arriba y el contacto y el pie siempre abajo; si piden una sección «después de la portada», «arriba» o «primero», va en el primer lugar de orden y las demás siguen en el orden que tenían; ejemplo: «pon el catálogo justo después de la portada» da orden [\"catalogo\", \"datos\", \"intro\", \"paraQuien\", \"beneficios\", \"pasos\", \"faq\"]),",
  "ocultar (lista de claves de secciones que no se muestran; lista vacía para mostrarlas todas).",
  "bloques (lista de secciones libres para pedidos que no encajan en las fijas: titulo hasta 80, texto hasta 800, imagenes de 1 a 4 urls de fotos subidas, boton {texto, url} o null con el enlace exacto que pidan, fondo hex o vacío, alineacion izquierda, centro o derecha, animacion rotar, deslizar, latir, flotar, marquesina, aparecer o zoom, posicion antes o despues (despues = debajo del formulario), carrusel true para mostrar esas imágenes pasándose solas; usa bloques para cualquier «pon esto aquí» sin sección propia y coloca «bloques» en orden donde lo pidan),",
  "En extras: hero (portada para foto de fondo a pantalla completa, columnas para texto y foto lado a lado, ancho para foto grande bajo el título, video), degradado (dos hex separados por coma, o quitar), video (enlace de YouTube o Vimeo), countdown (AAAA-MM-DDTHH:MM o quitar), badges (lista corta de sellos bajo el botón), impacto (título enorme), zigzag (beneficios con foto alternada), soloLogo (true muestra el logo sin el nombre al lado), testimonios (lista de nombre, texto y estrellas), logos (nombres de clientes o marcas), precios (lista de nombre, precio, detalle y destacado), galeria (mosaico con las fotos), carrusel (true pone las fotos de la galería en un carrusel automático; si piden carrusel, pon true y las fotos en imagenes), estadisticas (lista de numero y etiqueta), franja (frase para una banda de color con botón), formulario (contacto, mensaje, newsletter, descarga o pasos), validacion, privacidad, pais, ctaRepetido (repite el botón entre secciones), mapa (dirección), legales, newsletter, copyright, redes (texto para el pie), whatsappFlotante, volverArriba, cookies, oferta (frase para una barra arriba), fuente (moderna, clasica o impacto), minimalista, oscuroToggle, medicion (ID que empieza con G-).",
  "Las banderas van con true o false. Lo que no te pidan cambiar, no lo toques.",
].join(" ");

const SECCIONES = ["datos", "intro", "catalogo", "paraQuien", "beneficios", "pasos", "estadisticas", "sobre", "galeria", "testimonios", "precios", "faq", "prueba", "franja", "logos", "bloques"];
const SECCION_DE = {
  ...Object.fromEntries(SECCIONES.map((clave) => [clave.toLowerCase(), clave])),
  introduccion: "intro",
  paraquienes: "paraQuien",
  preguntas: "faq",
  testimonio: "testimonios",
  productos: "catalogo",
  nosotros: "sobre",
};

function seccionesDe(valor) {
  const lista = Array.isArray(valor) ? valor : [];
  const claves = lista.map((item) => SECCION_DE[String(item || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "")]);
  return [...new Set(claves.filter(Boolean))];
}

function mediosDe(env, value) {
  const base = `${env.VITE_SUPABASE_URL}/storage/v1/object/public/medios/`;
  return (Array.isArray(value) ? value : [])
    .filter((item) => item && typeof item.url === "string" && item.url.startsWith(base) && item.url.length < 400)
    .slice(-20)
    .map((item) => ({ url: item.url, nombre: limpiar(item.nombre, 80) || "Foto" }));
}

function catalogoDe(nuevo, previo, permitidas) {
  const antes = Array.isArray(previo) ? previo.filter((item) => item?.nombre) : [];
  if (typeof nuevo === "string" && /^(quitar|ninguno|none)$/i.test(nuevo.trim())) return [];
  const lista = (Array.isArray(nuevo) ? nuevo : []).slice(0, 9).map((item) => {
    const nombre = limpiar(item?.nombre, 60);
    const igual = antes.find((viejo) => viejo.nombre === nombre);
    const imagen = String(item?.imagen || "").trim();
    return {
      nombre,
      detalle: limpiar(item?.detalle, 180),
      caracteristicas: frases(item?.caracteristicas, 4, 70),
      precio: limpiar(item?.precio, 28),
      imagen: /^(quitar|ninguna|ninguno|none)$/i.test(imagen) ? "" : permitidas.has(imagen) ? imagen : igual?.imagen || "",
    };
  }).filter((item) => item.nombre);
  return lista.length ? lista : antes;
}

function logoDe(nuevo, previo, permitidas) {
  const texto = String(nuevo ?? "").trim();
  if (/^(quitar|ninguno|none)$/i.test(texto)) return "";
  if (permitidas.has(texto)) return texto;
  return typeof previo === "string" && permitidas.has(previo) ? previo : "";
}

function bloquesDe(nuevo, previo, permitidas) {
  const lista = (Array.isArray(nuevo) ? nuevo : []).slice(0, 6).map((item) => {
    const vistos = new Set();
    const imagenes = (Array.isArray(item?.imagenes) ? item.imagenes : [])
      .map((img) => String(typeof img === "string" ? img : img?.url || "").trim())
      .filter((url) => {
        if (!url || !permitidas.has(url) || vistos.has(url)) return false;
        vistos.add(url);
        return true;
      })
      .slice(0, 4);
    const boton = item?.boton && typeof item.boton === "object"
      ? {
        texto: limpiar(item.boton.texto, 24),
        url: /^https?:\/\//i.test(String(item.boton.url || "").trim()) ? String(item.boton.url).trim() : "",
      }
      : null;
    return {
      titulo: limpiar(item?.titulo, 80),
      texto: limpiar(item?.texto, 800),
      imagenes,
      boton: boton && boton.texto && boton.url ? boton : null,
      fondo: colorDe(item?.fondo, ""),
      alineacion: ["izquierda", "centro", "derecha"].includes(item?.alineacion) ? item.alineacion : "",
      animacion: ["rotar", "deslizar", "latir", "flotar", "marquesina", "aparecer", "zoom"].includes(item?.animacion) ? item.animacion : "",
      posicion: /^despu[eé]s/i.test(String(item?.posicion || "").trim()) ? "despues" : "antes",
      carrusel: Boolean(item?.carrusel),
    };
  }).filter((item) => item.titulo || item.texto || item.imagenes.length || item.boton);
  if (Array.isArray(nuevo) && nuevo.length === 0) return [];
  if (lista.length) return lista;
  return Array.isArray(previo) ? previo.slice(0, 6) : [];
}

function imagenesDe(nuevo, permitidas, conocidas, logo) {
  const urls = (Array.isArray(nuevo) ? nuevo : [])
    .map((item) => String(typeof item === "string" ? item : item?.url || "").trim())
    .filter((url) => url && url !== logo && permitidas.has(url));
  return [...new Set(urls)].slice(0, 16).map((url) => {
    const conocida = conocidas.find((item) => item.url === url);
    return { url, nombre: conocida?.nombre || "Foto", origen: conocida?.origen || "subida" };
  });
}

const ACENTOS = ["#1d4ed8", "#0f766e", "#b45309", "#be185d", "#7c3aed", "#15803d", "#c2410c", "#0369a1"];

function acentoVivo(hex) {
  const limpio = String(hex || "").replace("#", "");
  if (!/^([\da-f]{3}|[\da-f]{6})$/i.test(limpio)) return false;
  const largo = limpio.length === 3 ? limpio.split("").map((letra) => letra + letra).join("") : limpio;
  const [r, g, b] = [0, 2, 4].map((inicio) => parseInt(largo.slice(inicio, inicio + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const luz = (max + min) / 2;
  const saturacion = max === min ? 0 : (max - min) / (1 - Math.abs(2 * luz - 1));
  return saturacion >= 0.28 && luz >= 0.18 && luz <= 0.62;
}

function acentoDe(nuevo, previa, brief, semilla) {
  const color = colorDe(nuevo, "");
  const pidio = /\bcolor(es)?\b|acento|\btonos?\b|negro|blanc[oa]|gris|plateado|dorado|oscuro|claro|paleta/i.test(brief);
  if (previa && !pidio) {
    const anterior = colorDe(previa?.acento, "");
    if (anterior) return anterior;
  }
  if (color) return color;
  const anterior = colorDe(previa?.acento, "");
  if (anterior) return anterior;
  let suma = 0;
  for (const letra of String(semilla || "")) suma = (suma + letra.charCodeAt(0)) % 997;
  return ACENTOS[suma % ACENTOS.length];
}

function datosDe(nuevo, previo) {
  if (typeof nuevo === "string" && /^(quitar|ninguno|none)$/i.test(nuevo.trim())) return [];
  const lista = (Array.isArray(nuevo) ? nuevo : [])
    .map((item) => ({ etiqueta: limpiar(item?.etiqueta, 24), valor: limpiar(item?.valor, 44) }))
    .filter((item) => item.etiqueta && item.valor)
    .slice(0, 6);
  if (lista.length) return lista;
  return Array.isArray(previo) ? previo.slice(0, 6) : [];
}

const CLAVES_EXTRAS = [
  "hero", "degradado", "video", "countdown", "badges", "impacto", "zigzag", "soloLogo", "testimonios", "logos", "precios",
  "galeria", "carrusel", "estadisticas", "franja", "formulario", "validacion", "privacidad", "pais", "ctaRepetido", "mapa", "legales",
  "newsletter", "copyright", "redes", "whatsappFlotante", "volverArriba", "cookies", "oferta", "fuente", "minimalista",
  "oscuroToggle", "medicion",
];

function crudoConExtras(raw) {
  const extras = raw.extras && typeof raw.extras === "object" ? { ...raw.extras } : {};
  const quita = (valor) => typeof valor === "string" && /^(quitar|ninguno|none)$/i.test(valor.trim());
  for (const clave of CLAVES_EXTRAS) {
    const valor = raw[clave];
    const vacio = valor === undefined || valor === null || valor === "" || (Array.isArray(valor) && !valor.length);
    if (!vacio && !Object.prototype.hasOwnProperty.call(extras, clave)) extras[clave] = valor;
  }
  if (!Object.prototype.hasOwnProperty.call(extras, "faq") && ((Array.isArray(raw.faq) && raw.faq.length) || quita(raw.faq))) {
    extras.faq = raw.faq;
  }
  const sobre = raw.sobre;
  if (!Object.prototype.hasOwnProperty.call(extras, "sobre") && ((sobre && typeof sobre === "object" && limpiar(sobre.titulo, 80)) || quita(sobre))) {
    extras.sobre = sobre;
  }
  return { ...raw, extras };
}

export async function construirLanding({ pedido, persona, env, actual, plan, medios = [] }) {
  const previa = actual && typeof actual === "object" ? actual : null;
  const system = [
    previa
      ? "Actualizas una landing que ya existe. Haz exactamente lo que pide el mensaje, aunque sean varios cambios a la vez o suenen raros: textos, colores, fondo, orden de las secciones, secciones nuevas, fotos o logo. No te niegues ni pidas aclaraciones: si el pedido es ambiguo, elige la interpretación que cumpla lo que pide y hazlo. No cambies nada que no te pidan. Conserva las secciones, el botón y los datos que no te pidan quitar. Si no te hablan de colores, deja el acento y el fondo como están. Si te piden blanco, negro u otro color, ese manda. Si piden algo que no está como campo propio, llévalo al campo más cercano (un texto nuevo va en la sección que corresponda). Para mover una sección devuelve orden completo; para esconderla, agrégala a ocultar; para mostrarla otra vez, sácala de ocultar. Si un texto está corto o suena a anuncio, reescríbelo con la misma información. Si una imagen se usa como logo, no la repitas en la galería. Cuando diga «la primera», «la segunda» o similar, cuenta las imágenes del último grupo subido, en el orden en que las subieron. Si pide una imagen con un texto, créalo en bloques con esa imagen y ese texto y pon «bloques» en el orden en el lugar pedido; no lo metas en la franja ni en la galería. Si el pedido no encaja en una sección fija, créalo en bloques y pon «bloques» en el orden en el lugar pedido. Si pide que un texto rote, se deslice, lata, flote, se mueva como marquesina o aparezca, créalo en un bloque con animacion (rotar, deslizar, latir, flotar, marquesina, aparecer o zoom). Si piden que el botón principal lleve a un enlace, pon ctaUrl con ese enlace exacto. Si piden algo debajo del formulario, usa un bloque con posicion: despues; si es un carrusel, con posicion: despues, carrusel: true y las imágenes."
      : "Armas el texto de una landing en español para un negocio real. Aunque el pedido sea de una línea, la página sale completa. Tú eliges el acento, el fondo, las secciones y las fotos. Si te nombran colores o un número de fotos, esos mandan. Nunca dejes la página a medias por falta de datos.",
    VOZ,
    instruccionPlan(plan),
    "Si te dan un precio, una fecha o un lugar, tienen que aparecer escritos.",
    ORDEN_PAGINA,
    DISENO,
  ].join(" ");

  const brief = limpiar(pedido, 12000);
  const previas = Array.isArray(previa?.imagenes) ? previa.imagenes.filter((item) => item?.url) : [];
  const permitidas = new Set([
    ...medios.map((item) => item.url),
    ...previas.map((item) => item.url),
    ...(typeof previa?.logo === "string" ? [previa.logo] : []),
    ...(Array.isArray(previa?.catalogo) ? previa.catalogo.map((item) => item?.imagen).filter(Boolean) : []),
  ]);
  const listaMedios = medios.length
    ? `\nFotos subidas por la persona (usa la url exacta si las pones en logo, imagenes o en la imagen de un producto; si una se llama «Logo», esa es el logo y no otra):\n${medios
      .map((item, index) => `- «${item.nombre}»${index === medios.length - 1 ? " (la última que subió)" : ""}: ${item.url}`)
      .join("\n")}`
    : "";
  const usuario = previa
    ? `Landing actual:\n${JSON.stringify({
      marca: previa.marca || "",
      acento: previa.acento || "",
      logo: previa.logo || "",
      orden: Array.isArray(previa.orden) ? previa.orden : [],
      ocultar: Array.isArray(previa.ocultar) ? previa.ocultar : [],
      datos: previa.datos || [],
      kicker: previa.kicker || "",
      titulo: previa.titulo || "",
      subtitulo: previa.subtitulo || "",
      introduccion: previa.introduccion || "",
      tituloBeneficios: previa.tituloBeneficios || "",
      tituloPasos: previa.tituloPasos || "",
      tituloParaQuien: previa.tituloParaQuien || "",
      tituloCierre: previa.tituloCierre || "",
      beneficios: previa.beneficios || [],
      pasos: previa.pasos || [],
      paraQuien: previa.paraQuien || [],
      catalogo: previa.catalogo || [],
      tituloCatalogo: previa.tituloCatalogo || "",
      ctaCatalogo: previa.ctaCatalogo || "",
      cierre: previa.cierre || "",
      prueba: previa.prueba || "",
      cta: previa.cta || "",
      footer: previa.footer || "",
      fondo: previa.fondo || "",
      banner: Boolean(previa.banner),
      imagenes: Array.isArray(previa.imagenes) ? previa.imagenes.map((item) => item?.url || item).slice(0, 30) : [],
      bloques: Array.isArray(previa.bloques) ? previa.bloques : [],
      ctaUrl: previa.ctaUrl || "",
      extras: previa.extras || {},
    }).slice(0, 14000)}${listaMedios}\nCambio pedido:\n${brief}`
    : `Persona: ${limpiar(persona, 80) || "el negocio"}${listaMedios}\nQué vende:\n${brief}`;

  const respuesta = await pedirTexto(env, system, usuario, 7000, { temperatura: 0.6, json: true });
  const raw = crudoConExtras(leerJson(respuesta.text));
  const beneficios = conservarLista(puntos(raw.beneficios, 10, 72, 420), previa?.beneficios, brief, "beneficio");
  const pasos = conservarLista(puntos(raw.pasos, 7, 72, 420), previa?.pasos, brief, "paso");
  const paraQuien = conservarLista(frases(raw.paraQuien, 6, 140), frases(previa?.paraQuien, 6, 140), brief, "para quien");
  let logo = logoDe(raw.logo, previa?.logo, permitidas);
  if (!previa && !logo) logo = medios.find((item) => /logo/i.test(item.nombre))?.url || "";
  const logoSubido = medios.find((item) => /logo/i.test(item.nombre))?.url;
  if (logoSubido && (!previa || /logo/i.test(brief))) logo = logoSubido;
  const marca = textoOpcional(raw.marca, previa?.marca, 40);
  const landing = {
    pedido: previa?.pedido ? limpiar(`${previa.pedido}\n${brief}`, 12000) : brief,
    marca,
    acento: acentoDe(raw.acento, previa, brief, marca || brief),
    logo,
    orden: seccionesDe(raw.orden).length ? seccionesDe(raw.orden) : seccionesDe(previa?.orden),
    ocultar: Object.prototype.hasOwnProperty.call(raw, "ocultar") ? seccionesDe(raw.ocultar) : seccionesDe(previa?.ocultar),
    datos: datosDe(raw.datos, previa?.datos),
    kicker: limpiar(raw.kicker, 42) || limpiar(previa?.kicker, 42),
    titulo: limpiar(raw.titulo, 96) || limpiar(previa?.titulo, 96),
    subtitulo: limpiar(raw.subtitulo, 360) || limpiar(previa?.subtitulo, 360),
    introduccion: textoOpcional(raw.introduccion, previa?.introduccion, 1400),
    tituloBeneficios: textoOpcional(raw.tituloBeneficios, previa?.tituloBeneficios, 48),
    tituloPasos: textoOpcional(raw.tituloPasos, previa?.tituloPasos, 48),
    tituloParaQuien: textoOpcional(raw.tituloParaQuien, previa?.tituloParaQuien, 48),
    tituloCierre: textoOpcional(raw.tituloCierre, previa?.tituloCierre, 48),
    beneficios,
    pasos,
    paraQuien,
    catalogo: catalogoDe(raw.catalogo, previa?.catalogo, permitidas),
    bloques: bloquesDe(raw.bloques, previa?.bloques, permitidas),
    tituloCatalogo: textoOpcional(raw.tituloCatalogo, previa?.tituloCatalogo, 48),
    ctaCatalogo: textoOpcional(raw.ctaCatalogo, previa?.ctaCatalogo, 20).replace(/^(ver detalles?|ver m[aá]s|m[aá]s informaci[oó]n)$/i, "Pedir"),
    cierre: textoOpcional(raw.cierre, previa?.cierre, 480),
    prueba: textoOpcional(raw.prueba, previa?.prueba, 320),
    cta: limpiar(raw.cta, 36) || limpiar(previa?.cta, 36) || "Quiero que me contacten",
    ctaUrl: Object.prototype.hasOwnProperty.call(raw, "ctaUrl")
      ? (/^https?:\/\//i.test(String(raw.ctaUrl || "").trim()) ? String(raw.ctaUrl).trim() : "")
      : (typeof previa?.ctaUrl === "string" ? previa.ctaUrl : ""),
    footer: textoOpcional(raw.footer, previa?.footer, 180),
    fondo: previa && !/\bfondo\b|\bcolor(es)?\b|blanc[oa]|negro|gris|oscuro|claro/i.test(brief)
      ? colorDe(previa.fondo || "", "")
      : colorDe(raw.fondo, previa?.fondo || ""),
    banner: banderaDe(raw.banner, previa?.banner),
    extras: extrasDe(raw, previa),
  };

  if (/blanco\s*y\s*negro|escala de grises|sin color|monocrom/i.test(brief)) {
    landing.acento = "#16181d";
    landing.fondo = "#ffffff";
  } else if (/\bfondo\s+negro\b|\btodo\s+negro\b|\bp[aá]gina\s+(en\s+)?negro\b/i.test(brief)) {
    landing.fondo = "#101216";
  } else if (/\bfondo\s+blanco\b|\btodo\s+blanco\b|\bp[aá]gina\s+(en\s+)?blanco\b/i.test(brief)) {
    landing.fondo = "#ffffff";
  }

  if (!landing.titulo || (!previa && landing.beneficios.length < 2)) {
    throw new Error("incompleto");
  }
  const sinAnimacion = /sin animaci|no (le )?(ponga|pongas|quiero) animaci|est[aá]tica|sin movimiento/i.test(brief);
  if (sinAnimacion) landing.extras.animacion = false;
  else if (!previa) landing.extras.animacion = true;
  if (landing.logo && /solo (el )?logo|sin (el )?nombre/i.test(brief)) landing.extras.soloLogo = true;
  else if (/(con|muestra|mostrar|pon) (el )?nombre/i.test(brief)) landing.extras.soloLogo = false;
  const elegidas = imagenesDe(raw.imagenes, permitidas, [...previas, ...medios], landing.logo);
  return { landing, tokens: respuesta.tokens, escenas: frases(raw.fotos, 20, 160), elegidas };
}

async function decidirFotos({
  env, pedido, persona, titulo, userId, campaignId, escenas, actual, previas, propias, elegidas, cuenta, intencion,
}) {
  let usadas = cuenta.usadas;
  const cerrar = (imagenes, imagenNota) => ({
    imagenes: imagenes.slice(0, 40),
    imagenNota,
    fotosIa: { mes: cuenta.mes, usadas },
  });
  if (elegidas.length) return cerrar(elegidas, "");
  if (propias.length && intencion.numero == null && !intencion.mas) {
    return cerrar([...previas, ...propias], "");
  }

  const generar = async (cantidad) => {
    const hecho = await imagenParaLanding({
      env, pedido, persona, titulo, userId, fotos: [], campaignId, escenas, cantidad,
    });
    usadas += hecho.generadas || 0;
    return hecho;
  };
  const pedidoDe = (numero, base) => {
    const pedidoNumero = numero == null ? base : numero;
    const cantidad = Math.max(0, Math.min(20, Number(pedidoNumero) || 0));
    const aviso = numero != null && numero > 20 ? "En este pedido hice 20 para que la página no se caiga. Pide otra tanda si quieres más." : "";
    return { cantidad, aviso };
  };

  if (!actual) {
    const vistas = escenas.filter(Boolean).length;
    const { cantidad, aviso } = pedidoDe(intencion.numero, vistas);
    if (!cantidad) return cerrar(propias, aviso);
    const hecho = await generar(cantidad);
    const nota = [hecho.imagenNota, aviso].filter(Boolean).join(" ");
    return cerrar(hecho.imagenes.length ? [...hecho.imagenes, ...propias] : propias, nota);
  }

  if (!intencion.habla) {
    if (!previas.length) {
      const vistas = escenas.filter(Boolean).length;
      if (vistas) {
        const hecho = await generar(vistas);
        if (hecho.imagenes.length) return cerrar([...hecho.imagenes, ...propias], hecho.imagenNota);
      }
    }
    return cerrar([...previas, ...propias], "");
  }

  const vistas = escenas.filter(Boolean).length;
  const { cantidad, aviso } = pedidoDe(intencion.numero, vistas);
  if (!cantidad) return cerrar([...previas, ...propias], aviso);
  const hecho = await generar(cantidad);
  const base = intencion.reemplazo ? previas.filter((item) => item.origen !== "ia") : previas;
  const imagenes = [...base, ...hecho.imagenes, ...propias];
  return cerrar(imagenes.length ? imagenes : previas, [hecho.imagenNota, aviso].filter(Boolean).join(" "));
}

async function responderLanding(body, env, token) {
  if (!env.OPENAI_API_KEY) {
    return { status: 500, payload: { error: "Falta la llave de la IA." } };
  }
  const usuario = await usuarioActual(env, token);
  if (!usuario) {
    return { status: 401, payload: { error: "Tu sesión venció. Entra otra vez." } };
  }

  const actual = body.actual && typeof body.actual === "object" ? body.actual : null;
  const pedido = limpiar(body.pedido, 12000);
  if (pedido.length < (actual ? 2 : 8)) {
    return {
      status: 400,
      payload: { error: actual ? "Dime qué quieres cambiar." : "Escribe un poco más. Con «vendo motos» alcanza para armar la página." },
    };
  }

  const campana = await campanaDe(env, token, usuario, body.campaignId);
  let dueno = usuario.id;
  if (campana?.user_id) dueno = campana.user_id;
  else if (usuario.rol === "admin" && UUID.test(String(body.userId || ""))) dueno = String(body.userId);

  try {
    const medios = mediosDe(env, body.medios);
    const armado = await construirLanding({
      pedido,
      persona: body.persona,
      env,
      actual,
      plan: body.plan,
      medios,
    });
    const previas = Array.isArray(actual?.imagenes) ? actual.imagenes.filter((item) => item?.url).slice(0, 40) : [];
    const reglas = await reglasFotos(env, token, usuario);
    const cuenta = usadasDelMes(actual, previas);
    const intencion = intencionFotos(pedido);
    const propias = fotosElegidas(env, [
      ...(Array.isArray(body.fotos) ? body.fotos : []),
      ...medios.filter((item) => item.url !== armado.landing.logo),
    ]).filter((item) => !previas.some((previa) => previa.url === item.url));
    const esCarrusel = /carrusel/i.test(pedido) && (propias.length > 0 || previas.length > 0);
    const foto = esCarrusel
      ? { imagenes: [...propias, ...previas].slice(0, 12), imagenNota: "", fotosIa: null }
      : await decidirFotos({
        env,
        pedido,
        persona: armado.landing.marca || body.persona,
        titulo: armado.landing.titulo,
        userId: dueno,
        campaignId: campana?.id || null,
        escenas: armado.escenas,
        actual,
        previas,
        propias,
        elegidas: armado.elegidas,
        reglas,
        cuenta,
        intencion,
      });
    if (foto.imagenes.length > 1 && !/quita(r)? (la )?galeria/i.test(planoDe(pedido))) {
      armado.landing.extras = { ...armado.landing.extras, galeria: true };
    }
    return {
      status: 200,
      payload: {
        tokens: armado.tokens,
        landing: { ...armado.landing, imagenes: foto.imagenes, imagenNota: foto.imagenNota, fotosIa: foto.fotosIa },
      },
    };
  } catch (error) {
    console.error("responderLanding", error?.message || error);
    return {
      status: 502,
      payload: {
        error: "No se pudo armar la página. Intenta de nuevo con un poco más de detalle.",
        detalle: String(error?.message || error || "").slice(0, 300),
      },
    };
  }
}

export async function construirFlujo({ pedido, env }) {
  const system = [
    "Conviertes un pedido en una automatización corta para un panel de contactos.",
    "Devuelve solo JSON con nombre (máximo 48 caracteres) y pasos (de 1 a 4).",
    "Cada paso tiene cuando y entonces.",
    "El entonces solo puede avisar en el panel, dejar un recordatorio o pasar el contacto a contactado.",
    "No prometas enviar WhatsApp, correo ni SMS.",
    "Español, sin emojis.",
  ].join(" ");

  const respuesta = await pedirTexto(env, system, limpiar(pedido, 800), 800);
  const raw = leerJson(respuesta.text);
  const pasos = (Array.isArray(raw.pasos) ? raw.pasos : [])
    .slice(0, 4)
    .map((item) => ({ cuando: limpiar(item?.cuando, 120), entonces: limpiar(item?.entonces, 120) }))
    .filter((item) => item.cuando && item.entonces);
  const nombre = limpiar(raw.nombre, 48);
  if (!nombre || pasos.length < 1) throw new Error("incompleto");
  return { nombre, pedido: limpiar(pedido, 800), pasos };
}

async function responderFlujo(body, env, token) {
  if (!env.OPENAI_API_KEY) {
    return { status: 500, payload: { error: "Falta la llave de la IA." } };
  }
  if (!(await sesionValida(env, token))) {
    return { status: 401, payload: { error: "Tu sesión venció. Entra otra vez." } };
  }
  const pedido = limpiar(body?.pedido, 800);
  if (pedido.length < 8) {
    return { status: 400, payload: { error: "Describe qué tiene que pasar." } };
  }
  try {
    const flujo = await construirFlujo({ pedido, env });
    return { status: 200, payload: { flujo } };
  } catch {
    return { status: 502, payload: { error: "No se pudo armar la regla. Intenta de nuevo." } };
  }
}

function imagenDe(valor) {
  const texto = String(valor || "");
  if (/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=\s]+$/i.test(texto) && texto.length < 1800000) return texto;
  return "";
}

function conversacionDe(body, tope, largo) {
  const chat = (Array.isArray(body?.messages) ? body.messages : [])
    .slice(-tope)
    .filter((item) => item && (item.role === "user" || item.role === "model"))
    .map((item) => {
      const role = item.role === "model" ? "assistant" : "user";
      const texto = limpiar(item.text, largo);
      const imagen = role === "user" ? imagenDe(item.image) : "";
      if (!texto && !imagen) return null;
      if (!imagen) return { role, content: texto };
      return {
        role,
        content: [
          { type: "text", text: texto || "Mira esta imagen." },
          { type: "image_url", image_url: { url: imagen } },
        ],
      };
    })
    .filter(Boolean);
  while (chat.length && chat[0].role !== "user") chat.shift();
  return chat;
}

async function completarChat(env, system, chat, maxTokens) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0.3,
      max_tokens: maxTokens,
      messages: [{ role: "system", content: system }, ...chat],
    }),
  });
  const payload = await response.json().catch(() => ({}));
  const text = String(payload.choices?.[0]?.message?.content || "").trim();
  if (!response.ok || !text) return "";
  return text;
}

function textoLanding(pagina) {
  const landing = pagina?.campaign?.landing || {};
  const extras = landing.extras || {};
  const persona = pagina?.person || {};
  const lineas = [
    `Marca: ${limpiar(landing.marca || persona.nombre, 80)}`,
    `Título: ${limpiar(landing.titulo || pagina?.campaign?.titular, 120)}`,
    `Subtítulo: ${limpiar(landing.subtitulo || pagina?.campaign?.mensaje, 360)}`,
    `Introducción: ${limpiar(landing.introduccion, 1400)}`,
    `Cierre: ${limpiar(landing.cierre, 480)}`,
    `WhatsApp: ${limpiar(pagina?.campaign?.whatsapp || persona.whatsapp, 30)}`,
    `Correo: ${limpiar(pagina?.campaign?.correoCampana || persona.correo, 80)}`,
    `Empresa: ${limpiar(pagina?.campaign?.empresa, 80)}`,
    `Dirección: ${limpiar(pagina?.campaign?.direccionEmpresa, 160)}`,
    `Reseñas: ${limpiar(pagina?.campaign?.resenas, 180)}`,
    `Instagram: ${limpiar(persona.instagram, 160)}`,
    `Facebook: ${limpiar(persona.facebook, 160)}`,
    `LinkedIn: ${limpiar(persona.linkedin, 160)}`,
    `TikTok: ${limpiar(persona.tiktok, 160)}`,
    `Sitio: ${limpiar(persona.web, 160)}`,
    `Agendar: ${limpiar(persona.calendly, 160)}`,
    `Quién atiende: ${limpiar(persona.nombre, 80)}. ${limpiar(persona.bio, 400)}`,
  ];
  for (const item of (Array.isArray(landing.datos) ? landing.datos : []).slice(0, 4)) {
    lineas.push(`Dato: ${limpiar(item?.etiqueta, 24)} = ${limpiar(item?.valor, 44)}`);
  }
  for (const item of (Array.isArray(landing.beneficios) ? landing.beneficios : []).slice(0, 6)) {
    lineas.push(`Beneficio: ${limpiar(item?.titulo, 80)}. ${limpiar(item?.texto, 280)}`);
  }
  for (const item of (Array.isArray(landing.pasos) ? landing.pasos : []).slice(0, 5)) {
    lineas.push(`Paso: ${limpiar(item?.titulo, 80)}. ${limpiar(item?.texto, 280)}`);
  }
  for (const item of (Array.isArray(landing.paraQuien) ? landing.paraQuien : []).slice(0, 4)) {
    lineas.push(`Para quién: ${limpiar(typeof item === "string" ? item : item?.texto, 110)}`);
  }
  for (const item of (Array.isArray(landing.catalogo) ? landing.catalogo : []).slice(0, 9)) {
    const rasgos = (Array.isArray(item?.caracteristicas) ? item.caracteristicas : []).map((rasgo) => limpiar(rasgo, 70)).filter(Boolean).join(", ");
    lineas.push(`Producto: ${limpiar(item?.nombre, 60)}. ${limpiar(item?.detalle, 180)}. ${limpiar(item?.precio, 28)}. ${rasgos}`);
  }
  for (const item of (Array.isArray(extras.faq) ? extras.faq : []).slice(0, 6)) {
    lineas.push(`Pregunta: ${limpiar(item?.pregunta, 120)} Respuesta: ${limpiar(item?.respuesta, 360)}`);
  }
  for (const item of (Array.isArray(extras.precios) ? extras.precios : []).slice(0, 3)) {
    lineas.push(`Precio: ${limpiar(item?.nombre, 36)} ${limpiar(item?.precio, 28)}. ${limpiar(item?.detalle, 160)}`);
  }
  if (extras.sobre?.titulo) lineas.push(`Sobre: ${limpiar(extras.sobre.titulo, 80)}. ${limpiar(extras.sobre.texto, 520)}`);
  if (landing.prueba) lineas.push(`Prueba: ${limpiar(landing.prueba, 320)}`);
  if (landing.footer) lineas.push(`Pie: ${limpiar(landing.footer, 180)}`);
  return lineas.filter((item) => {
    const valor = item.split(":").slice(1).join(":").trim();
    return valor && valor !== "undefined" && valor !== ".";
  }).join("\n").slice(0, 9000);
}

async function paginaPorSlug(env, slug) {
  const response = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/rpc/pagina_publica`, {
    method: "POST",
    headers: {
      apikey: env.VITE_SUPABASE_KEY,
      Authorization: `Bearer ${env.VITE_SUPABASE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_slug: slug }),
  });
  const pagina = await response.json().catch(() => null);
  return pagina && typeof pagina === "object" ? pagina : null;
}

async function responderVisita(body, env) {
  if (!env.OPENAI_API_KEY) return { status: 500, payload: { error: "Falta la llave de la IA." } };
  const slug = String(body?.slug || "").trim().toLowerCase();
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return { status: 400, payload: { error: "No encontré esa página." } };
  const chat = conversacionDe(body, 8, 500);
  if (!chat.length) return { status: 400, payload: { error: "Escribe una pregunta." } };
  const pagina = await paginaPorSlug(env, slug);
  const ficha = textoLanding(pagina);
  if (!pagina?.campaign || !ficha) return { status: 404, payload: { error: "Esta página no tiene un chat." } };
  const marca = limpiar(pagina.campaign.landing?.marca || pagina.campaign.nombre || pagina.person?.nombre, 80) || "esta página";
  const system = [
    `Atiendes en la página «${marca}». El botón se llama Habla con nosotros. Hablas en español, claro y breve, como quien vende ese producto. Responde en dos o cuatro frases y cierra con el siguiente paso: formulario o WhatsApp.`,
    "Respondes solo con lo escrito de esta página: qué venden, precios, lugar, horarios, empresa, reseñas, WhatsApp, Instagram, Facebook, correo y el resto de contactos. Si preguntan cómo escribir, da el número o el enlace que esté.",
    "Si un precio, plazo o dato no está escrito, no digas «no sé» ni «no tengo ese dato». Responde lo que sí está en la página y cierra invitando a escribir por el formulario o el WhatsApp para confirmarlo. No inventes precios, plazos ni disponibilidad. No hables de otras páginas ni del panel de c2-me.",
    `Información de esta página:\n${ficha}`,
  ].join("\n");
  const text = await completarChat(env, system, chat, 400);
  if (!text) return { status: 502, payload: { error: "No pude responder. Intenta otra vez." } };
  return { status: 200, payload: { text } };
}

const GUIA_PANEL = [
  "Crear una campaña: en el menú entra a Chat, pulsa Nuevo, pon el nombre, escribe qué quieres que tenga la página y elige Publicada o Pausada. El botón Crear campaña la guarda y arma la página.",
  "Editar una página: abre el chat de esa campaña y pide el cambio con tus palabras. Puede cambiar textos, colores, el fondo, el logo, las fotos, el orden de las secciones, esconder una sección y agregar catálogo, precios o preguntas.",
  "Logo y fotos: al crear puedes subirlos. Dentro del chat de la campaña, el clip guarda la foto en esa campaña y luego le dices si es el logo, la portada o la foto de un producto.",
  "Contactos: quien deja sus datos en la página aparece en Contactos, con la fecha en que los dejó. Los estados son nuevo, contactado y cerrado. Se filtran por campaña, país y fecha.",
  "Educación: los cursos se agrupan por plan. Cada curso tiene módulos y cada módulo tiene varias lecciones con video. El plan de un curso es el mínimo que lo ve: Demo y Basic ven la academia Basic; Pro ve Basic y Pro; Premium ve todas. El administrador puede crear el curso con sus módulos y lecciones desde el mismo formulario.",
  "Informes muestra las visitas y los contactos. Multimedia guarda las fotos.",
  "Planes de la cuenta: los precios, landings y tokens actuales están en el bloque «Planes de la cuenta» de abajo, que sale de lo que el administrador tiene guardado en Planes. El administrador puede editar precios, landings y tokens ahí, y no tiene tope. Si cambia un número en Planes, ese bloque ya trae el dato nuevo.",
  "La compra de una cuenta nueva se hace en https://c2-me.com con Stripe o PayPal. Al confirmarse ese pago se crea la cuenta, el ID y se envían la factura y el acceso. La mensualidad se paga dentro del panel, en Suscripciones: quien ya tiene Basic, Pro o Premium pulsa Pagar mensualidad y, al confirmarse, se suma un mes. Quien está en Demo entra a Suscripciones y pulsa Actualizar en Basic, Pro o Premium; paga la compra de ese plan y el mes queda activo. El precio y el IVA los pone el administrador en Planes. Si no cambia el IVA, queda en 13%. El menú Pagos del panel no guarda facturas de los contactos. El administrador también puede anotar un pago a mano en Cuentas.",
  "Launchpad muestra lo que ya sirve y lo que falta conectar. El bloque WhatsApp se cambia ahí mismo o en la configuración de la cuenta, igual que el correo. Si se marca Mostrar el botón flotante de WhatsApp, ese número aparece como botón en las landings de esa cuenta para que la gente le escriba. No es el chat de esta ayuda ni el chat de la landing. El administrador puede pausar una cuenta para cerrarle el acceso, o eliminarla.",
  "Cada landing pública tiene un botón flotante que dice Habla con nosotros. Ese chat responde solo lo de esa página: el producto, el precio, el WhatsApp, Instagram y los demás contactos. No es la ayuda del panel. Desde esta ayuda se nombra la landing y se pide el cambio, por ejemplo «en la landing de motos pon el precio en 5000». El administrador puede cambiar cualquiera. Una cuenta Demo no ve los cursos Pro ni Premium.",
  "Las fotos de la IA no tienen tope por plan. Si el pedido dice un número, usa ese. Si no dice número, pone las que hagan falta para una página completa, y puede llegar a 20 en un solo pedido. Si quieren más, piden otra tanda. También pueden subir las suyas. Si no dicen colores, la IA los elige. Si piden blanco, negro u otro color, usa ese.",
  "Quien pregunte puede adjuntar una imagen. Léela y responde con lo que se vea, sin inventar texto que no esté.",
  "Esta burbuja de Ayuda sí cambia una landing si nombran cuál. El chat de Campañas también la cambia. La landing pública no tiene chat.",
  "Menú del panel: Tablero, Chat, Campañas, Contactos, Cuentas, Planes, Educación, Avisos, Documentos, Calendarios, Soporte, Recomendaciones, Comentarios y Cuenta. Calendarios guarda la cita y, si la persona conecta su Gmail, también sale en Google Calendar. La compra de la membresía está en c2-me.com. Automatización deja avisos dentro del panel y no manda WhatsApp ni correo.",
  "Multimedia muestra las fotos de esa cuenta, agrupadas por landing. Quitar borra el archivo. Si esa foto estaba en la página, el recuadro queda vacío. No hay descarga automática y las fotos no se borran solas al mes.",
  "Hay tres ayudas. Ayuda, esta burbuja, explica el panel y puede cambiar la landing que nombren. Datos del panel es solo del administrador y consulta cuentas, campañas y contactos. Enseñarle es solo del administrador: lo que guarda ahí se queda en la base y lo usan todas las cuentas. No se borra al día siguiente ni al pasar de 20.",
  "El chat de esta burbuja solo muestra los últimos 20 mensajes. Del 21 en adelante sale de la pantalla. Eso no borra lo que el administrador guardó en Enseñarle.",
  "Cuenta deja cambiar el correo y el WhatsApp de la persona. Cada campaña tiene los suyos: WhatsApp, correo, redes, empresa, reseñas de Google, enlace de pago, clave de Brevo y número de lista. Esos datos no se copian solos de la cuenta. Brevo no manda correos hasta que el dueño pegue su clave y el número de lista. El calendario guarda la cita aquí. Conectar con Google autoriza el Gmail de esa persona y las citas nuevas también salen en su Google Calendar.",
  "Si el plan vence, hay 3 días de aviso en rojo: el panel sigue y la página pública también. Al cumplirse, el panel se bloquea y la página deja de verse. El correo de aviso espera el buzón de la empresa. El formulario guarda el contacto y, si la campaña tiene WhatsApp, abre el chat ya escrito para que la persona lo envíe.",
  "Cuenta deja cambiar el correo y el WhatsApp. El admin pausa o elimina una cuenta en Cuentas. No puede borrarse a sí mismo. Equipo es la etiqueta interna del administrador, no un plan de venta.",
  "Los tokens del plan son el cupo para crear y editar páginas. No son un cobro extra. Las fotos de la IA las paga el dueño de la app, no se le suman al precio del plan del cliente.",
].join(" ");

function listaDePlanes(valor) {
  let lista = valor;
  if (typeof lista === "string") {
    try {
      lista = JSON.parse(lista);
    } catch {
      lista = null;
    }
  }
  return Array.isArray(lista)
    ? lista.filter((item) => item && typeof item === "object" && !item.soloAdmin)
    : [];
}

async function planesActuales(env, token) {
  const filas = await tablaDe(env, token, "ajustes?select=valor&clave=eq.planes_config&limit=1");
  return listaDePlanes(filas?.[0]?.valor);
}

function guiaPlanes(planes) {
  const partes = (planes || []).map((plan) => {
    const nombre = limpiar(plan.label || String(plan.name || "").replace(/^Contact2me /i, ""), 30) || "Plan";
    const monto = limpiar(plan.amount, 30);
    const periodo = limpiar(plan.period, 20);
    const precio = monto
      ? `${monto}${periodo ? (periodo.startsWith("/") ? periodo : ` ${periodo}`) : ""}`
      : "sin precio";
    const landings = Number(plan.landings);
    const creadas = Number(plan.creadas);
    const tokens = Number(plan.tokens);
    const cupo = [
      Number.isFinite(creadas) && creadas >= 0 ? `${creadas} ${creadas === 1 ? "campaña creada" : "campañas creadas"}` : "",
      Number.isFinite(landings) && landings >= 0 ? `${landings} ${landings === 1 ? "publicada" : "publicadas"} a la vez` : "",
      Number.isFinite(tokens) && tokens >= 0 ? `${tokens.toLocaleString("es-CR")} tokens de referencia` : "",
    ].filter(Boolean).join(" y ");
    return `- ${nombre}: ${precio}${cupo ? `, ${cupo}` : ""}`;
  });
  if (!partes.length) return "Planes de la cuenta: todavía no hay datos cargados en el panel.";
  return [
    "Planes de la cuenta, con los datos que el administrador tiene ahora en el panel (no se pagan dentro de la app):",
    ...partes,
    "Topes de campañas: Demo crea 1 y publica 1; Basic crea 3 y publica 2 a la vez; Pro crea 7 y publica 5 a la vez; Premium crea 15 y publica 10 a la vez. Las creadas cuentan en total, no por mes: para crear otra hay que borrar una. Si ya tiene el máximo publicado, la nueva queda en pausa hasta que pause otra. En Campañas la barra es azul hasta el tope de publicadas y roja en las que pasan de ese número.",
    "Demo dura 30 días desde que se crea la cuenta. Los planes de pago se pagan cada mes. Cuando vence la prueba o el mes y no se ha pagado, la cuenta puede entrar y mirar, pero no puede crear, cambiar, publicar ni borrar nada, y la IA le dice que tiene que pagar su membresía en www.c2-me.com. El administrador registra el pago en Cuentas con Registrar pago y la cuenta vuelve a funcionar.",
    "Cada cuenta tiene un ID que empieza por DEM, BAS, PRO o PRE según el plan, más un número. Se ve en el tablero y en Cuentas.",
    "Soporte: en el menú, Contáctanos manda un mensaje con archivos o imágenes a la bandeja del administrador, con el ID, la fecha y la hora. Recomienda: se elige el plan, se genera un código y un mensaje con el ID de quien recomienda y el enlace de esa membresía. Recomendar no da cupones ni dinero. El administrador ve el reporte con el estado INACTIVO o ACTIVO.",
    "Academia: Demo y Basic ven la academia Basic; Pro ve Basic y Pro; Premium ve todas.",
    "El administrador puede editar precios, topes, tokens y el enlace de cada membresía en Planes, y no tiene tope.",
  ].join("\n");
}

function cupoDePlan(planes, membresia) {
  const nombre = String(membresia || "");
  const corto = nombre.replace(/^Contact2me /i, "");
  const plan = (planes || []).find((item) => item && (item.name === nombre || item.label === corto));
  const cupo = Number(plan?.landings);
  return Number.isFinite(cupo) && cupo >= 0 ? cupo : null;
}

function creadasDePlan(planes, membresia) {
  const nombre = String(membresia || "");
  const corto = nombre.replace(/^Contact2me /i, "");
  const plan = (planes || []).find((item) => item && (item.name === nombre || item.label === corto));
  const tope = Number(plan?.creadas);
  if (Number.isFinite(tope) && tope >= 0) return tope;
  if (/premium/i.test(nombre)) return 15;
  if (/\bpro\b/i.test(nombre)) return 7;
  if (/basic/i.test(nombre)) return 3;
  if (/demo/i.test(nombre)) return 1;
  return null;
}

function resumenCuentas(cuentas, campanas, planes) {
  if (!Array.isArray(cuentas) || !cuentas.length) return "";
  const ahora = new Date();
  const lineas = cuentas.slice(0, 80).map((persona) => {
    const nombre = limpiar(persona.nombre, 40) || "Sin nombre";
    const rol = limpiar(persona.rol, 20) || "cliente";
    const membresia = limpiar(persona.membresia, 40) || "sin plan";
    if (rol === "admin" || /equipo/i.test(membresia)) {
      return `- ${nombre} · ${rol} · ${membresia} · sin tope`;
    }
    const cupo = cupoDePlan(planes, membresia);
    const creadasTope = creadasDePlan(planes, membresia);
    const propias = (campanas || []).filter((item) => item.user_id === persona.id);
    const publicadas = propias.filter((item) => item.estado === "activa").length;
    const id = limpiar(persona.codigo, 20);
    const vence = String(persona.pagado_hasta || "").slice(0, 10);
    const pago = vence ? (vence <= ahora.toISOString().slice(0, 10) ? ` · vencida desde ${vence}` : ` · al día hasta ${vence}`) : "";
    return `- ${id ? `${id} · ` : ""}${nombre} · ${rol} · ${membresia} · ${propias.length} de ${creadasTope ?? "sin tope"} creadas · ${publicadas} de ${cupo ?? "sin tope"} publicadas${pago}`;
  });
  return [
    "Cuentas, su ID, sus campañas creadas y publicadas, y si están al día con el pago:",
    ...lineas,
  ].join("\n");
}

function palabrasDe(texto) {
  return [...new Set(planoDe(texto).split(/[^a-z0-9]+/).filter((item) => item.length > 3))];
}

async function leerDocumentos(env, token, pregunta) {
  const filas = [];
  for (let desde = 0; desde < 1000; desde += 200) {
    const response = await fetch(
      `${env.VITE_SUPABASE_URL}/rest/v1/documentos_ia?select=nombre,texto,created_at&order=created_at.desc`,
      {
        headers: {
          apikey: env.VITE_SUPABASE_KEY,
          Authorization: `Bearer ${token}`,
          Range: `${desde}-${desde + 199}`,
        },
      },
    );
    const lote = await response.json().catch(() => []);
    if (!Array.isArray(lote) || !lote.length) break;
    filas.push(...lote);
    if (lote.length < 200) break;
  }
  const claves = palabrasDe(pregunta);
  const piezas = filas
    .map((item) => {
      const nombre = limpiar(item?.nombre, 80);
      const texto = limpiar(item?.texto, 6000);
      const ficha = `${nombre}: ${texto}`;
      if (ficha.length < 4) return null;
      const plano = planoDe(ficha);
      const puntos = claves.reduce((suma, clave) => suma + (plano.includes(clave) ? 1 : 0), 0);
      return { ficha, puntos };
    })
    .filter(Boolean)
    .sort((a, b) => b.puntos - a.puntos);
  let salida = "";
  for (const item of piezas) {
    if (salida.length + item.ficha.length > 32000) continue;
    salida = salida ? `${salida}\n\n${item.ficha}` : item.ficha;
  }
  return salida;
}

function planoDe(valor) {
  return String(valor || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function pareceCambio(texto) {
  return /\b(cambia|cambiar|cambiale|pon|poner|ponle|quita|quitar|edita|editar|actualiza|mueve|mover|agrega|agregar|esconde|hazle|corrige|reescribe|fondo|color|titulo|foto|imagen|galeria|logo|seccion|catalogo|boton)\b/i.test(planoDe(texto));
}

function campanaNombrada(texto, campanas) {
  const plano = planoDe(texto);
  return (Array.isArray(campanas) ? campanas : []).filter((item) => {
    const nombre = planoDe(item?.nombre);
    const slug = planoDe(item?.slug);
    return (nombre.length > 2 && plano.includes(nombre)) || (slug.length > 2 && plano.includes(slug));
  });
}

async function responderAyuda(body, env, token) {
  if (!env.OPENAI_API_KEY) return { status: 500, payload: { error: "Falta la llave de la IA." } };
  if (!(await sesionValida(env, token))) return { status: 401, payload: { error: "Tu sesión venció. Entra otra vez." } };
  const chat = conversacionDe(body, 10, 800);
  if (!chat.length) return { status: 400, payload: { error: "Escribe una pregunta." } };
  const ultimo = [...(Array.isArray(body?.messages) ? body.messages : [])].reverse().find((item) => item?.role === "user");
  const pregunta = String(ultimo?.text || "");
  const campanas = await tablaDe(env, token, "campanas?select=id,nombre,slug,landing,titular,mensaje&order=created_at.desc&limit=80");
  const coinciden = campanaNombrada(pregunta, campanas);
  if (coinciden.length > 1 && pareceCambio(pregunta)) {
    return { status: 200, payload: { text: `Hay varias con ese nombre: ${coinciden.map((item) => item.nombre).join(", ")}. Dime el nombre completo.` } };
  }
  const una = coinciden.length === 1 ? coinciden[0] : null;
  if (una && pareceCambio(pregunta) && /^[0-9a-f-]{36}$/i.test(String(una.id || ""))) {
    const hecho = await responderLanding({
      pedido: pregunta,
      actual: una.landing && typeof una.landing === "object" ? una.landing : null,
      persona: una.landing?.marca || una.nombre,
      campaignId: una.id,
      plan: { nombre: "Edicion" },
    }, env, token);
    if (hecho.status !== 200) return hecho;
    const landing = hecho.payload.landing;
    const guardado = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/campanas?id=eq.${una.id}`, {
      method: "PATCH",
      headers: {
        apikey: env.VITE_SUPABASE_KEY,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        landing,
        titular: landing.titulo || una.titular || "",
        mensaje: landing.subtitulo || una.mensaje || "",
      }),
    });
    if (!guardado.ok) return { status: 502, payload: { error: "La preparé, pero no pude guardarla." } };
    const aviso = landing.imagenNota ? ` ${landing.imagenNota}` : "";
    return { status: 200, payload: { text: `Listo. Ya cambié la landing «${una.nombre}».${aviso}`, actualizada: true } };
  }
  const documentos = await leerDocumentos(env, token, pregunta);
  const planes = await planesActuales(env, token);
  const perfil = await usuarioActual(env, token);
  let cuentasTexto = "";
  if (perfil?.rol === "admin") {
    const [cuentas, todas] = await Promise.all([
      tablaDe(env, token, "perfiles?select=id,nombre,rol,membresia,codigo,pagado_hasta,fecha_creacion&limit=200"),
      tablaDe(env, token, "campanas?select=id,user_id,estado,created_at&limit=1000"),
    ]);
    cuentasTexto = resumenCuentas(cuentas, todas, planes);
  }
  const ficha = una ? textoLanding({ campaign: { landing: una.landing || {}, nombre: una.nombre }, person: {} }) : "";
  const nombres = campanas.map((item) => limpiar(item.nombre, 60)).filter(Boolean).slice(0, 40).join(", ");
  const system = [
    "Eres la ayuda de c2-me.app. Respondes en español claro y sencillo, como si la persona no conociera el panel: explicas con pasos cortos y un ejemplo. Nada de respuestas secas de una línea.",
    "Si te preguntan cómo pedir una landing, explícales con un ejemplo de mensaje: «En la landing de mi negocio pon …», y diles que pueden pedir textos, fotos, logo, colores, orden de secciones, botones con enlace, carrusel, animaciones y subir fotos con el clip. Anímalos a escribir el pedido completo en una sola frase.",
    "Si de verdad no puedes resolver algo, no inventes: dile que escriba al administrador por WhatsApp al +506 6444 1991.",
    "Sabes el panel, los planes, las landings de esta cuenta y los apuntes del administrador. Esos apuntes no se borran al llegar a 20 ni al día siguiente. Respondes con eso. Si una cifra exacta no está escrita, dices la pantalla donde se ve y sigues ayudando. Nunca digas «no sé», «no lo tengo», «no tengo esa información», «eso no está cargado» ni «todavía no está». Si llega una imagen, respóndela con lo que se ve.",
    "Los tres modos: Ayuda (este) explica el panel y cambia landings; Datos es solo del administrador y responde cifras de cuentas, campañas, contactos y planes; Enseñarle es solo del administrador y guarda textos, enlaces, imágenes o audios para esta Ayuda.",
    "Si piden un cambio y nombran una landing, el sistema ya lo aplicó o te dirá que no la encontró. No les pidas que abran otro chat.",
    `Guía:\n${GUIA_PANEL}`,
    guiaPlanes(planes),
    cuentasTexto,
    nombres ? `Landings que esta cuenta puede ver: ${nombres}.` : "Esta cuenta todavía no tiene landings.",
    ficha ? `Contenido de la landing nombrada:\n${ficha}` : "",
    documentos ? `Documentos que dejó el administrador:\n${documentos}` : "",
  ].filter(Boolean).join("\n");
  const text = await completarChat(env, system, chat, 500);
  if (!text) return { status: 502, payload: { error: "No pude responder. Intenta otra vez." } };
  return { status: 200, payload: { text } };
}

async function tablaDe(env, token, consulta) {
  const response = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/${consulta}`, {
    headers: { apikey: env.VITE_SUPABASE_KEY, Authorization: `Bearer ${token}` },
  });
  const filas = await response.json().catch(() => []);
  return Array.isArray(filas) ? filas : [];
}

async function responderDatos(body, env, token) {
  if (!env.OPENAI_API_KEY) return { status: 500, payload: { error: "Falta la llave de la IA." } };
  const usuario = await usuarioActual(env, token);
  if (!usuario) return { status: 401, payload: { error: "Tu sesión venció. Entra otra vez." } };
  if (usuario.rol !== "admin") return { status: 403, payload: { error: "Esta consulta es solo del administrador." } };
  const chat = conversacionDe(body, 8, 800);
  if (!chat.length) return { status: 400, payload: { error: "Escribe qué quieres saber." } };
  const [cuentas, campanas, leads] = await Promise.all([
    tablaDe(env, token, "perfiles?select=id,nombre,membresia,rol,codigo,pagado_hasta,fecha_creacion&limit=200"),
    tablaDe(env, token, "campanas?select=id,user_id,nombre,slug,estado,visitas,created_at&order=visitas.desc&limit=1000"),
    tablaDe(env, token, "leads?select=user_id,nombre,estado,monto,fecha,campaign_id&order=fecha.desc&limit=120"),
  ]);
  const planes = await planesActuales(env, token);
  const porId = new Map(cuentas.map((item) => [item.id, limpiar(item.nombre, 40) || "Sin nombre"]));
  const porCampana = new Map(campanas.map((item) => [item.id, limpiar(item.nombre, 40)]));
  const conteo = { nuevo: 0, contactado: 0, cerrado: 0 };
  let vendido = 0;
  for (const lead of leads) {
    conteo[lead.estado] = (conteo[lead.estado] || 0) + 1;
    vendido += Number(lead.monto) || 0;
  }
  const resumen = [
    `Cuentas: ${cuentas.length}. Campañas: ${campanas.length}. Contactos recientes en esta lista: ${leads.length}.`,
    `De esos contactos, nuevos ${conteo.nuevo || 0}, contactados ${conteo.contactado || 0}, cerrados ${conteo.cerrado || 0}. Vendido sumado: ${vendido}.`,
    guiaPlanes(planes),
    resumenCuentas(cuentas, campanas, planes),
    "Campañas:",
    ...campanas.slice(0, 80).map((item) => `- ${limpiar(item.nombre, 40)} (${item.estado}, ${Number(item.visitas) || 0} visitas) de ${porId.get(item.user_id) || "una cuenta"}`),
    "Contactos más recientes:",
    ...leads.slice(0, 60).map((item) => `- ${limpiar(item.nombre, 40)} · ${item.estado} · ${Number(item.monto) || 0} · ${String(item.fecha || "").slice(0, 10)} · ${porCampana.get(item.campaign_id) || "campaña"} · ${porId.get(item.user_id) || "cuenta"}`),
  ].join("\n").slice(0, 16000);
  const system = [
    "Eres el asistente del administrador de c2-me.app. Respondes en español, con las cifras del resumen y sin inventar.",
    "Los tres modos: Ayuda explica el panel y cambia landings; Datos (este) es solo del administrador y responde cifras de cuentas, campañas, contactos y planes; Enseñarle es solo del administrador y guarda textos, enlaces, imágenes o audios para la Ayuda.",
    "Respondes con las cifras del resumen. Si una no está en la lista, das las que sí están y la pantalla donde se ve el resto. No inventes números y no menciones el modelo. Nunca digas «no sé», «no lo tengo», «no tengo esa información» ni «eso no está cargado».",
    `Resumen del panel:\n${resumen}`,
  ].join("\n");
  const text = await completarChat(env, system, chat, 600);
  if (!text) return { status: 502, payload: { error: "No pude responder. Intenta otra vez." } };
  return { status: 200, payload: { text } };
}

function enlaceSeguro(valor) {
  const texto = String(valor || "").trim();
  let url;
  try { url = new URL(texto); } catch { return ""; }
  if (url.protocol !== "https:" || texto.length > 300) return "";
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return "";
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0)/.test(host)) return "";
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) return "";
  return url.toString();
}

async function responderAprender(body, env, token) {
  const usuario = await usuarioActual(env, token);
  if (!usuario) return { status: 401, payload: { error: "Tu sesión venció. Entra otra vez." } };
  if (usuario.rol !== "admin") return { status: 403, payload: { error: "Solo el administrador puede enseñarle a la IA." } };
  if (!env.OPENAI_API_KEY) return { status: 500, payload: { error: "Falta la llave de la IA." } };
  if (body?.tipo === "imagen") {
    const imagen = imagenDe(body.imagen);
    if (!imagen) return { status: 400, payload: { error: "Sube una imagen JPG, PNG o WebP." } };
    const texto = await completarChat(
      env,
      "Describes una imagen para la ayuda de c2-me.app. Escribes en español todo el texto que se lea y qué se ve, sin inventar. Si no hay texto, describes la pantalla o el documento.",
      [{ role: "user", content: [{ type: "text", text: "Describe esta imagen para usarla como guía." }, { type: "image_url", image_url: { url: imagen } }] }],
      700,
    );
    if (!texto) return { status: 502, payload: { error: "No pude leer esa imagen." } };
    return { status: 200, payload: { nombre: `Imagen ${new Date().toISOString().slice(0, 10)}`, texto: limpiar(texto, 6000) } };
  }
  if (body?.tipo === "enlace") {
    const enlace = enlaceSeguro(body.url);
    if (!enlace) return { status: 400, payload: { error: "Pega un enlace https público." } };
    const respuesta = await fetch(enlace, { redirect: "follow", signal: AbortSignal.timeout(8000) }).catch(() => null);
    const tipo = respuesta?.headers.get("content-type") || "";
    if (!respuesta?.ok || !/text|html|json|xml/i.test(tipo)) {
      return { status: 400, payload: { error: "No pude leer esa página." } };
    }
    const crudo = (await respuesta.text()).slice(0, 180000);
    const texto = limpiar(crudo.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " "), 6000);
    if (texto.length < 40) return { status: 400, payload: { error: "Esa página no trae texto suficiente." } };
    return { status: 200, payload: { nombre: new URL(enlace).hostname, texto } };
  }
  if (body?.tipo === "audio") {
    const base = `${env.VITE_SUPABASE_URL}/storage/v1/object/public/medios/`;
    const url = String(body.url || "");
    if (!url.startsWith(base) || url.length > 400) return { status: 400, payload: { error: "Sube el audio otra vez." } };
    const archivo = await fetch(url);
    if (!archivo.ok) return { status: 400, payload: { error: "No encontré ese audio." } };
    const bytes = new Uint8Array(await archivo.arrayBuffer());
    if (!bytes.length || bytes.length > 12 * 1024 * 1024) {
      return { status: 400, payload: { error: "El audio tiene que pesar menos de 12 MB." } };
    }
    const forma = new FormData();
    forma.append("model", "whisper-1");
    forma.append("language", "es");
    forma.append("file", new Blob([bytes]), url.split("/").pop() || "audio.webm");
    const transcripcion = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` },
      body: forma,
    });
    const payload = await transcripcion.json().catch(() => ({}));
    const texto = limpiar(payload.text, 6000);
    if (!transcripcion.ok || !texto) return { status: 502, payload: { error: "No pude transcribir el audio." } };
    return { status: 200, payload: { nombre: `Audio ${new Date().toISOString().slice(0, 10)}`, texto } };
  }
  return { status: 400, payload: { error: "Elige un enlace o un audio." } };
}

function hoyCostaRica() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

async function bloqueoDePago(env, token) {
  if (!token || !env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_KEY) return null;
  const headers = { apikey: env.VITE_SUPABASE_KEY, Authorization: `Bearer ${token}` };
  const sesion = await fetch(`${env.VITE_SUPABASE_URL}/auth/v1/user`, { headers }).catch(() => null);
  if (!sesion?.ok) return null;
  const usuario = await sesion.json().catch(() => null);
  if (!usuario?.id) return null;
  const respuesta = await fetch(
    `${env.VITE_SUPABASE_URL}/rest/v1/perfiles?id=eq.${usuario.id}&select=rol,membresia,pagado_hasta`,
    { headers },
  ).catch(() => null);
  const filas = respuesta ? await respuesta.json().catch(() => []) : [];
  const fila = Array.isArray(filas) ? filas[0] : null;
  if (!fila || fila.rol === "admin" || fila.rol === "soporte" || fila.membresia === "Equipo" || !fila.pagado_hasta) return null;
  const vence = String(fila.pagado_hasta).slice(0, 10);
  const [anio, mes, dia] = vence.split("-").map(Number);
  const limite = new Date(Date.UTC(anio, mes - 1, dia + 3)).toISOString().slice(0, 10);
  if (hoyCostaRica() < limite) return null;
  const demo = /demo/i.test(String(fila.membresia || ""));
  const que = demo ? "Tu prueba de 30 días terminó." : "Tu plan venció y está pendiente de pago.";
  return {
    status: 402,
    payload: {
      vencida: true,
      text: "",
      error: `${que} Pasaron los 3 días de aviso. Puedes mirar el panel, pero no crear ni usar la IA hasta que el administrador registre el pago.`,
    },
  };
}

export async function atender(accion, body, env, token) {
  if (accion !== "visita") {
    const bloqueo = await bloqueoDePago(env, token);
    if (bloqueo) return bloqueo;
  }
  if (accion === "chat") return responderChat(body || {}, env, token);
  if (accion === "landing") return responderLanding(body || {}, env, token);
  if (accion === "flujo") return responderFlujo(body || {}, env, token);
  if (accion === "visita") return responderVisita(body || {}, env);
  if (accion === "ayuda") return responderAyuda(body || {}, env, token);
  if (accion === "datos") return responderDatos(body || {}, env, token);
  if (accion === "aprender") return responderAprender(body || {}, env, token);
  return { status: 404, payload: { error: "No encontré esa acción." } };
}
