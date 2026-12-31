import { z } from "zod";
import { containsDice } from "../../formula/inspect";

/**
 * Vocabulaire de primitives partage par tous les blocs de regles
 * (specs/regles-blocs.md §3). Toutes les valeurs de tous les blocs se
 * composent a partir de ces dix formes, et de ces dix formes seules —
 * ajouter une primitive est une decision d'architecture, a consigner en ADR.
 */

export const zQuantity = z.object({
  value: z.number(),
  unit: z.string(),
});
export type Quantity = z.infer<typeof zQuantity>;

/**
 * Miroir Zod exact de FormulaNode (src/core/formula/ast.ts). Un noeud non
 * reconnu doit echouer la validation, jamais etre accepte silencieusement.
 */
export const zFormulaNode: z.ZodType<import("../../formula/ast").FormulaNode> = z.lazy(() =>
  z.discriminatedUnion("op", [
    z.object({ op: z.literal("num"), value: z.number() }),
    z.object({
      op: z.literal("dice"),
      // V3.1-155 (ADR 0074) : un nombre, ou une formule sans dé.
      count: z.union([z.number().int().positive(), zFormulaNode]),
      faces: z.union([z.number().int().positive(), zFormulaNode]),
      keep: z
        .object({ mode: z.enum(["kh", "kl"]), count: z.number().int().positive() })
        .optional(),
      // V4-195 : les dés qui explosent (Éruption ensorcelée).
      explode: z
        .object({ on: z.number().int().positive(), max: z.union([z.number().int().nonnegative(), zFormulaNode]) })
        .optional(),
    }),
    z.object({ op: z.literal("ref"), name: z.string() }),
    z.object({ op: z.literal("add"), args: z.tuple([zFormulaNode, zFormulaNode]) }),
    z.object({ op: z.literal("sub"), args: z.tuple([zFormulaNode, zFormulaNode]) }),
    z.object({ op: z.literal("mul"), args: z.tuple([zFormulaNode, zFormulaNode]) }),
    z.object({ op: z.literal("div"), args: z.tuple([zFormulaNode, zFormulaNode]) }),
    z.object({ op: z.literal("min"), args: z.array(zFormulaNode).min(1) }),
    z.object({ op: z.literal("max"), args: z.array(zFormulaNode).min(1) }),
    z.object({ op: z.literal("floor"), args: z.tuple([zFormulaNode]) }),
    z.object({ op: z.literal("ceil"), args: z.tuple([zFormulaNode]) }),
    z.object({ op: z.literal("round"), args: z.tuple([zFormulaNode]) }),
  ])
);

export const zReference = z.object({
  kind: z.enum(["rule", "entry", "entity"]),
  key: z.string(),
});
export type ReferencePrimitive = z.infer<typeof zReference>;

export const zDuration = z.object({
  type: z.string(),
  value: z.number().optional(),
  concentration: z.boolean().optional(),
});
export type Duration = z.infer<typeof zDuration>;

export const zRange = z.object({
  type: z.string(),
  distance: zQuantity.optional(),
});
export type Range = z.infer<typeof zRange>;

export const zArea = z.object({
  shape: z.string(),
  size: zQuantity,
});
export type Area = z.infer<typeof zArea>;

export const zGrant = z.object({
  feature: z.string().optional(),
  choice: z.string().optional(),
  resource: z.string().optional(),
});
export type Grant = z.infer<typeof zGrant>;

// Forme complete precisee par specs/wiki-liens-et-personnages.md (fiche de
// personnage) — volontairement permissive ici, aucun bloc de l'import SRD
// (P0-08) n'en depend encore pour le detail (choix multi-niveaux, etc.).
export const zChoice = z.object({
  id: z.string(),
  prompt: z.string(),
  count: z.number().int().positive(),
  from: z.array(z.string()),
  grants: z.array(zGrant).optional(),
});
export type Choice = z.infer<typeof zChoice>;

/**
 * Modificateur declare par une fiche de regle (bloc `modifiers`,
 * specs/regles-blocs.md §3/§5) — miroir exact des huit operations que
 * `characterSheet()` sait appliquer (`ModifierOp`, src/core/rules/sheet.ts),
 * jamais un vocabulaire different a faire correspondre plus tard. Ni
 * `source`, ni `label`, ni `layer` ici : ces trois-la dependent d'OU la
 * fiche est accrochee sur un personnage (aptitude de classe, don accorde
 * par un historique...), jamais de la fiche elle-meme — `resolveDeclaredModifiers`
 * (src/core/rules/sheet.ts) les attache a la resolution. `value` est un
 * simple nombre, jamais une formule : le moteur (`Modifier.value` dans
 * sheet.ts) ne sait consommer que ca aujourd'hui, un `FormulaNode` accepte
 * ici serait une promesse non tenue.
 */
