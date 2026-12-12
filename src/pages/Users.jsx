import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { demoDaysLeft, useStore } from "../store";
import { useI18n } from "../i18n";
import { Back } from "../shell";
import { cicloDelPlan, fechaCorta, formatoTokens, planPorNombre, saldoTokens } from "../lib/planes";

const PLANES = ["Contact2me Demo", "Contact2me Basic", "Contact2me Pro", "Contact2me Premium", "Equipo"];
const ORDEN_ROL = { cliente: 0, soporte: 1, admin: 2 };
const ROLES = [
  { id: "cliente", label: "Cliente" },
  { id: "soporte", label: "Soporte" },
  { id: "admin", label: "Administrador" },
];
const VACIO = {
  nombre: "",
  usuario: "",
  username: "",
  correo: "",
  clave: "",
  rol: "cliente",
  membresia: "Contact2me Demo",
  codigo: "",
  recomendacion: "",
};

export function planCorto(membresia) {
  return String(membresia || "Sin plan").replace("Contact2me ", "");
}

function hoyCR() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function masUnMes(texto) {
  const [anio, mes, dia] = texto.split("-").map(Number);
  const ultimo = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  const fecha = new Date(Date.UTC(anio, mes, Math.min(dia, ultimo)));
  return fecha.toISOString().slice(0, 10);
}

function siguientePago(person) {
  const hoy = hoyCR();
  const actual = String(person.pagadoHasta || "").slice(0, 10);
  return masUnMes(actual && actual > hoy ? actual : hoy);
}

const esDemo = (membresia) => /demo/i.test(String(membresia || ""));
const esPago = (membresia) => /basic|pro|premium/i.test(String(membresia || ""));

export function TokensDe({ person, campaigns }) {
  const { planes } = useStore();
  const { gastado, queda } = saldoTokens(person, campaigns, planes);
  return (
    <p className="muted">
      {formatoTokens(gastado)} gastados
      {queda == null ? " · sin tope" : ` · ${formatoTokens(queda)} restantes`}
    </p>
  );
}

