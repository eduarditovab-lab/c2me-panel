import { useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n";
import { useStore } from "../store";
import { LogoApp, REDES } from "../lib/aplicaciones";

export default function Integraciones() {
  const { t } = useI18n();
  const { user, updateProfile } = useStore();
  const [form, setForm] = useState({
    facebook: user.facebook || "",
    instagram: user.instagram || "",
    tiktok: user.tiktok || "",
  });
  const [aviso, setAviso] = useState("");

  const guardar = async (event) => {
    event.preventDefault();
    const result = await updateProfile({
      facebook: form.facebook.trim(),
      instagram: form.instagram.trim(),
      tiktok: form.tiktok.trim(),
    });
    setAviso(result.ok ? "Listo. Esos iconos salen en tus landings." : "No se pudo guardar.");
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">{t("medicion")}</p>
          <h1>{t("marketing")}</h1>
        </div>
      </header>
      <section className="panel stack">
        <p className="muted">Pixel y la clave de Brevo se pegan en la campaña. El número de lista también va en esa campaña, para que el contacto entre a la lista de ese negocio.</p>
        <Link to="/app/seguimiento" className="btn line">Pixels y Brevo</Link>
      </section>
      <form className="panel stack" onSubmit={guardar}>
        <h2>Iconos en la landing</h2>
        <p className="muted">Si dejas el enlace, el icono aparece en la página pública.</p>
        {REDES.map((app) => (
          <label className="field" key={app.id}>
            <span className="app-line">
              <LogoApp id={app.id} />
              <strong>{app.nombre}</strong>
            </span>
            <input
              value={form[app.id]}
              onChange={(event) => setForm({ ...form, [app.id]: event.target.value })}
              placeholder={`https://${app.id}.com/tu-perfil`}
            />
          </label>
        ))}
        {aviso && <p className="muted">{aviso}</p>}
        <button className="btn primary" type="submit">Guardar redes</button>
      </form>
    </div>
  );
}