/**
 * V3.1-155 (ADR 0074) : une cible « de jet » (attaque, dégâts, sauvegarde,
 * test, compétence) peut recevoir un dé de bonus ; une cible fixe (CA,
 * vitesse, PV, caractéristique, sens) jamais — un dé n'y aurait pas de sens.
 */
export function isRollTarget(target: string): boolean {
  return /^(attack|damage|save|check)(\.|$)/.test(target) || target.startsWith("skill.");
}

/**
 * V3.1-168 (ADR 0077) — une condition d'équipement, vocabulaire fermé : la
 * catégorie d'armure portée (`none` : sans armure), la présence d'un
 * bouclier, une propriété de l'arme du jet (`finesse`, `ranged`…).
 */
export const zEquipmentCondition = z
  .object({
    armor: z.array(z.enum(["none", "light", "medium", "heavy"])).min(1).optional(),
    shield: z.boolean().optional(),
    /** Une propriété, ou une liste dont l'une suffit (« Finesse ou À distance », V3.1-171). */
    wielding: z.union([z.string().min(1).max(40), z.array(z.string().min(1).max(40)).min(1).max(10)]).optional(),
    /** V4-59 (ADR 0157) : seulement les jets faits avec l'objet qui porte le modificateur (Arme +1). */
    this_item: z.literal(true).optional(),
    /** V4-95 (Hache du berserker) : seulement les jets faits avec un AUTRE objet que celui qui porte le modificateur. */
    other_item: z.literal(true).optional(),
  })
  .strict();
export type EquipmentCondition = z.infer<typeof zEquipmentCondition>;

/**
 * V3.1-171 : l'arme du jet satisfait-elle `wielding` ? Sans condition : oui. Arme inconnue (`undefined`) : on ne refuse pas, le joueur tranche.
 * V5-22 : « a+b » demande les deux à la fois (une technique des Haches qui veut aussi une arme Légère).
 */
export function wieldingAllows(wielding: EquipmentCondition["wielding"], properties: readonly string[] | undefined): boolean {
  if (wielding === undefined || properties === undefined) return true;
  const voulues = (Array.isArray(wielding) ? wielding : [wielding]).map((w) => w.toLowerCase());
  const portees = new Set(properties.map((p) => p.toLowerCase()));
  return voulues.some((v) => v.split("+").every((x) => portees.has(x)));
}

/**
 * V4-106 (briques E6 et E7) — les situations qu'un modificateur peut exiger,
 * vocabulaire FERMÉ. Le serveur les établit au moment du jet (le plan ou les
 * zones, la lumière de la scène, la source de la sauvegarde) ; une situation
 * qu'il ne sait pas établir est fausse : le modificateur ne joue pas.
 * - `ally_adjacent_to_target` : un allié du porteur, non Neutralisé, au contact de la cible (Tactique de meute).
 * - `target_marked_by_self` : la cible porte une marque posée par le porteur (Marque du chasseur, B5, V4-107).
 * - `unseen_by_target` : la cible ne voit pas le porteur.
 * - `in_sunlight` : le porteur est en plein soleil (Sensibilité au soleil).
 * - `in_shadow` : le porteur est dans une zone de Lumière faible ou de Ténèbres (Faveur de l'esprit nocturne, V4-133).
 * - `save_vs_spell`, `save_vs_magic` : la sauvegarde est contre un sort, contre un effet magique (un sort l'est).
 * - `save_vs_seen_source` : le porteur voit la source de l'effet.
 * - `target_wounded` (V4-107, B3) : la cible a perdu des points de vie (sous son maximum) : Tueur de colosses.
 * - `melee_attack` (V4-197, Foulée d'ombre) : l'attaque se fait au corps à corps (une arme qui n'est pas un tir, une frappe à mains nues).
 * - `target_not_acted` (V4-197) : au premier round d'un combat, la cible n'a pas encore joué son tour (Assassinat).
 */
export const SITUATIONS = [
  "ally_adjacent_to_target",
  "target_marked_by_self",
  "unseen_by_target",
  "in_sunlight",
  "in_shadow",
  "save_vs_spell",
  "save_vs_magic",
  "save_vs_seen_source",
  "target_wounded",
  "target_not_acted",
  "melee_attack",
] as const;
export type Situation = (typeof SITUATIONS)[number];

