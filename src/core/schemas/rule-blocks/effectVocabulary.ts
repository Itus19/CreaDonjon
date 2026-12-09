import { z } from "zod";
import { zAura, zFormulaNode, zLocalized, zModifier } from "./primitives";
import { TRIGGER_EVENTS, zEffect, type EffectNode } from "../../rules/triggers";

/**
 * V4-61 (ADR 0152) — LE vocabulaire commun de « ce que la règle fait en jeu ».
 *
 * Toute famille de fiches (aptitude, sort, objet, créature, état) dit ce
 * qu'elle fait avec ces formes, et seulement elles : qui est visé
 * (`zEffectTargets`), la liste d'effets (`zEffectList`, le `zEffect` des
 * déclencheurs), ce qui dure (`zDurableEffect`) et les variantes. Ensemble,
 * elles forment la charge d'effets (`zEffectPayload`), qu'exécute une seule
 * fonction du noyau : `runEffectList` (`rules/effectList.ts`).
 *
 * Le bloc `activation` (playable.ts) s'en sert depuis l'ADR 0060 ; le bloc
 * `effects` des sorts en prendra la forme en version 2 (V4-55). Un type
 * d'effet nouveau s'ajoute au `zEffect`, jamais ici à côté : le catalogue
 * `docs/briques-de-regles.md` décide d'abord des briques.
 */

/** V3.1-132 : une citation du texte de la règle, attachée à une brique. Facultative. */
export const zPassage = z.string().trim().min(1).max(2000);

// --- qui est visé ------------------------------------------------------------

export const EFFECT_TARGET_KINDS = ["self", "creature", "ally", "enemy", "point", "area"] as const;
/** V4-55 : `cylinder` (rayon `size`, hauteur `height`) et `emanation` (autour de la source, qui la suit) rejoignent les quatre formes des aptitudes. */
export const AREA_SHAPES = ["cone", "line", "sphere", "cube", "cylinder", "emanation"] as const;

/**
 * La zone géométrique d'une fiche, en mètres (ADR 0152 §4 et §6) : posée sur
 * le plan quand l'espace en a un (ADR 0077), traduite en zones abstraites
 * sinon. C'est la primitive `Area` de `specs/regles-blocs.md` §3.
 */
export const zEffectArea = z.object({
  shape: z.enum(AREA_SHAPES),
  size: z.number().positive().max(300),
  width: z.number().positive().max(60).optional(),
  /** V4-55 : la hauteur d'un cylindre, en mètres, quand la fiche la donne. */
  height: z.number().positive().max(300).optional(),
  origin: z.enum(["self", "point"]),
});
export type EffectArea = z.infer<typeof zEffectArea>;

/** La portée, en mètres : la primitive `Range` (ADR 0152 §4). Se mesure aux distances réelles de l'ADR 0059, et d'ici là à leur lecture en zones. */
export const zEffectRange = z.object({ value: z.number().positive(), unit: z.literal("m") });

export const zEffectTargets = z
  .object({
    kind: z.enum(EFFECT_TARGET_KINDS),
    /** Nombre maximal de cibles (formule). Absent : une seule. Ignoré pour `self`. */
    count: zFormulaNode.optional(),
    range: zEffectRange.optional(),
    must_see: z.boolean().optional(),
    /** V3.1-168 (ADR 0077) : avec `kind: "area"`, la zone que pose le joueur sur le plan ; le moteur calcule qui est dedans. */
    area: zEffectArea.optional(),
    /**
     * V4-55 (brique B3, partielle : V4-107 la complète) — qui peut être visé,
     * par type de créature, en minuscules (`humanoid`, `undead`). Une cible
     * immunisée à un état que la liste impose est refusée sans champ de plus :
     * l'état se lit dans les effets (`imposedConditions`).
     */
    filter: z
      .object({
        creature_types: z.array(z.string().min(1)).min(1).optional(),
        exclude_creature_types: z.array(z.string().min(1)).min(1).optional(),
      })
      .optional(),
  })
  .refine((t) => (t.kind === "area") === (t.area !== undefined), { message: "Une cible « zone » décrit sa zone, et seulement elle." });
export type EffectTargets = z.infer<typeof zEffectTargets>;

// --- ce que ça fait ----------------------------------------------------------

export const zEffectList = z.array(zEffect);

// --- ce qui dure -------------------------------------------------------------

/**
 * ADR 0060 §3, la primitive `Duration` (ADR 0152 §4). `until_turn_end` :
 * `whose` (porteur ou source), `which` (le tour en cours ou le prochain).
 */
