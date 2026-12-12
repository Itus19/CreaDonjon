/**
 * V4-115 (F3, esquisse A) — le budget légendaire et les Résistances de chaque ligne du combat
 * (`GET …/combats/[combatId]/legendaires`, MJ seulement). Lu au choix du combat et quand ses lignes changent.
 */
export type ProfilsLegendairesLus = Record<string, { budget: number; resistance: number | null }>;

export async function lireProfilsLegendaires(campaignId: string, combatId: string): Promise<ProfilsLegendairesLus> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/legendaires`);
  if (!res.ok) throw new Error(`Profils légendaires illisibles (${res.status}).`);
  const lu: unknown = await res.json();
  const profils = lu && typeof lu === "object" ? (lu as { profils?: unknown }).profils : null;
  if (!profils || typeof profils !== "object") return {};
  const out: ProfilsLegendairesLus = {};
  for (const [id, v] of Object.entries(profils)) {
    if (!v || typeof v !== "object") continue;
    const { budget, resistance } = v as { budget?: unknown; resistance?: unknown };
    if (typeof budget === "number" && (resistance === null || typeof resistance === "number")) out[id] = { budget, resistance };
  }
  return out;
}
