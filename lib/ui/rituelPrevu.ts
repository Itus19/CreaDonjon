import { effortDuSort } from "@/src/core/rules/composer";
import { partagerLesPoints, renfortDuRituel } from "@/src/core/rules/lieuxDeMagie";
import type { SortEnPoints } from "./grimoireAuJeu";

/** Le plafond ne monte qu'à chaque doublement des heures : les autres durées coûteraient du temps pour rien. */
export const HEURES_PROPOSEES = [1, 2, 4, 8, 16] as const;

/** V5-42 — ce que ce rituel permettrait, avant de le lancer ; `reserves` : qui le mène d'abord. Le serveur recompte. */
export function rituelPrevu(p: { prix: Pick<SortEnPoints, "cout" | "points" | "depasse">; heures: number; reserves: readonly number[] }): { renfort: number; force?: number; bloque?: "sansPoints" | "tropHaut" } {
  const renfort = renfortDuRituel(p.reserves.length, p.heures);
  const effort = effortDuSort(p.prix.cout, p.prix.cout - p.prix.depasse + renfort);
  return {
    renfort,
    ...(effort.geste === "refus" ? { bloque: "tropHaut" as const } : partagerLesPoints(p.prix.points, p.reserves) === null ? { bloque: "sansPoints" as const } : effort.geste === "forcer" ? { force: effort.dd } : {}),
  };
}
