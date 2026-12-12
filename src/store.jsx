import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { supabase, supabaseReady } from "./lib/supabase";
import { aplicarPlanesConfig, cicloDelPlan, PLANES_INFO } from "./lib/planes";

const StoreContext = createContext(null);

const PROFILE_FIELDS = {
  nombre: "nombre",
  correo: "correo",
  whatsapp: "whatsapp",
  ciudad: "ciudad",
  titular: "titular",
  bio: "bio",
  instagram: "instagram",
  facebook: "facebook",
  linkedin: "linkedin",
  tiktok: "tiktok",
  calendly: "calendly",
  web: "web",
  pixel: "pixel",
  clarity: "clarity",
  brevo: "brevo",
  logoUrl: "logo_url",
  fotoUrl: "foto_url",
  razonSocial: "razon_social",
  direccion: "direccion",
  zonaHoraria: "zona_horaria",
  idioma: "idioma",
  rubro: "rubro",
};

function mapPerfil(row) {
  return {
    id: row.id,
    usuario: row.usuario,
    nombre: row.nombre,
    username: row.username,
    rol: row.rol,
    membresia: row.membresia,
    codigo: row.codigo || "",
    correo: row.correo || "",
    whatsapp: row.whatsapp || "",
    ciudad: row.ciudad || "",
    titular: row.titular || "",
    bio: row.bio || "",
    instagram: row.instagram || "",
    facebook: row.facebook || "",
    linkedin: row.linkedin || "",
    tiktok: row.tiktok || "",
    calendly: row.calendly || "",
    web: row.web || "",
    pixel: row.pixel || "",
    clarity: row.clarity || "",
    brevo: row.brevo || "",
    logoUrl: row.logo_url || "",
    fotoUrl: row.foto_url || "",
    razonSocial: row.razon_social || "",
    direccion: row.direccion || "",
    zonaHoraria: row.zona_horaria || "America/Costa_Rica",
    idioma: row.idioma || "Español",
    rubro: row.rubro || "",
    fechaCreacion: row.fecha_creacion,
    pagadoHasta: row.pagado_hasta || null,
    activo: row.activo !== false,
  };
}

function mapCampana(row) {
  return {
    id: row.id,
    userId: row.user_id,
    tipo: row.tipo,
    nombre: row.nombre,
    slug: row.slug,
    titular: row.titular || "",
    mensaje: row.mensaje || "",
    whatsapp: row.whatsapp || "",
    estado: row.estado,
    visitas: row.visitas || 0,
    createdAt: row.created_at,
    pixel: row.pixel || "",
    clarity: row.clarity || "",
    brevo: row.brevo || "",
    brevoLista: row.brevo_lista || "",
    resenas: row.resenas || "",
    correoCampana: row.correo_publico || "",
    empresa: row.empresa || "",
    direccionEmpresa: row.direccion_empresa || "",
    pagoUrl: row.pago_url || "",
    instagram: row.instagram || "",
    facebook: row.facebook || "",
    linkedin: row.linkedin || "",
    tiktok: row.tiktok || "",
    calendly: row.calendly || "",
    web: row.web || "",
    landing: row.landing && typeof row.landing === "object" ? row.landing : null,
    encuesta: Array.isArray(row.encuesta) ? row.encuesta : [],
  };
}

function mapLead(row) {
  return {
    id: row.id,
    userId: row.user_id,
    campaignId: row.campaign_id,
    nombre: row.nombre,
    correo: row.correo || "",
    telefono: row.telefono || "",
    estado: row.estado,
    monto: Number(row.monto) || 0,
    fecha: row.fecha,
    respuestas: row.respuestas && typeof row.respuestas === "object" ? row.respuestas : {},
  };
}

async function readSessionData() {
  if (!supabaseReady) return { user: null, db: { users: [], campaigns: [], leads: [] }, planes: aplicarPlanesConfig(null) };

  const { data: sessionData } = await supabase.auth.getSession();
  const session = sessionData.session;
  if (!session) return { user: null, db: { users: [], campaigns: [], leads: [] }, planes: aplicarPlanesConfig(null) };

  const [perfiles, campanas, leads, planesRes] = await Promise.all([
    supabase.from("perfiles").select("*"),
    supabase.from("campanas").select("*").order("created_at", { ascending: false }),
    supabase.from("leads").select("*").order("fecha", { ascending: false }),
    supabase.from("ajustes").select("valor").eq("clave", "planes_config").maybeSingle(),
  ]);

  if (perfiles.error) throw perfiles.error;
  const users = (perfiles.data || []).map(mapPerfil);
  const planes = aplicarPlanesConfig(planesRes?.data?.valor);
  return {
    user: users.find((item) => item.id === session.user.id) || null,
    db: {
      users,
      campaigns: (campanas.data || []).map(mapCampana),
      leads: (leads.data || []).map(mapLead),
    },
    planes,
  };
}

