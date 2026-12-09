/**
 * V4-65 (esquisse A) — répondre à une attaque d'opportunité offerte à la
 * table : `POST …/combats/[combatId]/opportunite`. Part d'un geste, jamais
 * d'un chargement ; l'écran se relit ensuite par son canal habituel. Un refus
 * lève une erreur dont le message est celui de la route.
 */
export async function repondreOpportuniteTable(
  campaignId: string,
  combatId: string,
  corps: { reactorId: string; moverId: string; frapper: boolean },
  parDefaut: string
): Promise<string[]> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/opportunite`, {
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
