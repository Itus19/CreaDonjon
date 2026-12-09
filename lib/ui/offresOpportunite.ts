import { offresOuvertes } from "@/src/core/rules/opportunite";
import { turnStamp, zTurnUsage } from "@/src/core/rules/rollWindow";

export interface OffreDuCombat {
  reactorId: string;
  moverId: string;
  attaquant: string;
  partant: string;
}

/**
 * V4-65 (esquisse A) — les attaques d'opportunité ouvertes ce tour, lues sur
 * les lignes du combat telles que le MJ les reçoit (`turn_usage.once`). Une
 * offre dont le partant a quitté le combat ne s'affiche pas.
 */
export function offresDuCombat(
  lignes: readonly { id: string; label: string; turn_usage: unknown }[],
  combat: { round: number; turn_index: number; status: string }
): OffreDuCombat[] {
  if (combat.status !== "running") return [];
  const stamp = turnStamp(combat.round, combat.turn_index);
  const noms = new Map(lignes.map((l) => [l.id, l.label]));
  return lignes.flatMap((l) => {
    const lu = zTurnUsage.safeParse(l.turn_usage);
    if (!lu.success) return [];
    return offresOuvertes(lu.data.once, stamp).flatMap((moverId) => {
      const partant = noms.get(moverId);
      return partant === undefined ? [] : [{ reactorId: l.id, moverId, attaquant: l.label, partant }];
    });
  });
}
