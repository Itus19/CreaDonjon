import { z } from "zod";
import { zEffect } from "../../rules/triggers";
import { zFormulaNode } from "./primitives";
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
 * - l'incantation (brique F4, V4-135), ses sorts par leur clé ;
 * - les actions communes qu'elle fait prendre et le déplacement qu'elle donne (V4-139).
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

/** V4-139 — les actions communes qu'une action de créature fait prendre (« takes the Dash, Disengage, or Hide action ») : la créature en choisit une. */
export const CREATURE_COMMON_ACTIONS = ["dash", "disengage", "hide", "dodge"] as const;
export type CreatureCommonAction = (typeof CREATURE_COMMON_ACTIONS)[number];

/**
 * V4-139 — un déplacement que l'action donne en plus : un nombre de mètres
 * (bond, téléport) ou une part de sa Vitesse (charge : toute, ou la moitié) ;
 * `teleport` : sans traverser l'espace ; `toward_enemy` : seulement en ligne
 * droite vers un ennemi qu'elle voit ; `underwater`, `swim`, `no_opportunity` :
 * la Ruée de bulles de l'hippocampe (V4-184).
 */
export const zCreatureMove = z
  .object({
    metres: z.number().positive().max(150).optional(),
    speed_fraction: z.union([z.literal(1), z.literal(0.5)]).optional(),
    teleport: z.literal(true).optional(),
    toward_enemy: z.literal(true).optional(),
    /** V4-184 : seulement sous l'eau (« While underwater », Ruée de bulles). */
    underwater: z.literal(true).optional(),
    /** V4-184 : la part de sa Vitesse de nage (« half its Swim Speed »), pas de sa Vitesse au sol. */
    swim: z.literal(true).optional(),
    /** V4-184 : sans provoquer d'attaque d'opportunité (« without provoking Opportunity Attacks ») : il peut s'en servir pour fuir. */
    no_opportunity: z.literal(true).optional(),
  })
  .strict()
  .refine((m) => (m.metres === undefined) !== (m.speed_fraction === undefined), { message: "Un déplacement dit ses mètres ou une part de la Vitesse, pas les deux." });
export type CreatureMove = z.infer<typeof zCreatureMove>;

/**
 * V4-258 — ce que la touche d'une attaque fait en plus de ses dégâts, sans sauvegarde :
 * - `condition` : la cible prend l'état jusqu'à la fin de son prochain tour ; `if_condition` : seulement si elle porte déjà celui-ci ;
 * - `temp_hp` : la créature, ou l'un de ses alliés à `within` mètres ou moins de la cible, reçoit des PV temporaires ;
 * - `teleport` : la créature peut se téléporter jusqu'à `metres`.
 */
export const zCreatureHitRider = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("condition"), condition: z.string().min(1).max(40), if_condition: z.string().min(1).max(40).optional() }).strict(),
  z.object({ kind: z.literal("temp_hp"), amount: zFormulaNode, within: z.number().positive().max(30) }).strict(),
  z.object({ kind: z.literal("teleport"), metres: z.number().positive().max(60) }).strict(),
]);
export type CreatureHitRider = z.infer<typeof zCreatureHitRider>;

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
    takes: z.array(z.enum(CREATURE_COMMON_ACTIONS)).min(1).max(4).optional(),
    moves: zCreatureMove.optional(),
    /** V4-258 : ce que la touche fait en plus de ses dégâts. */
    riders: z.array(zCreatureHitRider).min(1).max(3).optional(),
    /**
     * V4-258 : une réaction à qui lui inflige des dégâts : elle le frappe de l'attaque nommée s'il est à portée, sinon
     * elle fait le déplacement `moves` vers lui.
     */
    riposte: z.object({ attack: z.string().min(1).max(80) }).strict().optional(),
    /**
     * V4-140 : une action sans effet sur le combat, que le récit dit (changer de forme quand le profil ne change
     * pas, s'allumer ou s'éteindre) : le moteur la sait jouée.
     */
    no_combat_effect: z.literal(true).optional(),
  })
  .strict();
export type CreatureActionPlay = z.infer<typeof zCreatureActionPlay>;

/** L'identifiant stable d'une action ou d'un trait : la clé du nom anglais du SRD, sans mention d'usage. Une traduction le garde. */
export const zCreatureEntryId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
