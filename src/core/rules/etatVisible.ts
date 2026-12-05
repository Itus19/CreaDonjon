import { CONDITION_LABELS_FR } from "@/src/i18n/fr";
import type { WoundState } from "./combatPlayerView";
import { woundState } from "./playerFacing";

/**
 * V3.2-60 (ADR 0120) — Ce qu'on voit de l'état d'une personne présente :
 * sa blessure en un mot (indemne, blessé, en sang, à terre ; mêmes seuils
 * que la vue du combat) et ses conditions visibles, en français. Jamais
 * les PV (règle 5) : seul le mot quitte le serveur.
 *
 * Invisible ne se voit pas, par définition ; un marqueur interne du moteur
 * (une maîtrise d'arme posée) n'est pas une condition du SRD et ne part pas.
 *
 * Module PUR.
 */

export interface EtatVisible {
  blessure: WoundState;
  /** Libellés français des conditions qu'on voit. */
  conditions: string[];
}

const PAR_CLE = new Map(Object.entries(CONDITION_LABELS_FR).map(([cle, libelle]) => [cle.toLowerCase(), libelle]));
const INVISIBLES = new Set(["invisible"]);

export function etatVisible(p: { hpCurrent: number | null; hpMax: number | null; conditions: readonly string[] }): EtatVisible {
  const blessure: WoundState = p.hpCurrent === null || p.hpMax === null || p.hpMax <= 0 ? "unhurt" : woundState(p.hpCurrent, p.hpMax);
  const conditions = p.conditions
    .map((c) => c.toLowerCase())
    .filter((c) => !INVISIBLES.has(c))
    .map((c) => PAR_CLE.get(c))
    .filter((l): l is string => l !== undefined);
  return { blessure, conditions: [...new Set(conditions)] };
}
