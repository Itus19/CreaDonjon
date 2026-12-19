import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { sortByInitiative, type CombatParticipantOrder } from "@/src/core/rules/combat";
import { pasEncoreJoue } from "@/src/core/rules/sousClassesRoublard";

/**
 * Ordonne des participants par initiative (noyau pur `sortByInitiative`) sans perdre la ligne complete — adapte snake_case (base) vers camelCase (coeur) a la frontiere, jamais l'inverse.
 * V4-134 : sorti de `combats.ts` pour que `turnBudgetWrite` ne l'importe plus (cycle characterActions → turnBudgetWrite → combats → … → characterActions).
 */
export function orderParticipants(rows: readonly CombatParticipantRow[]): CombatParticipantRow[] {
  const orderable = rows.map((row): CombatParticipantOrder & { row: CombatParticipantRow } => ({
    id: row.id,
    initiative: row.initiative,
    displayOrder: row.display_order,
    row,
  }));
  return sortByInitiative(orderable).map((o) => o.row);
}

/**
 * V4-197 (Assassinat) — au premier round, la cible n'a pas encore joué : son tour vient après celui de
 * l'assaillant dans l'ordre d'initiative (`pasEncoreJoue`). Une ligne absente de l'ordre : on ne sait pas, non.
 */
export function cibleNAPasJoue(combat: { round: number }, lignes: readonly CombatParticipantRow[], attaquant: CombatParticipantRow | undefined, cible: CombatParticipantRow): boolean {
  const ordre = orderParticipants(lignes);
  const rang = (l: CombatParticipantRow | undefined) => {
    const i = l ? ordre.findIndex((o) => o.id === l.id) : -1;
    return i < 0 ? null : i;
  };
  return pasEncoreJoue({ round: combat.round, rangAttaquant: rang(attaquant), rangCible: rang(cible) });
}
