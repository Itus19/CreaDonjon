import { z } from "zod";
import { WORLD_NOTE_ASPECTS } from "./npcPortrait";
import { QUEST_STAKES } from "../rules/soloQuests";

/** V3.2-94 — ce qui borne les quêtes d'un tour : les quêtes du wiki qu'un présent peut confier. */
export interface SoloNarrationQuestIds {
  offerableQuestIds?: string[];
  /** V3.2-95 — les étapes encore ouvertes des quêtes en cours, par leur repère court (« E1 ») : ce qui borne `quest_step`. */
  questStepIds?: string[];
  /** V3.2-112 — les intrigues que le personnage a touchées, par leur repère court (« I1 »), trois au plus : ce qui borne `intrigue_help`. */
  intrigueIds?: string[];
}

/**
 * V3-B2 (câblage de la narration) — Généralise `spikeSoloProposal.ts` (S2,
 * trois PNJ codés en dur, `zSpikeTurnProposal` figé sur leurs identifiants)
 * à un tour réel : le garde-fou anti-hallucination reste le même
 * (`npc_id` est un enum FERMÉ, jamais une chaîne libre), mais l'ensemble
 * varie d'un tour à l'autre — il vient des PNJ réellement présents dans la
 * scène (V3-B3, `buildSoloTurnContext`), pas d'une liste figée au code.
 *
 * Sans PNJ présent, `npc_reaction` disparaît du schéma plutôt que
 * d'accepter un enum vide (`z.enum` refuse une liste vide) — cohérent avec
 * la scène : personne à qui faire réagir.
 *
 * **V3-C3 — `world_note` suit le MÊME garde-fou**, sur un enum séparé
 * (`knownEntityIds` : le lieu et les PNJ RÉELS de la scène, jamais une
 * esquisse — elle n'a pas de fiche à enrichir). Une suggestion rédactionnelle
 * n'est jamais écrite directement : elle devient une ligne `ai_proposals`
 * `pending`, relue par un humain (V1-F3, `applyAiProposal`/`rejectAiProposal`,
 * `src/server/services/aiProposals.ts`).
 */

/**
 * Une seule FORME de retour quels que soient les PNJ presents (`npc_reaction`
 * toujours present dans le type, jamais une union conditionnelle) : sinon
 * chaque appelant devrait re-etablir lui-meme, a la lecture, quelle forme il
 * a reçue — la meme classe de bogue que deviner un type au lieu de le
 * verifier. La fermeture reelle de l'enum, elle, reste conditionnelle
 * (`z.enum` refuse une liste vide) ; `superRefine` rejette explicitement
 * toute `npc_reaction` quand `npcIds` est vide, plutot que de laisser Zod
 * ignorer silencieusement une cle inconnue.
 */
