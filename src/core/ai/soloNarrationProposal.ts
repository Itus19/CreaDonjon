import { z } from "zod";
import { ELAPSED_CHOICES } from "../rules/elapsed";
import { WORLD_NOTE_ASPECTS } from "./npcPortrait";
import { CHECK_TIERS } from "../rules/checkDifficulty";
import { NPC_CHECK_ACTION_KEYS } from "../rules/npcRolls";
import { QUEST_STAKES } from "../rules/soloQuests";
import { RENDEZ_VOUS_HEURES_MAX, RENDEZ_VOUS_JOURS_MAX, zRendezVousPropose } from "../worldgen/agenda";
import { zTemoignagePropose } from "../worldgen/testimony";
import { FACADE_CHOIX } from "../psyche/attitudeFacade";
import { RELATIONSHIP_AXIS_KEYS } from "../psyche/keys";
import { OBSERVATION_KINDS } from "../rules/observations";
import { AMPLEURS_DU_GESTE, RESSENTIS_PAR_TOUR, SENS_DU_GESTE } from "../psyche/ressentiDuGeste";
import { DEED_KINDS } from "../reputation/natures";

/** V3.2-94 — ce qui borne les quêtes d'un tour : les quêtes du wiki qu'un présent peut confier. */
export interface SoloNarrationQuestIds {
  offerableQuestIds?: string[];
  /** V3.2-95 — les étapes encore ouvertes des quêtes en cours, par leur repère court (« E1 ») : ce qui borne `quest_step`. */
  questStepIds?: string[];
  /** V3.2-112 — les intrigues que le personnage a touchées, par leur repère court (« I1 »), trois au plus : ce qui borne `intrigue_help`. */
  intrigueIds?: string[];
  /** V3.2-32 — les lieux où un présent peut se donner rendez-vous (le lieu courant et les lieux accessibles) : ce qui borne `schedule`. */
  schedulePlaceIds?: string[];
  /** V3.2-38 — les absents de la ville dont un présent peut parler (repère du tour) : ce qui borne `testimony`. */
  absentIds?: string[];
  /** V3.2-171 — dans la rue, les tronçons voisins du tronçon courant : ce qui borne `walk_street`. */
  streetIds?: string[];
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
export function soloNarrationSchema(npcIds: string[], knownEntityIds: string[] = [], moveTargetIds: string[] = [], quests: SoloNarrationQuestIds = {}) {
  const npcIdSet = new Set(npcIds);
  const offerableSet = new Set(quests.offerableQuestIds ?? []);
  const stepSet = new Set(quests.questStepIds ?? []);
  const intrigueSet = new Set(quests.intrigueIds ?? []);
  const knownEntityIdSet = new Set(knownEntityIds);
  const moveTargetIdSet = new Set(moveTargetIds);
  return z
    .object({
      /** V3.2-17 — 1 800 caractères : deux paragraphes, pour une activité longue racontée en accéléré. */
      narration: z.string().min(1).max(3000),
      npc_reaction: z.object({ npc_id: z.string().min(1), text: z.string().min(1).max(400) }).optional(),
      /** V3-C2 — jamais un nom : un ROLE seulement, le generateur tire l'identite. */
      new_character: z.object({ role: z.string().min(1).max(200) }).optional(),
      /** V3-C3 — une suggestion redactionnelle, jamais ecrite directement : elle passe par `ai_proposals`, en attente d'une relecture humaine. */
      // V3.2-54 : `aspect` range la note dans le bon bloc (apparence, détail caché, récit) ; une valeur hors liste vaut « récit ».
      world_note: z
        .object({ entity_id: z.string().min(1), text: z.string().min(1).max(400), aspect: z.enum(WORLD_NOTE_ASPECTS).optional().catch(undefined) })
        .optional(),
      /** V3.2-54 — un objet que la narration met dans les mains d'un PNJ présent ; le moteur décide s'il entre dans son inventaire (`itemFromNarration`). */
      npc_item: z.object({ npc_id: z.string().min(1), name: z.string().trim().min(1).max(80) }).optional(),
      /** V3.2-128 — une sortie ou un objet que la narration montre dans la pièce et que le plan n'a pas : le moteur le juge (`jugerDetailDeLaPiece`). Une forme fausse est ignorée. */
      room_feature: z.object({ kind: z.enum(["exit", "object"]), name: z.string().trim().min(1).max(80) }).optional().catch(undefined),
      /** V3.2-52 — un PNJ présent tente une action incertaine, choisie dans une liste fermée avec son palier ; le moteur lance le dé (`jouerJetDePnj`). */
      npc_check: z
        .object({ npc_id: z.string().min(1), action: z.enum(NPC_CHECK_ACTION_KEYS), tier: z.enum(CHECK_TIERS), target: z.enum(["pc"]).optional().catch(undefined) })
        .optional(),
      /** V3.2-80 — un PNJ présent raconte à un autre ce qu'il sait du personnage ; le moteur copie ce savoir (`shareNpcKnowledge`). */
      npc_share: z.object({ from_npc: z.string().min(1), to_npc: z.string().min(1) }).optional(),
      /** V3.2-80 — un PNJ présent répand une rumeur sur le personnage ; le moteur la retient comme fausse (`spreadRumour`). */
      npc_rumour: z.object({ npc_id: z.string().min(1), claim: z.string().trim().min(1).max(300) }).optional(),
      /**
       * V3.2-15 (ADR 0111) — un PNJ présent se met à feindre envers le personnage, ou cesse de feindre.
       * Une bande nommée, jamais un nombre : le moteur pose le chiffre (`validerFacadeProposee`).
       * Une forme fausse est ignorée : la narration reste bonne, la façade ne bouge pas.
       */
      npc_facade: z.object({ npc_id: z.string().min(1), axis: z.enum(RELATIONSHIP_AXIS_KEYS), shows: z.enum(FACADE_CHOIX) }).optional().catch(undefined),
      /**
       * V3.2-64 — ce que la narration montre d'un présent : sa façon de parler, une émotion visible.
       * Le moteur les confronte au wiki (`src/server/services/observations.ts`). Une forme fausse est ignorée.
       */
      /**
       * V3.2-154 — un présent confie une aspiration, une ligne ou une limite que les secrets du MJ lui donnent,
       * citée par son repère. Le moteur juge le repère contre sa fiche (`jugerAveu`) ; une forme fausse est ignorée.
       */
      npc_confide: z.object({ npc_id: z.string().min(1), ref: z.string().trim().min(1).max(80) }).optional().catch(undefined),
      /** V3.2-169 — un présent raconte au personnage ce qu'on dit de lui ; le moteur vérifie qu'il l'a vraiment entendu (V3.2-168). */
      pc_hears_rumour: z.object({ npc_id: z.string().min(1) }).optional().catch(undefined),
      /** V3.2-170 — le surnom que la foule donne au personnage, et la nature de l'acte qui le justifie ; le moteur le juge (`jugerSurnomPropose`). */
      pc_title: z.object({ title: z.string().trim().min(3).max(60), deed_kind: z.enum(DEED_KINDS) }).optional().catch(undefined),
      /**
       * V3.2-157 — ce qu'un geste du personnage, vu par un présent, change à ce qu'il ressent envers lui :
       * un axe, un sens, une ampleur nommée, la cause en une phrase. Jamais un nombre : le moteur le pose
       * (`jugerRessentis`). Une forme fausse est ignorée : la narration reste bonne, rien ne bouge.
       */
      npc_feelings: z
        .array(
          z.object({
            npc_id: z.string().min(1),
            axis: z.enum(RELATIONSHIP_AXIS_KEYS),
            toward: z.enum(SENS_DU_GESTE),
            weight: z.enum(AMPLEURS_DU_GESTE),
            cause: z.string().trim().min(1).max(160),
          })
        )
        .max(RESSENTIS_PAR_TOUR)
        .optional()
        .catch(undefined),
      /**
       * V3.2-166 (ADR 0136) — un acte notable du personnage (voler, sauver, menacer…), dans une liste fermée, avec une
       * gravité nommée et la victime parmi les présents. Le moteur le juge (`jugerHautFaitPropose`) ; une forme fausse est ignorée.
       */
      pc_deed: z
        .object({ kind: z.enum(DEED_KINDS), gravity: z.enum(["mineur", "notable", "marquant"]).optional(), victim_id: z.string().min(1).optional() })
        .optional()
        .catch(undefined),
      observations: z
        .array(z.object({ npc_id: z.string().min(1), kind: z.enum(OBSERVATION_KINDS), text: z.string().trim().min(1).max(200) }))
        .max(3)
        .optional()
        .catch(undefined),
      /** V3.2-18 — une durée PROPOSÉE dans une liste fermée ; le moteur la borne (`minutesProposees`) et peut la refuser. */
      // ADR 0112, amendement du 26 novembre : une durée hors liste (une ellipse que l'IA tenterait
      // encore, « jusqu_au_matin ») est ignorée, pas fatale : la narration reste bonne, seul le temps ne passe pas.
      elapsed: z.object({ kind: z.enum(ELAPSED_CHOICES) }).optional().catch(undefined),
      /** V3.2-19 — un déplacement PROPOSÉ vers un lieu voisin fourni ; `with` : les PNJ présents qui suivent. Le moteur l'applique comme le panneau de scène. */
      move_to: z.object({ location_id: z.string().min(1), with: z.array(z.string().min(1)).max(10).optional() }).optional(),
      /** V3.2-171 — dans la rue, une flânerie PROPOSÉE vers un tronçon voisin fourni ; `with` : les PNJ présents qui suivent. Le moteur l'applique comme la phrase du joueur. */
      walk_street: z.object({ street_id: z.string().min(1), with: z.array(z.string().min(1)).max(10).optional() }).optional().catch(undefined),
      /** V3.2-19 — entrer dans une pièce du lieu, connue ou nouvelle ; le moteur contrôle le nom (`validerNouvellePiece`) avant de l'accepter. */
      enter_room: z.object({ name: z.string().trim().min(1).max(80), description: z.string().trim().max(600).optional() }).optional(),
      /** V3.2-19 — ressortir de la pièce, dans le lieu lui-même. */
      leave_room: z.boolean().optional(),
      /** V3.2-28 — les PNJ présents qui accompagnent le personnage quand il entre dans une pièce ou en ressort ; les autres restent où ils sont. */
      room_with: z.array(z.string().min(1)).max(10).optional(),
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
      /**
       * V3.2-32 — un présent dit qu'il sera ailleurs à une heure dite. La forme
       * seule est vérifiée ici, et une forme fausse est ignorée : la personne,
       * le lieu et le créneau, c'est le moteur qui les juge (`validerRendezVous`),
       * et un refus est consigné sans jeter la narration.
       */
      schedule: zRendezVousPropose.optional().catch(undefined),
      /**
       * V3.2-38 — un présent parle d'un absent de la ville. Une forme fausse est
       * ignorée ; l'informateur et l'absent, c'est le moteur qui les juge
       * (`validerTemoignage`), et ce qui est dit reste un témoignage attribué.
       */
      testimony: zTemoignagePropose.optional().catch(undefined),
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
      if (value.npc_item && !npcIdSet.has(value.npc_item.npc_id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["npc_item", "npc_id"], message: "identifiant de PNJ inconnu — jamais invente" });
      }
      if (value.npc_share) {
        for (const key of ["from_npc", "to_npc"] as const) {
          if (!npcIdSet.has(value.npc_share[key])) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["npc_share", key], message: "identifiant de PNJ inconnu — jamais invente" });
        }
      }
      if (value.npc_rumour && !npcIdSet.has(value.npc_rumour.npc_id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["npc_rumour", "npc_id"], message: "identifiant de PNJ inconnu — jamais invente" });
      }
      if (value.npc_facade && !npcIdSet.has(value.npc_facade.npc_id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["npc_facade", "npc_id"], message: "identifiant de PNJ inconnu — jamais invente" });
      }
      if (value.npc_confide && !npcIdSet.has(value.npc_confide.npc_id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["npc_confide", "npc_id"], message: "identifiant de PNJ inconnu — jamais invente" });
      }
      if (value.pc_hears_rumour && !npcIdSet.has(value.pc_hears_rumour.npc_id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["pc_hears_rumour", "npc_id"], message: "identifiant de PNJ inconnu — jamais invente" });
      }
      if (value.pc_deed?.victim_id !== undefined && !npcIdSet.has(value.pc_deed.victim_id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["pc_deed", "victim_id"], message: "identifiant de PNJ inconnu — jamais invente" });
      }
      for (const [i, f] of (value.npc_feelings ?? []).entries()) {
        if (!npcIdSet.has(f.npc_id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["npc_feelings", i, "npc_id"], message: "identifiant de PNJ inconnu — jamais invente" });
      }
      for (const [i, o] of (value.observations ?? []).entries()) {
        if (!npcIdSet.has(o.npc_id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["observations", i, "npc_id"], message: "identifiant de PNJ inconnu — jamais invente" });
      }
      if (value.npc_check && !npcIdSet.has(value.npc_check.npc_id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["npc_check", "npc_id"], message: "identifiant de PNJ inconnu — jamais invente" });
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
      for (const id of value.room_with ?? []) {
        if (!npcIdSet.has(id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["room_with"], message: "PNJ absent de la piece — jamais invente" });
      }
      if (value.walk_street) {
        if (!(quests.streetIds ?? []).includes(value.walk_street.street_id)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["walk_street", "street_id"], message: "rue hors des rues voisines — jamais inventee" });
        }
        for (const id of value.walk_street.with ?? []) {
          if (!npcIdSet.has(id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["walk_street", "with"], message: "PNJ absent de la scene — jamais invente" });
        }
      }
      if (value.move_to) {
        if (!moveTargetIdSet.has(value.move_to.location_id)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["move_to", "location_id"], message: "lieu hors des lieux accessibles — jamais invente" });
        }
        for (const id of value.move_to.with ?? []) {
          if (!npcIdSet.has(id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["move_to", "with"], message: "PNJ absent de la scene — jamais invente" });
        }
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

