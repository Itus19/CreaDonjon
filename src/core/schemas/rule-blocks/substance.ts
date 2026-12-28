import { z } from "zod";
import { zEffectPayload } from "./effectVocabulary";

/**
 * V4-218 — les substances et la dépendance, en données d'un ruleset. Le moteur
 * n'en fixe aucun chiffre : sans la fiche `dependence`, rien n'installe de
 * dépendance ; sans la fiche d'une substance, la prendre n'est pas une règle.
 */
export const DEPENDENCE_DEGREES = ["mild", "moderate", "severe"] as const;
export type DependenceDegree = (typeof DEPENDENCE_DEGREES)[number];

const zAbility = z.enum(["str", "dex", "con", "int", "wis", "cha"]);
const zDc = z.number().int().min(1).max(30);

/** Le bloc `substance` d'un objet : une dose de quelque chose du catalogue `data/nature/substances.json`. */
export const zSubstanceBlockData = z
  .strictObject({
    substance: z.string().regex(/^[a-z]+(_[a-z]+)*$/),
    /** `none` : elle a des effets, jamais de dépendance. */
    degree: z.enum([...DEPENDENCE_DEGREES, "none"]),
    /** Le DD de base de cette substance, quand il n'est pas celui de son degré. */
    dc: zDc.optional(),
    /** La caractéristique dont les tests souffrent pendant le manque, quand le degré donne un désavantage. */
    withdrawal_ability: zAbility.optional(),
    /** Le lot en gros (`trade_good`) d'où l'on tire des doses, et combien. */
    lot: z.strictObject({ trade_good: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), doses: z.number().int().min(1).max(2000) }).optional(),
    /** Un poison du SRD qu'une dose fait courir (datura, belladone). */
    poison: z.string().min(1).optional(),
    /** Ce que fait une dose à qui la prend. */
    effect: zEffectPayload.optional(),
  })
  .refine((s) => s.degree !== "mild" || s.withdrawal_ability !== undefined, { path: ["withdrawal_ability"], message: "une dépendance légère dit quelle caractéristique souffre du manque" });
export type SubstanceBlockData = z.infer<typeof zSubstanceBlockData>;

const zDegree = z.strictObject({
  dc: zDc,
  /** La première prise de la fenêtre qui demande une sauvegarde : jamais la première tout court. */
  first_save_at: z.number().int().min(2).max(20),
  /** Les jours sans prise avant le premier jet du manque. */
  delay_days: z.number().int().min(1).max(30),
  successes: z.number().int().min(1).max(10),
  withdrawal: z.union([
    z.strictObject({ kind: z.literal("disadvantage") }),
    z.strictObject({ kind: z.literal("exhaustion"), levels: z.number().int().min(1).max(3), resists_rest: z.boolean() }),
  ]),
});

/** Le bloc `dependence` d'une fiche de règle : la table des degrés. */
export const zDependenceBlockData = z.strictObject({
  save: zAbility,
  window_days: z.number().int().min(1).max(60),
  /** Ce que chaque prise de trop ajoute au DD, et ce que chaque jour sans prise en retire. */
  dc_per_dose: z.number().int().min(0).max(10),
  dc_per_day: z.number().int().min(0).max(10),
  /** Le test de Médecine d'une personne qui soigne. */
  care_dc: zDc,
  degrees: z.strictObject({ mild: zDegree, moderate: zDegree, severe: zDegree }),
});
export type DependenceBlockData = z.infer<typeof zDependenceBlockData>;
