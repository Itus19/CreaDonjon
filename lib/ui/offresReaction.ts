import { offresDeReaction } from "@/src/core/rules/reactionsAuxEvenements";
import { turnStamp, zTurnUsage } from "@/src/core/rules/rollWindow";

export interface ReactionDuCombat {
  reactorId: string;
  sourceId: string;
  regle: string;
  reacteur: string;
  source: string;
}

/**
 * V4-109 (esquisse A) — les réactions offertes ce tour (Représailles), lues sur
 * les lignes du combat telles que le MJ les reçoit (`turn_usage.once`). Une
 * offre dont la source a quitté le combat ne s'affiche pas.
 */
export function reactionsDuCombat(
  lignes: readonly { id: string; label: string; turn_usage: unknown }[],
  combat: { round: number; turn_index: number; status: string }
): ReactionDuCombat[] {
  if (combat.status !== "running") return [];
  const stamp = turnStamp(combat.round, combat.turn_index);
  const noms = new Map(lignes.map((l) => [l.id, l.label]));
  return lignes.flatMap((l) => {
    const lu = zTurnUsage.safeParse(l.turn_usage);
    if (!lu.success) return [];
    return offresDeReaction(lu.data.once, stamp).flatMap((o) => {
      const source = noms.get(o.sourceId);
      return source === undefined ? [] : [{ reactorId: l.id, sourceId: o.sourceId, regle: o.regle, reacteur: l.label, source }];
    });
  });
}
