import type { FilItem } from "@/lib/solo/types";

/**
 * V4-158 — la lecture du fil de la session pour l'onglet « Journal » de
 * l'écran de bataille : la route qui existe déjà (`GET .../fil`). Avec `apres`,
 * seulement la fin du fil (V3.2-244) ; le serveur rend aussi `depuis`, le
 * début du dernier tour connu. Jamais en boucle (docs/QUOTAS.md) : l'écran
 * relit quand le combat change, et seulement si l'onglet est ouvert. V4-374 :
 * `debut`, l'heure où commence le combat : la première lecture part de là.
 */
export async function lireFilDuCombat(campaignId: string, apres: number | null, debut: string | null, parDefaut: string): Promise<{ items: FilItem[]; depuis: number }> {
  const res = await fetch(`/api/campaigns/${encodeURIComponent(campaignId)}/fil?deplie=1${apres !== null ? `&apres=${apres}` : debut !== null ? `&debut=${encodeURIComponent(debut)}` : ""}`);
  const corps: unknown = await res.json().catch(() => null);
  if (!res.ok || !corps || typeof corps !== "object") {
    const message = corps && typeof corps === "object" && typeof (corps as { error?: unknown }).error === "string" ? (corps as { error: string }).error : parDefaut;
    throw new Error(message);
  }
  const { items, depuis } = corps as { items?: unknown; depuis?: unknown };
  return { items: Array.isArray(items) ? (items as FilItem[]) : [], depuis: typeof depuis === "number" ? depuis : 0 };
}
