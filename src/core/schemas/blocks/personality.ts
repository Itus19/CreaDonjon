import { z } from "zod";
import { PERSONALITY_POLE_KEYS } from "@/src/core/psyche/keys";
import { MOTIVES } from "@/src/core/psyche/motives";
import { INTEREST_KEYS, INTEREST_POSTURES, interestsAsShown } from "@/src/core/psyche/interests";
import { EMPTY_ORIENTATION, zOrientation } from "@/src/core/psyche/orientation";
import { FACONS_DE_PRONONCER } from "@/src/core/plume/voix";
import { archetypeParCle } from "@/src/core/worldgen/archetypes";

/**
 * Bloc `personality` (V2-H1, specs/psyche-pnj.md §2) : le temperament d'une
 * entite qui decide, portee entite (pas campagne — « Bram est Bram
 * partout »). Les valeurs de `poles` sont l'etat courant, tenues a jour par
 * `personality_events` (journal en ajout seul, src/server/services/psyche.ts)
 * — jamais ecrites en dehors de ce chemin.
 */

const zPersonalityPole = z.object({
  key: z.enum(PERSONALITY_POLE_KEYS),
  value: z.number().int().min(-100).max(100),
  note: z.string().optional(),
});

/** Meme forme que `zSegmentVisibility` (src/core/schemas/entities/segments.ts) — dupliquee plutot qu'importee, `src/core/**` n'importe rien hors de lui-meme (CLAUDE.md regle 14). */
const zAspirationVisibility = z
  .object({
    level: z.enum(["public", "players", "gm", "campaign", "user", "private"]),
    scopeId: z.string().nullable().default(null),
  })
  .refine((v) => (v.level === "campaign" || v.level === "user" ? v.scopeId !== null : v.scopeId === null), {
    message: "campaign/user necessitent un scopeId ; les autres niveaux n'en veulent pas.",
  });

const zAspiration = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  horizon: z.enum(["life", "arc", "session"]),
  intensity: z.number().int().min(1).max(3),
  visibility: zAspirationVisibility.default({ level: "public", scopeId: null }),
});

const zPole100 = z.number().int().min(-100).max(100);

/**
 * V3.2-40 — un centre d'intérêt (specs/vie-du-monde.md §10.2). Seules les
 * valeurs non nulles sont stockées. `shown` et `posture` sont écrits par le
 * moteur (`applyFacades`, src/core/psyche/facade.ts) à l'enregistrement du
 * bloc, d'après la norme de la ville ; la valeur vécue ne part jamais à un
 * lecteur qui n'est pas MJ (règle 5).
 */
const zInterest = z.object({
  key: z.enum(INTEREST_KEYS),
  value: zPole100.refine((v) => v !== 0, "Un intérêt à zéro ne se stocke pas (indifférence)."),
  shown: zPole100.nullable().optional(),
  posture: z.enum(INTEREST_POSTURES).nullable().optional(),
});

export const INTIMACY_SITUATIONS = ["single", "couple", "married", "widowed"] as const;

/**
 * V3.2-40 — la facette facultative `intimacy` (§10.1). Le partenaire, quand
 * il existe, est une relation (`married_to`, `partner_of`), pas un champ.
 * Le désir n'est pas ici : c'est l'intérêt « sexualité ».
 */
const zIntimacy = z.object({
  /** V3.2-65 — l'orientation : vide par défaut, tirée à graine fixe quand le moteur en a besoin (`orientation.ts`). */
  orientation: zOrientation.default(EMPTY_ORIENTATION),
  situation: z.enum(INTIMACY_SITUATIONS).nullable().default(null),
  /** − pudeur, + liberté. */
  modesty: zPole100.default(0),
  /** − engagement, + légèreté. */
  commitment: zPole100.default(0),
  /** V3.2-135 — sa propre nudité : − gêne, + aisance (devant des personnes nues comme habillées). */
  nudity_self: zPole100.default(0),
  /** V3.2-135 — la nudité des autres : − surprise, + habitude. Oriente le récit (V3.2-137). */
  nudity_seen: zPole100.default(0),
});

export const zPersonalityBlockData = z.object({
  __v: z.literal(1),
  poles: z.array(zPersonalityPole),
  priority: z.array(z.enum(PERSONALITY_POLE_KEYS)).default([]),
  aspirations: z.array(zAspiration).default([]),
  /** V3.2-108 : le motif fermé que lit le casting des intrigues (specs/intrigues.md §3). Facultatif, donc sans changement de version. */
  motive: z.enum(MOTIVES).nullable().default(null),
  /** V3.2-40 — facultatif, donc sans changement de version. */
  interests: z
    .array(zInterest)
    .max(INTEREST_KEYS.length)
    .refine((list) => new Set(list.map((i) => i.key)).size === list.length, "Un intérêt apparaît deux fois.")
    .default([]),
  intimacy: zIntimacy.nullable().default(null),
  /**
   * V3.2-37 : l'archétype de vie choisi à la main (clé de `src/core/worldgen/archetypes.ts`).
   * `null` : déduit du métier de l'infobox (`lifeArchetype.ts`). Facultatif, donc sans changement de version.
   */
  routine: z
    .string()
    .refine((k) => archetypeParCle(k) !== null, { message: "archétype de vie inconnu" })
    .nullable()
    .default(null),
  lines: z.array(z.string().min(1)).default([]),
  limits: z.array(z.string().min(1)).default([]),
  baseline: z
    .object({
      trust: z.number().int().min(-100).max(100),
      affinity: z.number().int().min(-100).max(100),
      respect: z.number().int().min(-100).max(100),
      fear: z.number().int().min(-100).max(100),
    })
    .default({ trust: 0, affinity: 0, respect: 0, fear: 0 }),
  speech: z
    .object({
      register: z.string().default(""),
      tics: z.array(z.string().min(1)).default([]),
      /** V4-309 : sa façon de prononcer ; `null` : rien de particulier. Facultatif, donc sans changement de version. */
      voice: z.enum(FACONS_DE_PRONONCER).nullable().default(null),
    })
    .default({ register: "", tics: [], voice: null }),
});
export type PersonalityBlockData = z.infer<typeof zPersonalityBlockData>;
export type PersonalityPole = z.infer<typeof zPersonalityPole>;
export type Aspiration = z.infer<typeof zAspiration>;
export type PersonalityIntimacy = z.infer<typeof zIntimacy>;

/**
 * V3.2-40 — ce qu'un lecteur qui n'est pas MJ reçoit des intérêts et de
 * l'intimité (règle 5) : les valeurs MONTRÉES, sans posture ; ni la
 * sexualité ni la facette `intimacy`, qu'une fiche lue hors partie ne peut
 * pas conditionner au réglage « Récit » (specs/vie-du-monde.md §10.1).
 */
export function personalityForNonGm(data: Pick<PersonalityBlockData, "interests">): Pick<PersonalityBlockData, "interests" | "intimacy"> {
  return { interests: interestsAsShown(data.interests).filter((i) => i.key !== "sexuality"), intimacy: null };
}
