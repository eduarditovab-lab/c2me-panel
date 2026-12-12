import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useStore } from "../store";

const CLAVES = [
  ["brochure", "Brochure"],
  ["terminos", "Términos y condiciones"],
  ["privacidad", "Política de privacidad"],
  ["etica", "Código de ética"],
];

export default function Documentos() {
  const { user } = useStore();
  const [docs, setDocs] = useState([]);
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState("");

  const cargar = async () => {
    const { data } = await supabase.from("documentos_publicos").select("*").order("clave");
    setDocs(data || []);
  };

  useEffect(() => {
    cargar();
  }, []);

  if (user.rol !== "admin") return <Navigate to="/app" replace />;

  const fila = (clave) => docs.find((item) => item.clave === clave);

  const subir = async (clave, nombre, file) => {
    if (!file) return;
    setOcupado(clave);
    setAviso("");
    const ruta = `${user.id}/documentos/${clave}-${Date.now()}-${file.name.replace(/[^\w.\-]+/g, "-").slice(-80)}`;
    const { error: fallo } = await supabase.storage.from("medios").upload(ruta, file, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });
    if (fallo) {
      setOcupado("");
      setAviso("No se pudo subir el archivo.");
      return;
    }
    const url = supabase.storage.from("medios").getPublicUrl(ruta).data.publicUrl;
    const { error: guardar } = await supabase.from("documentos_publicos").upsert({
      clave,
      nombre,
      url,
      updated_at: new Date().toISOString(),
    });
    setOcupado("");
    setAviso(guardar ? "El archivo se subió, pero no se pudo guardar." : "Listo. La página de ventas ya puede mostrarlo.");
    if (!guardar) cargar();
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Documentos</h1>
          <p className="muted">Sube el brochure, los términos, la privacidad y el código de ética en PDF o Word. La página de ventas los muestra cuando tienen archivo.</p>
        </div>
      </header>
      {aviso && <p className="muted">{aviso}</p>}
      <div className="stack">
        {CLAVES.map(([clave, nombre]) => {
          const actual = fila(clave);
          return (
            <article className="panel stack" key={clave}>
              <h2>{nombre}</h2>
              {actual?.url ? (
                <a href={actual.url} target="_blank" rel="noreferrer">Ver archivo actual</a>
              ) : (
                <p className="muted">Todavía no hay archivo.</p>
              )}
              <label className="btn line slim">
                {ocupado === clave ? "Subiendo…" : actual?.url ? "Reemplazar" : "Subir PDF o Word"}
                <input
                  type="file"
                  hidden
                  accept=".pdf,.doc,.docx,application/pdf"
                  disabled={Boolean(ocupado)}
                  onChange={(event) => {
                    subir(clave, nombre, event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
              </label>
            </article>
          );
        })}
      </div>
    </div>
  );
}
