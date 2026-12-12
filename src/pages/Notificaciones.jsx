import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useStore } from "../store";

export default function Notificaciones() {
  const { user } = useStore();
  const admin = user.rol === "admin";
  const [avisos, setAvisos] = useState([]);
  const [form, setForm] = useState({ titulo: "", cuerpo: "", prioridad: "normal", enlace: "" });
  const [error, setError] = useState("");

  const cargar = async () => {
    const { data } = await supabase.from("notificaciones").select("*").order("created_at", { ascending: false });
    setAvisos(data || []);
  };

  useEffect(() => {
    const listo = async () => {
      const { data } = await supabase.from("notificaciones").select("*").order("created_at", { ascending: false });
      const lista = data || [];
      setAvisos(lista);
      const visibles = admin ? lista : lista.filter((item) => item.activa && (!item.destinatario_id || item.destinatario_id === user.id));
      if (visibles.length) {
        await supabase.from("avisos_leidos").upsert(
          visibles.map((item) => ({ user_id: user.id, aviso_id: item.id })),
          { onConflict: "user_id,aviso_id" },
        );
        window.dispatchEvent(new Event("c2m-avisos"));
      }
    };
    listo();
  }, [admin, user.id]);

  const crear = async (event) => {
    event.preventDefault();
    setError("");
    const { error: fallo } = await supabase.from("notificaciones").insert({
      titulo: form.titulo.trim(),
      cuerpo: form.cuerpo.trim(),
      prioridad: form.prioridad,
      enlace: form.enlace.trim(),
      activa: true,
    });
    if (fallo) {
      setError("No se pudo publicar el aviso.");
      return;
    }
    setForm({ titulo: "", cuerpo: "", prioridad: "normal", enlace: "" });
    cargar();
  };

  const visibles = admin ? avisos : avisos.filter((item) => item.activa);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Avisos</h1>
          <p className="muted">Avisos para todas las cuentas y los que llegan a una persona.</p>
        </div>
      </header>

      {admin && (
        <form className="panel stack" onSubmit={crear}>
          <h2>Nuevo aviso</h2>
          <label className="field">
            Título
            <input value={form.titulo} onChange={(event) => setForm({ ...form, titulo: event.target.value })} required />
          </label>
          <label className="field">
            Texto
            <textarea rows={3} value={form.cuerpo} onChange={(event) => setForm({ ...form, cuerpo: event.target.value })} />
          </label>
          <label className="field">
            Enlace o archivo
            <input value={form.enlace} onChange={(event) => setForm({ ...form, enlace: event.target.value })} placeholder="Enlace de Drive o del archivo" />
          </label>
          <label className="field">
            O sube un archivo
            <input
              type="file"
              accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                const ruta = `${user.id}/avisos/${Date.now()}-${file.name.replace(/[^\w.\-]+/g, "-").slice(-80)}`;
                const { error: fallo } = await supabase.storage.from("medios").upload(ruta, file, { contentType: file.type || "application/octet-stream", upsert: false });
                if (fallo) {
                  setError("No se pudo subir el archivo.");
                  return;
                }
                setForm((prev) => ({ ...prev, enlace: supabase.storage.from("medios").getPublicUrl(ruta).data.publicUrl }));
              }}
            />
          </label>
          <label className="field">
            Prioridad
            <select value={form.prioridad} onChange={(event) => setForm({ ...form, prioridad: event.target.value })}>
              <option value="normal">Normal</option>
              <option value="alta">Alta</option>
            </select>
          </label>
          {error && <p className="form-error">{error}</p>}
          <button className="btn primary" type="submit">Publicar</button>
        </form>
      )}

      {visibles.length === 0 ? (
        <section className="panel">
          <h2>No hay avisos</h2>
        </section>
      ) : (
        <section className="stack">
          {visibles.map((item) => (
            <article className="panel stack" key={item.id}>
              <div className="panel-head">
                <h2>{item.titulo}</h2>
                <span className="muted">{item.prioridad === "alta" ? "Alta" : "Normal"} · {item.activa ? "Activa" : "Pausada"}</span>
              </div>
              {item.destinatario_id && <p className="muted">{item.destinatario_id === user.id ? "Para ti" : "Aviso para una cuenta"}</p>}
              {item.cuerpo && <p>{item.cuerpo}</p>}
              {item.enlace && /^https?:\/\//i.test(item.enlace) && (
                <a className="btn line slim" href={item.enlace} target="_blank" rel="noreferrer">Abrir archivo</a>
              )}
              {admin && (
                <div className="stack">
                  <button
                    type="button"
                    className="btn line"
                    onClick={async () => {
                      await supabase.from("notificaciones").update({ activa: !item.activa }).eq("id", item.id);
                      cargar();
                    }}
                  >
                    {item.activa ? "Pausar" : "Activar"}
                  </button>
                  <button
                    type="button"
                    className="btn line"
                    onClick={async () => {
                      await supabase.from("notificaciones").delete().eq("id", item.id);
                      cargar();
                    }}
                  >
                    Eliminar
                  </button>
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
