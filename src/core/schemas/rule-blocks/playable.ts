import { z } from "zod";
import { zAura, zEquipmentCondition, zFormulaNode, zLocalized, zModifier } from "./primitives";
import { TRIGGER_EVENTS, zCondition, zEffect, type EffectNode } from "../../rules/triggers";
import { SPELL_SCHOOLS } from "../../rules/homebrewSpell";

/**
 * V3.1-129 (ADR 0060) — les trois blocs de règle de la fondation des règles
 * jouables : `resources` (la ressource qu'une règle déclare), `activation`
 * (« cette règle se joue », avec ses effets qui durent) et `coverage`
 * (ce que la fiche ne sait pas encore jouer). Des données, jamais du code :
 * les effets réutilisent le vocabulaire fermé des déclencheurs (`zEffect`).
 */

// --- resources -------------------------------------------------------------

/** V3.1-132 : une citation du texte de la règle, attachée à une brique. Facultative. */
export const zPassage = z.string().trim().min(1).max(2000);

/** Même vocabulaire que les compteurs du personnage (`resourceRecharge.ts`). */
export const RULE_RECHARGES = ["short_rest", "short_rest_one", "long_rest", "dawn", "never"] as const;

/**
 * ADR 0095 (V3.1-204) — regagner une utilisation en dépensant autre chose :
 * une autre ressource (Magie envoûtante contre une Inspiration bardique), ou
 * un emplacement de sort d'un niveau minimal (Mante de majesté, niveau 3+).
 */
export const zResourceRegain = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("resource"), key: z.string().min(1), amount: z.number().int().min(1).max(20) }),
  z.object({ kind: z.literal("slot"), min_level: z.number().int().min(1).max(9) }),
]);
export type ResourceRegain = z.infer<typeof zResourceRegain>;

export const zRuleResource = z.object({
  /** Unique dans le ruleset : d'autres fiches la dépensent par cette clé (Abjuration d'ennemis dépense `channel-divinity`). */
  key: z.string().min(1),
  label: zLocalized,
  /** Formule : `column.<clé>` (progression de la classe qui accorde la fiche), `class.level`, `level`, `ability.*`, `proficiency`. */
  max: zFormulaNode,
  recharge: z.enum(RULE_RECHARGES),
  /** ADR 0095 : regagner une utilisation en dépensant autre chose. Absent : seulement au repos. */
  regain: zResourceRegain.optional(),
  /** V3.1-132 : le passage du texte de la règle dont vient la brique (surligné à côté de l'éditeur). */
  passage: zPassage.optional(),
});
export type RuleResource = z.infer<typeof zRuleResource>;

export const zRuleResourcesBlockData = z
  .object({ resources: z.array(zRuleResource) })
  .refine((d) => new Set(d.resources.map((r) => r.key)).size === d.resources.length, { message: "Deux ressources de même clé dans une fiche." });
export type RuleResourcesBlockData = z.infer<typeof zRuleResourcesBlockData>;

// --- activation ------------------------------------------------------------

/**
 * ADR 0060 §2 : `magic` est l'action « Magie » (elle se paie sur l'action du tour) ; `none`, rien.
 * V3.1-164 (ADR 0076) : `attack` remplace une attaque de l'action Attaque (Souffle).
 */
export const ACTIVATION_COSTS = ["action", "bonus", "reaction", "magic", "free", "none", "attack"] as const;
export const ACTIVATION_TARGET_KINDS = ["self", "creature", "ally", "enemy", "point", "area"] as const;

const zActivationCost = z.object({
  action: z.enum(ACTIVATION_COSTS),
  resources: z.array(z.object({ key: z.string().min(1), amount: zFormulaNode })),
  /** V3.1-164 (ADR 0076) : un sort, son niveau de base (0 : sort mineur). Les formules lisent `slot.level`, le niveau dépensé. */
  slot: z.object({ level: z.number().int().min(0).max(9) }).optional(),
  /** V3.1-182 (ADR 0078) : un objet de l'inventaire consommé (fiole, munition), par sa clé de règle. */
  consume_item: z.object({ key: z.string().min(1), count: z.number().int().min(1).max(100) }).optional(),
});
export type ActivationCost = z.infer<typeof zActivationCost>;

