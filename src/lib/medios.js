import { supabase } from "./supabase";

export function nombreSugerido(file) {
  const base = String(file?.name || "Foto").replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
  return base.slice(0, 80) || "Foto";
}

export function revisarImagen(file) {
  if (!file) return "Elige una imagen.";
  if (!file.type.startsWith("image/")) return "Sube una imagen.";
  if (file.size > 5 * 1024 * 1024) return "La imagen pasa de 5 MB.";
  return "";
}

export async function subirVideo(userId, file) {
  if (!file) return { ok: false, error: "Elige un video." };
  if (!/^video\//.test(file.type)) return { ok: false, error: "Sube un video." };
  if (file.size > 40 * 1024 * 1024) return { ok: false, error: "El video pasa de 40 MB." };
  const limpio = file.name.replace(/[^\w.\-]+/g, "-").slice(-80) || "video.mp4";
  const ruta = `${userId}/clases/${Date.now()}-${limpio}`;
  const { error } = await supabase.storage.from("medios").upload(ruta, file, {
    contentType: file.type || "video/mp4",
    upsert: false,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, url: supabase.storage.from("medios").getPublicUrl(ruta).data.publicUrl };
}

export async function subirMedio(userId, file, nombre, campaignId) {
  const visible = String(nombre || nombreSugerido(file)).trim().slice(0, 80) || "Foto";
  const limpio = file.name.replace(/[^\w.\-]+/g, "-").slice(-80) || "archivo";
  const ruta = `${userId}/${Date.now()}-${limpio}`;
  const { error } = await supabase.storage.from("medios").upload(ruta, file, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (error) return { ok: false, error: error.message };
  const { data } = supabase.storage.from("medios").getPublicUrl(ruta);
  const row = { user_id: userId, nombre: visible, ruta };
  if (campaignId) row.campaign_id = campaignId;
  const { data: inserted, error: rowError } = await supabase.from("archivos").insert(row).select("id").single();
  if (rowError) return { ok: false, error: rowError.message };
  return { ok: true, ruta, url: data.publicUrl, nombre: visible, id: inserted.id };
}

export async function renombrarMedio(id, nombre) {
  const visible = String(nombre || "").trim().slice(0, 80);
  if (!visible) return { ok: false };
  const { error } = await supabase.from("archivos").update({ nombre: visible }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true, nombre: visible };
}

export function urlMedio(ruta) {
  return supabase.storage.from("medios").getPublicUrl(ruta).data.publicUrl;
}
