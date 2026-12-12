import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useStore } from "../store";
import { useI18n } from "../i18n";
import { nombreSugerido, renombrarMedio, revisarImagen, subirMedio, urlMedio } from "../lib/medios";

function carpetasDe(archivos, campanas) {
  const grupos = new Map();
  archivos.forEach((archivo) => {
    const clave = archivo.campaign_id || "";
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(archivo);
  });
  const secciones = [];
  campanas.forEach((campana) => {
    const items = grupos.get(campana.id);
    if (!items?.length) return;
    secciones.push({ id: campana.id, titulo: campana.nombre, items });
    grupos.delete(campana.id);
  });
  grupos.forEach((items, clave) => {
    if (!items.length) return;
    secciones.push({ id: clave || "suelta", titulo: clave ? "Página eliminada" : "Sin página", items });
  });
  return secciones;
}

export default function Medios() {
  const { user, campaignsFor } = useStore();
  const { t } = useI18n();
  const [archivos, setArchivos] = useState([]);
  const [pendiente, setPendiente] = useState(null);
  const paginas = campaignsFor(user).filter((item) => item.userId === user?.id);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState("");

  const cargar = async () => {
    const { data } = await supabase
      .from("archivos")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    setArchivos(data || []);
  };

  useEffect(() => {
    if (user?.id) cargar();
  }, [user?.id]);

  const elegir = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    const aviso = revisarImagen(file);
    if (aviso) {
      setError(aviso === "Elige una imagen." ? "" : aviso);
      return;
    }
    setError("");
    const carpeta = paginas.length === 1 ? paginas[0].id : paginas[0]?.id || "";
    setPendiente({ file, nombre: nombreSugerido(file), carpeta });
  };

  const subir = async () => {
    if (!pendiente?.file) return;
    if (paginas.length > 1 && !pendiente.carpeta) {
      setError("Elige la carpeta de la página.");
      return;
    }
    setSubiendo(true);
    setError("");
    const result = await subirMedio(user.id, pendiente.file, pendiente.nombre, pendiente.carpeta || null);
    setSubiendo(false);
    if (!result.ok) {
      setError("No se pudo subir. Revisa que el espacio de archivos esté activo.");
      return;
    }
    setPendiente(null);
    cargar();
  };

  const renombrar = async (archivo, nombre) => {
    const visible = nombre.trim();
    if (!visible || visible === archivo.nombre) return;
    const result = await renombrarMedio(archivo.id, visible);
    if (!result.ok) {
      setError("No se pudo cambiar el nombre.");
      return;
    }
    setArchivos((prev) => prev.map((item) => (item.id === archivo.id ? { ...item, nombre: result.nombre } : item)));
  };

  const quitar = async (archivo) => {
    if (!window.confirm("¿Quitar este archivo?")) return;
    await supabase.storage.from("medios").remove([archivo.ruta]);
    await supabase.from("archivos").delete().eq("id", archivo.id);
    setArchivos((prev) => prev.filter((item) => item.id !== archivo.id));
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{t("multimedia")}</h1>
          <p className="muted">{archivos.length} {archivos.length === 1 ? "archivo" : "archivos"}</p>
        </div>
        <label className="btn primary slim">
          {subiendo ? "Subiendo..." : "Subir"}
          <input type="file" accept="image/*" hidden onChange={elegir} disabled={subiendo} />
        </label>
      </header>

      {error && <p className="form-error">{error}</p>}

      {pendiente && (
        <section className="panel stack">
          <h2>Nombre de la foto</h2>
          <label className="field">
            Nombre
            <input
              value={pendiente.nombre}
              onChange={(event) => setPendiente((prev) => ({ ...prev, nombre: event.target.value.slice(0, 80) }))}
            />
          </label>
          {paginas.length > 1 ? (
            <label className="field">
              Carpeta de la página
              <select
                value={pendiente.carpeta}
                onChange={(event) => setPendiente((prev) => ({ ...prev, carpeta: event.target.value }))}
              >
                {paginas.map((pagina) => (
                  <option key={pagina.id} value={pagina.id}>
                    {pagina.nombre}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="muted">
              Carpeta: <span className="folder-name">{paginas[0]?.nombre || "Sin página"}</span>
            </p>
          )}
          <div className="actions">
            <button className="btn primary" type="button" onClick={subir} disabled={subiendo}>
              {subiendo ? "Subiendo..." : "Guardar foto"}
            </button>
            <button className="btn ghost" type="button" onClick={() => setPendiente(null)} disabled={subiendo}>
              Cancelar
            </button>
          </div>
        </section>
      )}

      {archivos.length === 0 ? (
        <section className="panel">
          <h2>Todavía no hay archivos</h2>
          <p className="muted">Sube una imagen y queda en la carpeta de una página.</p>
        </section>
      ) : (
        <div className="media-folders">
          {carpetasDe(archivos, paginas).map((carpeta) => (
            <section className="media-folder" key={carpeta.id}>
              <h2>{carpeta.titulo}</h2>
              <div className="media-grid">
                {carpeta.items.map((archivo) => (
                  <article className="media-card" key={archivo.id}>
                    <img src={urlMedio(archivo.ruta)} alt={archivo.nombre} />
                    <div>
                      <input
                        className="media-name"
                        aria-label="Nombre"
                        defaultValue={archivo.nombre}
                        key={`${archivo.id}-${archivo.nombre}`}
                        onBlur={(event) => renombrar(archivo, event.target.value)}
                      />
                      <button type="button" className="btn slim danger" onClick={() => quitar(archivo)}>
                        Quitar
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