/** V3.1-164 (ADR 0076) : une option de lancement déclarée par une aptitude (Sort accéléré), choisie au moment de lancer un sort. */
export const zCastOption = z.object({
  id: z.string().min(1),
  label: zLocalized,
  cost: z.object({ resources: z.array(z.object({ key: z.string().min(1), amount: zFormulaNode })) }),
  changes: z.object({ action: z.enum(["action", "bonus", "reaction", "magic"]).optional() }),
});
export type CastOption = z.infer<typeof zCastOption>;

const zActivationTargets = z.object({
  kind: z.enum(ACTIVATION_TARGET_KINDS),
  /** Nombre maximal de cibles (formule). Absent : une seule. Ignoré pour `self`. */
  count: zFormulaNode.optional(),
  /** En mètres : se mesure aux distances réelles de l'ADR 0059, et d'ici là à leur lecture en zones. */
  range: z.object({ value: z.number().positive(), unit: z.literal("m") }).optional(),
  must_see: z.boolean().optional(),
  /** V3.1-168 (ADR 0077) : avec `kind: "area"`, la zone que pose le joueur sur le plan ; le moteur calcule qui est dedans. */
  area: z
    .object({ shape: z.enum(["cone", "line", "sphere", "cube"]), size: z.number().positive().max(300), width: z.number().positive().max(60).optional(), origin: z.enum(["self", "point"]) })
    .optional(),
}).refine((t) => (t.kind === "area") === (t.area !== undefined), { message: "Une cible « zone » décrit sa zone, et seulement elle." });

const zEffectList = z.array(zEffect);

// --- réactions (V3.1-159, ADR 0075) ------------------------------------------

/** `d20` : une attaque, une sauvegarde ou un test. */
export const REACTION_ROLLS = ["attack", "save", "check", "d20", "damage"] as const;
/** Qui a lancé le jet, vu de celui qui réagit. `attack_against_self` : une attaque (ou ses dégâts) qui le vise. */
export const REACTION_SUBJECTS = ["self", "attack_against_self", "ally", "enemy", "any"] as const;
/** `rolled` : le dé est connu, l'issue pas encore. `hit`, `failed` : l'issue est connue, rien n'est appliqué. */
export const REACTION_MOMENTS = ["rolled", "hit", "failed", "natural", "critical"] as const;

export const zRollTrigger = z
  .object({
    on: z.literal("roll"),
    roll: z.enum(REACTION_ROLLS),
    subject: z.enum(REACTION_SUBJECTS),
    when: z.enum(REACTION_MOMENTS),
    /** Avec `when: "natural"` seulement : la valeur du d20 (Chance : 1). */
    natural: z.number().int().min(1).max(20).optional(),
    /** V3.2-269 : avec `when: "natural"`, à la place de `natural` — un d20 au plus égal à ce seuil (Savoir-faire : 9). */
    natural_at_most: z.number().int().min(1).max(19).optional(),
    /** V3.2-269 : seulement un test qui emploie une maîtrise de compétence ou d'outil (Savoir-faire). */
    proficient: z.literal(true).optional(),
    range: z.object({ value: z.number().positive(), unit: z.literal("m") }).optional(),
    /** Sans fenêtre : s'applique d'office (Chance). */
    automatic: z.boolean().optional(),
  })
  .superRefine((t, ctx) => {
    const valeurs = (t.natural !== undefined ? 1 : 0) + (t.natural_at_most !== undefined ? 1 : 0);
    if (t.when === "natural" ? valeurs !== 1 : valeurs !== 0)
      ctx.addIssue({ code: "custom", message: "Le moment « natural » prend une valeur exacte ou un seuil (« au plus »), jamais les deux ; un autre moment n'en prend aucun." });
    if (t.proficient && t.roll !== "check") ctx.addIssue({ code: "custom", message: "« avec une maîtrise » ne se dit que d'un test." });
    if (t.when === "hit" && t.roll !== "attack") ctx.addIssue({ code: "custom", message: "« touché » ne se dit que d'une attaque." });
    if (t.when === "critical" && t.roll !== "attack") ctx.addIssue({ code: "custom", message: "« coup critique » ne se dit que d'une attaque." });
    if (t.roll === "damage" && t.when !== "rolled") ctx.addIssue({ code: "custom", message: "Un jet de dégâts n'a qu'un moment : quand il est lancé." });
  });