export function soloNarrationSchema(npcIds: string[], knownEntityIds: string[] = [], quests: SoloNarrationQuestIds = {}) {
  const npcIdSet = new Set(npcIds);
  const offerableSet = new Set(quests.offerableQuestIds ?? []);
  const stepSet = new Set(quests.questStepIds ?? []);
  const intrigueSet = new Set(quests.intrigueIds ?? []);
  const knownEntityIdSet = new Set(knownEntityIds);
  return z
    .object({
      /** V3.2-17 — 1 800 caractères : deux paragraphes, pour une activité longue racontée en accéléré. */
      narration: z.string().min(1).max(3000),
      npc_reaction: z.object({ npc_id: z.string().min(1), text: z.string().min(1).max(400) }).optional(),
      /** V3-C3 — une suggestion redactionnelle, jamais ecrite directement : elle passe par `ai_proposals`, en attente d'une relecture humaine. */
      // V3.2-54 : `aspect` range la note dans le bon bloc (apparence, détail caché, récit) ; une valeur hors liste vaut « récit ».
      world_note: z
        .object({ entity_id: z.string().min(1), text: z.string().min(1).max(400), aspect: z.enum(WORLD_NOTE_ASPECTS).optional().catch(undefined) })
        .optional(),
      /** V3.2-94 — un PNJ présent confie une tâche : le moteur valide (`offrirQuete`), crée la quête et chiffre l'XP selon l'enjeu. */
      new_quest: z
        .object({
          giver_id: z.string().min(1),
          title: z.string().trim().min(1).max(80),
          objectives: z.array(z.object({ text: z.string().trim().min(1).max(200), item: z.string().trim().min(1).max(80).optional() })).min(1).max(5),
          stakes: z.enum(QUEST_STAKES),
        })
        .optional(),
      /** V3.2-116 — une quête lue sur une annonce (guilde, mairie, panneau) : pas de donneur, le moteur fixe l'XP et la somme affichée. */
      notice_quest: z
        .object({
          title: z.string().trim().min(1).max(80),
          objectives: z.array(z.object({ text: z.string().trim().min(1).max(200), item: z.string().trim().min(1).max(80).optional() })).min(1).max(5),
          stakes: z.enum(QUEST_STAKES),
        })
        .optional(),
      /** V3.2-94 — une quête écrite dans le wiki que son donneur, présent, confie. */
      quest_offer: z.object({ quest_id: z.string().min(1) }).optional(),
      /** V3.2-95 — le récit vient d'accomplir une étape d'une quête en cours ; le moteur vérifie (`verifierEtape`) avant de la cocher. */
      quest_step: z.object({ step_id: z.string().min(1) }).optional(),
      /** V3.2-112 — le récit montre le personnage servir sciemment une intrigue qu'il a touchée ; le moteur la fait avancer plus tôt. */
      intrigue_help: z.object({ intrigue_id: z.string().min(1) }).optional(),
    })
    .strict()
    .superRefine((value, ctx) => {
      if (value.npc_reaction) {
        if (npcIdSet.size === 0) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["npc_reaction"], message: "aucun PNJ present, aucune reaction possible" });
        } else if (!npcIdSet.has(value.npc_reaction.npc_id)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["npc_reaction", "npc_id"], message: "identifiant de PNJ inconnu — jamais invente" });
        }
      }
      if (value.new_quest && !npcIdSet.has(value.new_quest.giver_id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["new_quest", "giver_id"], message: "donneur absent de la scene — jamais invente" });
      }
      if (value.quest_step && !stepSet.has(value.quest_step.step_id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["quest_step", "step_id"], message: "etape hors des etapes ouvertes — jamais inventee" });
      }
      if (value.intrigue_help && !intrigueSet.has(value.intrigue_help.intrigue_id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["intrigue_help", "intrigue_id"], message: "intrigue hors des intrigues touchees — jamais inventee" });
      }
      if (value.quest_offer && !offerableSet.has(value.quest_offer.quest_id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["quest_offer", "quest_id"], message: "quete hors des quetes a confier — jamais inventee" });
      }
      if (value.world_note) {
        if (knownEntityIdSet.size === 0) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["world_note"], message: "aucune entite connue de ce tour, aucune suggestion possible" });
        } else if (!knownEntityIdSet.has(value.world_note.entity_id)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["world_note", "entity_id"], message: "identifiant d'entite inconnu — jamais invente" });
        }
      }
    });
}
export type SoloNarrationProposal = z.infer<ReturnType<typeof soloNarrationSchema>>;

