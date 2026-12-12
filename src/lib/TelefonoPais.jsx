import { useEffect, useId, useRef, useState } from "react";

const PAISES = [
  { iso: "CR", nombre: "Costa Rica", codigo: "506" },
  { iso: "AR", nombre: "Argentina", codigo: "54" },
  { iso: "BO", nombre: "Bolivia", codigo: "591" },
  { iso: "BR", nombre: "Brasil", codigo: "55" },
  { iso: "CL", nombre: "Chile", codigo: "56" },
  { iso: "CO", nombre: "Colombia", codigo: "57" },
  { iso: "CU", nombre: "Cuba", codigo: "53" },
  { iso: "EC", nombre: "Ecuador", codigo: "593" },
  { iso: "SV", nombre: "El Salvador", codigo: "503" },
  { iso: "ES", nombre: "España", codigo: "34" },
  { iso: "US", nombre: "Estados Unidos o Canadá", codigo: "1" },
  { iso: "GT", nombre: "Guatemala", codigo: "502" },
  { iso: "HN", nombre: "Honduras", codigo: "504" },
  { iso: "MX", nombre: "México", codigo: "52" },
  { iso: "NI", nombre: "Nicaragua", codigo: "505" },
  { iso: "PA", nombre: "Panamá", codigo: "507" },
  { iso: "PY", nombre: "Paraguay", codigo: "595" },
  { iso: "PE", nombre: "Perú", codigo: "51" },
  { iso: "PR", nombre: "Puerto Rico", codigo: "1787", alias: ["1939"] },
  { iso: "DO", nombre: "República Dominicana", codigo: "1809", alias: ["1829", "1849"] },
  { iso: "UY", nombre: "Uruguay", codigo: "598" },
  { iso: "VE", nombre: "Venezuela", codigo: "58" },
  { iso: "DE", nombre: "Alemania", codigo: "49" },
  { iso: "AU", nombre: "Australia", codigo: "61" },
  { iso: "BE", nombre: "Bélgica", codigo: "32" },
  { iso: "BZ", nombre: "Belice", codigo: "501" },
  { iso: "CN", nombre: "China", codigo: "86" },
  { iso: "AE", nombre: "Emiratos Árabes", codigo: "971" },
  { iso: "FR", nombre: "Francia", codigo: "33" },
  { iso: "HT", nombre: "Haití", codigo: "509" },
  { iso: "NL", nombre: "Países Bajos", codigo: "31" },
  { iso: "IN", nombre: "India", codigo: "91" },
  { iso: "IE", nombre: "Irlanda", codigo: "353" },
  { iso: "IL", nombre: "Israel", codigo: "972" },
  { iso: "IT", nombre: "Italia", codigo: "39" },
  { iso: "JM", nombre: "Jamaica", codigo: "1876" },
  { iso: "JP", nombre: "Japón", codigo: "81" },
  { iso: "MA", nombre: "Marruecos", codigo: "212" },
  { iso: "NZ", nombre: "Nueva Zelanda", codigo: "64" },
  { iso: "PT", nombre: "Portugal", codigo: "351" },
  { iso: "GB", nombre: "Reino Unido", codigo: "44" },
  { iso: "RU", nombre: "Rusia", codigo: "7" },
  { iso: "ZA", nombre: "Sudáfrica", codigo: "27" },
  { iso: "CH", nombre: "Suiza", codigo: "41" },
  { iso: "TT", nombre: "Trinidad y Tobago", codigo: "1868" },
];

const POR_LARGO = PAISES
  .flatMap((pais) => [pais.codigo, ...(pais.alias || [])].map((codigo) => ({ pais, codigo })))
  .sort((a, b) => b.codigo.length - a.codigo.length);

function Bandera({ iso }) {
  const code = String(iso || "").toLowerCase();
  return (
    <img
      className="tel-pais-bandera"
      alt=""
      width="20"
      height="15"
      src={`https://flagcdn.com/20x15/${code}.png`}
      srcSet={`https://flagcdn.com/40x30/${code}.png 2x`}
    />
  );
}

function partir(valor) {
  const digitos = String(valor || "").replace(/\D/g, "");
  if (!digitos) return { iso: "CR", local: "" };
  const hallado = POR_LARGO.find((item) => digitos.startsWith(item.codigo));
  if (!hallado) return { iso: "CR", local: digitos };
  return { iso: hallado.pais.iso, local: digitos.slice(hallado.codigo.length) };
}

export default function TelefonoPais({ value, onChange, onBlur, disabled, required, placeholder = "Número" }) {
  const listaId = useId();
  const caja = useRef(null);
  const inicial = partir(value);
  const [iso, setIso] = useState(inicial.iso);
  const [local, setLocal] = useState(inicial.local);
  const [abierto, setAbierto] = useState(false);
  const [busca, setBusca] = useState("");
  const pais = PAISES.find((item) => item.iso === iso) || PAISES[0];

  useEffect(() => {
    const partes = partir(value);
    const emitido = local ? `${pais.codigo}${local}` : "";
    if (String(value || "").replace(/\D/g, "") === emitido) return;
    setIso(partes.iso);
    setLocal(partes.local);
  }, [value]);

  useEffect(() => {
    if (!abierto) return undefined;
    const cerrar = (event) => {
      if (!caja.current?.contains(event.target)) setAbierto(false);
    };
    const tecla = (event) => {
      if (event.key === "Escape") setAbierto(false);
    };
    document.addEventListener("pointerdown", cerrar);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", cerrar);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  const emitir = (siguientePais, siguienteLocal) => {
    const limpio = String(siguienteLocal || "").replace(/\D/g, "").slice(0, 15);
    setLocal(limpio);
    onChange?.(limpio ? `${siguientePais.codigo}${limpio}` : "");
  };

  const visibles = PAISES.filter((item) => {
    const texto = busca.trim().toLowerCase();
    if (!texto) return true;
    return `${item.nombre} ${item.codigo} ${item.iso}`.toLowerCase().includes(texto);
  });

  return (
    <div className="tel-pais" ref={caja}>
      <button
        type="button"
        className="tel-pais-btn"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={listaId}
        onClick={() => setAbierto((prev) => !prev)}
      >
        <Bandera iso={pais.iso} />
        <span>+{pais.codigo}</span>
      </button>
      <input
        inputMode="tel"
        autoComplete="tel-national"
        placeholder={placeholder}
        value={local}
        required={required}
        disabled={disabled}
        aria-label="Número sin el código del país"
        onBlur={onBlur}
        onChange={(event) => emitir(pais, event.target.value)}
      />
      {abierto && (
        <div className="tel-pais-panel" id={listaId} role="listbox" aria-label="País">
          <input
            className="tel-pais-busca"
            value={busca}
            placeholder="Buscar país"
            onChange={(event) => setBusca(event.target.value)}
          />
          <ul>
            {visibles.map((item) => (
              <li key={item.iso}>
                <button
                  type="button"
                  role="option"
                  aria-selected={item.iso === pais.iso}
                  onClick={() => {
                    setIso(item.iso);
                    setAbierto(false);
                    setBusca("");
                    emitir(item, local);
                  }}
                >
                  <Bandera iso={item.iso} />
                  <span>{item.nombre}</span>
                  <small>+{item.codigo}</small>
                </button>
              </li>
            ))}
            {!visibles.length && <li className="tel-pais-vacio">No hay países con ese nombre.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