export type RollTrigger = z.infer<typeof zRollTrigger>;

/**
 * V3.1-205 : « aussitôt après avoir lancé un sort d'Enchantement ou d'Illusion
 * par un emplacement de sort » (Magie envoûtante). Pas une réaction : la fiche
 * propose l'utilisation juste après le lancer, qui reste jouable au clic.
 * `schools` absent : toute école ; `with_slot` : un emplacement dépensé (pas un
 * sort mineur).
 */
export const zSpellCastTrigger = z.object({
  on: z.literal("spell_cast"),
  schools: z.array(z.enum(SPELL_SCHOOLS)).min(1).optional(),
  with_slot: z.boolean().optional(),
});
export type SpellCastTrigger = z.infer<typeof zSpellCastTrigger>;

export const zActivationTrigger = z.union([zRollTrigger, zSpellCastTrigger]);
export type ActivationTrigger = z.infer<typeof zActivationTrigger>;

/** Les opérations sur le jet en cours. Les dés sont lancés par le serveur (règle 8). */
export const zRollOperation = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add_die"), count: zFormulaNode, faces: zFormulaNode, sign: z.union([z.literal(1), z.literal(-1)]) }),
  z.object({ op: z.literal("reroll"), bonus: zFormulaNode.optional() }),
  z.object({ op: z.literal("set_natural"), value: z.number().int().min(1).max(20) }),
  /** V3.2-269 : le d20 compte au moins `value` ; un dé plus haut reste tel quel (Savoir-faire : 10). */
  z.object({ op: z.literal("floor_natural"), value: z.number().int().min(2).max(20) }),
  z.object({ op: z.literal("ac_bonus"), value: zFormulaNode }),
  z.object({ op: z.literal("damage_multiplier"), factor: z.number().positive() }),
  z.object({ op: z.literal("add_damage"), formula: zFormulaNode, damage_type: z.string().min(1).optional() }),
  /** V3.1-207 : l'assaillant fait une sauvegarde contre `dc` ; échec : l'attaque rate (Majesté souveraine). */
  z.object({ op: z.literal("attacker_save"), ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]), dc: zFormulaNode }),
  /** V3.1-182 (ADR 0078) : l'attaque vise désormais celui qui réagit (s'interposer). */
  z.object({ op: z.literal("redirect") }),
  /** Sauvagerie martiale : les dés de dégâts de l'arme sont relancés, le meilleur des deux jets est gardé. */
  z.object({ op: z.literal("reroll_weapon_dice") }),
  /** V4-70 (Botte tactique) : la botte de l'arme est remplacée par celle-ci pour cette attaque (arme maîtrisée seulement). */
  z.object({ op: z.literal("replace_mastery"), mastery: z.enum(["push", "sap", "slow"]) }),
]);
export type RollOperation = z.infer<typeof zRollOperation>;

/** Les jets sur lesquels une opération a un sens. */
const OPERATION_ROLLS: Record<RollOperation["op"], readonly (typeof REACTION_ROLLS)[number][]> = {
  add_die: REACTION_ROLLS,
  reroll: ["attack", "save", "check", "d20"],
  set_natural: ["attack", "save", "check", "d20"],
  floor_natural: ["attack", "save", "check", "d20"],
  ac_bonus: ["attack"],
  damage_multiplier: ["damage"],
  add_damage: ["damage"],
  attacker_save: ["attack"],
  redirect: ["attack"],
  reroll_weapon_dice: ["damage"],
  replace_mastery: ["attack"],
};

