import { useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import { Icon } from "../icons";
import { subirMedio } from "../lib/medios";
import { ThemeSwitch } from "../tema";
import { useI18n } from "../i18n";
import PhoneCard from "./PhoneCard";
import TelefonoPais from "../lib/TelefonoPais";

const ZONAS = [
  ["America/Costa_Rica", "Costa Rica"],
  ["America/Mexico_City", "Ciudad de México"],
  ["America/Bogota", "Bogotá"],
  ["America/Lima", "Lima"],
  ["America/New_York", "Nueva York"],
  ["Europe/Madrid", "Madrid"],
];

const FIELDS = [
  ["titular", "titular"],
  ["bio", "bio"],
  ["whatsapp", "whatsapp"],
  ["correo", "correo"],
  ["instagram", "instagram"],
  ["facebook", "facebook"],
  ["linkedin", "linkedin"],
  ["tiktok", "tiktok"],
  ["calendly", "calendly"],
  ["web", "web"],
];

export default function CardEditor() {
  const { user, updateProfile } = useStore();
  const { t, setPreferencia } = useI18n();
  const [form, setForm] = useState({ ...user });
  const [saved, setSaved] = useState(false);
  const [logoError, setLogoError] = useState("");
  const [copiado, setCopiado] = useState(false);
  const enlace = `${window.location.origin}/c/${user.username}`;

  const save = async (event) => {
    event.preventDefault();
    const result = await updateProfile({
      nombre: form.nombre,
      titular: form.titular,
      bio: form.bio,
      whatsapp: form.whatsapp,
      correo: form.correo,
      instagram: form.instagram,
      facebook: form.facebook,
      linkedin: form.linkedin,
      tiktok: form.tiktok,
      calendly: form.calendly,
      web: form.web,
      ciudad: form.ciudad,
      logoUrl: form.logoUrl,
      fotoUrl: form.fotoUrl,
      razonSocial: form.razonSocial,
      direccion: form.direccion,
      zonaHoraria: form.zonaHoraria,
      idioma: form.idioma,
      rubro: form.rubro,
    });
    setSaved(result.ok);
  };

  const subirLogo = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !file.type.startsWith("image/")) {
      setLogoError(t("logoError"));
      return;
    }
    const result = await subirMedio(user.id, file);
    if (!result.ok) {
      setLogoError(t("logoFallo"));
      return;
    }
    setLogoError("");
    setForm({ ...form, logoUrl: result.url });
    setSaved(false);
  };

  const subirFoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !file.type.startsWith("image/")) {
      setLogoError(t("fotoError"));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogoError(t("fotoPeso"));
      return;
    }
    const result = await subirMedio(user.id, file);
    if (!result.ok) {
      setLogoError(t("fotoFallo"));
      return;
    }
    setLogoError("");
    setForm({ ...form, fotoUrl: result.url });
    setSaved(false);
  };

  const compartir = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: form.nombre || "c2-me.app", url: enlace });
        return;
      } catch {
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(enlace);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">{t("datosEyebrow")}</p>
          <h1>{t("datos")}</h1>
        </div>
        <Link to={`/c/${user.username}`} className="btn ghost slim" target="_blank">
          <Icon name="eye" size={18} />
          {t("ver")}
        </Link>
      </header>

      <div className="config-layout">
      <form className="settings" onSubmit={save}>
        <section>
          <h2>{t("apariencia")}</h2>
          <p className="muted">{t("aparienciaNota")}</p>
          <ThemeSwitch />
        </section>
        <section>
          <h2>{t("laTarjeta")}</h2>
          <p className="muted">{t("laTarjetaNota")}</p>
          <div className="settings-grid">
            <label className="field wide">
              <span>{t("foto")}</span>
              <input type="file" accept="image/*" onChange={subirFoto} />
            </label>
            <label className="field">
              <span>{t("nombre")}</span>
              <input value={form.nombre || ""} onChange={(event) => setForm({ ...form, nombre: event.target.value })} />
            </label>
            {FIELDS.map(([key, label]) => (
              <label className={key === "bio" ? "field wide" : "field"} key={key}>
                <span>{key === "whatsapp" ? "WhatsApp" : t(label)}</span>
                {key === "bio" ? (
                  <textarea rows={3} value={form[key] || ""} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
                ) : key === "whatsapp" ? (
                  <TelefonoPais value={form.whatsapp || ""} onChange={(telefono) => setForm({ ...form, whatsapp: telefono })} />
                ) : (
                  <input
                    value={form[key] || ""}
                    onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                  />
                )}
              </label>
            ))}
          </div>
        </section>
        <section>
          <h2>{t("elNegocio")}</h2>
          <div className="settings-grid">
            <label className="field wide">
              {t("logo")}
              {form.logoUrl ? <img className="logo-preview" src={form.logoUrl} alt="" /> : null}
              <input type="file" accept="image/*" onChange={subirLogo} />
            </label>
            {logoError && <p className="form-error wide">{logoError}</p>}
            <label className="field">
              {t("razon")}
              <input value={form.razonSocial || ""} onChange={(event) => setForm({ ...form, razonSocial: event.target.value })} />
            </label>
            <label className="field">
              {t("rubro")}
              <input value={form.rubro || ""} onChange={(event) => setForm({ ...form, rubro: event.target.value })} />
            </label>
            <label className="field wide">
              {t("direccion")}
              <input value={form.direccion || ""} onChange={(event) => setForm({ ...form, direccion: event.target.value })} />
            </label>
            <label className="field">
              {t("zona")}
              <select value={form.zonaHoraria || "America/Costa_Rica"} onChange={(event) => setForm({ ...form, zonaHoraria: event.target.value })}>
                {ZONAS.map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
            <label className="field">
              {t("idioma")}
              <select
                value={form.idioma || "Automático"}
                onChange={(event) => {
                  const idioma = event.target.value;
                  setForm({ ...form, idioma });
                  setPreferencia(idioma);
                  updateProfile({ idioma });
                }}
              >
                <option value="Automático">{t("automatico")}</option>
                <option value="Español">Español</option>
                <option value="English">English</option>
              </select>
            </label>
          </div>
        </section>
        <div className="actions">
          <button className="btn primary" type="submit">
            {saved ? t("guardado") : t("guardar")}
          </button>
        </div>
      </form>
      <aside className="preview-block">
        <div className="panel-head">
          <h2>{t("vista")}</h2>
          <button type="button" className="btn ghost slim" onClick={compartir}>
            {copiado ? t("enlaceCopiado") : t("compartir")}
          </button>
        </div>
        <PhoneCard person={form} compact />
      </aside>
      </div>
    </div>
  );
}