import { distance } from "./geometry";

/**
 * V4-197 (Pirouettes coordonnées, `initiative_bonus`) — qui reçoit le bonus d'Initiative : le porteur, et chaque
 * allié dont le jet d'Initiative est déjà fait, à `rayonM` mètres au plus. Sans position sur le plan (le solo sans
 * plan, une ligne pas encore posée), l'allié est compté : tous commencent le combat ensemble. Fonction PURE.
 */
export interface LigneDInitiative {
  id: string;
  /** Le porteur ou un allié (un PJ, un allié du MJ) ; les adversaires n'en reçoivent jamais. */
  allie: boolean;
  porteur: boolean;
  initiative: number | null;
  pos: { x: number; y: number } | null;
}

export function lignesDuBonusDInitiative(lignes: readonly LigneDInitiative[], rayonM: number): string[] {
  const porteur = lignes.find((l) => l.porteur);
  if (!porteur) return [];
  return lignes
    .filter((l) => l.porteur || (l.allie && l.initiative !== null && (l.pos === null || porteur.pos === null || distance(l.pos, porteur.pos) <= rayonM + 1e-9)))
    .filter((l) => l.initiative !== null)
    .map((l) => l.id);
}

/** L'Initiative après le bonus, dans les bornes que la base accepte (−10 à 40). */
export function initiativeAvecBonus(initiative: number, bonus: number): number {
  return Math.max(-10, Math.min(40, initiative + bonus));
}