/** V3.1-159 : le refus d'une opération qui n'a pas de sens sur le jet visé (`ac_bonus` sur une sauvegarde). */
export function rollOperationProblems(trigger: ActivationTrigger | undefined, ops: readonly RollOperation[]): string[] {
  if (ops.length === 0) return [];
  if (!trigger || trigger.on !== "roll") return ["Une opération sur le jet demande un déclencheur « en réaction à un jet »."];
  return ops.filter((o) => !OPERATION_ROLLS[o.op].includes(trigger.roll)).map((o) => `L'opération « ${o.op} » n'a pas de sens sur un jet « ${trigger.roll} ».`);
}

export const zActivationLimit = z.object({ per: z.enum(["turn", "round"]) });

const zActivationVariant = z.object({
  id: z.string().min(1),
  label: zLocalized,
  effects: zEffectList,
  /** Absent : le coût de l'activation. */
  cost: zActivationCost.optional(),
  /** V3.1-159 : absent, celles de l'activation. */
  roll_operations: z.array(zRollOperation).optional(),
});

export const zActivation = z.object({
  id: z.string().min(1),
  label: zLocalized,
  requires: zCondition.optional(),
  cost: zActivationCost,
  targets: zActivationTargets,
  effects: zEffectList,
  variants: z.array(zActivationVariant).nullable(),
  /** V3.1-159 (ADR 0075) : absent, l'activation se joue au clic ; `roll`, en réaction à un jet ; `spell_cast` (V3.1-205), proposée après un sort. */
  trigger: zActivationTrigger.optional(),
  /** V3.1-159 : ce que la réaction fait au jet en cours. */
  roll_operations: z.array(zRollOperation).optional(),
  /** V3.1-159 : une fois par tour ou par round (compté en combat seulement). */
  limit: zActivationLimit.optional(),
  /** Sens tactique : réaction à un jet raté ; si le jet rate malgré tout, son coût en ressources n'est pas dépensé. */
  refund_if_failed: z.boolean().optional(),
  /** V3.1-164 : les options que cette aptitude offre au lancer d'un sort (Métamagie). */
  cast_options: z.array(zCastOption).optional(),
  /** V3.1-182 (ADR 0078) : une quantité choisie à l'activation (Imposition des mains) — `amount` dans les formules, de 1 à `max`. */
  amount: z.object({ max: zFormulaNode, label: zLocalized.optional() }).optional(),
  /** V3.1-171 (ADR 0077) : une réaction qui exige une arme (Attaque sournoise : Finesse ou À distance), lue sur l'arme du jet. */
  when: zEquipmentCondition.optional(),
  /** V3.1-132 : le passage dont vient chaque brique, par chemin (`brickPaths`) : `cost`, `targets`, `effects.0.on_fail.0`… */
  passages: z.record(z.string(), zPassage).optional(),
});
export type Activation = z.infer<typeof zActivation>;

/** ADR 0060 §3. `until_turn_end` : `whose` (porteur ou source), `which` (le tour en cours ou le prochain). */
const zDuration = z.union([
  z.object({ unit: z.enum(["round", "minute", "hour", "day"]), amount: z.number().positive() }),
  z.object({ unit: z.literal("until_turn_end"), whose: z.enum(["bearer", "source"]), which: z.enum(["current", "next"]) }),
  z.object({ unit: z.literal("until_rest") }),
  z.object({ unit: z.literal("permanent") }),
]);
export type DurableEffectDuration = z.infer<typeof zDuration>;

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
  duration: zDuration,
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

/** Les identifiants d'effets qu'une liste pose, branches de sauvegarde comprises. */
function appliedEffectIds(effects: readonly EffectNode[]): string[] {
  return effects.flatMap((e) => {
    if (e.action === "apply_effect") return [e.effect];
    if (e.action === "saving_throw") return [...appliedEffectIds(e.on_fail ?? []), ...appliedEffectIds(e.on_pass ?? [])];
    return [];
  });
}

