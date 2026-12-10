import { z } from "zod";
import { zEffect } from "../../rules/triggers";
import { zEffectTargets } from "./effectVocabulary";

/**
 * V4-60 (ADR 0160) — ce qu'une action de créature fait en jeu, avec les
 * briques communes (`specs/editeur-de-fiche.md` §2.2, ligne « Monstre ») :
 *
 * - le coût : action, action bonus, réaction, action légendaire (et combien
 *   d'utilisations légendaires elle coûte) ;
 * - l'usage borné : recharge 5-6 (brique A6) ou « x par jour » ;
 * - l'allonge et la portée d'une attaque, comme celles d'une arme ;
 * - qui est visé (`zEffectTargets`, la zone d'un souffle) et la liste
 *   d'effets (`zEffect` : l'attaque C2 et ses dégâts, la sauvegarde et ses
 *   deux branches, l'état imposé) ;
 * - la multiattaque (brique F2), qui cite les actions par leur `id` ;
 * - l'incantation (brique F4, V4-135), ses sorts par leur clé.
 *
 * Tout est facultatif : une action que l'import ne sait pas lire garde son
 * texte et son coût, et `coverage` le dit. Le texte reste la règle qu'on lit ;
 * ces champs sont ce que le moteur joue.
 */

/** V4-104 (brique F2) — la multiattaque : des pas d'attaques nommées, ses variantes, un remplacement, des usages. Lue par `rules/multiattaque.ts`. */
const zNomsDAttaque = z.array(z.string().min(1)).min(1).max(6);

/** Un pas : `count` attaques, chacune prise parmi `attacks` (« using A or B in any combination »). */
export const zMultiattackStep = z.object({ attacks: zNomsDAttaque, count: z.number().int().min(1).max(12) });
export const zMultiattack = z.object({
  /** Les variantes entières (« …, or it makes two Hurl Flame attacks ») ; la créature en joue une. */
  options: z.array(z.object({ steps: z.array(zMultiattackStep).min(1).max(6) })).min(1).max(4),
  /** « It can replace one attack with a Talons attack » : `count` attaques au plus (`null` : n'importe laquelle). */
  replace: z.object({ count: z.number().int().min(1).max(12).nullable(), with: zNomsDAttaque }).optional(),
  /** Les capacités qui ne sont pas des attaques (« and uses Constrict ») : nommées, jouées par leur propre brique. */
  uses: z.array(z.string().min(1)).max(6).optional(),
});
export type Multiattack = z.infer<typeof zMultiattack>;

export const CREATURE_ACTION_COSTS = ["action", "bonus", "reaction", "legendary"] as const;
export type CreatureActionCost = (typeof CREATURE_ACTION_COSTS)[number];

const zMetres = z.object({ value: z.number().positive().max(1500), unit: z.literal("m") }).strict();

/** « (Recharge 5–6) » : un d6 au début du tour de la créature la rend prête ; « (3/Day, or 4/Day in Lair) » : des utilisations rendues au repos long. */
export const zCreatureUsage = z.discriminatedUnion("kind", [
  z
    .object({ kind: z.literal("recharge"), min: z.number().int().min(1).max(6), max: z.number().int().min(1).max(6) })
    .strict()
    .refine((u) => u.min <= u.max, { message: "La plage de recharge est à l'envers." }),
  z.object({ kind: z.literal("per_day"), times: z.number().int().min(1).max(20), lair_times: z.number().int().min(1).max(20).optional() }).strict(),
]);
export type CreatureUsage = z.infer<typeof zCreatureUsage>;

/**
 * V4-135 (brique F4) — l'incantation d'une créature : la caractéristique, le
 * DD et le bonus d'attaque de ses sorts, et chaque sort par sa clé de fiche,
 * à volonté (`uses: null`) ou x par jour, au niveau dit (« level 2 version »).
 * Lue une fois dans le texte anglais à l'import : une fiche affichée en
 * français garde ainsi ses sorts.
 */
export const zCreatureSpellcasting = z
  .object({
    ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
    dc: z.number().int().min(1).max(40).optional(),
    attack_bonus: z.number().int().min(-5).max(30).optional(),
    no_material: z.literal(true).optional(),
    spells: z
      .array(
        z
          .object({
            key: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
            uses: z.number().int().min(1).max(20).nullable(),
            level: z.number().int().min(1).max(9).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(30),
  })
  .strict();
export type CreatureSpellcasting = z.infer<typeof zCreatureSpellcasting>;

export const zCreatureActionPlay = z
  .object({
    cost: z.enum(CREATURE_ACTION_COSTS),
    /** « Wing Attack (Costs 2 Actions) » : le nombre d'utilisations légendaires dépensées (1 si absent). */
    legendary_cost: z.number().int().min(2).max(3).optional(),
    usage: zCreatureUsage.optional(),
    /** L'allonge d'une attaque au corps à corps (« reach 10 ft. » → 3 m). */
    reach: zMetres.optional(),
    /** La portée d'une attaque à distance (« range 80/320 ft. »). Avec `reach` : au corps à corps ou à distance. */
    range: z.object({ normal: zMetres, long: zMetres.optional() }).strict().optional(),
    targets: zEffectTargets.optional(),
    effects: z.array(zEffect).min(1).max(8).optional(),
    multiattack: zMultiattack.optional(),
    spellcasting: zCreatureSpellcasting.optional(),
  })
  .strict();
export type CreatureActionPlay = z.infer<typeof zCreatureActionPlay>;

/** L'identifiant stable d'une action ou d'un trait : la clé du nom anglais du SRD, sans mention d'usage. Une traduction le garde. */
export const zCreatureEntryId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
