export function serieDe(leads, dias) {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const puntos = [];
  for (let i = dias - 1; i >= 0; i -= 1) {
    const dia = new Date(hoy);
    dia.setDate(hoy.getDate() - i);
    const clave = dia.toISOString().slice(0, 10);
    puntos.push({
      clave,
      total: leads.filter((lead) => String(lead.fecha || "").slice(0, 10) === clave).length,
      etiqueta: dia.toLocaleDateString("es-CR", { day: "numeric", month: "short" }),
    });
  }
  return puntos;
}

export default function Linea({ puntos, titulo }) {
  const ancho = 640;
  const alto = 180;
  const maximo = Math.max(1, ...puntos.map((item) => item.total));
  const paso = puntos.length > 1 ? ancho / (puntos.length - 1) : ancho;
  const coords = puntos.map((item, index) => [
    index * paso,
    alto - 20 - (item.total / maximo) * (alto - 36),
  ]);
  const trazo = coords.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const salto = Math.max(1, Math.ceil(puntos.length / 6));

  return (
    <section className="panel stack">
      <div className="panel-head">
        <h2>{titulo}</h2>
        <span className="muted">{puntos.reduce((suma, item) => suma + item.total, 0)} en el periodo</span>
      </div>
      <svg className="linea" viewBox={`0 0 ${ancho} ${alto}`} role="img" aria-label={titulo}>
        <path d={trazo} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinejoin="round" />
        {coords.map(([x, y], index) => (
          <circle key={puntos[index].clave} cx={x} cy={y} r="3.5" fill="var(--accent)">
            <title>{`${puntos[index].etiqueta}: ${puntos[index].total}`}</title>
          </circle>
        ))}
      </svg>
      <div className="linea-eje">
        {puntos.filter((_, index) => index % salto === 0).map((item) => (
          <span key={item.clave}>{item.etiqueta}</span>
        ))}
      </div>
    </section>
  );
}
