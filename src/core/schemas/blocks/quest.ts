import { z } from "zod";
import { zObjetFait } from "../../butin/recette";
import { zBlockReference } from "./reference";

/**
 * Bloc `quest` (V2-H4, specs/wiki-blocs.md §5) : le squelette narratif
 * d'une campagne. Recompenses et prerequis sont du texte libre pouvant
 * referencer une entite (meme primitive que les objectifs) — decision
 * explicite : pas de graphe de dependances entre quetes (une quete qui en
 * bloque une autre), non demande par le ticket et non trivial a arbitrer
 * (cycle, etat partiel). A construire le jour ou un cas concret l'exige.
 */
export const QUEST_STATES = ["not_started", "in_progress", "succeeded", "failed", "abandoned"] as const;
export type QuestState = (typeof QUEST_STATES)[number];

/**
 * V3.2-95, V4-24 (ADR 0128, ADR 0148) — le fait qui coche une étape : le
 * moteur le constate seul, à chaque tour. Facultatif : une étape sans
 * vérification (convaincre, enquêter…) se coche à la main.
 *
 * Un bloc de quête se lit dans le wiki : une vérification ne porte jamais un
 * secret du MJ. L'intrigue et la menace n'y sont que par leur graine, jamais
 * par le nom ni la fiche de qui les mène.
 */
export const zQuestCheck = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("have_item"), name: z.string().trim().min(1).max(80) }),
  z.object({ kind: z.literal("npc_dead"), entity_id: z.string().min(1) }),
  z.object({ kind: z.literal("reach_location"), entity_id: z.string().min(1) }),
  /** Le personnage a parlé à cette personne. */
  z.object({ kind: z.literal("talked_to"), entity_id: z.string().min(1) }),
  /** Le personnage lui a donné cet objet, sorti de son sac. */
  z.object({ kind: z.literal("item_given"), name: z.string().trim().min(1).max(80), entity_id: z.string().min(1) }),
  /** La menace de cette graine n'a plus de source. */
  z.object({ kind: z.literal("threat_destroyed"), seed: z.number().int().nonnegative() }),
  /** L'intrigue de cette graine est déjouée, ou qui la menait est mort. */
  z.object({ kind: z.literal("intrigue_foiled"), seed: z.number().int().nonnegative() }),
  /** V4-353 — la bande (sur la carte) est dispersée, ou n'a plus son chef ; `strength` : ce qu'elle comptait quand la prime a été affichée. */
  z.object({ kind: z.literal("band_broken"), band: z.string().min(1).max(200), strength: z.number().int().nonnegative() }),
  /** V4-353 — le personnage est arrivé dans cette ville, avec ce qu'il y menait, ou en revient. */
  z.object({ kind: z.literal("convoy_arrived"), entity_id: z.string().min(1) }),
  /** V4-353 — il était encore dans cette ville ce jour-là : la garde a tenu. */
  z.object({ kind: z.literal("guard_held"), entity_id: z.string().min(1), day: z.number().int().min(1) }),
  /** V4-360 — il est descendu jusqu'à ce niveau de ce lieu (`lieu:…`). */
  z.object({ kind: z.literal("level_reached"), place: z.string().min(1).max(240), level: z.number().int().min(1).max(99) }),
]);
export type QuestCheck = z.infer<typeof zQuestCheck>;

const zQuestObjective = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  done: z.boolean(),
  ref: zBlockReference.optional(),
  check: zQuestCheck.optional(),
});
export type QuestObjective = z.infer<typeof zQuestObjective>;

const zQuestNote = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  ref: zBlockReference.optional(),
});
export type QuestNote = z.infer<typeof zQuestNote>;

/**
 * V3.2-94 (ADR 0128) — ce qu'une récompense remet, chiffré par le moteur
 * (règle 8) : des pièces, de l'XP ou un objet. Facultatif : une récompense
 * sans `grant` reste du texte, que le moteur ne remet pas. Aucun `__v` de
 * plus : le champ est facultatif, les blocs déjà écrits restent valides.
 */
export const zQuestGrant = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("coins"), coin: z.string().min(1).max(20), amount: z.number().int().positive().max(1_000_000) }),
  z.object({ kind: z.literal("xp"), amount: z.number().int().positive().max(1_000_000) }),
  z.object({
    kind: z.literal("item"),
    name: z.string().trim().min(1).max(80),
    /** V4-404 : un objet assemblé promis par une affiche, sa base et sa recette ; qui le promet en dit tout. */
    rule: z.string().min(1).max(120).optional(),
    made: zObjetFait.optional(),
  }),
]);
export type QuestGrant = z.infer<typeof zQuestGrant>;

const zQuestReward = zQuestNote.extend({ grant: zQuestGrant.optional() });
export type QuestReward = z.infer<typeof zQuestReward>;

export const zQuestBlockData = z.object({
  __v: z.literal(1),
  state: z.enum(QUEST_STATES),
  giver: zBlockReference.nullable().default(null),
  objectives: z.array(zQuestObjective),
  rewards: z.array(zQuestReward),
  prerequisites: z.array(zQuestNote),
  /** V3.2-95 — l'heure de jeu passée laquelle la quête échoue (`{ day, hour, minute }`). Absent : pas de délai. */
  deadline: z.object({ day: z.number().int().min(1), hour: z.number().int().min(0).max(23), minute: z.number().int().min(0).max(59) }).optional(),
});
export type QuestBlockData = z.infer<typeof zQuestBlockData>;
