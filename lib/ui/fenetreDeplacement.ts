import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import type { Point } from "@/lib/ui/planCombat";

/**
 * V4-147 (esquisse A) — la logique pure de la fenêtre qui annonce un
 * déplacement à la table, et ses deux appels (partent d'un bouton, jamais d'un
 * chargement : docs/CABLAGE.md C1). Rien ne bouge d'office.
 */

/** Les causes distinctes, dans l'ordre d'arrivée (le titre de la fenêtre). */
export function causesDistinctes(annonces: readonly AnnonceDeDeplacement[]): string[] {
  return [...new Set(annonces.map((a) => a.cause))];
}

/** Les places calculées, signées par le serveur, à écrire avec « Placer les jetons ». */
export function placementsAPoser(annonces: readonly AnnonceDeDeplacement[]): string[] {
  return annonces.flatMap((a) => (a.placement ? [a.placement] : []));
}

/** La première téléportation à choisir sur le plan, s'il y en a une. */
export function poseDeTeleportation(annonces: readonly AnnonceDeDeplacement[]): NonNullable<AnnonceDeDeplacement["pose"]> | null {
  return annonces.find((a) => a.pose)?.pose ?? null;
}

async function poster(url: string, corps: object, parDefaut: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  } catch (e) {
    console.error("Déplacement non envoyé", e);
    throw new Error(parDefaut);
  }
  if (res.ok) return;
  const reponse: unknown = await res.json().catch(() => null);
  const message = reponse && typeof reponse === "object" && typeof (reponse as { error?: unknown }).error === "string" ? (reponse as { error: string }).error : parDefaut;
  throw new Error(message);
}

/** « Placer les jetons » : écrit une place calculée (un jeton signé par le serveur). */
export function placerLesJetons(campaignId: string, combatId: string, placement: string, parDefaut: string): Promise<void> {
  return poster(`/api/campaigns/${campaignId}/combats/${combatId}/placer`, { jeton: placement }, parDefaut);
}

/** « Choisir sur le plan » : téléporte l'entité au point choisi. */
export function teleporter(entityId: string, campaignId: string, jeton: string, destination: Point, parDefaut: string): Promise<void> {
  return poster(`/api/entities/${entityId}/actions/teleport`, { campaignId, jeton, destination }, parDefaut);
}
