import { useEffect, useState } from "react";
import { useStore } from "../store";
import { Icon, Mark } from "../icons";
import { ENLACE_UNETE } from "../lib/planes";

const MESSAGES = {
  config: "Falta conectar la base de datos. Agrega el archivo .env con las llaves de Supabase.",
  conexion: "No se pudo conectar con el servidor. Revisa tu conexión e intenta otra vez.",
  credenciales: "Usuario o clave incorrectos.",
  pausada: "Esta cuenta está en pausa. Pide al administrador que la active.",
};

const FUNCIONES = [
  { texto: "Generamos tu landing", icono: "monitor" },
  { texto: "Integramos tu ecosistema", icono: "flow" },
  { texto: "Creamos y publicamos tus campañas", icono: "megaphone" },
  { texto: "Administramos tus contactos", icono: "users" },
  { texto: "Presentamos tus reportes en un solo panel", icono: "chart" },
  { texto: "Damos seguimiento hasta el cierre", icono: "check" },
];

export default function Login() {
  const { login, configured } = useStore();
  const [form, setForm] = useState({ usuario: "", clave: "" });
  const [error, setError] = useState(() => MESSAGES[sessionStorage.getItem("c2m-salida")] || "");
  useEffect(() => {
    sessionStorage.removeItem("c2m-salida");
  }, []);
  const [sending, setSending] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (sending) return;
    const usuario = form.usuario.trim();
    if (!usuario || !form.clave) {
      setError("Escribe tu usuario y tu clave.");
      return;
    }
    setError("");
    setSending(true);
    const result = await login(usuario, form.clave);
    setSending(false);
    if (!result.ok) setError(MESSAGES[result.reason] || MESSAGES.credenciales);
  };

  return (
    <div className="portada">
      <header className="portada-top">
        <div className="portada-logo">
          <Mark size={112} />
          <span>C-2Me</span>
        </div>
        <h1 className="portada-titulo">Somos la Plataforma IA más eficaz y eficiente del Marketing Digital,</h1>
        <p className="portada-sub">Para prospectar mejor y vender más en un solo clic.</p>
      </header>

      <div className="portada-cuerpo">
        <main className="portada-login">
          <div className="login-card">
          <div className="portada-miembro">
            <h2>¿Eres miembro de C-2Me?</h2>
            <p>Ingresa a tu plataforma aquí:</p>
          </div>
          <form onSubmit={submit} className="stack">
            <label className="field">
              <span>Usuario o correo electrónico</span>
              <input
                name="usuario"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck="false"
                value={form.usuario}
                onChange={(event) => setForm({ ...form, usuario: event.target.value })}
              />
            </label>
            <label className="field">
              <span>Clave</span>
              <div className="pass">
                <input
                  name="clave"
                  type={showPass ? "text" : "password"}
                  autoComplete="current-password"
                  value={form.clave}
                  onChange={(event) => setForm({ ...form, clave: event.target.value })}
                />
                <button
                  type="button"
                  className="pass-eye"
                  aria-label={showPass ? "Ocultar clave" : "Ver clave"}
                  onClick={() => setShowPass((prev) => !prev)}
                >
                  <Icon name={showPass ? "eyeOff" : "eye"} size={20} />
                </button>
              </div>
            </label>
            {error && <p className="form-error">{error}</p>}
            <button className="btn primary" type="submit" disabled={sending}>
              {sending ? "Entrando…" : "Entrar"}
            </button>
          </form>
          {!configured && !error && <p className="login-note">{MESSAGES.config}</p>}
          </div>
        </main>

        <section className="portada-info" aria-label="Funciones de C-2Me">
          <h2>Solo algunas de nuestras funciones son:</h2>
          <ul>
            {FUNCIONES.map(({ texto, icono }) => (
              <li key={texto}>
                <i><Icon name={icono} size={20} /></i>
                <span>{texto}</span>
              </li>
            ))}
          </ul>
          <p className="portada-ademas">
            <strong>Además:</strong> Cuentas con una academia digital según tu plan:
          </p>
          <div className="portada-planes">
            <span className="basico">BASIC</span>
            <span className="pro">PRO</span>
            <span className="premium">PREMIUM</span>
          </div>
          {ENLACE_UNETE ? (
            <a className="btn primary portada-unete" href={ENLACE_UNETE}>Únete ahora</a>
          ) : (
            <button type="button" className="btn primary portada-unete">Únete ahora</button>
          )}
        </section>
      </div>
    </div>
  );
}
