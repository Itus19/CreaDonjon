import { z } from "zod";
import { zLocalized } from "./primitives";
import { zEffectArea, zEffectPayload, zPassage, appliedEffectIds, effectBrickPaths } from "./effectVocabulary";
import type { EffectNode } from "../../rules/triggers";

/**
 * V4-55 — la fiche de sort standard (`specs/regles-blocs.md` §5,
 * `specs/editeur-de-fiche.md` §2.3 et §5).
 *
 * Deux blocs portent la mécanique d'un sort :
 * - `spell_casting` (version 2), sa carte d'identité : niveau, école,
 *   classes, coût d'incantation, portée, zone, durée, composantes, rituel.
 *   Des valeurs typées, plus aucun texte que le moteur relirait ;
 * - `effects` (version 2), ce qu'il fait : la charge d'effets commune de
 *   l'ADR 0152 (`zEffectPayload`), sans le coût, qui vit dans
 *   `spell_casting`.
 *
 * Les anciennes formes (version 1) se relisent par `spellForm.ts`.
 */

/** Les écoles, caractéristiques de sauvegarde et types de dégâts qu'on choisit dans l'éditeur de fiche (V2-N2, déplacés ici par V4-63). */
export const SPELL_SCHOOLS = ["Abjuration", "Conjuration", "Divination", "Enchantment", "Evocation", "Illusion", "Necromancy", "Transmutation"] as const;
export type SpellSchool = (typeof SPELL_SCHOOLS)[number];
export const SAVE_ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
export const SPELL_DAMAGE_TYPES = [
  "acid",
  "bludgeoning",
  "cold",
  "fire",
  "force",
  "lightning",
  "necrotic",
  "piercing",
  "poison",
  "psychic",
  "radiant",
  "slashing",
  "thunder",
] as const;

// --- spell_casting v2 -------------------------------------------------------

/** Ce que coûte l'incantation. `trigger` : le déclencheur d'une réaction ou d'une action bonus « juste après… », pour l'affichage seulement. */
export const SPELL_CASTING_UNITS = ["action", "bonus_action", "reaction", "minute", "hour"] as const;
export const zSpellCastingTime = z.object({
  unit: z.enum(SPELL_CASTING_UNITS),
  amount: z.number().int().positive(),
  trigger: zLocalized.optional(),
});
export type SpellCastingTime = z.infer<typeof zSpellCastingTime>;

/** La primitive `Range` d'un sort : une distance en mètres, ou l'une des portées sans distance. */
export const zSpellRange = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("self") }),
  z.object({ kind: z.literal("touch") }),
  z.object({ kind: z.literal("sight") }),
  z.object({ kind: z.literal("unlimited") }),
  z.object({ kind: z.literal("special") }),
  z.object({ kind: z.literal("distance"), value: z.number().positive(), unit: z.literal("m") }),
]);
export type SpellRange = z.infer<typeof zSpellRange>;

/** La primitive `Duration` d'un sort. La concentration est un champ à part de `spell_casting`. */
export const zSpellDuration = z.discriminatedUnion("unit", [
  z.object({ unit: z.literal("instantaneous") }),
  z.object({ unit: z.literal("round"), amount: z.number().int().positive() }),
  z.object({ unit: z.literal("minute"), amount: z.number().int().positive() }),
  z.object({ unit: z.literal("hour"), amount: z.number().int().positive() }),
  z.object({ unit: z.literal("day"), amount: z.number().int().positive() }),
  z.object({ unit: z.literal("until_dispelled"), or_triggered: z.boolean().optional() }),
  z.object({ unit: z.literal("special") }),
]);
export type SpellDuration = z.infer<typeof zSpellDuration>;

/** La composante matérielle : son texte (affiché), son prix en po s'il en a un, et si le sort la consume. */
export const zSpellMaterial = z.object({
  text: z.string().min(1),
  cost_gp: z.number().nonnegative().optional(),
  consumed: z.boolean(),
});
export type SpellMaterial = z.infer<typeof zSpellMaterial>;