export function soloNarrationToolSchema(npcIds: string[], knownEntityIds: string[] = [], moveTargetIds: string[] = [], quests: SoloNarrationQuestIds = {}) {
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
      ...(npcIds.length > 0
        ? {
            npc_item: {
              type: "object",
              description:
                "Optionnel : ta narration montre un objet ordinaire tenu par un PNJ present (une chope, un torchon, une pipe). Jamais une arme, une armure ni un objet cache : le moteur les refuse.",
              properties: {
                npc_id: { type: "string", enum: npcIds, description: "Identifiant EXACT du PNJ, jamais invente" },
                name: { type: "string", description: "Le nom de l'objet, court, en francais (ex: \"dague\", \"chope d'etain\")" },
              },
              required: ["npc_id", "name"],
            },
          }
        : {}),
      ...(npcIds.length > 0
        ? {
            npc_check: {
              type: "object",
              description:
                "Optionnel : un PNJ present TENTE une action dont l'issue est incertaine (soulever un tonneau, s'enfuir en courant, resister a un poison). Arrete ta narration sur la tentative, sans dire si elle reussit : le moteur lance le de, et tu raconteras l'issue au tour suivant.",
              properties: {
                npc_id: { type: "string", enum: npcIds, description: "Identifiant EXACT du PNJ, jamais invente" },
                action: { type: "string", enum: [...NPC_CHECK_ACTION_KEYS], description: "Ce qu'il tente, dans la liste" },
                tier: { type: "string", enum: [...CHECK_TIERS], description: "La difficulte de la tache" },
                target: { type: "string", enum: ["pc"], description: "Optionnel : pc quand il jauge, observe ou fouille du regard le personnage joue (reperer, fouiller, jauger, soigner)" },
              },
              required: ["npc_id", "action", "tier"],
            },
            npc_share: {
              type: "object",
              description: "Optionnel : un PNJ present raconte a un autre PNJ present ce qu'il sait du personnage joue (secrets-du-mj). Le moteur transmet ce savoir, vrai ou faux.",
              properties: {
                from_npc: { type: "string", enum: npcIds, description: "Celui qui parle" },
                to_npc: { type: "string", enum: npcIds, description: "Celui qui ecoute" },
              },
              required: ["from_npc", "to_npc"],
            },
            npc_rumour: {
              type: "object",
              description: "Optionnel : un PNJ present repand une rumeur FAUSSE sur le personnage joue (une phrase). Le moteur la retient comme fausse.",
              properties: {
                npc_id: { type: "string", enum: npcIds, description: "Celui qui la repand" },
                claim: { type: "string", description: "La rumeur, une phrase courte en francais" },
              },
              required: ["npc_id", "claim"],
            },
            npc_facade: {
              type: "object",
              description:
                "Optionnel et rare : un PNJ present decide de cacher ce qu'il ressent envers le personnage joue (il le hait mais lui sourit, il le craint mais fanfaronne), ou cesse de feindre (felt). Ta narration montre alors ce qu'il laisse voir. Jamais pour un simple changement d'humeur sincere.",
              properties: {
                npc_id: { type: "string", enum: npcIds, description: "Le PNJ qui feint" },
                axis: { type: "string", enum: [...RELATIONSHIP_AXIS_KEYS], description: "L'axe feint (friendship_hostility : amitie ; trust_distrust : confiance ; fear_assurance : crainte ; attraction_repulsion : attirance...)" },
                shows: {
                  type: "string",
                  enum: [...FACADE_CHOIX],
                  description: "Ce qu'il laisse voir, de extreme_neg a extreme_pos ; felt : il cesse de feindre et montre ce qu'il ressent",
                },
              },
              required: ["npc_id", "axis", "shows"],
            },
            npc_confide: {
              type: "object",
              description:
                "Optionnel et rare : un PNJ present confie au personnage joue une aspiration, une ligne ou une limite que secrets-du-mj lui donnent entre crochets. Ta narration le fait dire ; cite le repere exact, jamais un repere invente.",
              properties: {
                npc_id: { type: "string", enum: npcIds, description: "Le PNJ qui se confie" },
                ref: { type: "string", description: "Le repere exact donne entre crochets dans secrets-du-mj (ex: aspiration:asp-1, limit:0)" },
              },
              required: ["npc_id", "ref"],
            },
            pc_hears_rumour: {
              type: "object",
              description:
                "Optionnel : un PNJ present raconte au personnage joue, dans ta narration, ce qu'on dit de lui (une rumeur que secrets-du-mj lui prete : « par oui-dire »). Le moteur verifie qu'il l'a vraiment entendue.",
              properties: { npc_id: { type: "string", enum: npcIds, description: "Le PNJ qui la raconte" } },
              required: ["npc_id"],
            },
            npc_feelings: {
              type: "array",
              maxItems: RESSENTIS_PAR_TOUR,
              description:
                "Optionnel : ce que fait le personnage joue, sous les yeux d'un PNJ present, change ce que ce PNJ ressent envers lui (rendre une bourse, insulter, menacer, aider, mentir effrontement). Un axe, un sens, une ampleur ; le moteur pose le chiffre. Jamais pour un simple echange poli.",
              items: {
                type: "object",
                properties: {
                  npc_id: { type: "string", enum: npcIds, description: "Le PNJ qui a vu le geste" },
                  axis: { type: "string", enum: [...RELATIONSHIP_AXIS_KEYS], description: "trust_distrust : confiance ; friendship_hostility : amitie ; respect_contempt : respect ; fear_assurance : crainte ; debt_independence : se sentir redevable ; interest_indifference : interet ; attraction_repulsion : attirance" },
                  toward: { type: "string", enum: [...SENS_DU_GESTE], description: "more : davantage de ce que nomme l'axe (plus de confiance, plus de crainte) ; less : moins" },
                  weight: { type: "string", enum: [...AMPLEURS_DU_GESTE], description: "broutille : une remarque, une plaisanterie ; notable : un service, une insulte ; marquant : sauver une vie, voler une grosse somme, une menace armee" },
                  cause: { type: "string", description: "Le geste du personnage en une phrase courte, tutoiement, du point de vue du PNJ (ex: \"Tu lui as rendu sa bourse.\")" },
                },
                required: ["npc_id", "axis", "toward", "weight", "cause"],
              },
            },
            observations: {
              type: "array",
              maxItems: 3,
              description:
                "Optionnel : ce que ta narration MONTRE d'un PNJ present. speech : sa facon de parler (registre, tic de langage), quand il parle ; emotion : l'emotion qu'il laisse voir, en un a trois mots (mefiant, soulage). Le moteur les confronte au wiki et les retient.",
              items: {
                type: "object",
                properties: {
                  npc_id: { type: "string", enum: npcIds, description: "Identifiant EXACT du PNJ, jamais invente" },
                  kind: { type: "string", enum: [...OBSERVATION_KINDS] },
                  text: { type: "string", description: "Court, en francais (ex: \"phrases breves, jure souvent\", \"mefiant\")" },
                },
                required: ["npc_id", "kind", "text"],
              },
            },
          }
        : {}),
      new_character: {
        type: "object",
        description:
          "Optionnel : un personnage incident, absent de la liste, doit reagir MAINTENANT. Ne lui donne JAMAIS de nom ni de trait toi-meme : decris seulement son role, le moteur tire son identite.",
        properties: {
          role: { type: "string", description: "Le role ou la fonction du personnage, jamais un nom (ex: \"le tavernier\", \"une elfe au comptoir\")" },
        },
        required: ["role"],
      },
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
      ...((quests.streetIds ?? []).length > 0
        ? {
            walk_street: {
              type: "object",
              description:
                "Optionnel : dans la rue, ta narration emmene le personnage, a sa demande, sur une rue voisine (son id est dans piece-actuelle). Le moteur le deplace et fait passer le temps de marche. Les PNJ presents qui le suivent vont dans with.",
              properties: {
                street_id: { type: "string", enum: quests.streetIds, description: "Identifiant EXACT d'une rue voisine, jamais invente" },
                ...(npcIds.length > 0 ? { with: { type: "array", items: { type: "string", enum: npcIds }, description: "Les PNJ presents qui suivent le personnage" } } : {}),
              },
              required: ["street_id"],
            },
          }
        : {}),
      ...(moveTargetIds.length > 0
        ? {
            move_to: {
              type: "object",
              description:
                "Optionnel : ta narration emmene le personnage dans un des lieux accessibles (la cuisine, la rue). Le moteur deplace la scene. Les PNJ presents qui le suivent vont dans with.",
              properties: {
                location_id: { type: "string", enum: moveTargetIds, description: "Identifiant EXACT d'un lieu accessible, jamais invente" },
                ...(npcIds.length > 0 ? { with: { type: "array", items: { type: "string", enum: npcIds }, description: "Les PNJ presents qui suivent le personnage" } } : {}),
              },
              required: ["location_id"],
            },
          }
        : {}),
      enter_room: {
        type: "object",
        description:
          "Optionnel : ta narration fait entrer le personnage dans une piece de ce lieu (la cuisine, une chambre, la cave). Reprends le nom exact d'une piece de pieces-du-lieu, ou donne un nom court pour une piece nouvelle avec sa description en deux phrases. Le moteur controle et memorise.",
        properties: {
          name: { type: "string", description: "Le nom de la piece, court, sans chiffre (ex: \"la cuisine\")" },
          description: { type: "string", description: "Seulement pour une piece nouvelle : deux phrases concretes (lumiere, odeurs, ce qui s'y trouve)" },
        },
        required: ["name"],
      },
      leave_room: { type: "boolean", description: "Optionnel : vrai si le personnage ressort de la piece ou il etait, dans le lieu lui-meme" },
      pc_deed: {
        type: "object",
        description:
          "Optionnel et rare : le personnage joue vient de commettre un acte qui fera parler de lui (voler, escroquer, menacer, sauver, soigner, faire la charite, epargner un vaincu, liberer des captifs, profaner...). Jamais pour un geste ordinaire. Le moteur retient qui l'a vu.",
        properties: {
          kind: { type: "string", enum: [...DEED_KINDS], description: "La nature de l'acte" },
          gravity: { type: "string", enum: ["mineur", "notable", "marquant"], description: "mineur : une broutille ; notable : on en parlera dans le quartier ; marquant : toute la ville en parlera" },
          ...(npcIds.length > 0 ? { victim_id: { type: "string", enum: npcIds, description: "Optionnel : le PNJ present qui l'a subi ou en a beneficie" } } : {}),
        },
        required: ["kind"],
      },
      pc_title: {
        type: "object",
        description:
          "Optionnel et rare : seulement quand la-rue dit que la ville peut lui donner un surnom. Le surnom que la foule donne au personnage joue (ex: \"le Boucher du Gue\"), tire de ce qu'on raconte de lui. Le moteur decide s'il est retenu.",
        properties: {
          title: { type: "string", description: "Le surnom, court, sans chiffre" },
          deed_kind: { type: "string", enum: [...DEED_KINDS], description: "La nature de l'acte qui le justifie" },
        },
        required: ["title", "deed_kind"],
      },
      ...(npcIds.length > 0
        ? {
            room_with: {
              type: "array",
              items: { type: "string", enum: npcIds },
              description: "Optionnel, avec enter_room ou leave_room : les PNJ presents qui accompagnent le personnage. Les autres restent ou ils sont.",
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
      ...(npcIds.length > 0 && (quests.schedulePlaceIds ?? []).length > 0
        ? {
            schedule: {
              type: "object",
              description:
                "Optionnel : un PNJ present dit qu'il sera dans un autre lieu a une heure dite (\"j'irai au marche demain a l'aube\"). Le moteur l'inscrit a son agenda : il n'y sera plus ici a cette heure-la.",
              properties: {
                who: { type: "string", enum: npcIds, description: "Identifiant EXACT du PNJ" },
                place_id: { type: "string", enum: quests.schedulePlaceIds, description: "Identifiant EXACT du lieu (le lieu actuel ou un lieu accessible)" },
                day_offset: { type: "integer", minimum: 0, maximum: RENDEZ_VOUS_JOURS_MAX, description: "0 aujourd'hui, 1 demain, 2 apres-demain..." },
                hour: { type: "integer", minimum: 0, maximum: 23, description: "L'heure du debut (6 pour l'aube, 12 midi, 19 le soir)" },
                hours: { type: "integer", minimum: 1, maximum: RENDEZ_VOUS_HEURES_MAX, description: "La duree en heures" },
                reason: { type: "string", description: "Pourquoi, en quelques mots" },
              },
              required: ["who", "place_id", "day_offset", "hour", "hours", "reason"],
            },
          }
        : {}),
      ...(npcIds.length > 0 && (quests.absentIds ?? []).length > 0
        ? {
            testimony: {
              type: "object",
              description:
                "Optionnel : un PNJ present parle d'une personne qui n'est pas la (liste des absents : notables de la ville et personnages du wiki). Ce qu'il en dit est note sur sa page comme son temoignage, jamais comme un fait : il peut se tromper ou mentir.",
              properties: {
                informant_id: { type: "string", enum: npcIds, description: "Identifiant EXACT du PNJ qui parle" },
                about_id: { type: "string", enum: quests.absentIds, description: "Identifiant EXACT de l'absent, dans la liste des absents" },
                claim: { type: "string", description: "Ce qu'il en dit, en une phrase (ou le trouver, ce qu'il fait)" },
              },
              required: ["informant_id", "about_id", "claim"],
            },
          }
        : {}),
      elapsed: {
        type: "object",
        description:
          "Optionnel : la duree naturelle de ce que le personnage vient de faire (une conversation, un trajet court, une fouille), une heure au plus. Jamais une ellipse : sauter des heures ou une nuit, c'est le joueur qui le decide en l'ecrivant. Ne le remplis pas si les changements disent deja combien de temps passe.",
        properties: {
          kind: { type: "string", enum: [...ELAPSED_CHOICES], description: "La duree, choisie dans la liste" },
        },
        required: ["kind"],
      },
    },
    required: ["narration"],
  } as const;
}