export const zEffectDuration = z.union([
  z.object({ unit: z.enum(["round", "minute", "hour", "day"]), amount: z.number().positive() }),
  z.object({ unit: z.literal("until_turn_end"), whose: z.enum(["bearer", "source"]), which: z.enum(["current", "next"]) }),
  z.object({ unit: z.literal("until_rest") }),
  z.object({ unit: z.literal("permanent") }),
]);
export type DurableEffectDuration = z.infer<typeof zEffectDuration>;

/** Une fin sur événement : un événement du vocabulaire fermé, pour le porteur ou la source ; `dismissed` : au choix. */
export const zEndsOn = z.union([
  z.object({ event: z.enum(TRIGGER_EVENTS), subject: z.enum(["bearer", "source"]) }),
  z.object({ event: z.literal("dismissed") }),
]);
export type DurableEffectEnd = z.infer<typeof zEndsOn>;

export const zDurableEffect = z.object({
  id: z.string().min(1),
  label: zLocalized,
  conditions: z.array(z.string().min(1)),
  /** Modificateurs DÉCLARÉS : leurs valeurs sont recalculées par `characterSheet()` en couche 7, jamais figées. */
  modifiers: z.array(zModifier),
  duration: zEffectDuration,
  /** Lié à la concentration de la source : la rompre retire l'effet. */
  concentration: z.boolean(),
  ends_on: z.array(zEndsOn),
  /** Jeton : tant que l'effet dure, son porteur dispose de l'activation `grants` ; un usage épuisé retire l'effet. */
  token: z
    .object({
      uses: z.number().int().positive(),
      grants: z.string().min(1),
      /** V3.1-163 (ADR 0101) : des valeurs figées à la pose avec les nombres de la source (le dé du barde), lues `token.<nom>`. */
      values: z.record(z.string().regex(/^[a-z][a-z0-9_]*$/), zFormulaNode).optional(),
    })
    .nullable(),
  /** V3.1-195 : à la fin de chacun de ses tours, le porteur refait ce JS ; une réussite retire l'effet. Le DD se calcule à la pose. */
  repeat_save: z.object({ ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]), dc: zFormulaNode }).optional(),
  /** V3.1-132 : le passage dont vient l'effet. */
  passage: zPassage.optional(),
  /** V3.1-168 (ADR 0077) : tant qu'il dure, son porteur étend cette aura. */
  aura: zAura.optional(),
});
export type DurableEffect = z.infer<typeof zDurableEffect>;

// --- la charge d'effets ------------------------------------------------------

/** Une variante : la même règle, d'autres effets (une option choisie au moment de jouer). */
export const zEffectVariant = z.object({
  id: z.string().min(1),
  label: zLocalized,
  effects: zEffectList,
});

/** Les identifiants d'effets qui durent qu'une liste pose, branches de sauvegarde comprises. */
export function appliedEffectIds(effects: readonly EffectNode[]): string[] {
  return effects.flatMap((e) => {
    if (e.action === "apply_effect") return [e.effect];
    if (e.action === "saving_throw") return [...appliedEffectIds(e.on_fail ?? []), ...appliedEffectIds(e.on_pass ?? [])];
    return [];
  });
}

/**
 * ADR 0152 §1 et §3 — ce qu'une règle fait, sans ce qu'elle coûte : qui est
 * visé, les effets, ce qui dure, les variantes. Le coût vit ailleurs selon la
 * famille (l'activation d'une aptitude, `spell_casting` d'un sort). Forme du
 * bloc `effects` v2 des sorts (V4-55) ; prête pour l'action d'une créature
 * (V4-104) et l'objet (V4-59).
 */
export const zEffectPayload = z
  .object({
    targets: zEffectTargets,
    effects: zEffectList,
    durable_effects: z.array(zDurableEffect).default([]),
    variants: z.array(zEffectVariant).nullable().default(null),
  })
  .superRefine((d, ctx) => {
    const decrits = new Set(d.durable_effects.map((e) => e.id));
    for (const liste of [d.effects, ...(d.variants ?? []).map((v) => v.effects)]) {
      for (const id of appliedEffectIds(liste)) {
        if (!decrits.has(id)) ctx.addIssue({ code: "custom", message: `La charge pose l'effet « ${id} », qu'elle ne décrit pas.` });
      }
    }
  });
export type EffectPayload = z.infer<typeof zEffectPayload>;
