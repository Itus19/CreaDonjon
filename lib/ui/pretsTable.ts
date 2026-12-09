import { pretOuvert, type ActionPrepareeKind, type Declencheur } from "@/src/core/rules/actionPreparee";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { zTurnUsage } from "@/src/core/rules/rollWindow";
import { ownTurnStamp } from "@/src/core/rules/turnBudget";

export interface PretDuCombat {
  holderId: string;
  holder: string;
  declencheur: Declencheur;
  action: ActionPrepareeKind;
}

/**
 * V4-67 (esquisse A) — les actions préparées que le suivi du MJ rappelle sous
 * la ligne de qui les tient : seulement pendant le tour d'un ennemi (celui
 * qui peut les déclencher), tant qu'elles valent (datées du dernier tour de
 * qui les tient) et que sa réaction est libre ce round. `lignes` : dans
 * l'ordre du tour, comme le suivi les montre (`turn_index` y pointe).
 */
export function pretsARappeler(
  lignes: readonly { id: string; label: string; is_ally: boolean; hp_current: number | null; turn_usage: unknown }[],
  combat: { round: number; turn_index: number; status: string }
): PretDuCombat[] {
  if (combat.status !== "running") return [];
  const actif = lignes[combat.turn_index];
  if (!actif) return [];
  return lignes.flatMap((l, rang) => {
    if (l.id === actif.id || l.is_ally === actif.is_ally || (l.hp_current ?? 1) <= 0) return [];
    const lu = zTurnUsage.safeParse(l.turn_usage);
    if (!lu.success || !reactionLibreCeRound(lu.data, combat.round)) return [];
    const pret = pretOuvert(lu.data.once, ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, rang));
    return pret ? [{ holderId: l.id, holder: l.label, ...pret }] : [];
  });
}

/** Les deux listes fermées du bouton « Se tenir prêt… », dans l'ordre où elles s'affichent. */
export const ACTIONS_PRETES: readonly ActionPrepareeKind[] = ["attaque", "recul", "sort"];
export const DECLENCHEURS_PRETS: readonly Declencheur[] = ["approche", "attaque", "sort", "sortie"];
