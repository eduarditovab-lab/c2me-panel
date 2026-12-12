const CLAVE = "c2m-wa-flotante";

export function botonWhatsappActivo() {
  try {
    return localStorage.getItem(CLAVE) === "1";
  } catch {
    return false;
  }
}

export function guardarBotonWhatsapp(encendido) {
  try {
    localStorage.setItem(CLAVE, encendido ? "1" : "0");
  } catch {
    /* el navegador puede bloquear el almacenamiento */
  }
}

export function soloDigitos(valor) {
  return String(valor || "").replace(/\D/g, "").slice(0, 20);
}

export async function guardarNumeroWhatsapp({ anterior, nuevo, campaigns, userId, saveCampaign, updateProfile, flotante }) {
  const limpio = soloDigitos(nuevo);
  const viejo = soloDigitos(anterior);
  if (limpio === viejo) return { ok: true };
  const result = await updateProfile({ whatsapp: limpio });
  if (!result?.ok || !flotante) return result;
  for (const campaign of campaigns) {
    if (campaign.userId !== userId || !campaign.landing?.titulo) continue;
    const actual = soloDigitos(campaign.whatsapp);
    if (actual && actual !== viejo) continue;
    await saveCampaign({ ...campaign, whatsapp: limpio });
  }
  return result;
}

export function conBotonWhatsapp(landing) {
  if (!landing || !botonWhatsappActivo()) return landing;
  return {
    ...landing,
    extras: { ...(landing.extras || {}), whatsappFlotante: true },
  };
}
