/**
 * V4-170 (ADR 0177) — « Finir mon tour » d'une joueuse, à la table : dépose la
 * demande (la route appelle `public.end_own_turn`). L'écran du MJ fait passer
 * le tour ; la vue du combat, relue sur le signal temps réel, dit « Fin demandée… ».
 */
export async function demanderFinDeTour(
  campaignId: string,
  combatId: string,
  demande: { participantId: string; round: number; turnIndex: number },
  parDefaut: string
): Promise<void> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/finir-mon-tour`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(demande),
  });
  if (res.ok) return;
  const corps: unknown = await res.json().catch(() => null);
  const message = corps && typeof corps === "object" && typeof (corps as { error?: unknown }).error === "string" ? (corps as { error: string }).error : parDefaut;
  throw new Error(message);
}
