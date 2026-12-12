import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { Icon } from "../icons";
import { useStore } from "../store";
import { embedDe, enlaceDe, estaPausada, conPausa, posterDe, posterFallbackDe } from "../lib/video";
import { subirVideo } from "../lib/medios";
import { cuentaVencida } from "../lib/planes";

const LOGOS_BASE = {
  basico: "/marca/academia-basic.png",
  pro: "/marca/academia-pro.png",
  premium: "/marca/academia-premium.png",
};

const PLANES = [
  { id: "basico", label: "Basic" },
  { id: "pro", label: "Pro" },
  { id: "premium", label: "Premium" },
];

const RANGO = { demo: 0, basico: 1, pro: 2, premium: 3 };

function planDeUsuario(user) {
  const nombre = String(user?.membresia || "");
  if (/equipo/i.test(nombre)) return "premium";
  if (/premium/i.test(nombre)) return "premium";
  if (/pro/i.test(nombre)) return "pro";
  return "basico";
}

function AcademiasHeader({ miPlan, admin, logos, onLogo, subiendo }) {
  return (
    <section className="academias">
      <p className="academias-texto">
        {admin ? "Cada cuenta tiene acceso a la academia según su membresía." : "Usted tiene acceso a la academia según su membresía."}
      </p>
      <div className="academias-grid">
        {PLANES.map((plan) => {
          const abierta = admin || RANGO[miPlan] >= RANGO[plan.id];
          const logo = logos?.[plan.id] || LOGOS_BASE[plan.id];
          return (
            <article key={plan.id} className={abierta ? `academia-card ${plan.id}` : `academia-card ${plan.id} cerrada`}>
              <div className="academia-logo">
                {logo ? <img src={logo} alt={`Academia ${plan.label}`} /> : <span>{plan.label.toUpperCase()}</span>}
              </div>
              <strong>Academia {plan.label}</strong>
              <small>{abierta ? (admin ? "Visible según el plan" : "Tienes acceso") : "No incluida en tu plan"}</small>
              {admin && (
                <label className="btn ghost slim academia-subir">
                  <input type="file" accept="image/*" hidden disabled={subiendo} onChange={(event) => { onLogo(plan.id, event.target.files?.[0]); event.target.value = ""; }} />
                  {subiendo === plan.id ? "Subiendo…" : logo ? "Cambiar logo" : "Subir logo"}
                </label>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function parsearMapaPlanes(raw) {
  if (!raw || typeof raw !== "string") return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function planMinimoDeCurso(item, cursosPlanes) {
  const guardados = cursosPlanes?.[item?.id];
  const lista = Array.isArray(guardados) && guardados.length ? guardados : [item?.plan];
  const validos = lista.filter((plan) => RANGO[plan] !== undefined).sort((a, b) => RANGO[a] - RANGO[b]);
  return validos[0] || "basico";
}

function planesDeCurso(item, cursosPlanes) {
  const minimo = planMinimoDeCurso(item, cursosPlanes);
  return PLANES.filter((plan) => RANGO[plan.id] >= RANGO[minimo]).map((plan) => plan.id);
}

function etiquetaPlan(plan) {
  const encontrado = PLANES.find((item) => item.id === plan);
  if (!encontrado) return "Basic";
  return plan === "premium" ? "Premium" : `${encontrado.label} y superiores`;
}

function planPrincipalDb(planes) {
  const valido = (planes || []).find((plan) => RANGO[plan] !== undefined);
  return valido || "basico";
}

function SelectorPlanes({ seleccion, onChange }) {
  const actual = (seleccion || [])[0] || "basico";
  return (
    <label className="field">
      <span>Plan mínimo que puede verlo</span>
      <select value={actual} onChange={(event) => onChange([event.target.value])}>
        {PLANES.map((plan) => (
          <option key={plan.id} value={plan.id}>{plan.label}</option>
        ))}
      </select>
      <small className="muted">
        Los planes superiores también lo ven. Un curso Basic lo ven Demo, Basic, Pro y Premium; uno Pro lo ven Pro y Premium.
      </small>
    </label>
  );
}

function Reproductor({ url, titulo, admin }) {
  const embed = embedDe(url);
  const directo = enlaceDe(url);
  if (!admin && estaPausada(url)) return <div className="clase-vacio">Este video está en pausa.</div>;
  if (embed) return <iframe className="clase-frame" src={embed} title={titulo} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />;
  if (directo) return <video className="clase-frame" src={directo} controls />;
  return <div className="clase-vacio">{admin ? "Pega un enlace de Panda o Vimeo." : "Este curso todavía no tiene videos disponibles."}</div>;
}

export default function Academy() {
  const { user } = useStore();
  const admin = user?.rol === "admin";
  const [cursos, setCursos] = useState([]);
  const [modulos, setModulos] = useState([]);
  const [lecciones, setLecciones] = useState([]);
  const [comentarios, setComentarios] = useState([]);
  const [cursosPlanes, setCursosPlanes] = useState({});
  const [cursoId, setCursoId] = useState("");
  const [leccionId, setLeccionId] = useState("");
  const [error, setError] = useState("");
  const [cursoForm, setCursoForm] = useState({ nombre: "", descripcion: "", categoria: "Academia", planes: ["basico"], videoUrl: "", portada: "" });
  const [cursoModulos, setCursoModulos] = useState([]);
  const [leccionForm, setLeccionForm] = useState({
    cursoId: "",
    modulo: "",
    nombre: "",
    descripcion: "",
    videoUrl: "",
    duracion: "",
    documento: "",
  });
  const [sala, setSala] = useState("");
  const [logos, setLogos] = useState({});
  const [subiendoLogo, setSubiendoLogo] = useState("");
  const [nota, setNota] = useState("");
  const [videoArchivo, setVideoArchivo] = useState(null);
  const [cursoVideoArchivo, setCursoVideoArchivo] = useState(null);
  const [menu, setMenu] = useState("");
  const [editando, setEditando] = useState(null);
  const [nueva, setNueva] = useState(false);
  const [creando, setCreando] = useState(false);
  const [editandoCurso, setEditandoCurso] = useState(null);
  const [moduloNuevo, setModuloNuevo] = useState("");
  const [claseNueva, setClaseNueva] = useState({ moduloId: "", nombre: "", videoUrl: "", duracion: "" });

  const cargar = async () => {
    const [cursosRes, modulosRes, leccionesRes, comentariosRes, planesRes, logosRes] = await Promise.all([
      supabase.from("cursos").select("*").order("created_at"),
      supabase.from("modulos").select("*").order("orden"),
      supabase.from("lecciones").select("*").order("created_at"),
      supabase.from("comentarios").select("*").order("created_at"),
      supabase.from("ajustes").select("valor").eq("clave", "cursos_planes").maybeSingle(),
      supabase.from("ajustes").select("valor").eq("clave", "academias_logos").maybeSingle(),
    ]);
    setCursos(cursosRes.data || []);
    setModulos(modulosRes.data || []);
    setLecciones(leccionesRes.data || []);
    setComentarios(comentariosRes.data || []);
    setCursosPlanes(parsearMapaPlanes(planesRes.data?.valor));
    setLogos(parsearMapaPlanes(logosRes.data?.valor));
  };

  const subirLogo = async (plan, file) => {
    if (!file || !file.type.startsWith("image/")) return;
    setSubiendoLogo(plan);
    setError("");
    const nombre = file.name.replace(/[^\w.\-]+/g, "-").slice(-60) || "logo.png";
    const ruta = `${user.id}/academias/${plan}-${Date.now()}-${nombre}`;
    const { error: fallo } = await supabase.storage.from("medios").upload(ruta, file, { contentType: file.type, upsert: false });
    if (fallo) {
      setSubiendoLogo("");
      setError("No se pudo subir el logo.");
      return;
    }
    const siguiente = { ...logos, [plan]: supabase.storage.from("medios").getPublicUrl(ruta).data.publicUrl };
    const { error: falloGuardar } = await supabase.from("ajustes").upsert({ clave: "academias_logos", valor: JSON.stringify(siguiente) });
    setSubiendoLogo("");
    if (falloGuardar) {
      setError("El logo se subió, pero no se pudo guardar.");
      return;
    }
    setLogos(siguiente);
  };

  const guardarMapaPlanes = async (siguienteMapa) => {
    const { error: fallo } = await supabase
      .from("ajustes")
      .upsert({ clave: "cursos_planes", valor: JSON.stringify(siguienteMapa) });
    if (!fallo) setCursosPlanes(siguienteMapa);
    return !fallo;
  };

  useEffect(() => {
    cargar();
  }, []);

  const asegurarModulo = async (targetCursoId, preferidoId = "", nombrePreferido = "") => {
    if (preferidoId) {
      const existe = modulos.find((item) => item.id === preferidoId && item.curso_id === targetCursoId);
      if (existe) return existe;
    }
    const nombreLimpio = nombrePreferido.trim();
    if (nombreLimpio) {
      const existente = modulos.find((item) => item.curso_id === targetCursoId && item.nombre === nombreLimpio);
      if (existente) return existente;
      const orden = modulos.filter((item) => item.curso_id === targetCursoId).length + 1;
      const { data, error: fallo } = await supabase
        .from("modulos")
        .insert({ curso_id: targetCursoId, nombre: nombreLimpio, orden })
        .select("*")
        .single();
      if (fallo || !data) return null;
      return data;
    }
    const primero = modulos.find((item) => item.curso_id === targetCursoId);
    if (primero) return primero;
    const { data, error: fallo } = await supabase
      .from("modulos")
      .insert({ curso_id: targetCursoId, nombre: "Módulo 1", orden: 1 })
      .select("*")
      .single();
    if (fallo || !data) return null;
    return data;
  };

  const agregarModuloCurso = () => {
    setCursoModulos((prev) => [...prev, { id: crypto.randomUUID(), nombre: "", descripcion: "", lecciones: [] }]);
  };

  const quitarModuloCurso = (id) => {
    setCursoModulos((prev) => prev.filter((modulo) => modulo.id !== id));
  };

  const cambiarModuloCurso = (id, nombre) => {
    setCursoModulos((prev) => prev.map((modulo) => (modulo.id === id ? { ...modulo, nombre } : modulo)));
  };

  const agregarLeccionCurso = (moduloId) => {
    setCursoModulos((prev) => prev.map((modulo) => (
      modulo.id === moduloId
        ? { ...modulo, lecciones: [...modulo.lecciones, { id: crypto.randomUUID(), nombre: "", videoUrl: "", duracion: "", documento: "" }] }
        : modulo
    )));
  };

  const cambiarLeccionCurso = (moduloId, leccionId, campo, valor) => {
    setCursoModulos((prev) => prev.map((modulo) => (
      modulo.id === moduloId
        ? { ...modulo, lecciones: modulo.lecciones.map((leccion) => (leccion.id === leccionId ? { ...leccion, [campo]: valor } : leccion)) }
        : modulo
    )));
  };

  const quitarLeccionCurso = (moduloId, leccionId) => {
    setCursoModulos((prev) => prev.map((modulo) => (
      modulo.id === moduloId
        ? { ...modulo, lecciones: modulo.lecciones.filter((leccion) => leccion.id !== leccionId) }
        : modulo
    )));
  };

  const crearCurso = async (event) => {
    event.preventDefault();
    setError("");
    if (!cursoForm.planes.length) {
      setError("Elige al menos un plan que pueda ver el curso.");
      return;
    }
    let videoInicial = cursoForm.videoUrl.trim();
    if (cursoVideoArchivo) {
      const subida = await subirVideo(user.id, cursoVideoArchivo);
      if (!subida.ok) {
        setError(subida.error || "No se pudo subir el video.");
        return;
      }
      videoInicial = subida.url;
    }
    const { data, error: fallo } = await supabase.from("cursos").insert({
      nombre: cursoForm.nombre.trim(),
      descripcion: cursoForm.descripcion.trim(),
      categoria: cursoForm.categoria.trim() || "Academia",
      plan: planPrincipalDb(cursoForm.planes),
      portada: cursoForm.portada.trim(),
    }).select("*").single();
    if (fallo || !data) {
      setError("No se pudo crear el curso.");
      return;
    }
    const siguienteMapa = { ...cursosPlanes, [data.id]: cursoForm.planes };
    await guardarMapaPlanes(siguienteMapa);

    let primerModuloId = null;
    for (const [indice, modulo] of cursoModulos.entries()) {
      const nombreModulo = modulo.nombre.trim() || `Módulo ${indice + 1}`;
      const { data: moduloCreado } = await supabase
        .from("modulos")
        .insert({ curso_id: data.id, nombre: nombreModulo, descripcion: (modulo.descripcion || "").trim(), orden: indice + 1 })
        .select("*")
        .single();
      if (!moduloCreado) continue;
      if (!primerModuloId) primerModuloId = moduloCreado.id;
      for (const leccion of modulo.lecciones) {
        if (!leccion.nombre.trim()) continue;
        await supabase.from("lecciones").insert({
          modulo_id: moduloCreado.id,
          nombre: leccion.nombre.trim(),
          descripcion: "",
          video_url: leccion.videoUrl.trim(),
          duracion: leccion.duracion.trim(),
          documento: (leccion.documento || "").trim(),
        });
      }
    }

    const primerModulo = cursoModulos[0];
    const primeroSinLecciones = !primerModulo || primerModulo.lecciones.every((leccion) => !leccion.nombre.trim());
    if (videoInicial && !primerModuloId) {
      const modulo = await asegurarModulo(data.id, "", "Módulo 1");
      if (modulo) {
        primerModuloId = modulo.id;
        await supabase.from("lecciones").insert({
          modulo_id: modulo.id,
          nombre: data.nombre || "Lección 1",
          descripcion: "",
          video_url: videoInicial,
          duracion: "",
        });
      }
    } else if (videoInicial && primerModuloId && primeroSinLecciones) {
      await supabase.from("lecciones").insert({
        modulo_id: primerModuloId,
        nombre: "Introducción",
        descripcion: "",
        video_url: videoInicial,
        duracion: "",
      });
    }

    const planesElegidos = cursoForm.planes;
    setCursoForm({ nombre: "", descripcion: "", categoria: "Academia", planes: ["basico"], videoUrl: "" });
    setCursoModulos([]);
    setCursoVideoArchivo(null);
    setCreando(false);
    setModuloNuevo("");
    setClaseNueva({ moduloId: "", nombre: "", videoUrl: "", duracion: "" });
    if (!primerModuloId && !videoInicial) {
      setEditandoCurso({
        id: data.id,
        nombre: data.nombre,
        descripcion: data.descripcion || "",
        categoria: data.categoria || "Academia",
        planes: planesElegidos,
      });
    }
    cargar();
  };

  const crearLeccion = async (event) => {
    event.preventDefault();
    setError("");
    if (!leccionForm.cursoId || !leccionForm.nombre.trim()) {
      setError("Elige el curso y ponle nombre a la lección.");
      return;
    }
    const nombreModulo = leccionForm.modulo.trim() || "Módulo 1";
    const modulo = await asegurarModulo(leccionForm.cursoId, "", nombreModulo);
    if (!modulo) {
      setError("No se pudo crear el módulo.");
      return;
    }
    let videoUrl = leccionForm.videoUrl.trim();
    if (videoArchivo) {
      const subida = await subirVideo(user.id, videoArchivo);
      if (!subida.ok) {
        setError(subida.error || "No se pudo subir el video.");
        return;
      }
      videoUrl = subida.url;
    }
    const { error: fallo } = await supabase.from("lecciones").insert({
      modulo_id: modulo.id,
      nombre: leccionForm.nombre.trim(),
      descripcion: leccionForm.descripcion.trim(),
      video_url: videoUrl,
      duracion: leccionForm.duracion.trim(),
      documento: (leccionForm.documento || "").trim(),
    });
    if (fallo) {
      setError("No se pudo crear la lección.");
      return;
    }
    setLeccionForm({ cursoId: leccionForm.cursoId, modulo: nombreModulo, nombre: "", descripcion: "", videoUrl: "", duracion: "", documento: "" });
    setVideoArchivo(null);
    cargar();
  };

  const leccionesDe = (cursoItemId) => lecciones.filter((clase) => modulos.some((modulo) => modulo.curso_id === cursoItemId && modulo.id === clase.modulo_id));

  const abrirEdicion = (item) => {
    const primerModulo = modulos.find((modulo) => modulo.curso_id === item.id);
    setMenu("");
    setVideoArchivo(null);
    setError("");
    setModuloNuevo("");
    setClaseNueva({ moduloId: primerModulo?.id || "", nombre: "", videoUrl: "", duracion: "" });
    setEditandoCurso({
      id: item.id,
      nombre: item.nombre,
      descripcion: item.descripcion || "",
      categoria: item.categoria || "Academia",
      planes: [planMinimoDeCurso(item, cursosPlanes)],
    });
  };

  const guardarCurso = async (event) => {
    event.preventDefault();
    if (!editandoCurso) return;
    setError("");
    if (!editandoCurso.planes?.length) {
      setError("Elige al menos un plan que pueda ver el curso.");
      return;
    }
    const { error: falloCurso } = await supabase
      .from("cursos")
      .update({
        nombre: editandoCurso.nombre.trim(),
        descripcion: editandoCurso.descripcion.trim(),
        categoria: editandoCurso.categoria.trim() || "Academia",
        plan: planPrincipalDb(editandoCurso.planes),
      })
      .eq("id", editandoCurso.id);
    if (falloCurso) {
      setError("No se pudo guardar el curso.");
      return;
    }
    const okPlanes = await guardarMapaPlanes({ ...cursosPlanes, [editandoCurso.id]: editandoCurso.planes });
    if (!okPlanes) {
      setError("Se guardó el curso, pero no se pudieron guardar los planes elegidos.");
      return;
    }

    let moduloCreado = null;
    if (moduloNuevo.trim()) {
      moduloCreado = await asegurarModulo(editandoCurso.id, "", moduloNuevo.trim());
      if (!moduloCreado) {
        setError("Se guardó el curso, pero no se pudo crear el módulo.");
        return;
      }
    }

    let videoUrl = claseNueva.videoUrl.trim();
    if (videoArchivo) {
      const subida = await subirVideo(user.id, videoArchivo);
      if (!subida.ok) {
        setError(subida.error || "No se pudo subir el video.");
        return;
      }
      videoUrl = subida.url;
    }

    if (videoUrl || claseNueva.nombre.trim()) {
      const moduloDestino = moduloCreado || await asegurarModulo(editandoCurso.id, claseNueva.moduloId, "");
      if (!moduloDestino) {
        setError("No se pudo crear el módulo para guardar el video.");
        return;
      }
      const existentes = leccionesDe(editandoCurso.id).length;
      const nombreClase = claseNueva.nombre.trim() || (existentes === 0 ? editandoCurso.nombre.trim() || "Lección 1" : `Lección ${existentes + 1}`);
      const { error: falloLeccion } = await supabase.from("lecciones").insert({
        modulo_id: moduloDestino.id,
        nombre: nombreClase,
        descripcion: "",
        video_url: videoUrl,
        duracion: claseNueva.duracion.trim(),
      });
      if (falloLeccion) {
        setError("Se guardó el curso, pero no se pudo guardar el video.");
        return;
      }
    }

    setEditandoCurso(null);
    setModuloNuevo("");
    setClaseNueva({ moduloId: "", nombre: "", videoUrl: "", duracion: "" });
    setVideoArchivo(null);
    cargar();
  };

  const agregarModulo = async () => {
    const nombre = moduloNuevo.trim();
    if (!editandoCurso || !nombre) return;
    setError("");
    const creado = await asegurarModulo(editandoCurso.id, "", nombre);
    if (!creado) {
      setError("No se pudo crear el módulo.");
      return;
    }
    setModuloNuevo("");
    setClaseNueva((prev) => ({ ...prev, moduloId: prev.moduloId || creado.id }));
    cargar();
  };

  const agregarClase = async () => {
    if (!editandoCurso) return;
    if (!claseNueva.nombre.trim() && !claseNueva.videoUrl.trim() && !videoArchivo) {
      setError("Pon el enlace del video o el nombre de la lección.");
      return;
    }
    setError("");
    const modulo = await asegurarModulo(editandoCurso.id, claseNueva.moduloId, moduloNuevo.trim() || "");
    if (!modulo) {
      setError("No se pudo crear el módulo.");
      return;
    }
    let videoUrl = claseNueva.videoUrl.trim();
    if (videoArchivo) {
      const subida = await subirVideo(user.id, videoArchivo);
      if (!subida.ok) {
        setError(subida.error || "No se pudo subir el video.");
        return;
      }
      videoUrl = subida.url;
    }
    const existentes = leccionesDe(editandoCurso.id).length;
    const nombreClase = claseNueva.nombre.trim() || (existentes === 0 ? editandoCurso.nombre.trim() || "Lección 1" : `Lección ${existentes + 1}`);
    const { error: fallo } = await supabase.from("lecciones").insert({
      modulo_id: modulo.id,
      nombre: nombreClase,
      descripcion: "",
      video_url: videoUrl,
      duracion: claseNueva.duracion.trim(),
    });
    if (fallo) {
      setError("No se pudo crear la lección.");
      return;
    }
    setModuloNuevo("");
    setClaseNueva({ moduloId: modulo.id, nombre: "", videoUrl: "", duracion: "" });
    setVideoArchivo(null);
    cargar();
  };

  const pausarCurso = async (item) => {
    setMenu("");
    const clases = leccionesDe(item.id);
    if (!clases.length) return;
    const pausar = !clases.every((clase) => estaPausada(clase.video_url));
    const resultados = await Promise.all(
      clases.map((clase) => supabase.from("lecciones").update({ video_url: conPausa(clase.video_url, pausar) }).eq("id", clase.id)),
    );
    if (resultados.some((resultado) => resultado.error)) setError("No se pudo cambiar el estado del video.");
    else cargar();
  };

  const borrarCurso = async (id) => {
    if (!window.confirm("¿Eliminar este curso y sus lecciones?")) return;
    await supabase.from("cursos").delete().eq("id", id);
    if (cursosPlanes[id]) {
      const siguienteMapa = { ...cursosPlanes };
      delete siguienteMapa[id];
      await guardarMapaPlanes(siguienteMapa);
    }
    if (cursoId === id) {
      setCursoId("");
      setLeccionId("");
    }
    cargar();
  };

  const publicarNota = async (event) => {
    event.preventDefault();
    if (!leccionId || !nota.trim()) return;
    const { error: fallo } = await supabase.from("comentarios").insert({
      leccion_id: leccionId,
      user_id: user.id,
      texto: nota.trim(),
    });
    if (fallo) {
      setError("No se pudo publicar el comentario.");
      return;
    }
    setNota("");
    cargar();
  };

  const pausarLeccion = async (item) => {
    setMenu("");
    const { error: fallo } = await supabase
      .from("lecciones")
      .update({ video_url: conPausa(item.video_url, !estaPausada(item.video_url)) })
      .eq("id", item.id);
    if (fallo) setError("No se pudo cambiar el estado del video.");
    else cargar();
  };

  const borrarLeccion = async (item) => {
    if (!window.confirm(`¿Eliminar «${item.nombre}»?`)) return;
    setMenu("");
    await supabase.from("lecciones").delete().eq("id", item.id);
    if (leccionId === item.id) setLeccionId("");
    cargar();
  };

  const guardarEdicion = async (event) => {
    event.preventDefault();
    if (!editando) return;
    setError("");
    let videoUrl = editando.videoUrl.trim();
    if (videoArchivo) {
      const subida = await subirVideo(user.id, videoArchivo);
      if (!subida.ok) {
        setError(subida.error || "No se pudo subir el video.");
        return;
      }
      videoUrl = subida.url;
    }
    const { error: fallo } = await supabase
      .from("lecciones")
      .update({
        nombre: editando.nombre.trim(),
        descripcion: editando.descripcion.trim(),
        duracion: editando.duracion.trim(),
        video_url: conPausa(videoUrl, editando.pausada),
        documento: (editando.documento || "").trim(),
      })
      .eq("id", editando.id);
    if (fallo) {
      setError("No se pudo guardar la lección.");
      return;
    }
    setEditando(null);
    setVideoArchivo(null);
    cargar();
  };

  const miPlan = planDeUsuario(user);
  const curso = cursos.find((item) => item.id === cursoId);
  const abierto = curso && (admin || planesDeCurso(curso, cursosPlanes).includes(miPlan));
  const mods = modulos.filter((item) => item.curso_id === cursoId);
  const leccion = lecciones.find((item) => item.id === leccionId);
  const notas = comentarios.filter((item) => item.leccion_id === leccionId);
  const cursosVisibles = admin
    ? cursos
    : cursos.filter((item) => planesDeCurso(item, cursosPlanes).includes(miPlan));
  const lista = admin && sala
    ? cursosVisibles.filter((item) => planesDeCurso(item, cursosPlanes).includes(sala))
    : cursosVisibles;
  const leccionesDelCurso = lecciones.filter((item) => mods.some((modulo) => modulo.id === item.modulo_id));
  const visibles = leccionesDelCurso.filter((item) => admin || !estaPausada(item.video_url));

  useEffect(() => {
    if (!cursoId) return;
    const modsCurso = modulos.filter((item) => item.curso_id === cursoId);
    const clasesCurso = lecciones.filter((item) => modsCurso.some((modulo) => modulo.id === item.modulo_id));
    const visiblesCurso = clasesCurso.filter((item) => admin || !estaPausada(item.video_url));
    if (visiblesCurso.some((item) => item.id === leccionId)) return;
    setLeccionId(visiblesCurso[0]?.id || "");
  }, [cursoId, leccionId, lecciones, modulos, admin]);

  if (!admin && cuentaVencida(user)) {
    return (
      <div className="page">
        <header className="page-head">
          <div>
            <h1>Educación</h1>
            <p className="muted">Tus cursos según tu membresía.</p>
          </div>
        </header>
        <section className="panel stack">
          <h2>La academia está cerrada</h2>
          <p>Pasaron los 3 días de aviso. Cuando el administrador registre el pago, los cursos vuelven a abrirse.</p>
        </section>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Educación</h1>
          <p className="muted">
            {admin ? "Filtra por plan. El video puede ser un archivo o un enlace de Panda o Vimeo." : "Tus cursos según tu membresía."}
          </p>
        </div>
        {admin && (
          <button type="button" className="btn primary" onClick={() => { setError(""); setCursoVideoArchivo(null); setCursoModulos([]); setCreando(true); }}>
            Crear curso
          </button>
        )}
      </header>
      {admin && creando && (
        <div className="cuenta-velo" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreando(false); }}>
          <form className="curso-dialog" role="dialog" aria-label="Crear curso" onSubmit={crearCurso}>
            <div className="curso-dialog-head">
              <h2>Nuevo curso</h2>
              <button type="button" className="clase-gear" aria-label="Cerrar" onClick={() => setCreando(false)}>×</button>
            </div>
            <label className="field">
              Nombre
              <input value={cursoForm.nombre} onChange={(event) => setCursoForm({ ...cursoForm, nombre: event.target.value })} required />
            </label>
            <label className="field">
              Categoría
              <input value={cursoForm.categoria} onChange={(event) => setCursoForm({ ...cursoForm, categoria: event.target.value })} />
            </label>
            <label className="field">
              Descripción
              <textarea rows={3} value={cursoForm.descripcion} onChange={(event) => setCursoForm({ ...cursoForm, descripcion: event.target.value })} />
            </label>
            <SelectorPlanes
              seleccion={cursoForm.planes}
              onChange={(planes) => setCursoForm({ ...cursoForm, planes })}
            />
            <label className="field">
              Portada
              <input value={cursoForm.portada} onChange={(event) => setCursoForm({ ...cursoForm, portada: event.target.value })} placeholder="Enlace de la imagen de portada" />
            </label>
            <label className="field">
              Enlace del video (opcional)
              <input value={cursoForm.videoUrl} onChange={(event) => setCursoForm({ ...cursoForm, videoUrl: event.target.value })} placeholder="Enlace de Panda o Vimeo" />
            </label>
            {embedDe(cursoForm.videoUrl) && (
              <iframe className="clase-frame" src={embedDe(cursoForm.videoUrl)} title="Vista del video" allowFullScreen />
            )}
            <label className="field">
              O sube el archivo
              <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={(event) => setCursoVideoArchivo(event.target.files?.[0] || null)} />
            </label>
            <div className="curso-arbol">
              <strong>Módulos y lecciones (opcional)</strong>
              <p className="muted">Puedes crear el curso con varios módulos y sus lecciones desde aquí. Si no agregas ninguno, el curso se crea vacío y lo completas después.</p>
              {cursoModulos.map((modulo, indice) => (
                <div className="curso-modulo" key={modulo.id}>
                  <div className="curso-nuevo">
                    <input
                      value={modulo.nombre}
                      onChange={(event) => cambiarModuloCurso(modulo.id, event.target.value)}
                      placeholder={`Módulo ${indice + 1}`}
                      aria-label={`Nombre del módulo ${indice + 1}`}
                    />
                    <button type="button" className="btn ghost slim" onClick={() => quitarModuloCurso(modulo.id)}>
                      Quitar módulo
                    </button>
                  </div>
                  <input
                    value={modulo.descripcion || ""}
                    onChange={(event) => setCursoModulos((prev) => prev.map((item) => (item.id === modulo.id ? { ...item, descripcion: event.target.value } : item)))}
                    placeholder="Descripción del módulo"
                    aria-label={`Descripción del módulo ${indice + 1}`}
                  />
                  {modulo.lecciones.map((leccion, posicion) => (
                    <div className="curso-leccion-row" key={leccion.id}>
                      <input
                        value={leccion.nombre}
                        onChange={(event) => cambiarLeccionCurso(modulo.id, leccion.id, "nombre", event.target.value)}
                        placeholder={`Lección ${posicion + 1}`}
                        aria-label={`Nombre de la lección ${posicion + 1}`}
                      />
                      <input
                        value={leccion.videoUrl}
                        onChange={(event) => cambiarLeccionCurso(modulo.id, leccion.id, "videoUrl", event.target.value)}
                        placeholder="Panda o Vimeo (opcional)"
                        aria-label="Video de la lección"
                      />
                      <input
                        value={leccion.duracion}
                        onChange={(event) => cambiarLeccionCurso(modulo.id, leccion.id, "duracion", event.target.value)}
                        placeholder="Duración"
                        aria-label="Duración de la lección"
                      />
                      <input
                        value={leccion.documento || ""}
                        onChange={(event) => cambiarLeccionCurso(modulo.id, leccion.id, "documento", event.target.value)}
                        placeholder="Enlace del documento"
                        aria-label="Documento de la lección"
                      />
                      <button type="button" className="btn ghost slim" onClick={() => quitarLeccionCurso(modulo.id, leccion.id)}>
                        Quitar
                      </button>
                    </div>
                  ))}
                  <button type="button" className="btn line slim" onClick={() => agregarLeccionCurso(modulo.id)}>
                    + Lección
                  </button>
                </div>
              ))}
              <button type="button" className="btn line slim" onClick={agregarModuloCurso}>
                + Módulo
              </button>
            </div>
            {error && <p className="form-error">{error}</p>}
            <div className="actions">
              <button className="btn line" type="button" onClick={() => setCreando(false)}>Cancelar</button>
              <button className="btn primary" type="submit">Crear curso</button>
            </div>
          </form>
        </div>
      )}

      {admin && editandoCurso && (
        <div className="cuenta-velo" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditandoCurso(null); }}>
          <form className="curso-dialog" role="dialog" aria-label="Editar curso" onSubmit={guardarCurso}>
            <div className="curso-dialog-head">
              <h2>Editar curso</h2>
              <button type="button" className="clase-gear" aria-label="Cerrar" onClick={() => setEditandoCurso(null)}>×</button>
            </div>
            <label className="field">
              Nombre
              <input value={editandoCurso.nombre} onChange={(event) => setEditandoCurso({ ...editandoCurso, nombre: event.target.value })} required />
            </label>
            <SelectorPlanes
              seleccion={editandoCurso.planes || []}
              onChange={(planes) => setEditandoCurso({ ...editandoCurso, planes })}
            />
            <div className="curso-arbol">
              <strong>Módulos y lecciones</strong>
              {modulos.filter((item) => item.curso_id === editandoCurso.id).map((modulo) => (
                <div className="curso-modulo" key={modulo.id}>
                  <strong>{modulo.nombre}</strong>
                  {lecciones.filter((item) => item.modulo_id === modulo.id).map((clase) => (
                    <div className="curso-leccion-row" key={clase.id}>
                      <span className="muted">
                        {clase.nombre}
                        {clase.duracion ? ` · ${clase.duracion}` : ""}
                        {estaPausada(clase.video_url) ? " · En pausa" : ""}
                        {!enlaceDe(clase.video_url) ? " · Sin video" : ""}
                      </span>
                      <button
                        type="button"
                        className="btn ghost slim"
                        onClick={() => borrarLeccion(clase)}
                      >
                        Quitar
                      </button>
                    </div>
                  ))}
                  {lecciones.every((item) => item.modulo_id !== modulo.id) && <p className="muted">Sin lecciones todavía.</p>}
                </div>
              ))}
              {modulos.every((item) => item.curso_id !== editandoCurso.id) && <p className="muted">Este curso todavía no tiene módulos. Si agregas un video abajo, se crea el Módulo 1 automáticamente.</p>}
              <div className="curso-nuevo">
                <input value={moduloNuevo} onChange={(event) => setModuloNuevo(event.target.value)} placeholder="Nombre del módulo" aria-label="Nombre del módulo" />
                <button className="btn line" type="button" onClick={agregarModulo}>Agregar módulo</button>
              </div>
              <div className="stack">
                <label className="field">
                  Módulo de la lección
                  <select value={claseNueva.moduloId} onChange={(event) => setClaseNueva({ ...claseNueva, moduloId: event.target.value })}>
                    <option value="">Automático (primer módulo o Módulo 1)</option>
                    {modulos.filter((item) => item.curso_id === editandoCurso.id).map((modulo) => (
                      <option key={modulo.id} value={modulo.id}>{modulo.nombre}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Lección
                  <input value={claseNueva.nombre} onChange={(event) => setClaseNueva({ ...claseNueva, nombre: event.target.value })} placeholder="Ej. Clase 1 (opcional)" />
                </label>
                <label className="field">
                  Enlace del video
                  <input value={claseNueva.videoUrl} onChange={(event) => setClaseNueva({ ...claseNueva, videoUrl: event.target.value })} placeholder="https://www.youtube.com/watch?v=" />
                </label>
                {embedDe(claseNueva.videoUrl) && (
                  <iframe className="clase-frame" src={embedDe(claseNueva.videoUrl)} title="Vista del video" allowFullScreen />
                )}
                <label className="field">
                  O sube el archivo
                  <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={(event) => setVideoArchivo(event.target.files?.[0] || null)} />
                </label>
                <label className="field">
                  Duración
                  <input value={claseNueva.duracion} onChange={(event) => setClaseNueva({ ...claseNueva, duracion: event.target.value })} placeholder="12 min" />
                </label>
                <button className="btn line" type="button" onClick={agregarClase}>Agregar lección</button>
              </div>
            </div>
            <label className="field">
              Descripción
              <textarea rows={3} value={editandoCurso.descripcion} onChange={(event) => setEditandoCurso({ ...editandoCurso, descripcion: event.target.value })} />
            </label>
            {error && <p className="form-error">{error}</p>}
            <div className="actions">
              <button className="btn line" type="button" onClick={() => setEditandoCurso(null)}>Cancelar</button>
              <button className="btn primary" type="submit">Guardar</button>
            </div>
          </form>
        </div>
      )}

      {admin && nueva && (
        <section className="panel stack" id="nueva-leccion">
          <h2>Nueva lección</h2>
          <form className="settings-grid" onSubmit={crearLeccion}>
            <label className="field">
              Curso
              <select value={leccionForm.cursoId} onChange={(event) => setLeccionForm({ ...leccionForm, cursoId: event.target.value })} required>
                <option value="">Elegir</option>
                {cursos.map((item) => (
                  <option key={item.id} value={item.id}>{item.nombre}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Módulo
              <input value={leccionForm.modulo} onChange={(event) => setLeccionForm({ ...leccionForm, modulo: event.target.value })} placeholder="Módulo 1" />
            </label>
            <label className="field">
              Lección
              <input value={leccionForm.nombre} onChange={(event) => setLeccionForm({ ...leccionForm, nombre: event.target.value })} required />
            </label>
            <label className="field">
              Duración
              <input value={leccionForm.duracion} onChange={(event) => setLeccionForm({ ...leccionForm, duracion: event.target.value })} placeholder="12 min" />
            </label>
            <label className="field wide">
              Enlace del video
              <input value={leccionForm.videoUrl} onChange={(event) => setLeccionForm({ ...leccionForm, videoUrl: event.target.value })} placeholder="Enlace de Panda o Vimeo" />
            </label>
            {embedDe(leccionForm.videoUrl) && (
              <iframe className="clase-frame" src={embedDe(leccionForm.videoUrl)} title="Vista del video" allowFullScreen />
            )}
            <label className="field wide">
              O sube el archivo
              <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={(event) => setVideoArchivo(event.target.files?.[0] || null)} />
            </label>
            <label className="field wide">
              Descripción
              <textarea rows={2} value={leccionForm.descripcion} onChange={(event) => setLeccionForm({ ...leccionForm, descripcion: event.target.value })} />
            </label>
            <label className="field wide">
              Documento
              <input value={leccionForm.documento || ""} onChange={(event) => setLeccionForm({ ...leccionForm, documento: event.target.value })} placeholder="Enlace del PDF o del archivo" />
            </label>
            <button className="btn primary" type="submit">Guardar lección</button>
          </form>
        </section>
      )}

      {error && !creando && !editandoCurso && <p className="form-error">{error}</p>}

      {!curso && <AcademiasHeader miPlan={miPlan} admin={admin} logos={logos} onLogo={subirLogo} subiendo={subiendoLogo} />}

      {!curso && admin && (
        <div className="tabs clase-tabs" role="tablist" aria-label="Filtrar por plan">
          <button type="button" role="tab" aria-selected={!sala} className={!sala ? "on" : ""} onClick={() => setSala("")}>Todos</button>
          {PLANES.map((plan) => (
            <button
              key={plan.id}
              type="button"
              role="tab"
              aria-selected={sala === plan.id}
              className={sala === plan.id ? "on" : ""}
              onClick={() => setSala(plan.id)}
            >
              {plan.label}
            </button>
          ))}
        </div>
      )}

      {!curso ? (
        lista.length === 0 ? (
          <section className="panel blank">
            <h2>{sala ? "No hay cursos en este plan" : "Todavía no hay cursos"}</h2>
            <p className="muted">{sala ? "Prueba con otro plan." : "Cuando se publique uno, el video aparece aquí."}</p>
          </section>
        ) : (
        <section className="clase-grid">
          {lista.map((item) => {
            const planesCurso = planesDeCurso(item, cursosPlanes);
            const puede = admin || planesCurso.includes(miPlan);
            const clases = leccionesDe(item.id);
            const conVideo = clases.find((clase) => enlaceDe(clase.video_url));
            const enPausa = clases.length > 0 && clases.every((clase) => estaPausada(clase.video_url));
            const video = enlaceDe(conVideo?.video_url);
            const poster = posterDe(video);
            const posterFallback = posterFallbackDe(video);
            return (
              <article className={puede ? "clase-card" : "clase-card locked"} key={item.id}>
                <div className="clase-portada-wrap">
                  <button
                    type="button"
                    className="clase-portada"
                    disabled={!puede}
                    onClick={() => {
                      setCursoId(item.id);
                      setLeccionId("");
                      setEditando(null);
                    }}
                  >
                    {poster ? (
                      <img
                        src={poster}
                        alt=""
                        onError={(event) => {
                          if (posterFallback && event.currentTarget.src !== posterFallback) {
                            event.currentTarget.src = posterFallback;
                          }
                        }}
                      />
                    ) : video ? (
                      <video muted playsInline preload="metadata" src={`${video}#t=0.2`} />
                    ) : (
                      <span>Sin video</span>
                    )}
                  </button>
                  {enPausa && <span className="clase-badge">En pausa</span>}
                </div>
                <div className="clase-card-meta">
                  <div>
                    <strong>{item.nombre}</strong>
                    <small>
                      {puede
                        ? `${clases.length} ${clases.length === 1 ? "lección" : "lecciones"} · ${admin ? (etiquetaPlan(planMinimoDeCurso(item, cursosPlanes)) || item.categoria || "Academia") : (item.categoria || "Academia")}`
                        : "No disponible en tu plan"}
                    </small>
                  </div>
                  {admin && (
                    <div className="clase-menu">
                      <button type="button" className="clase-gear" aria-label={`Opciones de ${item.nombre}`} onClick={() => setMenu(menu === item.id ? "" : item.id)}>
                        <Icon name="settings" size={16} />
                      </button>
                      {menu === item.id && (
                        <div className="clase-drop">
                          <button type="button" onClick={() => abrirEdicion(item)}>Editar</button>
                          {clases.length > 0 && (
                            <button type="button" onClick={() => pausarCurso(item)}>{enPausa ? "Activar" : "Pausar"}</button>
                          )}
                          <button type="button" className="peligro" onClick={() => { setMenu(""); borrarCurso(item.id); }}>Eliminar</button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </section>
        )
      ) : !abierto ? (
        <section className="panel stack">
          <button type="button" className="btn line slim" onClick={() => { setCursoId(""); setLeccionId(""); setEditando(null); }}>Volver</button>
          <h2>No disponible en tu plan</h2>
          <p className="muted">Este curso requiere un plan superior. <Link to="/app/suscripciones">Ver planes</Link></p>
        </section>
      ) : (
        <section className="clase-sala">
          <div className="clase-player">
            <button type="button" className="btn line slim" onClick={() => { setCursoId(""); setLeccionId(""); setEditando(null); }}>Volver</button>
            <Reproductor url={leccion?.video_url || ""} titulo={leccion?.nombre || curso.nombre} admin={admin} />
            <div className="clase-titulo">
              <div>
                <h2>{leccion?.nombre || curso.nombre}</h2>
                <p className="muted">{curso.nombre}{leccion?.duracion ? ` · ${leccion.duracion}` : ""}{estaPausada(leccion?.video_url) ? " · En pausa" : ""}</p>
              </div>
              {admin && leccion && (
                <div className="clase-menu">
                  <button type="button" className="clase-gear" aria-label="Opciones del video" onClick={() => setMenu(menu === leccion.id ? "" : leccion.id)}>
                    <Icon name="settings" size={16} />
                  </button>
                  {menu === leccion.id && (
                    <div className="clase-drop">
                      <button
                        type="button"
                        onClick={() => {
                          setMenu("");
                          setEditando({
                            id: leccion.id,
                            nombre: leccion.nombre,
                            descripcion: leccion.descripcion || "",
                            duracion: leccion.duracion || "",
                            videoUrl: enlaceDe(leccion.video_url),
                            documento: leccion.documento || "",
                            pausada: estaPausada(leccion.video_url),
                          });
                        }}
                      >
                        Editar
                      </button>
                      <button type="button" onClick={() => pausarLeccion(leccion)}>{estaPausada(leccion.video_url) ? "Activar" : "Pausar"}</button>
                      <button type="button" className="peligro" onClick={() => borrarLeccion(leccion)}>Eliminar</button>
                    </div>
                  )}
                </div>
              )}
            </div>
            {leccion?.descripcion && !editando && <p>{leccion.descripcion}</p>}
            {leccion?.documento && !editando && /^https?:\/\//i.test(leccion.documento) && (
              <a className="btn line slim" href={leccion.documento} target="_blank" rel="noreferrer">Abrir documento</a>
            )}
            {admin && editando && leccion && editando.id === leccion.id && (
              <form className="stack" onSubmit={guardarEdicion}>
                <label className="field">
                  Nombre
                  <input value={editando.nombre} onChange={(event) => setEditando({ ...editando, nombre: event.target.value })} required />
                </label>
                <label className="field">
                  Enlace
                  <input value={editando.videoUrl} onChange={(event) => setEditando({ ...editando, videoUrl: event.target.value })} placeholder="Enlace de Panda o Vimeo" />
                </label>
                <label className="field">
                  Documento
                  <input value={editando.documento || ""} onChange={(event) => setEditando({ ...editando, documento: event.target.value })} placeholder="Enlace del PDF o del archivo" />
                </label>
                {embedDe(editando.videoUrl) && <iframe className="clase-frame" src={embedDe(editando.videoUrl)} title="Vista del video" allowFullScreen />}
                <label className="field">
                  Duración
                  <input value={editando.duracion} onChange={(event) => setEditando({ ...editando, duracion: event.target.value })} />
                </label>
                <label className="field">
                  Descripción
                  <textarea rows={2} value={editando.descripcion} onChange={(event) => setEditando({ ...editando, descripcion: event.target.value })} />
                </label>
                <div className="actions">
                  <button className="btn primary slim" type="submit">Guardar</button>
                  <button className="btn line slim" type="button" onClick={() => setEditando(null)}>Cancelar</button>
                </div>
              </form>
            )}
            <div className="stack tight">
              {notas.filter((item) => admin || item.estado === "visible").map((item) => (
                <p key={item.id}>
                  {item.texto}
                  {admin && (
                    <button
                      type="button"
                      className="btn line slim"
                      onClick={async () => {
                        await supabase.from("comentarios").update({ estado: item.estado === "visible" ? "oculto" : "visible" }).eq("id", item.id);
                        cargar();
                      }}
                    >
                      {item.estado === "visible" ? "Ocultar" : "Mostrar"}
                    </button>
                  )}
                </p>
              ))}
            </div>
            <form className="stack" onSubmit={publicarNota}>
              <label className="field">
                Comentario
                <textarea rows={2} value={nota} onChange={(event) => setNota(event.target.value)} />
              </label>
              <button className="btn line slim" type="submit">Publicar</button>
            </form>
          </div>
          <aside className="clase-lista">
            <div className="clase-lista-head">
              <strong>{curso.nombre}</strong>
              {admin && (
                <button type="button" className="btn line slim" onClick={() => { setNueva(true); setLeccionForm({ ...leccionForm, cursoId: curso.id }); }}>
                  Agregar
                </button>
              )}
            </div>
            {curso.portada && /^https?:\/\//i.test(curso.portada) && <img className="clase-portada" src={curso.portada} alt="" />}
            {curso.descripcion && <p className="muted">{curso.descripcion}</p>}
            {mods.map((modulo) => (
              <div key={modulo.id} className="stack tight">
                <span className="clase-modulo">{modulo.nombre}</span>
                {modulo.descripcion && <small className="muted">{modulo.descripcion}</small>}
                {lecciones
                  .filter((item) => item.modulo_id === modulo.id && (admin || !estaPausada(item.video_url)))
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={item.id === leccionId ? "clase-item on" : "clase-item"}
                      onClick={() => { setLeccionId(item.id); setEditando(null); }}
                    >
                      <span>{item.nombre}</span>
                      <small>{estaPausada(item.video_url) ? "En pausa" : item.duracion}</small>
                    </button>
                  ))}
              </div>
            ))}
            {leccionesDelCurso.length === 0 && <p className="muted">Este curso todavía no tiene lecciones.</p>}
          </aside>
        </section>
      )}
    </div>
  );
}