export function LandingsDeUsuario({ personId, campaigns }) {
  const [abierto, setAbierto] = useState(false);
  const lista = campaigns.filter((item) => item.userId === personId);
  const conPagina = lista.filter((item) => item.landing?.titulo).length;
  return (
    <div className="admin-landings">
      <button type="button" className="btn line slim" onClick={() => setAbierto((valor) => !valor)}>
        {conPagina} {conPagina === 1 ? "landing" : "landings"}
      </button>
      {abierto && (
        lista.length === 0 ? (
          <p className="muted">Esta cuenta todavía no tiene landings.</p>
        ) : (
          <div className="stack tight">
            {lista.map((item) => (
              <div className="admin-landing" key={item.id}>
                <span>
                  <strong>{item.nombre}</strong>
                  <small>
                    {item.landing?.titulo ? (item.estado === "pausada" ? "Pausada" : "Activa") : "Sin página"}
                  </small>
                </span>
                {item.slug && item.landing?.titulo && (
                  <a className="btn ghost slim" href={`/c/${item.slug}`} target="_blank" rel="noreferrer">Abrir</a>
                )}
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}

export default function Users() {
  const { user, db, reload } = useStore();
  const { t } = useI18n();
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [creando, setCreando] = useState(false);
  const [form, setForm] = useState(VACIO);
  const [abierto, setAbierto] = useState(false);
  const [buscar, setBuscar] = useState("");
  const [recs, setRecs] = useState({});
  useEffect(() => {
    supabase.from("recomendaciones").select("user_id").then(({ data }) => {
      const mapa = {};
      (data || []).forEach((item) => {
        mapa[item.user_id] = (mapa[item.user_id] || 0) + 1;
      });
      setRecs(mapa);
    });
  }, []);
  if (user.rol !== "admin") return <Navigate to="/app" replace />;
  const texto = buscar.trim().toLowerCase();
  const lista = [...db.users]
    .filter((person) => !texto || `${person.nombre} ${person.username} ${person.codigo} ${person.membresia}`.toLowerCase().includes(texto))
    .sort((a, b) => {
      const porRol = (ORDEN_ROL[a.rol] ?? 9) - (ORDEN_ROL[b.rol] ?? 9);
      if (porRol !== 0) return porRol;
      return String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" });
    });

  const poner = (campo, valor) => setForm((prev) => ({ ...prev, [campo]: valor }));

  const cambiar = async (person, campo, valor) => {
    setError("");
    const fila = { [campo]: valor };
    if (campo === "membresia" && person.rol === "cliente" && esPago(valor) && (esDemo(person.membresia) || cicloDelPlan(person)?.vencida)) {
      fila.pagado_hasta = masUnMes(hoyCR());
    }
    const { error: fallo } = await supabase.from("perfiles").update(fila).eq("id", person.id);
    if (fallo) {
      const texto = fallo.message || "";
      if (texto.includes("administrador activo")) setError("Tiene que quedar al menos un administrador activo.");
      else if (texto.includes("membresia_check")) setError("Ese plan no existe.");
      else if (fallo.code === "23505") setError("Ese código o usuario ya lo tiene otra cuenta.");
      else setError("No se pudo actualizar esa cuenta.");
      return;
    }
    if (campo === "membresia" && valor !== person.membresia) {
      const plan = String(valor || "").replace("Contact2me ", "") || "nuevo";
      await supabase.from("notificaciones").insert({
        titulo: "Tu plan cambió",
        cuerpo: `El administrador dejó tu cuenta en el plan ${plan}. Lo ves en Suscripciones.`,
        prioridad: "alta",
        activa: true,
        destinatario_id: person.id,
      });
    }
    await reload();
  };

  const registrarPago = async (person) => {
    const hasta = siguientePago(person);
    if (!window.confirm(`¿Registrar el pago de ${person.nombre}? Su plan queda al día hasta el ${fechaCorta(new Date(`${hasta}T12:00:00`))}.`)) return;
    setError("");
    setAviso("");
    const { error: fallo } = await supabase.from("perfiles").update({ pagado_hasta: hasta }).eq("id", person.id);
    if (fallo) {
      setError("No se pudo registrar el pago.");
      return;
    }
    await supabase.from("notificaciones").insert({
      titulo: "Pago registrado",
      cuerpo: `Tu plan ${planCorto(person.membresia)} quedó al día hasta el ${fechaCorta(new Date(`${hasta}T12:00:00`))}.`,
      prioridad: "normal",
      activa: true,
      destinatario_id: person.id,
    });
    setAviso(`Pago registrado para ${person.nombre}.`);
    await reload();
  };

  const eliminar = async (person) => {
    if (!window.confirm(`¿Eliminar la cuenta de ${person.nombre}? Se borran sus campañas y no podrá entrar.`)) return;
    setError("");
    const { error: fallo } = await supabase.rpc("eliminar_cuenta", { p_id: person.id });
    if (fallo) {
      const texto = fallo.message || "";
      setError(texto.includes("administrador") ? "Tiene que quedar al menos un administrador activo." : "No se pudo eliminar esa cuenta.");
      return;
    }
    setAviso("Cuenta eliminada.");
    await reload();
  };

  const crear = async (event) => {
    event.preventDefault();
    setError("");
    setAviso("");
    setCreando(true);
    const { data: nuevoId, error: fallo } = await supabase.rpc("crear_cuenta", {
      p_usuario: form.usuario.trim(),
      p_nombre: form.nombre.trim(),
      p_username: form.username.trim(),
      p_correo: form.correo.trim(),
      p_clave: form.clave,
      p_rol: form.rol,
      p_membresia: form.membresia,
      p_codigo: form.codigo.trim(),
    });
    setCreando(false);
    if (fallo) {
      const texto = fallo.message || "";
      setError(texto.includes("ya existe") || texto.includes("Completa") || texto.includes("No autorizado")
        ? texto.replace(/^.*ERROR:\s*/, "").split("\n")[0]
        : "No se pudo crear la cuenta.");
      return;
    }
    let nota = "";
    const codigoRec = form.recomendacion.trim().toUpperCase();
    if (codigoRec && nuevoId) {
      const { data: marcadas } = await supabase
        .from("recomendaciones")
        .update({ estado: "activo", cuenta_id: nuevoId })
        .eq("codigo", codigoRec)
        .select("id");
      nota = marcadas?.length ? ` La recomendación ${codigoRec} quedó ACTIVA.` : ` No encontré la recomendación ${codigoRec}.`;
    }
    const next = await reload();
    const creada = next?.db?.users?.find((item) => item.id === nuevoId);
    setForm(VACIO);
    setAbierto(false);
    setAviso(`Cuenta creada${creada?.codigo ? ` con el ID ${creada.codigo}` : ""}. Ya puede entrar con ese usuario.${nota}`);
  };

  return (
    <div className="page">
      <Back to="/app/mas" label="Cuenta" />
      <header className="page-head">
        <div>
          <p className="eyebrow">{t("quienes")}</p>
          <h1>{t("cuentas")}</h1>
          <p className="muted">{db.users.length} {db.users.length === 1 ? "cuenta" : "cuentas"}</p>
        </div>
        <div className="actions">
          <Link to="/app/planes" className="btn line slim">Editar planes</Link>
          <button type="button" className={abierto ? "btn line slim" : "btn primary slim"} onClick={() => setAbierto((valor) => !valor)}>
            {abierto ? "Cerrar" : "+ CREAR USUARIO"}
          </button>
        </div>
      </header>
      {error && <p className="form-error">{error}</p>}
      {aviso && <p className="muted">{aviso}</p>}

      {abierto && (
      <form className="panel stack" onSubmit={crear}>
        <h2>Crear usuario</h2>
        <p className="muted">El ID se genera solo según el plan: DEM, BAS, PRO o PRE más un número. Demo dura 30 días; los planes de pago quedan al día por un mes.</p>
        <div className="settings-grid">
          <label className="field">
            Nombre
            <input value={form.nombre} onChange={(event) => poner("nombre", event.target.value)} required />
          </label>
          <label className="field">
            Usuario
            <input value={form.usuario} onChange={(event) => poner("usuario", event.target.value)} autoCapitalize="none" required />
          </label>
          <label className="field">
            Nombre público
            <input value={form.username} onChange={(event) => poner("username", event.target.value)} autoCapitalize="none" placeholder="Si lo dejas vacío, usa el usuario" />
          </label>
          <label className="field">
            Correo
            <input type="email" value={form.correo} onChange={(event) => poner("correo", event.target.value)} required />
          </label>
          <label className="field">
            Clave
            <input type="password" value={form.clave} onChange={(event) => poner("clave", event.target.value)} autoComplete="new-password" required />
          </label>
          <label className="field">
            ID
            <input value={form.codigo} onChange={(event) => poner("codigo", event.target.value)} placeholder="Se genera solo" />
          </label>
          <label className="field">
            Código de recomendación
            <input value={form.recomendacion} onChange={(event) => poner("recomendacion", event.target.value)} placeholder="Opcional. Ej. REC00012" autoCapitalize="characters" />
          </label>
          <label className="field">
            Plan
            <select value={form.membresia} onChange={(event) => poner("membresia", event.target.value)}>
              {PLANES.map((plan) => (
                <option key={plan} value={plan}>{plan.replace("Contact2me ", "")}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Rol
            <select value={form.rol} onChange={(event) => poner("rol", event.target.value)}>
              {ROLES.map((rol) => (
                <option key={rol.id} value={rol.id}>{rol.label}</option>
              ))}
            </select>
          </label>
        </div>
        <button className="btn primary" type="submit" disabled={creando}>
          {creando ? "Creando..." : "Crear cuenta"}
        </button>
      </form>
      )}

      {db.users.length > 4 && (
        <label className="search">
            <input value={buscar} onChange={(event) => setBuscar(event.target.value)} placeholder="Buscar por nombre, usuario, ID o plan" />
        </label>
      )}

      <div className="stack tight">
        {lista.length === 0 && <p className="muted">Ninguna cuenta coincide.</p>}
        {lista.map((person) => {
          const propia = person.id === user.id;
          const planes = PLANES.map((plan) =>
            plan.replace("Contact2me ", "") === String(person.membresia || "").replace("Contact2me ", "")
              ? person.membresia
              : plan
          );
          const activa = person.activo !== false;
          const dias = demoDaysLeft(person);
          const ciclo = cicloDelPlan(person);
          const conPago = ciclo && ciclo.tipo !== "sin";
          return (
            <article className={activa ? "panel user-row" : "panel user-row paused"} key={person.id}>
              <div className="panel-head">
                <div>
                  <strong>
                    {person.codigo && <span className="pill user-id">{person.codigo}</span>}
                    {person.nombre}{propia ? " (tú)" : ""}
                  </strong>
                  <p className="muted">
                    @{person.username} · {planCorto(person.membresia)}
                    {dias === null || ciclo?.vencida ? "" : ` · ${dias} días de Demo`}
                  </p>
                  {conPago && (
                    <p className={ciclo.vencida || ciclo.gracia ? "pago-estado vencida" : "pago-estado"}>
                      {ciclo.gracia
                        ? `Aviso: quedan ${ciclo.diasGracia} ${ciclo.diasGracia === 1 ? "día" : "días"}. La página sigue publicada hasta el corte.`
                        : ciclo.vencida
                          ? `${ciclo.tipo === "demo" ? "Demo vencida" : "Vencida"} desde el ${fechaCorta(ciclo.fin)} · páginas apagadas`
                          : `${ciclo.tipo === "demo" ? "Prueba hasta" : "Pagado hasta"} el ${fechaCorta(ciclo.fin)}`}
                    </p>
                  )}
                  <p className="muted">
                    {[
                      person.ciudad,
                      planPorNombre(person.membresia)?.price,
                      `${db.campaigns.filter((item) => item.userId === person.id).length} campañas`,
                      `${db.campaigns.filter((item) => item.userId === person.id && item.estado === "activa").length} publicadas`,
                      `${recs[person.id] || 0} recomendaciones`,
                    ].filter(Boolean).join(" · ")}
                  </p>
                  <TokensDe person={person} campaigns={db.campaigns} />
                </div>
                <LandingsDeUsuario personId={person.id} campaigns={db.campaigns} />
                <div className="user-actions">
                  <Link
                    to={`/app/pagos?usuario=${person.id}`}
                    className="btn slim line"
                    title="Ver el historial de pagos de esta cuenta."
                  >
                    Pagos
                  </Link>
                  <button
                    type="button"
                    className={activa ? "btn slim line" : "btn slim ghost"}
                    disabled={propia}
                    title={propia ? "No puedes pausar tu propia cuenta." : "Cierra el acceso. La persona no entra hasta que la actives."}
                    onClick={() => {
                      if (activa && !window.confirm(`¿Pausar la cuenta de ${person.nombre}? No podrá entrar hasta que la actives.`)) return;
                      cambiar(person, "activo", !activa);
                    }}
                  >
                    {activa ? "Pausar" : "Activar"}
                  </button>
                  <button
                    type="button"
                    className="btn slim line"
                    disabled={propia}
                    title={propia ? "No puedes eliminar tu propia cuenta." : "Borra la cuenta y sus campañas."}
                    onClick={() => eliminar(person)}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
              <div className="user-fields">
                <label className="field">
                  ID
                  <input
                    key={`${person.id}-${person.codigo}`}
                    defaultValue={person.codigo}
                    onBlur={(event) => {
                      const valor = event.target.value.trim();
                      if (valor !== (person.codigo || "")) cambiar(person, "codigo", valor);
                    }}
                  />
                </label>
                <label className="field">
                  Plan
                  <select value={person.membresia} onChange={(event) => cambiar(person, "membresia", event.target.value)}>
                    {planes.map((plan) => (
                      <option key={plan} value={plan}>{plan.replace("Contact2me ", "")}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Rol
                  <select
                    value={person.rol}
                    disabled={propia}
                    title={propia ? "Tu propio rol lo cambia otro administrador." : ""}
                    onChange={(event) => cambiar(person, "rol", event.target.value)}
                  >
                    {ROLES.map((rol) => (
                      <option key={rol.id} value={rol.id}>{rol.label}</option>
                    ))}
                  </select>
                </label>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