export function demoDaysLeft(user) {
  if (!user || user.membresia !== "Contact2me Demo") return null;
  const ciclo = cicloDelPlan(user);
  return ciclo ? ciclo.dias : null;
}

export function slugify(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function StoreProvider({ children }) {
  const [db, setDb] = useState({ users: [], campaigns: [], leads: [] });
  const [user, setUser] = useState(null);
  const [planes, setPlanes] = useState(() => PLANES_INFO);
  const membresiaActual = useRef("");
  membresiaActual.current = user?.membresia || "";
  const [ready, setReady] = useState(false);

  const apply = useCallback((next) => {
    setUser(next.user);
    setDb(next.db);
    if (next.planes) setPlanes(next.planes);
  }, []);

  const reload = useCallback(async () => {
    const next = await readSessionData();
    apply(next);
    return next;
  }, [apply]);

  useEffect(() => {
    let active = true;
    const sacarPausada = () => {
      sessionStorage.setItem("c2m-salida", "pausada");
      supabase.auth.signOut();
    };
    const salirSiPausa = (next) => {
      if (next?.user?.activo === false) sacarPausada();
    };

    reload()
      .then((next) => {
        if (active) salirSiPausa(next);
      })
      .catch((error) => console.error(error))
      .finally(() => {
        if (active) setReady(true);
      });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        apply({ user: null, db: { users: [], campaigns: [], leads: [] } });
        return;
      }
      setTimeout(() => {
        reload().then(salirSiPausa).catch((error) => console.error(error));
      }, 0);
    });

    const revisarPausa = async () => {
      const { data: sesion } = await supabase.auth.getSession();
      const id = sesion.session?.user?.id;
      if (!id) return;
      const { data: fila } = await supabase.from("perfiles").select("activo,membresia").eq("id", id).maybeSingle();
      if (fila && fila.activo === false) sacarPausada();
      else if (fila && fila.membresia && fila.membresia !== membresiaActual.current) reload().catch((error) => console.error(error));
    };
    const alVolver = () => {
      if (document.visibilityState === "visible") revisarPausa();
    };
    const reloj = window.setInterval(revisarPausa, 60000);
    document.addEventListener("visibilitychange", alVolver);

    return () => {
      active = false;
      data.subscription.unsubscribe();
      window.clearInterval(reloj);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [apply, reload]);

  const api = useMemo(() => {
    const login = async (usuario, clave) => {
      if (!supabaseReady) return { ok: false, reason: "config" };
      try {
        const { data: email, error: lookupError } = await supabase.rpc("email_por_usuario", {
          p_usuario: usuario.trim(),
        });
        if (lookupError) return { ok: false, reason: "conexion" };
        if (!email) return { ok: false, reason: "credenciales" };
        const { error } = await supabase.auth.signInWithPassword({ email, password: clave });
        if (error) return { ok: false, reason: "credenciales" };
        const next = await reload();
        if (next.user && next.user.activo === false) {
          await supabase.auth.signOut();
          apply({ user: null, db: { users: [], campaigns: [], leads: [] } });
          return { ok: false, reason: "pausada" };
        }
        return { ok: true };
      } catch {
        return { ok: false, reason: "conexion" };
      }
    };

    const logout = async () => {
      await supabase.auth.signOut();
      apply({ user: null, db: { users: [], campaigns: [], leads: [] } });
    };

    const campaignsFor = (person) => {
      if (!person) return [];
      if (person.rol === "admin" || person.rol === "soporte") return db.campaigns;
      return db.campaigns.filter((item) => item.userId === person.id);
    };

    const leadsFor = (person) => {
      if (!person) return [];
      const list = person.rol === "admin" || person.rol === "soporte" ? db.leads : db.leads.filter((item) => item.userId === person.id);
      return [...list].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
    };

    const updateProfile = async (patch) => {
      if (!user) return { ok: false };
      const row = {};
      Object.entries(PROFILE_FIELDS).forEach(([key, column]) => {
        if (patch[key] !== undefined) row[column] = patch[key];
      });
      const { error } = await supabase.from("perfiles").update(row).eq("id", user.id);
      if (error) return { ok: false, error: error.message };
      const nextUser = { ...user, ...patch };
      setUser(nextUser);
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((item) => (item.id === user.id ? nextUser : item)),
      }));
      return { ok: true };
    };

    const saveCampaign = async (campaign) => {
      const row = {
        user_id: campaign.userId,
        tipo: campaign.tipo,
        nombre: campaign.nombre,
        slug: campaign.slug,
        titular: campaign.titular || "",
        mensaje: campaign.mensaje || "",
        whatsapp: campaign.whatsapp || "",
        estado: campaign.estado || "activa",
        pixel: campaign.pixel || "",
        brevo: campaign.brevo || "",
        landing: campaign.landing || null,
      };
      const extra = {
        brevoLista: "brevo_lista",
        resenas: "resenas",
        correoCampana: "correo_publico",
        empresa: "empresa",
        direccionEmpresa: "direccion_empresa",
        pagoUrl: "pago_url",
        instagram: "instagram",
        facebook: "facebook",
        linkedin: "linkedin",
        tiktok: "tiktok",
        calendly: "calendly",
        web: "web",
      };
      Object.entries(extra).forEach(([key, column]) => {
        if (campaign[key] !== undefined) row[column] = campaign[key] || "";
      });
      if (campaign.clarity !== undefined) row.clarity = campaign.clarity || "";
      if (Array.isArray(campaign.encuesta)) row.encuesta = campaign.encuesta;
      const query = campaign.id
        ? supabase.from("campanas").update(row).eq("id", campaign.id)
        : supabase.from("campanas").insert(row);
      const { data, error } = await query.select("*").single();
      if (error) return { ok: false, error: error.message };
      const mapped = mapCampana(data);
      setDb((prev) => ({
        ...prev,
        campaigns: campaign.id
          ? prev.campaigns.map((item) => (item.id === mapped.id ? mapped : item))
          : [mapped, ...prev.campaigns],
      }));
      return { ok: true, campaign: mapped };
    };

    const removeCampaign = async (id) => {
      const { error } = await supabase.from("campanas").delete().eq("id", id);
      if (error) return { ok: false, error: error.message };
      setDb((prev) => ({
        ...prev,
        campaigns: prev.campaigns.filter((item) => item.id !== id),
        leads: prev.leads.filter((item) => item.campaignId !== id),
      }));
      return { ok: true };
    };

    const addLead = async (lead) => {
      const { data, error } = await supabase.rpc("crear_lead", {
        p_campaign: lead.campaignId,
        p_nombre: lead.nombre,
        p_correo: lead.correo,
        p_telefono: lead.telefono,
        p_respuestas: lead.respuestas || {},
      });
      if (error) return { ok: false, error: error.message };
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session) await reload();
      return { ok: true, id: data };
    };

    const updateLead = async (id, patch) => {
      const row = {};
      if (patch.estado !== undefined) row.estado = patch.estado;
      if (patch.monto !== undefined) row.monto = Number(patch.monto) || 0;
      // Al sacar un contacto de cerrado la venta deja de contar.
      if (patch.estado !== undefined && patch.estado !== "cerrado") row.monto = 0;

      const { error } = await supabase.from("leads").update(row).eq("id", id);
      if (error) return { ok: false, error: error.message };
      setDb((prev) => ({
        ...prev,
        leads: prev.leads.map((item) => (item.id === id ? { ...item, ...patch, ...row } : item)),
      }));
      return { ok: true };
    };

    const bumpVisits = async (campaignId) => {
      const { error } = await supabase.rpc("sumar_visita", { p_id: campaignId });
      if (error) return { ok: false };
      setDb((prev) => ({
        ...prev,
        campaigns: prev.campaigns.map((item) =>
          item.id === campaignId ? { ...item, visitas: item.visitas + 1 } : item
        ),
      }));
      return { ok: true };
    };

    const refreshPlanes = async () => {
      if (!supabaseReady) return null;
      const { data } = await supabase.from("ajustes").select("valor").eq("clave", "planes_config").maybeSingle();
      const next = aplicarPlanesConfig(data?.valor);
      setPlanes(next);
      return next;
    };

    const savePlanes = async (lista) => {
      const normalizados = aplicarPlanesConfig(lista);
      const { error } = await supabase
        .from("ajustes")
        .upsert({ clave: "planes_config", valor: JSON.stringify(normalizados.filter((item) => !item.soloAdmin)) });
      if (error) return { ok: false, error: error.message };
      setPlanes(normalizados);
      return { ok: true, planes: normalizados };
    };

    return {
      ready,
      configured: supabaseReady,
      db,
      user,
      planes,
      login,
      logout,
      campaignsFor,
      leadsFor,
      updateProfile,
      saveCampaign,
      removeCampaign,
      addLead,
      updateLead,
      bumpVisits,
      refreshPlanes,
      savePlanes,
      reload,
    };
  }, [apply, db, planes, ready, reload, user]);

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore debe usarse dentro de StoreProvider");
  return value;
}