export function soloNarrationToolSchema(npcIds: string[], knownEntityIds: string[] = [], quests: SoloNarrationQuestIds = {}) {
  const offerableQuestIds = quests.offerableQuestIds ?? [];
  const questStepIds = quests.questStepIds ?? [];
  const intrigueIds = quests.intrigueIds ?? [];
  return {
    type: "object",
    properties: {
      narration: {
        type: "string",
        description:
          "La narration en francais, a la deuxieme personne (tu) : deux a trois phrases pour un echange, un a deux paragraphes pour une activite longue ou un lieu nouveau. Jamais de calcul ni de jet",
      },
      ...(npcIds.length > 0
        ? {
            npc_reaction: {
              type: "object",
              description: "Optionnel : un PNJ present dit quelque chose qui apporte a la scene. Obligatoire quand le joueur lui pose une question directe ; sinon laisse-le vide si un geste suffit",
              properties: {
                npc_id: { type: "string", enum: npcIds, description: "Identifiant EXACT d'un PNJ present, jamais invente" },
                text: { type: "string", description: "Ce que dit le PNJ, au discours direct, avec ses propres mots (une a deux phrases, sans guillemets)" },
              },
              required: ["npc_id", "text"],
            },
          }
        : {}),
      ...(knownEntityIds.length > 0
        ? {
            world_note: {
              type: "object",
              description:
                "Optionnel : une phrase a suggerer pour enrichir la fiche d'un lieu ou d'un PNJ REELLEMENT dans ce tour — jamais applique directement, un humain la relira.",
              properties: {
                entity_id: { type: "string", enum: knownEntityIds, description: "Identifiant EXACT d'une entite de ce tour, jamais invente" },
                text: { type: "string", description: "La phrase suggeree, un seul fait" },
                aspect: {
                  type: "string",
                  enum: ["apparence", "cache", "recit"],
                  description:
                    "apparence : ce qu'on voit du PNJ (physique, vetements, objet porte) ; cache : un detail physique ou un objet que le personnage ne voit pas encore ; recit : tout le reste (habitude, fait, lieu)",
                },
              },
              required: ["entity_id", "text"],
            },
          }
        : {}),
      ...(npcIds.length > 0
        ? {
            new_quest: {
              type: "object",
              description:
                "Optionnel : un PNJ present confie au personnage une vraie tache (retrouver, livrer, escorter, enqueter). Le moteur cree la quete et fixe l'XP ; le joueur l'acceptera ou non. Jamais de somme ni de recompense chiffree.",
              properties: {
                giver_id: { type: "string", enum: npcIds, description: "Identifiant EXACT du PNJ qui confie la tache, jamais invente" },
                title: { type: "string", description: "Titre court de la quete, en francais (ex: \"L'anneau de Mira\")" },
                objectives: {
                  type: "array",
                  description: "Une a cinq etapes concretes, dans l'ordre",
                  items: {
                    type: "object",
                    properties: {
                      text: { type: "string", description: "L'etape (ex: \"Retrouver l'anneau\", \"Le rapporter a Mira\")" },
                      item: { type: "string", description: "Optionnel : l'objet que le personnage doit avoir pour que l'etape soit faite, en un ou deux mots (ex: \"anneau\")" },
                    },
                    required: ["text"],
                  },
                },
                stakes: { type: "string", enum: [...QUEST_STAKES], description: "L'enjeu : modeste (une course). Le moteur ramene toute quete libre a modeste ; les enjeux serieux et grands naissent de ses intrigues" },
              },
              required: ["giver_id", "title", "objectives", "stakes"],
            },
          }
        : {}),
      notice_quest: {
        type: "object",
        description:
          "Optionnel, rare : le personnage lit une annonce affichee (guilde, mairie, panneau du village) qui offre un travail. Le moteur cree la quete, fixe l'XP et la somme promise. Jamais de somme dans ta narration : dis seulement qu'une recompense est promise.",
        properties: {
          title: { type: "string", description: "Titre court de l'annonce, en francais (ex: \"Loups au moulin\")" },
          objectives: {
            type: "array",
            description: "Une a cinq etapes concretes, dans l'ordre",
            items: {
              type: "object",
              properties: {
                text: { type: "string", description: "L'etape" },
                item: { type: "string", description: "Optionnel : l'objet a rapporter, en un ou deux mots" },
              },
              required: ["text"],
            },
          },
          stakes: { type: "string", enum: [...QUEST_STAKES], description: "L'enjeu : modeste. Le moteur ramene toute quete libre a modeste" },
        },
        required: ["title", "objectives", "stakes"],
      },
      ...(questStepIds.length > 0
        ? {
            quest_step: {
              type: "object",
              description: "Optionnel : ta narration montre le personnage accomplir une etape d'une quete en cours (quetes-en-cours). Le moteur verifie avant de la cocher.",
              properties: { step_id: { type: "string", enum: questStepIds, description: "Le repere EXACT de l'etape (ex: E1)" } },
              required: ["step_id"],
            },
          }
        : {}),
      ...(intrigueIds.length > 0
        ? {
            intrigue_help: {
              type: "object",
              description:
                "Optionnel et rare : ta narration montre le personnage servir SCIEMMENT une intrigue de la partie reservee au MJ (reperes [I1], [I2], [I3]) : il aide l'instigateur, livre la cible, cache une preuve. Le moteur fait avancer l'intrigue plus tot. Jamais pour une simple rencontre.",
              properties: { intrigue_id: { type: "string", enum: intrigueIds, description: "Le repere EXACT de l'intrigue (ex: I1)" } },
              required: ["intrigue_id"],
            },
          }
        : {}),
      ...(offerableQuestIds.length > 0
        ? {
            quest_offer: {
              type: "object",
              description: "Optionnel : le donneur present confie une quete de quetes-a-confier. A la place de new_quest.",
              properties: { quest_id: { type: "string", enum: offerableQuestIds, description: "Identifiant EXACT d'une quete de quetes-a-confier" } },
              required: ["quest_id"],
            },
          }
        : {}),
    },
    required: ["narration"],
  } as const;
}
