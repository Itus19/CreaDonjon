import { z } from "zod";

/**
 * V4-359 (`specs/histoire-du-monde.md` §32.11, « La main du MJ ») — le bloc
 * « Donjon » d'un lieu d'aventure : ce que le MJ fixe à la place de l'histoire.
 * Un champ vide laisse le moteur décider ; un lieu sans ce bloc n'a rien de
 * changé. Toujours réservé au MJ (`GM_ONLY_BLOCK_TYPES`) : il porte la réponse
 * d'une énigme. Les salles, elles, s'écrivent dans le bloc « Pièces ».
 */
export const PROFONDEUR_DU_MJ_MAX = 30;

/** Ce que garde le dernier niveau d'un lieu (§32.4). */
export const AU_FOND = ["buried_ruler", "flooded_vein", "unearthed_thing", "plague_pit", "garrison_pay", "sealed_shrine", "town_cistern", "power_lair"] as const;
export type AuFond = (typeof AU_FOND)[number];

export const zDungeonBlockData = z.object({
  __v: z.literal(1),
  /** Combien de niveaux ; `null` : ce que veulent l'histoire et les réglages du monde. */
  depth: z.number().int().min(1).max(PROFONDEUR_DU_MJ_MAX).nullable(),
  bottom: z.enum(AU_FOND).nullable(),
  /** La porte fermée d'un niveau : ce qu'on y a gravé, et tout ce qui se répond. La première réponse est celle que dit la page une fois la porte ouverte. */
  doors: z
    .array(z.object({ level: z.number().int().min(1).max(PROFONDEUR_DU_MJ_MAX), question: z.string().trim().min(1).max(300), answers: z.array(z.string().trim().min(1).max(80)).min(1).max(6) }))
    .max(PROFONDEUR_DU_MJ_MAX)
    .refine((d) => new Set(d.map((x) => x.level)).size === d.length, { message: "Deux énigmes pour le même niveau." }),
});
export type DungeonBlockData = z.infer<typeof zDungeonBlockData>;
/** Ce que le reste du moteur en lit. */
export type MainDuMj = Omit<DungeonBlockData, "__v">;

export const DEFAULT_DUNGEON_BLOCK_DATA: DungeonBlockData = { __v: 1, depth: null, bottom: null, doors: [] };