function effectPaths(prefix: string, effects: readonly EffectNode[]): string[] {
  return effects.flatMap((e, i) => {
    const p = `${prefix}.${i}`;
    if (e.action !== "saving_throw") return [p];
    return [p, ...effectPaths(`${p}.on_fail`, e.on_fail ?? []), ...effectPaths(`${p}.on_pass`, e.on_pass ?? [])];
  });
}

/**
 * V3.1-132 — les chemins des briques d'une activation, dans l'ordre de
 * l'éditeur : coût, cibles, effets (branches de sauvegarde comprises), puis
 * effets des variantes. Une citation (`passages`) s'attache à l'un d'eux.
 */
export function brickPaths(a: Pick<Activation, "effects" | "variants">): string[] {
  return [
    "cost",
    "targets",
    ...effectPaths("effects", a.effects),
    ...(a.variants ?? []).flatMap((v, k) => effectPaths(`variants.${k}.effects`, v.effects)),
  ];
}

export const zActivationBlockData = z
  .object({
    activations: z.array(zActivation),
    durable_effects: z.array(zDurableEffect).default([]),
  })
  .superRefine((d, ctx) => {
    const effets = new Set(d.durable_effects.map((e) => e.id));
    const activations = new Set(d.activations.map((a) => a.id));
    for (const a of d.activations) {
      if (a.refund_if_failed && (a.trigger?.on !== "roll" || a.trigger.when !== "failed")) {
        ctx.addIssue({ code: "custom", message: `« ${a.id} » : « coût rendu si le jet rate encore » ne va qu'avec une réaction à un jet raté.` });
      }
      for (const ops of [a.roll_operations ?? [], ...(a.variants ?? []).map((v) => v.roll_operations ?? [])]) {
        for (const message of rollOperationProblems(a.trigger, ops)) ctx.addIssue({ code: "custom", message: `« ${a.id} » : ${message}` });
      }
      const listes = [a.effects, ...(a.variants ?? []).map((v) => v.effects)];
      for (const id of listes.flatMap(appliedEffectIds)) {
        if (!effets.has(id)) ctx.addIssue({ code: "custom", message: `L'activation « ${a.id} » pose l'effet « ${id} », que le bloc ne décrit pas.` });
      }
      const chemins = new Set(brickPaths(a));
      for (const cle of Object.keys(a.passages ?? {})) {
        if (!chemins.has(cle)) ctx.addIssue({ code: "custom", message: `Le passage « ${cle} » de « ${a.id} » ne désigne aucune brique.` });
      }
    }
    for (const e of d.durable_effects) {
      if (e.token && !activations.has(e.token.grants)) {
        ctx.addIssue({ code: "custom", message: `Le jeton de « ${e.id} » accorde « ${e.token.grants} », absente du bloc.` });
      }
    }
  });
export type ActivationBlockData = z.infer<typeof zActivationBlockData>;

// --- coverage --------------------------------------------------------------

/**
 * V3.1-212 (ADR 0100) — la brique qui manque à une lacune : un vocabulaire fermé, qui grandit par ticket.
 * Une lacune sans brique compte dans `other`.
 */
export const COVERAGE_BRICKS = [
  "timing",
  "duration",
  "choice",
  "spell_slots",
  "turn_restriction",
  "target_filter",
  "scaling",
  "area_damage",
  "equipment_condition",
  "ending_event",
  "monster_action",
  "monster_trait",
  "other",
] as const;
export type CoverageBrick = (typeof COVERAGE_BRICKS)[number];

export const zCoverageBlockData = z.object({
  gaps: z.array(z.object({ text: z.string().min(1), missing: z.string().min(1), brick: z.enum(COVERAGE_BRICKS).optional() })),
});
export type CoverageBlockData = z.infer<typeof zCoverageBlockData>;
