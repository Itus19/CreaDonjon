/**
 * V4-127 (esquisse A) — le MJ fait lancer à un monstre un sort ou une action à sauvegarde :
 * `POST …/combats/[combatId]/monster-cast`. Part d'un geste, jamais d'un chargement. Un refus lève une
 * erreur dont le message est celui de la route.
 */
export async function lancerPourMonstre(
  campaignId: string,
  combatId: string,
  corps: {
    acteurId: string;
    quoi: { kind: "sort"; cle: string } | { kind: "sauvegarde"; nom: string };
    cibleIds: string[];
    /** V4-115 : le nom de l'action légendaire qui porte ce lancer. */
    legendaire?: string;
  },
  parDefaut: string,
): Promise<string[]> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/monster-cast`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corps),
  });
  const lu: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(lu && typeof lu === "object" && typeof (lu as { error?: unknown }).error === "string" ? (lu as { error: string }).error : parDefaut);
  }
  const faits = lu && typeof lu === "object" ? (lu as { faits?: unknown }).faits : null;
  return Array.isArray(faits) ? faits.filter((f): f is string => typeof f === "string") : [];
}