/**
 * V4-106 — la condition d'un modificateur : un sous-ensemble du vocabulaire de
 * `zCondition` (triggers.ts), qui en reprend les opérateurs `and`, `or`, `not`
 * et `has_condition`, et l'étend de `situation` et `save_vs_condition` (la
 * sauvegarde évite ou termine cet état : Résistance naine, Brave). `who` :
 * `self` (le porteur) ou `target` (la cible de son attaque).
 */
export type ModifierCondition =
  | { op: "and"; args: ModifierCondition[] }
  | { op: "or"; args: ModifierCondition[] }
  | { op: "not"; args: [ModifierCondition] }
  | { op: "has_condition"; who: "self" | "target"; key: string }
  | { op: "situation"; key: Situation }
  | { op: "save_vs_condition"; key: string }
  /**
   * V4-149 (Nimbe sacré, Périmètre sacré) — la sauvegarde est imposée par une
   * créature de l'un de ces types (en clés du SRD, minuscules : `fiend`,
   * `undead`). Le serveur établit le type de la source là où il la connaît
   * (le tour des PNJ, les monstres à la table) ; inconnu, la condition est fausse.
   */
  | { op: "save_vs_creature_type"; types: string[] }
  /**
   * V4-95 (Armure démoniaque) — la cible de l'attaque est de l'un de ces types ou sous-types (clés du SRD :
   * `fiend`, `demon`). Le serveur lit le bloc de stats de la cible ; inconnu, la condition est fausse.
   */
  | { op: "target_creature_type"; types: string[] }
  /**
   * V4-107 (B5) — la cible porte l'effet qui dure `key` (son `id` dans la fiche)
   * que le porteur lui a posé : la Marque du chasseur, le Maléfice. Plus précis
   * que la situation `target_marked_by_self`, qui vaut pour n'importe quelle marque.
   */
  | { op: "target_bears_effect"; key: string }
  /**
   * V4-173 — le porteur a cette règle (une clé de `has_feature`, option comprise : `choice:<clé>=<option>`).
   * Figée au calcul de la fiche (`figerAptitudes`) : Tueur implacable change le dé de la Marque du chasseur.
   * Non figée (un PNJ qui porte la Marque), elle est fausse.
   */
  | { op: "has_feature"; key: string };

export const zModifierCondition: z.ZodType<ModifierCondition> = z.lazy(() =>
  z.union([
    z.object({ op: z.literal("and"), args: z.array(zModifierCondition).min(1).max(6) }),
    z.object({ op: z.literal("or"), args: z.array(zModifierCondition).min(1).max(6) }),
    z.object({ op: z.literal("not"), args: z.tuple([zModifierCondition]) }),
    z.object({ op: z.literal("has_condition"), who: z.enum(["self", "target"]), key: z.string().min(1).max(40) }),
    z.object({ op: z.literal("situation"), key: z.enum(SITUATIONS) }),
    z.object({ op: z.literal("save_vs_condition"), key: z.string().min(1).max(40) }),
    z.object({ op: z.literal("save_vs_creature_type"), types: z.array(z.string().min(1).max(40)).min(1).max(14) }),
    z.object({ op: z.literal("target_creature_type"), types: z.array(z.string().min(1).max(40)).min(1).max(14) }),
    z.object({ op: z.literal("target_bears_effect"), key: z.string().min(1).max(60) }),
    z.object({ op: z.literal("has_feature"), key: z.string().min(1).max(120) }),
  ]),
);

/**
 * V4-106 : une condition ne vaut que pour un jet (attaque, dégâts, sauvegarde, test) ; la CA ou la vitesse se calculent une fois pour toutes.
 * V4-133 : et pour une défense aux dégâts (`resist.`, `vulnerable.`, `immune.`), lue quand les dégâts s'appliquent (`defensesEnSituation`).
 */
export function isSituationalTarget(target: string): boolean {
  return isRollTarget(target) || target === "initiative" || /^(resist|vulnerable|immune)\./.test(target);
}

