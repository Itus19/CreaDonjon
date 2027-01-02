import { z } from "zod";
import { CLES_DE_POUVOIR, ETATS_MAGIQUES, VERBES } from "../../rules/pouvoirsMagiques";
import { zEffect } from "../../rules/triggers";
import { TEINTES } from "../../nature/teintes";
import { DOMAINES } from "../../worldgen/doctrineFaits";
import { SPELL_DAMAGE_TYPES } from "./spellBlocks";

/**
 * V5-31 — ce qu'une compétence apporte à la magie composée
 * (`specs/regles-sans-classes.md` §7), dans le bloc `skill` de sa fiche. Les
 * éléments, les intentions, les mélanges et la table du contrecoup sont des
 * données du ruleset : rien d'eux n'est dans le code.
 */
export const SAUVEGARDES_DE_FOND = ["vigor", "reflexes", "will", "power"] as const;
/** V5-39 : les sorts du ruleset qu'elle porte, par leur clé, quand leur charge ne suffit pas à les ranger. */
const zSorts = z.array(z.string().min(1).max(120)).max(400).optional();
const zNature = z.object({
  /** Ses types de dégâts, le premier par défaut ; vide : il ne blesse pas. */
  damage: z.array(z.enum(SPELL_DAMAGE_TYPES)).max(4),
  /** La compétence de fond qui lui résiste. */
  save: z.enum(SAUVEGARDES_DE_FOND),
  /** Les pouvoirs qu'il ouvre. */
  opens: z.array(z.enum(CLES_DE_POUVOIR)).min(1).max(CLES_DE_POUVOIR.length),
  /** Les états qu'il impose ou qu'il lève. */
  conditions: z.array(z.enum(ETATS_MAGIQUES)).max(ETATS_MAGIQUES.length).optional(),
});
export type NatureMagique = z.infer<typeof zNature>;

export const zMagieDeCompetence = z.discriminatedUnion("kind", [
  zNature.extend({
    kind: z.literal("element"),
    spells: zSorts,
    /** V5-36 : la terre qui le nourrit : maudite, elle lui donne deux niveaux. */
    thrives: z.literal("cursed").optional(),
    /** Ce qu'il donne mêlé à un autre ; écrit sur l'un des deux seulement. */
    mixes: z.array(zNature.extend({ with: z.string().min(1).max(120), key: z.string().min(1).max(60), name: z.string().min(1).max(60) })).max(12).optional(),
  }),
  z.object({ kind: z.literal("intention"), verb: z.enum(VERBES), spells: zSorts }),
  z.object({
    kind: z.literal("well"),
    /** Le contrecoup : une table tirée (brique G4). Ses formules lisent `{overcast}`, les points au-dessus du plafond (un au moins). */
    backlash: zEffect.refine((e) => e.action === "roll_table", { message: "Le contrecoup est une table tirée." }),
    /** V5-39 : les sorts qui n'ont ni intention ni élément, et pourquoi : ils n'engagent que cette compétence. */
    apart: z.array(z.object({ spell: z.string().min(1).max(120), why: z.string().min(1).max(300) })).max(60).optional(),
  }),
  /** V5-34 : les prières que prêtent les dieux, par domaine ; `common` : celles de toute foi qui prie un dieu. */
  z.object({ kind: z.literal("faith"), common: z.array(z.string().min(1).max(120)).max(60), domains: z.partialRecord(z.enum(DOMAINES), z.array(z.string().min(1).max(120)).max(60)) }),
  /** V5-35 : les sorts que prête une puissance, selon ses natures ; `common` : ceux de tout pacte. */
  z.object({ kind: z.literal("pact"), common: z.array(z.string().min(1).max(120)).max(60), natures: z.partialRecord(z.enum(TEINTES), z.array(z.string().min(1).max(120)).max(60)) }),
]);
export type MagieDeCompetence = z.infer<typeof zMagieDeCompetence>;
export type ElementMagique = Extract<MagieDeCompetence, { kind: "element" }>;
export type Melange = NonNullable<ElementMagique["mixes"]>[number];
