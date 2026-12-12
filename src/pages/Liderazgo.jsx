import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useStore } from "../store";

export default function Liderazgo() {
  const { user } = useStore();
  const admin = user.rol === "admin";
  const [nombre, setNombre] = useState("");
  const [url, setUrl] = useState("");
  const [guardado, setGuardado] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    supabase
      .from("ajustes")
      .select("clave, valor")
      .in("clave", ["nla_url", "enlace_nombre"])
      .then(({ data }) => {
        const mapa = Object.fromEntries((data || []).map((fila) => [fila.clave, fila.valor || ""]));
        setUrl(mapa.nla_url || "");
        setNombre(mapa.enlace_nombre || "");
      });
  }, []);

  const guardar = async (event) => {
    event.preventDefault();
    setError("");
    setGuardado(false);
    const titulo = nombre.trim();
    const { error: fallo } = await supabase.from("ajustes").upsert([
      { clave: "nla_url", valor: url.trim() },
      { clave: "enlace_nombre", valor: titulo },
    ]);
    if (fallo) {
      setError("No se pudo guardar el enlace.");
      return;
    }
    window.dispatchEvent(new CustomEvent("c2m-enlace", { detail: titulo }));
    setGuardado(true);
  };

  const titulo = nombre.trim() || "Enlace";

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{titulo}</h1>
          <p className="muted">Un enlace externo. Se abre en otra pestaña.</p>
        </div>
      </header>

      {admin ? (
        <form className="panel stack" onSubmit={guardar}>
          <label className="field">
            Nombre en el menú
            <input value={nombre} onChange={(event) => setNombre(event.target.value)} placeholder="Enlace" />
          </label>
          <label className="field">
            Enlace
            <input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://" />
          </label>
          {error && <p className="form-error">{error}</p>}
          {guardado && <p className="muted">Guardado.</p>}
          <button className="btn primary" type="submit">Guardar enlace</button>
        </form>
      ) : url.trim() ? (
        <a className="btn primary" href={url.trim()} target="_blank" rel="noreferrer">
          Abrir
        </a>
      ) : (
        <section className="panel">
          <h2>Todavía no está configurado</h2>
          <p className="muted">No se ha configurado el enlace.</p>
        </section>
      )}
    </div>
  );
}
