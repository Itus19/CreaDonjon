import { z } from "zod";
import { TEINTES } from "../../nature/teintes";
import { zEffect } from "../../rules/triggers";
import { zCreatureSpeeds } from "../../rules/vitessesCreature";
import { zFormulaNode } from "./primitives";

/**
 * V5-44 (`specs/regles-sans-classes.md` §9) — ce qu'un gabarit (« ancien ») ou
 * un trait d'élite (« enflammé ») change à un bloc de créature. Tous les nombres
 * vivent ici, sur la fiche du ruleset (règle 8) ; l'assembleur
 * (`rules/assemblerCreature.ts`) ne fait que les appliquer. Ce qu'il ajoute à la
 * fiche (un souffle, une régénération) vit dans les blocs communs `actions`,
 * `legendary_actions` et `traits` de la même fiche.
 *
 * Une formule de cette fiche lit les nombres de la base : `tier` (1 à 4, d'après
 * son facteur de puissance), `prof`, `cr`, `hp`, et `str.mod` à `cha.mod`.
 */

const zMots = z.array(z.string().min(1).max(40)).min(1).max(20);
const zNom = z.string().regex(/^[a-z][a-z0-9_]{0,30}$/);

export const BESOINS_D_UN_TRAIT = ["attack", "melee", "ranged", "fly", "no_fly"] as const;

/**
 * V5-46 — ce qu'une terre dit d'elle pour ce qui y naît : la teinte de la magie
 * qui l'a marquée (et `magic`, quelle qu'elle soit), une terre maudite ou
 * sacrée, son climat, les profondeurs d'un donjon, et la menace qui y rôde.
 */
export const LIEUX_DE_NAISSANCE = [...TEINTES, "magic", "cursed", "sacred", "hot", "frozen", "wet", "wooded", "deep", "risen_dead", "lair", "spreading_cult", "cursed_place", "blight"] as const;
export type LieuDeNaissance = (typeof LIEUX_DE_NAISSANCE)[number];
const zLieux = z.array(z.enum(LIEUX_DE_NAISSANCE)).min(1).max(LIEUX_DE_NAISSANCE.length);

export const zCreatureTemplateBlockData = z
  .object({
    kind: z.enum(["template", "elite"]),
    /** Comment le nom le dit : « loup ancien », « goule ancienne ». */
    epithet: z.object({ m: z.string().min(1).max(60), f: z.string().min(1).max(60) }).strict(),
    /** Sa part au tirage, face aux autres du même genre. */
    weight: z.number().int().min(1).max(100),
    /** Les crans de facteur de puissance qu'il ajoute (0, 1/8, 1/4, 1/2, 1, 2…). */
    challenge_steps: z.number().int().min(-4).max(12),
    fits: z
      .object({ types: zMots.optional(), not_types: zMots.optional(), needs: z.array(z.enum(BESOINS_D_UN_TRAIT)).max(4).optional(), min_challenge: z.number().min(0).max(30).optional() })
      .strict()
      .optional(),
    /** Où elle naît : bien plus souvent en `often`, seulement en `only`, jamais en `never` (V5-46). */
    born: z.object({ often: zLieux.optional(), only: zLieux.optional(), never: zLieux.optional() }).strict().optional(),
    /** Deux fiches qui partagent un groupe ne se posent pas sur la même créature (le feu et le froid). */
    groups: z.array(zNom).max(4).optional(),
    /** Des nombres nommés, repris par les textes et les effets de la fiche : `{ref: "burn"}`, « {burn} ». */
    values: z.record(zNom, zFormulaNode).optional(),
    hit_points: z.object({ mult: z.number().positive().max(10).optional(), add: zFormulaNode.optional() }).strict().optional(),
    armor_class: z.number().int().min(-10).max(10).optional(),
    /** Au bonus de chaque attaque, aux dégâts de chaque attaque, au DD de chaque sauvegarde. */
    attack: z.number().int().min(-10).max(10).optional(),
    damage: z.number().int().min(-10).max(20).optional(),
    save_dc: z.number().int().min(-10).max(10).optional(),
    /** Ce que multiplient les dés d'un souffle ou d'une zone : les dégâts d'une action à sauvegarde, sans jet d'attaque. */
    save_damage: z.number().positive().max(4).optional(),
    /** Des dégâts de plus à chaque touche. */
    extra_damage: z.array(z.object({ dice: zFormulaNode, type: z.string().min(1).max(40) }).strict()).max(3).optional(),
    /** Ce que chaque touche fait de plus (une sauvegarde, un état). */
    on_hit: z.array(zEffect).max(2).optional(),
    /** Une attaque de plus par action. */
    extra_attack: z.literal(true).optional(),
    abilities: z.partialRecord(z.enum(["str", "dex", "con", "int", "wis", "cha"]), z.number().int().min(-20).max(20)).optional(),
    /** À toutes les sauvegardes. */
    saves: z.number().int().min(-10).max(10).optional(),
    size: z.number().int().min(-2).max(2).optional(),
    creature_type: z.string().min(1).max(40).optional(),
    speed: z.object({ mult: z.number().positive().max(4).optional(), gains: zCreatureSpeeds.optional() }).strict().optional(),
    damage_vulnerabilities: zMots.optional(),
    damage_resistances: zMots.optional(),
    damage_immunities: zMots.optional(),
    condition_immunities: zMots.optional(),
    senses: z.record(z.string(), z.string()).optional(),
  })
  .strict();
export type CreatureTemplateBlockData = z.infer<typeof zCreatureTemplateBlockData>;
