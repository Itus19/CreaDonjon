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
  })
  .strict();
export type EquipmentCondition = z.infer<typeof zEquipmentCondition>;

/** V3.1-171 : l'arme du jet satisfait-elle `wielding` ? Sans condition : oui. Arme inconnue (`undefined`) : on ne refuse pas, le joueur tranche. */
export function wieldingAllows(wielding: EquipmentCondition["wielding"], properties: readonly string[] | undefined): boolean {
  if (wielding === undefined || properties === undefined) return true;
  const voulues = (Array.isArray(wielding) ? wielding : [wielding]).map((w) => w.toLowerCase());
  return properties.some((p) => voulues.includes(p.toLowerCase()));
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
  })
  .superRefine((m, ctx) => {
    if (m.cap !== undefined && !m.target.startsWith("ability.")) ctx.addIssue({ code: "custom", message: "Un plafond ne se dit que d'une caractéristique." });
    if (m.value !== undefined && typeof m.value !== "number" && containsDice(m.value) && !isRollTarget(m.target)) {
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
  modifiers: z.array(zModifier),
});
export type Aura = z.infer<typeof zAura>;

/** V3.1-168 (ADR 0077) — une retouche d'une règle par une autre ; `field` est pris dans une liste fermée (V4-70 : `activation.<id>.effects`, des effets ajoutés). */
export const zPatch = z.object({
  rule: z.string().min(1),
  field: z.string().regex(/^(aura\.radius|resource\.[a-z0-9_-]+\.recharge|durable_effect\.[a-z0-9_-]+\.(duration|modifiers)|activation\.[a-z0-9_-]+\.(range|effects|variants))$/),
  value: z.union([z.number(), z.string(), z.record(z.string(), z.unknown())]),
});
export type Patch = z.infer<typeof zPatch>;
