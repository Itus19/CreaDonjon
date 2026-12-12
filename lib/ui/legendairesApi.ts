import type { ProfilLegendaire } from "@/src/core/rules/legendaires";

/**
 * V4-115 (F3, esquisse A) — le budget légendaire et les Résistances de chaque ligne du combat
 * (`GET …/combats/[combatId]/legendaires`, MJ seulement). Lu au choix du combat et quand ses lignes changent.
 */
export type ProfilsLegendairesLus = Record<string, ProfilLegendaire>;

function valeurs(v: unknown): { budget: number; resistance: number | null } | null {
  if (!v || typeof v !== "object") return null;
  const { budget, resistance } = v as { budget?: unknown; resistance?: unknown };
  return typeof budget === "number" && (resistance === null || typeof resistance === "number") ? { budget, resistance } : null;
}

export async function lireProfilsLegendaires(campaignId: string, combatId: string): Promise<ProfilsLegendairesLus> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/legendaires`);
  if (!res.ok) throw new Error(`Profils légendaires illisibles (${res.status}).`);
  const lu: unknown = await res.json();
  const profils = lu && typeof lu === "object" ? (lu as { profils?: unknown }).profils : null;
  if (!profils || typeof profils !== "object") return {};
  const out: ProfilsLegendairesLus = {};
  for (const [id, v] of Object.entries(profils)) {
    const base = valeurs(v);
    if (!base) continue;
    const antre = valeurs((v as { antre?: unknown }).antre);
    out[id] = antre ? { ...base, antre } : base;
  }
  return out;
}
