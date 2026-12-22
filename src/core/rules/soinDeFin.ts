import { distance, type Point } from "./geometry";

/**
 * V4-197 (Réplique améliorée, Illusion guérisseuse) — un effet qui soigne quand il prend fin : le porteur, ou une
 * créature de son camp à `on_end.heal_radius_m` (1,50 m par défaut) de l'objet de sort que sa règle a posé, récupère
 * `on_end.heal_near_own_object` PV (un nombre figé à la pose, `frozen_modifiers`). Le choix se fait d'office (décision
 * relayée le 22 décembre, révisable) : le plus blessé, le porteur à égalité ; personne de blessé, aucun soin. PUR.
 */
export const CIBLE_SOIN_DE_FIN = "on_end.heal_near_own_object";
export const CIBLE_RAYON_DU_SOIN = "on_end.heal_radius_m";

export interface CandidatAuSoin {
  cle: string;
  pv: number | null;
  pvMax: number | null;
  pos: Point | null;
}

const manque = (c: CandidatAuSoin) => (c.pv !== null && c.pvMax !== null ? Math.max(0, c.pvMax - c.pv) : 0);

export function soigneALaFin(p: { porteur: CandidatAuSoin; allies: readonly CandidatAuSoin[]; objet: Point | null; rayonM: number }): string | null {
  const pres = p.objet === null ? [] : p.allies.filter((a) => a.pos !== null && distance(a.pos, p.objet!) <= p.rayonM + 1e-9);
  const tous = [p.porteur, ...pres].filter((c) => manque(c) > 0);
  if (tous.length === 0) return null;
  return tous.reduce((m, c) => (manque(c) > manque(m) ? c : m)).cle;
}
