import { z } from "zod";
import { zObjetDuMonde } from "../../rules/objetDuMonde";
import { zIllusion } from "../../rules/illusion";

/**
 * V4-196 — le bloc « Magie du lieu » (esquisse 1 A, choisie par l'auteur le
 * 18 décembre 2026) : à la table, ce que les sorts ont fait au monde dans ce
 * lieu — les objets (porte déverrouillée, Verrou magique, bris) et les
 * illusions (qui les a percées). Réservé au MJ (`GM_ONLY_BLOCK_TYPES`) : une
 * illusion se dit à la table par ce qu'elle montre, jamais par ce bloc
 * (règle 5). En solo, la même chose vit dans la scène (`objetsDuMonde`,
 * `illusions`).
 *
 * Les objets et illusions gardent la forme du noyau (`objetDuMonde.ts`,
 * `illusion.ts`). La table n'a pas d'horloge à la minute : le bloc garde son
 * propre temps écoulé (`minutes`, avancé par le geste « Le temps passe » du
 * MJ), contre lequel finissent les illusions et le Verrou magique réprimé
 * (V4-196, compléments). Absent : 0. Les rounds d'un combat le font passer
 * aussi, dix rounds par minute (`combat`, `lesRoundsDuCombat`).
 */
export const MAX_OBJETS_DU_LIEU = 40;
export const MAX_ILLUSIONS_DU_LIEU = 24;

export const zWorldMagicBlockData = z
  .object({
    __v: z.literal(1),
    objets: z.array(zObjetDuMonde).max(MAX_OBJETS_DU_LIEU),
    illusions: z.array(zIllusion).max(MAX_ILLUSIONS_DU_LIEU),
    minutes: z.number().int().nonnegative().max(10_000_000).optional(),
    /** V4-196 (compléments) : le combat de la campagne et le round jusqu'où ses rounds (6 s chacun) ont fait passer `minutes`. */
    combat: z.object({ id: z.string().min(1).max(64), round: z.number().int().nonnegative() }).strict().optional(),
  })
  .strict();
export type WorldMagicBlockData = z.infer<typeof zWorldMagicBlockData>;

export const DEFAULT_WORLD_MAGIC_BLOCK_DATA: WorldMagicBlockData = { __v: 1, objets: [], illusions: [] };
