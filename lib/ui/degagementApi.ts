/**
 * V4-156 (esquisse A) — « Se dégager ▸ » d'un monstre empoigné : `…/participants/[id]/escape`.
 * `lireApercuDegagement` part quand la rangée s'affiche (une lecture, aucune écriture) ;
 * `tenterDegagement` part d'un clic. Un refus lève une erreur dont le message est celui de la route.
 */
export interface ApercuDegagementUi {
  competence: "athletics" | "acrobatics";
  bonus: number;
  dd: number;
  agrippeur: string;
}

const adresse = (campaignId: string, combatId: string, participantId: string) => `/api/campaigns/${campaignId}/combats/${combatId}/participants/${participantId}/escape`;

async function lire(res: Response, parDefaut: string): Promise<unknown> {
  const lu: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new Error(lu && typeof lu === "object" && typeof (lu as { error?: unknown }).error === "string" ? (lu as { error: string }).error : parDefaut);
  return lu;
}

export async function lireApercuDegagement(campaignId: string, combatId: string, participantId: string, parDefaut: string): Promise<ApercuDegagementUi> {
  const lu = await lire(await fetch(adresse(campaignId, combatId, participantId)), parDefaut);
  const a = lu as Partial<ApercuDegagementUi> | null;
  if (!a || (a.competence !== "athletics" && a.competence !== "acrobatics") || typeof a.bonus !== "number" || typeof a.dd !== "number" || typeof a.agrippeur !== "string") throw new Error(parDefaut);
  return { competence: a.competence, bonus: a.bonus, dd: a.dd, agrippeur: a.agrippeur };
}

export async function tenterDegagement(campaignId: string, combatId: string, participantId: string, parDefaut: string): Promise<string[]> {
  const lu = await lire(await fetch(adresse(campaignId, combatId, participantId), { method: "POST" }), parDefaut);
  const faits = lu && typeof lu === "object" ? (lu as { faits?: unknown }).faits : null;
  return Array.isArray(faits) ? faits.filter((f): f is string => typeof f === "string") : [];
}
