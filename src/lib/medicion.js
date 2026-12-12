const HOSTS = new Set([
  "connect.facebook.net",
  "cdn.brevo.com",
  "sibautomation.com",
  "www.googletagmanager.com",
  "www.google-analytics.com",
]);

function urlsSeguras(texto) {
  return [...String(texto || "").matchAll(/https:\/\/[^\s"'<>]+/g)]
    .map((item) => item[0])
    .filter((url) => {
      try {
        return HOSTS.has(new URL(url).host);
      } catch {
        return false;
      }
    });
}

function scriptUnaVez(id, src) {
  if (!src || document.getElementById(id)) return;
  const script = document.createElement("script");
  script.id = id;
  script.async = true;
  script.src = src;
  document.head.appendChild(script);
}

function pixelDe(texto) {
  const limpio = String(texto || "").trim();
  if (/^\d{5,20}$/.test(limpio)) return limpio;
  return limpio.match(/fbq\(['"]init['"],\s*['"](\d{5,20})['"]/)?.[1] || "";
}

function claveBrevo(texto) {
  const limpio = String(texto || "").trim();
  const explicita = limpio.match(/client_key["'\s:=]+([A-Za-z0-9_-]{8,})/);
  if (explicita) return explicita[1];
  const consulta = limpio.match(/[?&]key=([A-Za-z0-9_-]{8,})/);
  if (consulta) return consulta[1];
  if (/^[A-Za-z0-9_-]{8,}$/.test(limpio)) return limpio;
  return "";
}

export function instalarMedicion({ pixel, brevo }) {
  const id = pixelDe(pixel);
  if (id && !document.getElementById("c2m-pixel")) {
    const script = document.createElement("script");
    script.id = "c2m-pixel";
    script.text = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${id}');fbq('track','PageView');`;
    document.head.appendChild(script);
  }
  urlsSeguras(pixel).forEach((src, index) => scriptUnaVez(`c2m-pixel-src-${index}`, src));
  const clave = claveBrevo(brevo);
  if (clave) scriptUnaVez("c2m-brevo", `https://sibautomation.com/sa.js?key=${encodeURIComponent(clave)}`);
  urlsSeguras(brevo).forEach((src, index) => scriptUnaVez(`c2m-brevo-src-${index}`, src));
}
