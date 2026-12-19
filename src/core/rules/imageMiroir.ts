import type { Rng } from "../dice/rng";
import type { ActiveDurableEffect } from "./durableEffects";
import type { Perceiver } from "./perception";

/**
 * V4-195 — Image miroir (SRD 5.2.1) : trois répliques illusoires (les « doubles ») entourent le porteur. Chaque fois qu'une
 * créature le touche par un jet d'attaque, un d6 par double restant ; un 3 ou plus, et c'est un double qui est
 * touché à sa place, et détruit. Le sort finit quand les trois sont détruits. Une créature Aveuglée, ou dotée
 * de vision aveugle ou de vision véritable, n'est pas trompée.
 *
 * Le noyau tranche (les dés viennent du `Rng` du serveur, règle 8) ; le service écrit le compte qui reste.
 */

/** L'effet à doubles que porte `bearer`, s'il en reste. */
export function effetADoubles(effets: readonly ActiveDurableEffect[], bearer: string): ActiveDurableEffect | undefined {
  return effets.find((e) => e.bearer === bearer && (e.doubles ?? 0) > 0);
}

/** L'assaillant n'est pas trompé : Aveuglé, ou doté de vision aveugle ou de vision véritable. */
export function voitAuTraversDesDoubles(assaillant: { conditions: readonly string[]; senses: Perceiver["senses"] }): boolean {
  return assaillant.conditions.includes("blinded") || (assaillant.senses.blindsight ?? 0) > 0 || (assaillant.senses.truesight ?? 0) > 0;
}

export interface CoupSurLesDoubles {
  /** Un double prend le coup à la place du porteur. */
  detourne: boolean;
  /** Les d6 lancés, un par double restant. */
  des: number[];
  /** Les doubles qui restent après ce coup. */
  restants: number;
}

/** Une touche contre le porteur de `doubles` doubles : un d6 chacun, un 3 ou plus détourne le coup. */
export function coupSurLesDoubles(doubles: number, rng: Rng): CoupSurLesDoubles {
  const des = Array.from({ length: Math.max(0, doubles) }, () => rng.nextInt(6) + 1);
  const detourne = des.some((d) => d >= 3);
  return { detourne, des, restants: detourne ? doubles - 1 : doubles };
}

/** La phrase du journal : les dés, puis ce qui est touché. */
export function phraseDesDoubles(coup: CoupSurLesDoubles, porteur: string): string {
  const des = coup.des.join(", ");
  if (!coup.detourne) return `Image miroir : ${des} — aucune réplique ne trompe l'assaillant, ${porteur} est touché·e.`;
  return coup.restants > 0
    ? `Image miroir : ${des} — une réplique de ${porteur} prend le coup et se dissipe (${coup.restants} restante${coup.restants > 1 ? "s" : ""}).`
    : `Image miroir : ${des} — la dernière réplique de ${porteur} prend le coup et se dissipe ; le sort prend fin.`;
}