export const zSpellCastingBlockData = z.object({
  level: z.number().int().min(0).max(9),
  /** Le nom anglais de l'école (« Evocation »), traduit à l'affichage (`MAGIC_SCHOOL_LABELS_FR`). */
  school: z.string().min(1),
  /** Les clés de règle des classes qui ont ce sort dans leur liste (`wizard`). Lues par la création de personnage. */
  classes: z.array(z.string().min(1)),
  casting_time: zSpellCastingTime,
  range: zSpellRange,
  /** La zone géométrique, en mètres (ADR 0152 §6). Présente : les cibles sont les créatures de la zone. */
  area: zEffectArea.optional(),
  duration: zSpellDuration,
  concentration: z.boolean(),
  components: z.array(z.enum(["V", "S", "M"])),
  material: zSpellMaterial.optional(),
  ritual: z.boolean(),
  /**
   * V5-32 — ce que le sort demande quand la magie vient du monde : ses points,
   * et les compétences qu'il engage, l'intention d'abord. Absent : le coût
   * d'un sort de ce niveau, sur la seule Canalisation.
   */
  recipe: z.object({ cost: z.number().int().min(1).max(60), skills: z.array(z.string().min(1).max(120)).min(1).max(3), found_by: z.string().min(1).max(200).optional() }).optional(),
});
export type SpellCastingBlockData = z.infer<typeof zSpellCastingBlockData>;

// --- effects v2 -------------------------------------------------------------

/**
 * H14, brique étroite (`docs/briques-de-regles.md` §7) : le rebond de l'Orbe
 * chromatique. Deux dés de dégâts identiques : le sort repart vers une autre
 * cible à `range_m` mètres, au plus autant de fois que le niveau de
 * l'emplacement. Une seule règle du corpus : elle reste jouable (ADR 0059,
 * V4-118) sans devenir une brique commune avant un troisième cas.
 */
export const zSpellLeap = z.object({ on: z.literal("matching_dice"), range_m: z.number().positive() });

/** Les états qu'une liste d'effets impose, directement ou par un effet qui dure. Une cible immunisée à l'un d'eux est refusée. */
export function imposedConditions(
  effects: readonly EffectNode[],
  durable: readonly { id: string; conditions: readonly string[] }[]
): string[] {
  const out = new Set<string>();
  const walk = (list: readonly EffectNode[]) => {
    for (const e of list) {
      if (e.action === "apply_condition") out.add(e.key);
      if (e.action === "saving_throw") {
        walk(e.on_fail ?? []);
        walk(e.on_pass ?? []);
      }
    }
  };
  walk(effects);
  const poses = new Set(appliedEffectIds(effects));
  for (const d of durable) if (poses.has(d.id)) for (const c of d.conditions) out.add(c);
  return [...out];
}

/**
 * Le bloc `effects` v2 d'un sort : exactement la charge d'effets de
 * l'ADR 0152. Deux conventions propres au sort, parce que `spell_casting` dit
 * déjà ces choses et qu'une seule source vaut mieux que deux : la portée et
 * la zone ne se répètent pas dans `targets` (`range` et `area` absents).
 */
export const zEffectsBlockData = zEffectPayload
  .and(
    z.object({
      leap: zSpellLeap.optional(),
      /**
       * V4-63 : le passage du texte dont vient chaque brique (V3.1-132), par chemin
       * (`effects.0`, `effects.0.on_fail.1`), comme `activation.passages`. Lu par
       * l'éditeur de fiche seulement ; le moteur ne le lit jamais.
       */
      passages: z.record(z.string().max(200), zPassage).optional(),
    })
  )
  .superRefine((d, ctx) => {
    if (d.targets.range !== undefined) ctx.addIssue({ code: "custom", message: "La portée d'un sort vit dans `spell_casting`, pas dans `targets`." });
    if (d.targets.area !== undefined || d.targets.kind === "area") ctx.addIssue({ code: "custom", message: "La zone d'un sort vit dans `spell_casting`, pas dans `targets`." });
    const chemins = new Set(["targets", ...effectBrickPaths("effects", d.effects), ...(d.variants ?? []).flatMap((v, k) => effectBrickPaths(`variants.${k}.effects`, v.effects))]);
    for (const cle of Object.keys(d.passages ?? {})) {
      if (!chemins.has(cle)) ctx.addIssue({ code: "custom", message: `Le passage « ${cle} » ne désigne aucune brique.` });
    }
  });
export type EffectsBlockData = z.infer<typeof zEffectsBlockData>;
