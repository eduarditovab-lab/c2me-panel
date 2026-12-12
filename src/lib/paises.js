const CODES = [
  ["1809", "República Dominicana"],
  ["1829", "República Dominicana"],
  ["1849", "República Dominicana"],
  ["1787", "Puerto Rico"],
  ["1939", "Puerto Rico"],
  ["591", "Bolivia"],
  ["593", "Ecuador"],
  ["595", "Paraguay"],
  ["598", "Uruguay"],
  ["502", "Guatemala"],
  ["503", "El Salvador"],
  ["504", "Honduras"],
  ["505", "Nicaragua"],
  ["506", "Costa Rica"],
  ["507", "Panamá"],
  ["509", "Haití"],
  ["351", "Portugal"],
  ["34", "España"],
  ["39", "Italia"],
  ["33", "Francia"],
  ["49", "Alemania"],
  ["44", "Reino Unido"],
  ["51", "Perú"],
  ["52", "México"],
  ["53", "Cuba"],
  ["54", "Argentina"],
  ["55", "Brasil"],
  ["56", "Chile"],
  ["57", "Colombia"],
  ["58", "Venezuela"],
  ["1", "Estados Unidos o Canadá"],
].sort((a, b) => b[0].length - a[0].length);

const DESCONOCIDO = { nombre: "Sin identificar", codigo: "", supuesto: false };

const POR_ZONA = {
  "America/Costa_Rica": "506",
  "America/Mexico_City": "52",
  "America/Bogota": "57",
  "America/Lima": "51",
  "America/New_York": "1",
  "Europe/Madrid": "34",
};

export function paisDeTelefono(telefono, zona) {
  const raw = String(telefono || "");
  const digits = raw.replace(/\D/g, "");
  if (!digits) return DESCONOCIDO;

  if (!raw.trim().startsWith("+") && digits.length < 11) {
    const codigo = POR_ZONA[zona];
    const local = CODES.find(([code]) => code === codigo);
    if (!local) return DESCONOCIDO;
    return { nombre: local[1], codigo: `+${local[0]}`, supuesto: true };
  }

  const match = CODES.find(([code]) => digits.startsWith(code));
  if (!match) return DESCONOCIDO;
  return { nombre: match[1], codigo: `+${match[0]}`, supuesto: false };
}

export function numeroWhatsapp(telefono, codigo) {
  const digits = String(telefono || "").replace(/\D/g, "");
  const prefijo = String(codigo || "").replace(/\D/g, "");
  if (!prefijo || digits.startsWith(prefijo) || String(telefono || "").trim().startsWith("+")) return digits;
  return `${prefijo}${digits}`;
}

export function contarPaises(leads, zonaDe = () => undefined) {
  const mapa = new Map();
  for (const lead of leads) {
    const pais = paisDeTelefono(lead.telefono, zonaDe(lead));
    const actual = mapa.get(pais.nombre) || { ...pais, total: 0 };
    actual.total += 1;
    mapa.set(pais.nombre, actual);
  }
  return [...mapa.values()].sort((a, b) => b.total - a.total);
}
