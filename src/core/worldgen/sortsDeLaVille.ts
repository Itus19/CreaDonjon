import { z } from "zod";
import type { SettlementBlockData } from "../schemas/blocks/settlement";

/**
 * V5-38 (`specs/regles-sans-classes.md` §8.1) — les sorts qu'une ville tient de
 * l'histoire, lus sur sa page : ce qu'on y sait, et ce qu'on y enseigne.
 * Module PUR.
 */

/** Un sort du jeu de règles : sa clé, son nom, son coût en points. */
export const zSortDuMonde = z.tuple([z.string().min(1).max(120), z.string().min(1).max(200), z.number().int().min(0).max(60)]);
export type SortDuMonde = z.infer<typeof zSortDuMonde>;
/** Une ville en retient au plus soixante (`sim/recettes.ts`) ; la page garde de la marge. */
export const SORTS_PAR_VILLE = 120;
/** Les trouvailles que la page raconte : les plus récentes. */
export const TROUVAILLES_PAR_VILLE = 6;
export const zSortsDeVille = z.object({
  /** Du plus simple au plus coûteux. */
  known: z.array(zSortDuMonde).max(SORTS_PAR_VILLE),
  /** Ce qu'on a trouvé ici : `[nom du sort, année, qui l'a trouvé]`. */
  found: z.array(z.tuple([z.string().min(1).max(200), z.number().int(), z.string().min(1).max(200)])).max(TROUVAILLES_PAR_VILLE).optional(),
});
export type SortsDeVille = z.infer<typeof zSortsDeVille>;

/** Ce qu'un maître d'ici enseigne ; `banni` : la ville sait encore, mais nul n'ose l'enseigner. */
export function sortsEnseignes(s: Pick<SettlementBlockData, "history_present"> | null | undefined): { sorts: readonly SortDuMonde[]; banni: boolean } {
  const h = s?.history_present;
  return { sorts: h?.spells?.known ?? [], banni: (h?.traces ?? []).some((t) => t.key === "magic_ban") };
}
