import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { sortByInitiative, type CombatParticipantOrder } from "@/src/core/rules/combat";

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
