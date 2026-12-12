export function youtubeIdDe(url) {
  const texto = enlaceDe(url);
  if (!texto) return "";
  const directo = texto.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|shorts\/|live\/|v\/))([\w-]{6,})/);
  if (directo) return directo[1];
  const watch = texto.match(/youtube\.com\/watch\?(?:[^#]*&)?v=([\w-]{6,})/);
  return watch ? watch[1] : "";
}

export function vimeoIdDe(url) {
  const texto = enlaceDe(url);
  if (!texto) return "";
  const vimeo = texto.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  return vimeo ? vimeo[1] : "";
}

export function pandaEmbedDe(url) {
  const texto = enlaceDe(url);
  if (!texto || !/panda/i.test(texto)) return "";
  if (/\/embed\/?/i.test(texto)) return texto;
  try {
    const enlace = new URL(texto);
    const id = enlace.searchParams.get("v");
    if (id && /pandavideo/i.test(enlace.host)) return `https://${enlace.host}/embed/?v=${encodeURIComponent(id)}`;
  } catch {
    return "";
  }
  return "";
}

export function embedDe(url) {
  const panda = pandaEmbedDe(url);
  if (panda) return panda;
  const vm = vimeoIdDe(url);
  if (vm) return `https://player.vimeo.com/video/${vm}`;
  const yt = youtubeIdDe(url);
  if (yt) return `https://www.youtube.com/embed/${yt}`;
  return "";
}

export function posterDe(url) {
  const yt = youtubeIdDe(url);
  if (yt) return `https://i.ytimg.com/vi/${yt}/mqdefault.jpg`;
  const vm = vimeoIdDe(url);
  if (vm) return `https://vumbnail.com/${vm}.jpg`;
  return "";
}

export function posterFallbackDe(url) {
  const yt = youtubeIdDe(url);
  return yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : "";
}

export function estaPausada(url) {
  return String(url || "").startsWith("pausada:");
}

export function enlaceDe(url) {
  const texto = String(url || "").trim();
  return texto.startsWith("pausada:") ? texto.slice(8) : texto;
}

export function conPausa(url, pausada) {
  const limpio = enlaceDe(url);
  return pausada && limpio ? `pausada:${limpio}` : limpio;
}