export const zModifier = z
  .object({
    target: z.string(),
    op: z.enum(["add", "set", "min", "max", "advantage", "disadvantage", "proficiency", "expertise", "half_proficiency"]),
    /** V3.1-155 (ADR 0074) : un nombre, ou une formule (`max(1, {ability.cha})`, `1d4`), évaluée par `characterSheet()`. */
    value: z.union([z.number(), zFormulaNode]).optional(),
    /** V3.1-121 : `value` est par niveau de personnage (Ténacité naine : +1 PV max par niveau). */
    per_level: z.boolean().optional(),
    /** V3.1-168 (ADR 0077) : ne s'applique que si l'équipement le permet (Défense sans armure, fin de la Rage en armure lourde). */
    when: zEquipmentCondition.optional(),
    /** V4-130 (Champion primitif) : une hausse de caractéristique (`ability.<car>`) jusqu'à ce plafond, au-delà de celui du ruleset. */
    cap: z.number().int().min(1).max(30).optional(),
    /** V4-106 (E6, E7) : ne s'applique que dans cette situation (allié au contact de la cible, sauvegarde contre un sort…), lue au jet. */
    if: zModifierCondition.optional(),
    /** V4-107 : le type des dégâts EN PLUS que ce modificateur ajoute (Marque du chasseur : force), lancés et appliqués à part. Absent : ceux du jet. */
    damage_type: z.string().min(1).max(30).optional(),
  })
  .superRefine((m, ctx) => {
    if (m.damage_type !== undefined && !(m.target === "damage" || m.target.startsWith("damage."))) {
      ctx.addIssue({ code: "custom", message: `Un type de dégâts ne se donne qu'à des dégâts : pas à « ${m.target} ».` });
    }
    if (m.cap !== undefined && !m.target.startsWith("ability.")) ctx.addIssue({ code: "custom", message: "Un plafond ne se dit que d'une caractéristique." });
    if (m.if !== undefined && !isSituationalTarget(m.target)) {
      ctx.addIssue({ code: "custom", message: `Une situation ne s'applique qu'à un jet (attaque, dégâts, sauvegarde, test) ou à une défense aux dégâts : pas à « ${m.target} ».` });
    }
    // V4-195 : la réduction d'un dé (Résistance, `damage_reduction.<type>`) porte aussi un dé, lancé au coup.
    if (m.value !== undefined && typeof m.value !== "number" && containsDice(m.value) && !isRollTarget(m.target) && !m.target.startsWith("damage_reduction.")) {
      ctx.addIssue({ code: "custom", message: `Un dé ne s'ajoute qu'à un jet (attaque, dégâts, sauvegarde, test) : pas à « ${m.target} ».` });
    }
  });
export type Modifier = z.infer<typeof zModifier>;

export const zLocalized = z.record(z.string(), z.string());
export type Localized = z.infer<typeof zLocalized>;

/**
 * V3.1-168 (ADR 0077) — une aura : des modificateurs pour ceux que couvre son
 * rayon, selon leur camp, tant que sa source ne porte aucun des états de
 * `unless_conditions`. Ses formules se lisent avec les nombres de la SOURCE.
 */
export const zAura = z.object({
  radius: z.number().positive().max(300),
  affects: z.enum(["allies", "enemies", "all"]),
  self: z.boolean(),
  unless_conditions: z.array(z.string().min(1)).optional(),
  /** V4-152 : l'aura ne s'allume que tant que sa source porte l'un de ces états (Châtiment de protection : sa marque). */
  while_conditions: z.array(z.string().min(1)).optional(),
  /** V4-197 : le rayon suit celui de l'aura de cette autre règle du personnage, retouches comprises (l'Aura de protection). */
  radius_of: z.string().min(1).optional(),
  modifiers: z.array(zModifier),
});
export type Aura = z.infer<typeof zAura>;

/**
 * V3.1-168 (ADR 0077) — une retouche d'une règle par une autre ; `field` est pris dans une liste fermée (V4-70 : `activation.<id>.effects`, des effets ajoutés).
 * V4-197 (Implacable) : `activations.relief`, une jumelle sans coût de chaque activation qui paie une ressource (`patches.ts`).
 * V4-197 (Maléfice occulte) : `durable_effects`, des effets qui durent ajoutés à la règle visée (`{ append: [...] }`).
 */
export const zPatch = z.object({
  rule: z.string().min(1),
  field: z.string().regex(/^(aura\.radius|resource\.[a-z0-9_-]+\.recharge|durable_effect\.[a-z0-9_-]+\.(duration|modifiers|frozen_modifiers|zone_size|token_grants)|activation\.[a-z0-9_-]+\.(range|effects|variants|removable_conditions|roll_operations|temp_hp|follow_up)|activations\.relief|durable_effects)$/),
  value: z.union([z.number(), z.string(), z.record(z.string(), z.unknown())]),
});
export type Patch = z.infer<typeof zPatch>;
