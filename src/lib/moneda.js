const formato = new Intl.NumberFormat("es-CR", { maximumFractionDigits: 0 });

export function moneda(valor) {
  return `$${formato.format(Number(valor) || 0)}`;
}
