import "server-only";
import { chronometre } from "@/lib/mesure/chrono";
import type { RendezVousPropose } from "@/src/core/worldgen/agenda";
import { inscrireRendezVous } from "@/src/server/services/lifeAgenda";
import { noterTemoignage } from "@/src/server/services/testimony";
import type { TemoignagePropose } from "@/src/core/worldgen/testimony";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Viewer } from "@/src/core/visibility";
import { soloNarrationSchema, soloNarrationToolSchema } from "@/src/core/ai/soloNarrationProposal";
import { maxSimilarityToRecent } from "@/src/core/ai/narrationSimilarity";
import { soloSystemPrompt } from "@/src/core/ai/narrationPrompt";
import { esquissesDeLEchange } from "@/src/core/ai/npcAddressed";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { buildSoloTurnContext } from "@/src/server/services/turnContext";
import { drawPriceListForScene } from "@/src/server/services/priceListDraw";
import { demandeLaCarte } from "@/src/core/rules/demandeCarte";
import { drawSketchForScene, recordSketchSpeechAndMaybeAnchor, revelerEsquissesNommees } from "@/src/server/services/sceneSketches";
import { proposeWorldNote } from "@/src/server/services/soloWorldNotes";
import { proposerFacade } from "@/src/server/services/attitudeFacade";
import { appliquerRessentis } from "@/src/server/services/ressentiDuGeste";
import { proposerSurnom, raconterSaReputation } from "@/src/server/services/reputation";
import type { DeedKind } from "@/src/core/reputation/natures";
import { proposerHautFait } from "@/src/server/services/hautsFaits";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { HautFaitPropose } from "@/src/core/reputation/hautsFaits";
import type { RessentiPropose } from "@/src/core/psyche/ressentiDuGeste";
import { appliquerObservations, type Observation } from "@/src/server/services/observations";
import { appliquerAveu } from "@/src/server/services/aveux";
import { appliquerDetailDeLaPiece } from "@/src/server/services/detailsDeLaPiece";
import type { FacadeProposee } from "@/src/core/psyche/attitudeFacade";
import { revelerNomsDits } from "@/src/server/services/nomPourLaTable";
import { advanceSceneAfterNarration, applyRoomAfterNarration, moveSceneAfterNarration } from "@/src/server/services/narrationScene";
import { flanerApresLaNarration } from "@/src/server/services/ruesDeLaScene";
import type { ElapsedProposal } from "@/src/core/rules/elapsed";
import type { GameTime } from "@/src/core/rules/scene";
import type { SceneView } from "@/lib/solo/types";
import { loadSceneView } from "@/src/server/services/soloScene";
import { findEventByFromEvent, getSessionEventById, insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { buildViewerForWorld } from "@/src/server/services/visibility";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { partieSansRecit, resolveProviderForUser } from "./resolveProvider";
import { indexWorldStep } from "./wikiSearch";
import { after } from "next/server";
import type { RaisonSansNarration } from "@/src/core/ai/providerError";
import { AiProviderError, type AiProvider } from "./provider";
import { AiRateLimitError, runAiCompletion } from "./callAi";
import type { WorldNoteAspect } from "@/src/core/ai/npcPortrait";
import { addNarratedItem } from "@/src/server/services/narratedItems";
import { jouerJetDePnj } from "@/src/server/services/npcChecks";
import { shareNpcKnowledge, spreadRumour } from "@/src/server/services/npcKnowledge";
import type { CheckTier } from "@/src/core/rules/checkDifficulty";
import type { NpcCheckAction } from "@/src/core/rules/npcRolls";
import type { SoloNarrationQuestIds } from "@/src/core/ai/soloNarrationProposal";
import type { AnnonceProposee, EtapeProposee, QuestStakes } from "@/src/core/rules/soloQuests";
import { ENJEU_DUNE_QUETE_LIBRE } from "@/src/core/rules/soloQuests";
import { OPENING_SOURCE, consigneDOuverture } from "@/src/core/rules/ouverture";
import { cocherEtapeDeQuete, offrirQuete } from "@/src/server/services/soloQuests";
import { aiderIntrigue, contrecarrerIntrigueDeQuete, demanderDeLAide } from "@/src/server/services/intrigues";

/** Un identifiant de fiche (les esquisses ont un identifiant local, sans attitude enregistrée). */
const UUID_FICHE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type TypedClient = SupabaseClient<Database>;

const TOOL_NAME = "narrate_turn";

/**
 * V3.2-102 — assez de variété pour un récit, pas assez pour qu'un petit
 * modèle perde le fil. Le plafond de jetons est un garde-fou, pas une
 * longueur visée : un modèle de raisonnement compte aussi ses pensées dedans.
 */
const NARRATION_TEMPERATURE = 0.7;
const NARRATION_MAX_TOKENS = 2048;

/**
 * V3-B4 — Au-dessus de ce seuil (Jaccard sur les mots, 0-1), une narration
 * est jugée trop proche d'une des dernières et vaut un second essai.
 * Choisi à l'œil plutôt que mesuré sur un corpus (« mesure simple » ne
 * demandait pas plus) : deux phrases qui partagent 60 % de leur
 * vocabulaire se lisent déjà comme une redite, en français comme ailleurs.
 */
const SIMILARITY_THRESHOLD = 0.6;

/** V3.2-266 : le fait établi d'un second essai quand aucun figurant n'a pu être tiré. */
const AUCUN_FIGURANT =
  "Personne de nouveau n'entre dans la scène : ne décris aucune personne absente de la liste des PNJ présents, pas même une silhouette, et ne demande pas new_character.";

/**
 * Narration solo — la consigne vit dans `src/core/ai/narrationPrompt.ts`
 * (fonction pure, testée), réglée par le « Récit » de la partie (V3.2-5).
 */

export interface SoloNarrationParams {
  worldId: string;
  campaignId: string;
  playerEntityId: string;
  /** Le viewer du joueur — jamais elevé, borne l'audience du contexte (V3-B3). */
  viewer: Viewer;
  userId: string;
  sessionId: string;
  /** L'événement `roll`/`player_action` que ce tour raconte — porté par `payload.from_event`, comme `rule_application` (V3-B2). */
  fromEventId: string;
  playerAction: string;
  facts: string[];
  changes: string[];
  hints: string[];
  /** V3.2-52 — faux pour « raconter autrement » : un tour déjà joué ne relance jamais le dé d'un PNJ. */
  npcCheckAllowed?: boolean;
  /** V3.2-100 — les PV max du personnage quand le tour vient de les calculer ; sans eux, le contexte dit les PV seuls. */
  playerHpMax?: number | null;
}

export interface SoloNarrationOutcome {
  ok: boolean;
  eventId?: string;
  narration?: string;
  npcReaction?: { npcId: string; text: string };
  /** V3.2-18 — la nouvelle heure quand la narration a fait passer du temps (durée proposée ou temps de parole) ; absente sinon. */
  time?: GameTime;
  /** V3.2-19 — la nouvelle scène quand la narration l'a déplacée : l'écran la pose sans la redemander. */
  scene?: SceneView;
  invalidReason?: string;
  inputTokens: number;
  outputTokens: number;
}

interface NarrationAttempt {
  ok: boolean;
  narration?: string;
  npcReaction?: { npcId: string; text: string };
  /** V3-C2 — un role demande, jamais un nom : `narrateSoloTurn` seul decide d'en tirer une esquisse. */
  newCharacterRequest?: { role: string };
  /** V3-C3 — une suggestion redactionnelle, jamais ecrite directement (`proposeWorldNote`). */
  worldNote?: { entityId: string; text: string; aspect?: WorldNoteAspect };
  npcItem?: { npcId: string; name: string };
  /** V3.2-128 — une sortie ou un objet que la narration montre dans la pièce ; `appliquerDetailDeLaPiece` le confronte au plan. */
  roomFeature?: { kind: "exit" | "object"; name: string };
  /** V3.2-52 — une tentative de PNJ dans la liste fermée ; `jouerJetDePnj` lance le dé. */
  npcCheck?: { npcId: string; action: NpcCheckAction; tier: CheckTier; onPc: boolean };
  /** V3.2-80 — un PNJ dit à un autre ce qu'il sait du personnage ; une rumeur fausse. */
  npcShare?: { fromId: string; toId: string };
  npcRumour?: { npcId: string; claim: string };
  /** V3.2-15 — une façade proposée (une bande, jamais un nombre) ; `proposerFacade` juge. */
  npcFacade?: { npcId: string; proposee: FacadeProposee };
  /** V3.2-154 — un présent se confie : le repère cité, que le moteur juge (`appliquerAveu`). */
  npcConfide?: { npcId: string; repere: string };
  /** V3.2-169 — le présent qui raconte au personnage ce qu'on dit de lui. */
  pcHearsRumour?: { npcId: string };
  /** V3.2-170 — le surnom que la foule donne au personnage. */
  pcTitle?: { title: string; deedKind: DeedKind };
  /** V3.2-157 — ce qu'un geste vu change au ressenti d'un présent (une ampleur nommée) ; `appliquerRessentis` juge. */
  npcFeelings?: RessentiPropose[];
  /** V3.2-166 — un acte notable du personnage, dans la liste fermée ; `proposerHautFait` juge. */
  pcDeed?: HautFaitPropose;
  /** V3.2-64 — ce que la narration montre des présents (façon de parler, émotion) ; `appliquerObservations` les confronte au wiki. */
  observations?: Observation[];
  /** V3.2-18 — une durée proposée, jamais appliquée telle quelle : `advanceSceneAfterNarration` la borne. */
  elapsed?: ElapsedProposal;
  /** V3.2-19 — un déplacement proposé vers un lieu voisin fourni ; `moveSceneAfterNarration` l'applique. */
  moveTo?: { locationId: string; with: string[] };
  /** V3.2-171 — une flânerie proposée vers un tronçon voisin ; `flanerDansLaScene` l'applique. */
  walkStreet?: { streetId: string; with: string[] };
  /** V3.2-19 — une pièce proposée ; `applyRoomAfterNarration` la tranche. */
  enterRoom?: { name: string; description?: string };
  /** V3.2-28 — ceux qui changent de pièce avec le personnage. */
  roomWith?: string[];
  leaveRoom?: boolean;
  /** V3.2-94 — une quête inventée confiée par un présent, ou une quête du wiki ; `offrirQuete` tranche. */
  newQuest?: { giverId: string; title: string; objectives: EtapeProposee[]; stakes: QuestStakes };
  /** V3.2-95 — l'étape que le récit dit accomplie, par son jeton (`E1`) ; `cocherEtapeDeQuete` vérifie. */
  questStep?: { token: string };
  /** V3.2-112 — l'intrigue touchée que le récit montre servie, par son repère (`I1`) ; le moteur la fait avancer plus tôt. */
  intrigueHelp?: { token: string };
  /** V3.2-32 — un rendez-vous annoncé par un présent ; le moteur le juge avant de l'inscrire. */
  schedule?: RendezVousPropose;
  /** V3.2-38 — un présent parle d'un absent ; le moteur juge et note le témoignage. */
  testimony?: TemoignagePropose;
  questOffer?: { questBlockId: string };
  /** V3.2-116 — une quête lue sur une annonce ; le moteur fixe la somme affichée. */
  noticeQuest?: AnnonceProposee;
  invalidReason?: string;
  inputTokens: number;
  outputTokens: number;
}

/** Un seul aller-retour au modèle — jamais d'écriture en base ici, `narrateSoloTurn` décide seul lequel des essais garder. */
async function attemptNarration(
  supabase: TypedClient,
  provider: AiProvider,
  systemPrompt: string,
  context: string,
  npcIds: string[],
  knownEntityIds: string[],
  moveTargetIds: string[],
  userId: string,
  campaignId: string,
  quests: SoloNarrationQuestIds = {}
): Promise<NarrationAttempt> {
  const result = await runAiCompletion(
    supabase,
    provider,
    { userId, campaignId, purpose: "solo_turn" },
    {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: context },
      ],
      tools: [{ name: TOOL_NAME, description: "Raconte ce tour de jeu solo", inputSchema: soloNarrationToolSchema(npcIds, knownEntityIds, moveTargetIds, quests) }],
      // V3.2-102 : en local, la réponse est contrainte par le schéma de l'outil ; un plafond contre une sortie qui s'emballe.
      structuredOutput: true,
      temperature: NARRATION_TEMPERATURE,
      maxOutputTokens: NARRATION_MAX_TOKENS,
      // V3.2-272 (ADR 0145) : un récit n'a pas besoin de « réflexion », qui mangeait le délai d'un modèle local.
      disableThinking: true,
    }
  );

  const call = result.toolCalls.find((tc) => tc.name === TOOL_NAME);
  if (!call) {
    return { ok: false, invalidReason: "aucun appel d'outil", inputTokens: result.inputTokens, outputTokens: result.outputTokens };
  }

  const parsed = soloNarrationSchema(npcIds, knownEntityIds, moveTargetIds, quests).safeParse(call.input);
  if (!parsed.success) {
    const reason = parsed.error.issues.map((i) => `${i.path.join(".") || "(racine)"} : ${i.message}`).join(" ; ");
    return { ok: false, invalidReason: reason, inputTokens: result.inputTokens, outputTokens: result.outputTokens };
  }

  return {
    ok: true,
    narration: parsed.data.narration,
    npcReaction: parsed.data.npc_reaction ? { npcId: parsed.data.npc_reaction.npc_id, text: parsed.data.npc_reaction.text } : undefined,
    newCharacterRequest: parsed.data.new_character ? { role: parsed.data.new_character.role } : undefined,
    worldNote: parsed.data.world_note
      ? { entityId: parsed.data.world_note.entity_id, text: parsed.data.world_note.text, ...(parsed.data.world_note.aspect ? { aspect: parsed.data.world_note.aspect } : {}) }
      : undefined,
    npcItem: parsed.data.npc_item ? { npcId: parsed.data.npc_item.npc_id, name: parsed.data.npc_item.name } : undefined,
    roomFeature: parsed.data.room_feature,
    npcCheck: parsed.data.npc_check
      ? { npcId: parsed.data.npc_check.npc_id, action: parsed.data.npc_check.action, tier: parsed.data.npc_check.tier, onPc: parsed.data.npc_check.target === "pc" }
      : undefined,
    npcShare: parsed.data.npc_share ? { fromId: parsed.data.npc_share.from_npc, toId: parsed.data.npc_share.to_npc } : undefined,
    npcRumour: parsed.data.npc_rumour ? { npcId: parsed.data.npc_rumour.npc_id, claim: parsed.data.npc_rumour.claim } : undefined,
    npcConfide: parsed.data.npc_confide ? { npcId: parsed.data.npc_confide.npc_id, repere: parsed.data.npc_confide.ref } : undefined,
    pcHearsRumour: parsed.data.pc_hears_rumour ? { npcId: parsed.data.pc_hears_rumour.npc_id } : undefined,
    pcTitle: parsed.data.pc_title ? { title: parsed.data.pc_title.title, deedKind: parsed.data.pc_title.deed_kind } : undefined,
    pcDeed: parsed.data.pc_deed ? { kind: parsed.data.pc_deed.kind, gravity: parsed.data.pc_deed.gravity ?? null, victimId: parsed.data.pc_deed.victim_id ?? null } : undefined,
    npcFeelings: parsed.data.npc_feelings?.map((f) => ({ npcId: f.npc_id, axis: f.axis, toward: f.toward, weight: f.weight, cause: f.cause })),
    npcFacade: parsed.data.npc_facade ? { npcId: parsed.data.npc_facade.npc_id, proposee: { axis: parsed.data.npc_facade.axis, shows: parsed.data.npc_facade.shows } } : undefined,
    observations: parsed.data.observations?.map((o) => ({ npcId: o.npc_id, kind: o.kind, text: o.text })),
    elapsed: parsed.data.elapsed,
    moveTo: parsed.data.move_to ? { locationId: parsed.data.move_to.location_id, with: parsed.data.move_to.with ?? [] } : undefined,
    walkStreet: parsed.data.walk_street ? { streetId: parsed.data.walk_street.street_id, with: parsed.data.walk_street.with ?? [] } : undefined,
    enterRoom: parsed.data.enter_room,
    roomWith: parsed.data.room_with ?? [],
    leaveRoom: parsed.data.leave_room ?? false,
    newQuest: parsed.data.new_quest
      ? { giverId: parsed.data.new_quest.giver_id, title: parsed.data.new_quest.title, objectives: parsed.data.new_quest.objectives, stakes: ENJEU_DUNE_QUETE_LIBRE }
      : undefined,
    questOffer: parsed.data.quest_offer ? { questBlockId: parsed.data.quest_offer.quest_id } : undefined,
    questStep: parsed.data.quest_step ? { token: parsed.data.quest_step.step_id } : undefined,
    intrigueHelp: parsed.data.intrigue_help ? { token: parsed.data.intrigue_help.intrigue_id } : undefined,
    schedule: parsed.data.schedule,
    testimony: parsed.data.testimony,
    // V3.2-112 — une quête libre reste modeste : les enjeux sérieux et grands naissent des intrigues.
    noticeQuest: parsed.data.notice_quest ? { ...parsed.data.notice_quest, stakes: ENJEU_DUNE_QUETE_LIBRE } : undefined,
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
  };
}

/**
 * V3-B2 (câblage de la narration) — L'appel qui manquait : `playTurn`
 * (`turnLoop.ts`) construit les faits sans jamais appeler de modèle ; ce
 * fichier est le seul endroit qui le fait, APRÈS que la mécanique a déjà
 * tout tranché et journalisé.
 *
 * **Jamais essentiel.** Un tour est complet et journalisé avant que cette
 * fonction soit même appelée (`app/api/solo/tour/route.ts` l'appelle en
 * best-effort, après `playTurn`) — un échec ici (fournisseur injoignable,
 * sortie invalide, limite de débit) ne défait rien de ce que la mécanique
 * a déjà écrit. C'est `specs/cible-locale-et-ia.md` §4 appliqué au tour
 * solo : « aucune fonction essentielle ne doit dépendre du succès d'un
 * appel ».
 *
 * **Rejouable pour le même tour** (« raconter ce tour ») : cette fonction
 * ne relit ni ne relance aucun dé — `facts`/`changes`/`hints` viennent
 * TOUJOURS de l'appelant, jamais recalculés ici. Rejouer un tour, c'est
 * rappeler cette fonction avec les mêmes faits et le même `fromEventId` :
 * un nouvel événement `narration` de plus, jamais un nouveau jet.
 *
 * **V3-B4 — au-dessus du seuil de similarité, un seul nouvel essai, on
 * garde le meilleur.** Le contexte porte déjà la consigne de ne pas
 * répéter (`buildTurnContext`) ; ceci est le filet, pas le premier
 * rempart — un modèle local suit les consignes moins fidèlement qu'une
 * API (`specs/cible-locale-et-ia.md` §4). Si le premier essai est trop
 * proche d'une narration récente, UN second essai part avec le MÊME
 * contexte (la consigne y est déjà) ; celui des deux dont la similarité
 * maximale aux narrations récentes est la plus basse est retenu — jamais
 * les deux, un seul événement `narration` s'écrit.
 */
/**
 * V3.2-42 — la carte se tire dès que le joueur demande à manger, à boire, une
 * chambre ou un prix dans un lieu qui n'en a pas : le moteur la tire (tables
 * du générateur Taverne, prix selon la richesse du lieu) et l'écrit sur la
 * page du lieu AVANT le contexte, pour que le PNJ cite de vrais prix.
 * Best-effort : un monde sans tables, ou sans droit d'écrire sur la page,
 * laisse le tour se raconter sans carte (la consigne interdit alors tout prix).
 * Coût : rien si la phrase ne demande rien ; sinon quatre lectures, et le
 * tirage une seule fois par lieu (`drawPriceListForScene`).
 */
async function tirerCarteSiDemandee(supabase: TypedClient, params: SoloNarrationParams): Promise<void> {
  if (!demandeLaCarte(params.playerAction)) return;
  try {
    // La narration solo est en français (consigne, lexiques) : la carte aussi.
    const tirage = await drawPriceListForScene(supabase, { campaignId: params.campaignId, worldId: params.worldId, userId: params.userId, locale: "fr" });
    if ("error" in tirage) console.error("Carte du lieu non tirée avant la narration", params.campaignId, tirage.error);
  } catch (erreur) {
    // Le tour se raconte quand même, sans carte.
    console.error("Tirage de la carte du lieu impossible", erreur);
  }
}

export async function narrateSoloTurn(supabase: TypedClient, provider: AiProvider, params: SoloNarrationParams): Promise<SoloNarrationOutcome> {
  // V3.2-246 : la part du contexte et celle de l'appel, sous CREADONJON_MESURE=1 seulement.
  const marque = chronometre("narration");
  await tirerCarteSiDemandee(supabase, params);
  marque("carte du lieu");
  // V3.2-5 : le réglage « Récit » (une lecture de la ligne de campagne, en parallèle du contexte).
  const [firstContext, rawSettings] = await Promise.all([
    buildSoloTurnContext(supabase, {
      worldId: params.worldId,
      campaignId: params.campaignId,
      playerEntityId: params.playerEntityId,
      viewer: params.viewer,
      sessionId: params.sessionId,
      playerAction: params.playerAction,
      fromEventId: params.fromEventId,
      facts: params.facts,
      changes: params.changes,
      hints: params.hints,
      playerHpMax: params.playerHpMax ?? null,
    }),
    getCampaignTableSettingsRaw(supabase, params.campaignId),
  ]);
  const systemPrompt = soloSystemPrompt(parseTableSettings(rawSettings).recit, TOOL_NAME);

  const { text: context, npcIds, knownEntityIds, moveTargetIds, recentNarrations, addressedNpcId, addressedIsQuestion, npcs } = firstContext;
  const questIds = { offerableQuestIds: firstContext.offerableQuestIds, questStepIds: firstContext.questSteps.map((e) => e.token), intrigueIds: firstContext.intrigueTokens.map((t) => t.token), schedulePlaceIds: firstContext.schedulePlaceIds, absentIds: firstContext.absents.map((a) => a.id), streetIds: firstContext.streetIds };
  marque("contexte de narration");
  const first = await attemptNarration(supabase, provider, systemPrompt, context, npcIds, knownEntityIds, moveTargetIds, params.userId, params.campaignId, questIds);
  marque("première narration (IA et application)");
  if (!first.ok) return first;

  let chosen = first;
  // Les présents vus par l'essai retenu : le second essai d'un nouveau
  // personnage voit une esquisse de plus, absente de `npcs`.
  let chosenNpcs = npcs;
  // V3.2-38 : les absents vus par l'essai retenu.
  let chosenAbsents = firstContext.absents;
  // V3.2-95 : la table jeton → étape vue par l'essai retenu.
  let chosenSteps = firstContext.questSteps;
  // V3.2-112 : la table repère → intrigue vue par l'essai retenu.
  let chosenIntrigues = firstContext.intrigueTokens;
  if (first.newCharacterRequest) {
    // V3-C2 — jamais le modele qui invente un nom : le generateur tire une
    // esquisse (dés réels, journalisée), et SEULEMENT ALORS un second essai
    // raconte avec l'identite reellement tiree. Sans outil MJ dans ce monde,
    // le tirage de secours prend le relais (V3.2-266) ; un tirage vraiment
    // impossible fait raconter le tour sans personne de nouveau (plus bas).
    const drawn = await drawSketchForScene(supabase, {
      campaignId: params.campaignId,
      worldId: params.worldId,
      sessionId: params.sessionId,
      callerId: params.userId,
    });
    if (drawn.ok) {
      const retry = await buildSoloTurnContext(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        playerEntityId: params.playerEntityId,
        viewer: params.viewer,
        sessionId: params.sessionId,
        playerAction: params.playerAction,
        fromEventId: params.fromEventId,
        facts: params.facts,
        changes: params.changes,
        hints: params.hints,
        playerHpMax: params.playerHpMax ?? null,
      });
      const second = await attemptNarration(supabase, provider, systemPrompt, retry.text, retry.npcIds, retry.knownEntityIds, retry.moveTargetIds, params.userId, params.campaignId, { offerableQuestIds: retry.offerableQuestIds, questStepIds: retry.questSteps.map((e) => e.token), intrigueIds: retry.intrigueTokens.map((t) => t.token), schedulePlaceIds: retry.schedulePlaceIds, absentIds: retry.absents.map((a) => a.id), streetIds: retry.streetIds });
      if (second.ok) {
        chosen = second;
        chosenNpcs = retry.npcs;
        chosenAbsents = retry.absents;
        chosenSteps = retry.questSteps;
        chosenIntrigues = retry.intrigueTokens;
      }
    } else {
      // V3.2-266 : aucun figurant n'a pu entrer (plus de scène, droit refusé). Le premier essai a pu
      // décrire quelqu'un que rien ne porte : on ne le garde pas tel quel. Un second essai, avec un
      // fait établi qui interdit toute nouvelle personne ; s'il échoue aussi, le premier reste
      // (une narration vaut mieux qu'un tour sans narration), mais l'échec est journalisé.
      console.warn(`Aucun figurant tiré pour « ${first.newCharacterRequest.role} » : ${drawn.reason}`);
      const silent = await buildSoloTurnContext(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        playerEntityId: params.playerEntityId,
        viewer: params.viewer,
        sessionId: params.sessionId,
        playerAction: params.playerAction,
        fromEventId: params.fromEventId,
        facts: [...params.facts, AUCUN_FIGURANT],
        changes: params.changes,
        hints: params.hints,
        playerHpMax: params.playerHpMax ?? null,
      });
      const second = await attemptNarration(supabase, provider, systemPrompt, silent.text, silent.npcIds, silent.knownEntityIds, silent.moveTargetIds, params.userId, params.campaignId, { offerableQuestIds: silent.offerableQuestIds, questStepIds: silent.questSteps.map((e) => e.token), intrigueIds: silent.intrigueTokens.map((t) => t.token), schedulePlaceIds: silent.schedulePlaceIds, absentIds: silent.absents.map((a) => a.id), streetIds: silent.streetIds });
      if (second.ok && !second.newCharacterRequest) {
        chosen = second;
        chosenNpcs = silent.npcs;
        chosenAbsents = silent.absents;
        chosenSteps = silent.questSteps;
        chosenIntrigues = silent.intrigueTokens;
      }
    }
  } else if (addressedNpcId && addressedIsQuestion && first.npcReaction?.npcId !== addressedNpcId) {
    // Le joueur a posé une QUESTION à un PNJ désigné par le code
    // (`npcAddressedBy`, `estQuestionDirecte`) et le modèle ne l'a pas fait
    // répondre : UN second essai, même contexte (la consigne y est déjà). On
    // garde celui où ce PNJ répond ; sinon le premier, déjà valide. Sans
    // question, le silence du PNJ est un choix légitime du narrateur : pas
    // de second essai (V3.2-17).
    const second = await attemptNarration(supabase, provider, systemPrompt, context, npcIds, knownEntityIds, moveTargetIds, params.userId, params.campaignId, questIds);
    if (second.ok && second.npcReaction?.npcId === addressedNpcId) chosen = second;
  } else if (recentNarrations.length > 0 && maxSimilarityToRecent(first.narration!, recentNarrations) > SIMILARITY_THRESHOLD) {
    const second = await attemptNarration(supabase, provider, systemPrompt, context, npcIds, knownEntityIds, moveTargetIds, params.userId, params.campaignId, questIds);
    if (second.ok) {
      const firstScore = maxSimilarityToRecent(first.narration!, recentNarrations);
      const secondScore = maxSimilarityToRecent(second.narration!, recentNarrations);
      chosen = secondScore < firstScore ? second : first;
    }
    // Le second essai a echoue (sortie invalide, outil absent) : on garde
    // le premier, deja valide — une redite reste une narration, jamais
    // pire qu'un tour sans narration du tout.
  }

  // Le nom et l'attitude du PNJ qui parle, figés au moment de la réplique :
  // le fil les affiche sous la bulle sans relire la scène, et un journal
  // garde ce qui était vrai à ce moment-là (l'attitude peut changer ensuite).
  // Le nom est celui que le JOUEUR connaît (`known_as`), jamais un secret.
  const speaker = chosen.npcReaction ? chosenNpcs.find((n) => n.id === chosen.npcReaction!.npcId) : undefined;

  const seq = await nextEventSeq(supabase, params.sessionId);
  const event = await insertSessionEvent(supabase, {
    sessionId: params.sessionId,
    seq,
    kind: "narration",
    actor: "ai",
    actorUserId: params.userId,
    payload: {
      __v: 1,
      from_event: params.fromEventId,
      text: chosen.narration,
      npc_reaction: chosen.npcReaction
        ? {
            npc_id: chosen.npcReaction.npcId,
            text: chosen.npcReaction.text,
            npc_name: speaker?.name ?? null,
            npc_attitude: speaker?.attitudeLabel ?? null,
          }
        : null,
    } as unknown as Json,
  });

  // V3-C2, V3.2-44 — chaque esquisse avec qui ce tour a été un échange
  // (réplique, ou servie sans un mot quand le joueur s'adresse à quelqu'un)
  // avance son compteur d'ancrage. Best-effort, APRÈS que la narration est
  // déjà journalisée : un échec ici ne doit jamais faire disparaître une
  // narration réussie. Un id de vrai PNJ est ignoré
  // (`recordSketchSpeechAndMaybeAnchor` ne touche qu'aux esquisses).
  const echanges = esquissesDeLEchange({
    playerAction: params.playerAction,
    narration: chosen.narration ?? "",
    reactionNpcId: chosen.npcReaction?.npcId ?? null,
    esquisses: chosenNpcs,
  });
  for (const sketchId of echanges) {
    try {
      await recordSketchSpeechAndMaybeAnchor(supabase, {
        campaignId: params.campaignId,
        worldId: params.worldId,
        sessionId: params.sessionId,
        sketchId,
        callerId: params.userId,
      });
    } catch (erreur) {
      // Journalisé, pas propagé : la narration ci-dessus est déjà acquise.
      console.error("Mémorisation de l'échange avec l'esquisse impossible", erreur);
    }
  }

  // V3.2-45 — la narration a dit le vrai nom d'un présent connu par son seul
  // libellé : le personnage l'apprend. Même discipline best-effort.
  if (firstContext.trueNames.length > 0) {
    const texte = [chosen.narration ?? "", chosen.npcReaction?.text ?? ""].join("\n");
    try {
      await revelerNomsDits(supabase, { texte, trueNames: firstContext.trueNames, userId: params.userId });
    } catch (erreur) {
      console.error("Révélation d'un vrai nom impossible", erreur);
    }
  }

  // V3.2-268 (ADR 0144) — et le vrai nom d'une esquisse inconnue : elle le prend. Best-effort aussi.
  try {
    await revelerEsquissesNommees(supabase, { campaignId: params.campaignId, callerId: params.userId, texte: [chosen.narration ?? "", chosen.npcReaction?.text ?? ""].join("\n") });
  } catch (erreur) {
    console.error("Révélation du nom d'une esquisse impossible", erreur);
  }

  if (chosen.worldNote) {
    // V3-C3, V3.2-27 — même discipline best-effort : une note du monde
    // n'est jamais essentielle (specs/cible-locale-et-ia.md §4), la
    // narration reste acquise même si `ai_proposals` échoue à l'écrire.
    try {
      await proposeWorldNote(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        sessionId: params.sessionId,
        sessionEventId: event.id,
        entityId: chosen.worldNote.entityId,
        text: chosen.worldNote.text,
        ...(chosen.worldNote.aspect ? { aspect: chosen.worldNote.aspect } : {}),
        callerId: params.userId,
      });
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Proposition de note de monde impossible", erreur);
    }
  }

  if (chosen.npcItem) {
    // V3.2-54 — un objet montré par la narration entre dans l'inventaire du PNJ ; même discipline best-effort.
    try {
      const added = await addNarratedItem(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        sessionEventId: event.id,
        entityId: chosen.npcItem.npcId,
        name: chosen.npcItem.name,
        callerId: params.userId,
      });
      if (!added.ok && added.reason !== "refused" && added.reason !== "no_inventory") console.warn(`Objet du récit non ajouté (${added.reason})`);
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Objet du récit impossible à ajouter", erreur);
    }
  }

  if (chosen.npcCheck && params.npcCheckAllowed !== false) {
    // V3.2-52 — le PNJ a tenté quelque chose : le moteur lance son dé, la narration suivante racontera l'issue. Best-effort.
    try {
      await jouerJetDePnj(supabase, {
        worldId: params.worldId,
        sessionId: params.sessionId,
        npcId: chosen.npcCheck.npcId,
        action: chosen.npcCheck.action,
        tier: chosen.npcCheck.tier,
        callerId: params.userId,
        campaignId: params.campaignId,
        ...(chosen.npcCheck.onPc ? { onPc: { campaignId: params.campaignId, pcEntityId: params.playerEntityId, pcName: firstContext.playerName ?? "le personnage" } } : {}),
      });
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Jet du PNJ impossible", erreur);
    }
  }

  // V3.2-80 — ce que les PNJ se disent du personnage. Un tour déjà joué (« raconter autrement ») ne le refait pas. Best-effort.
  if (params.npcCheckAllowed !== false && (chosen.npcShare || chosen.npcRumour)) {
    const commun = { worldId: params.worldId, campaignId: params.campaignId, pcEntityId: params.playerEntityId, callerId: params.userId, sourceEventId: event.id };
    try {
      if (chosen.npcShare) await shareNpcKnowledge(supabase, { ...commun, fromId: chosen.npcShare.fromId, toId: chosen.npcShare.toId });
      if (chosen.npcRumour) await spreadRumour(supabase, { ...commun, npcId: chosen.npcRumour.npcId, claim: chosen.npcRumour.claim });
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Savoir des PNJ impossible à transmettre", erreur);
    }
  }

  // V3.2-15 — un présent se met à feindre, ou cesse : le moteur juge et pose le chiffre. Un tour rejoué ne le refait pas. Best-effort.
  if (chosen.npcFacade && params.npcCheckAllowed !== false) {
    try {
      const facade = await proposerFacade(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        sessionEventId: event.id,
        callerId: params.userId,
        npcId: chosen.npcFacade.npcId,
        pcEntityId: params.playerEntityId,
        proposee: chosen.npcFacade.proposee,
        // Les esquisses n'ont pas d'attitude enregistrée : seuls les présents réels (identifiant de fiche).
        presentIds: chosenNpcs.map((n) => n.id).filter((id) => UUID_FICHE.test(id)),
      });
      if (!facade.ok) console.warn(`Façade refusée par le moteur (${facade.raison})`);
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Façade impossible à poser", erreur);
    }
  }

  // V3.2-157 — un geste du personnage vu par un présent change ce qu'il ressent : le moteur juge et pose le chiffre. Un tour rejoué ne le refait pas. Best-effort.
  if (chosen.npcFeelings && chosen.npcFeelings.length > 0 && params.npcCheckAllowed !== false) {
    try {
      await appliquerRessentis(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        sessionId: params.sessionId,
        sessionEventId: event.id,
        callerId: params.userId,
        pcEntityId: params.playerEntityId,
        propositions: chosen.npcFeelings,
        presentIds: chosenNpcs.map((n) => n.id).filter((id) => UUID_FICHE.test(id)),
      });
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Ressenti du geste impossible à retenir", erreur);
    }
  }

  // V3.2-166 (ADR 0136) — un acte notable du personnage : le moteur le juge, le consigne et retient qui l'a vu. Un tour rejoué ne le refait pas. Best-effort.
  if (chosen.pcDeed && params.npcCheckAllowed !== false) {
    try {
      const scene = await getSceneState(supabase, params.campaignId);
      if (scene) {
        await proposerHautFait(
          supabase,
          {
            worldId: params.worldId,
            campaignId: params.campaignId,
            sessionEventId: event.id,
            callerId: params.userId,
            pcEntityId: params.playerEntityId,
            pcName: firstContext.playerName ?? "Le personnage",
            placeId: scene.locationId,
            hour: scene.time.day * 24 + scene.time.hour,
            presentIds: chosenNpcs.map((n) => n.id).filter((id) => UUID_FICHE.test(id)),
            anonymousWitnesses: chosenNpcs.filter((n) => !UUID_FICHE.test(n.id)).length,
          },
          chosen.pcDeed
        );
      }
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Haut fait impossible à retenir", erreur);
    }
  }

  // V3.2-154 — un présent se confie : le moteur juge le repère, et l'élément devient découvert. Un tour rejoué ne le refait pas. Best-effort.
  if (chosen.npcConfide && params.npcCheckAllowed !== false) {
    try {
      await appliquerAveu(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        sessionEventId: event.id,
        callerId: params.userId,
        npcId: chosen.npcConfide.npcId,
        repere: chosen.npcConfide.repere,
        presentIds: chosenNpcs.map((n) => n.id).filter((id) => UUID_FICHE.test(id)),
      });
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Aveu impossible à retenir", erreur);
    }
  }

  // V3.2-169 — un présent raconte au personnage ce qu'on dit de lui : s'il l'a vraiment entendu, le personnage l'apprend. Best-effort.
  if (chosen.pcHearsRumour && params.npcCheckAllowed !== false && UUID_FICHE.test(chosen.pcHearsRumour.npcId)) {
    try {
      await raconterSaReputation(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        pcEntityId: params.playerEntityId,
        callerId: params.userId,
        npcId: chosen.pcHearsRumour.npcId,
        sessionEventId: event.id,
      });
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Rumeur racontée au personnage non retenue", erreur);
    }
  }

  // V3.2-170 — la foule donne un surnom au personnage : le moteur le juge et le retient pour la ville. Best-effort.
  if (chosen.pcTitle && params.npcCheckAllowed !== false) {
    try {
      await proposerSurnom(supabase, { worldId: params.worldId, campaignId: params.campaignId, pcEntityId: params.playerEntityId, callerId: params.userId, sessionEventId: event.id }, chosen.pcTitle);
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Surnom impossible à retenir", erreur);
    }
  }

  // V3.2-64 — ce que la narration a montré des présents : humeur dans la scène, façon de parler découverte ou notée. Un tour rejoué ne le refait pas. Best-effort.
  if (chosen.observations && chosen.observations.length > 0 && params.npcCheckAllowed !== false) {
    try {
      await appliquerObservations(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        sessionId: params.sessionId,
        sessionEventId: event.id,
        callerId: params.userId,
        observations: chosen.observations,
      });
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Observations du récit impossibles à retenir", erreur);
    }
  }

  // V3.2-94 — une tâche confiée dans le récit : le moteur valide et pose la carte de l'offre.
  // Un tour déjà joué (« raconter autrement ») ne repropose rien. Best-effort.
  if (params.npcCheckAllowed !== false && (chosen.newQuest || chosen.questOffer || chosen.noticeQuest)) {
    try {
      const offert = await offrirQuete(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        sessionId: params.sessionId,
        sessionEventId: event.id,
        callerId: params.userId,
        playerEntityId: params.playerEntityId,
        offre: chosen.questOffer
          ? { kind: "existante", blockId: chosen.questOffer.questBlockId }
          : chosen.newQuest
            ? { kind: "nouvelle", quete: chosen.newQuest }
            : { kind: "annonce", quete: chosen.noticeQuest! },
      });
      if (!offert.ok) console.warn(`Quête proposée refusée par le moteur (${offert.raison})`);
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Offre de quête impossible", erreur);
    }
  }

  // V3.2-112 — un PNJ du casting présent demande de l'aide, si la destinée le permet et qu'aucune quête n'a été proposée ce tour.
  // Un tour déjà joué ne redemande rien. Best-effort : la narration ci-dessus est acquise ; le fait sert au tour suivant.
  if (params.npcCheckAllowed !== false && !chosen.newQuest && !chosen.questOffer && !chosen.noticeQuest) {
    try {
      await demanderDeLAide(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        sessionId: params.sessionId,
        sessionEventId: event.id,
        callerId: params.userId,
        playerEntityId: params.playerEntityId,
        destiny: parseTableSettings(rawSettings).solo_destiny,
        intrigues: firstContext.intrigueStates,
        presents: npcs,
      });
    } catch (erreur) {
      console.error("Demande d'aide impossible", erreur);
    }
  }

  // V3.2-112 — le récit montre le personnage servir une intrigue touchée : le moteur la fait avancer plus tôt.
  // Un tour déjà joué ne la pousse pas deux fois. Best-effort.
  const aidee = chosen.intrigueHelp ? chosenIntrigues.find((t) => t.token === chosen.intrigueHelp!.token) : undefined;
  if (params.npcCheckAllowed !== false && aidee) {
    try {
      await aiderIntrigue(supabase, { worldId: params.worldId, campaignId: params.campaignId, callerId: params.userId, seed: aidee.seed, sessionId: params.sessionId });
    } catch (erreur) {
      console.error("Intrigue impossible à faire avancer", erreur);
    }
  }

  // V3.2-95 — le récit dit une étape accomplie : le moteur vérifie, coche, et remet la récompense à la réussite.
  // Un tour déjà joué (« raconter autrement ») ne recoche rien : la récompense n'est remise qu'une fois. Best-effort.
  const etape = chosen.questStep ? chosenSteps.find((e) => e.token === chosen.questStep!.token) : undefined;
  let queteChangee = false;
  if (params.npcCheckAllowed !== false && etape) {
    try {
      const cochee = await cocherEtapeDeQuete(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        sessionId: params.sessionId,
        callerId: params.userId,
        playerEntityId: params.playerEntityId,
        blockId: etape.blockId,
        objectiveId: etape.objectiveId,
      });
      if (cochee.ok) {
        queteChangee = true;
        // V3.2-112 — une quête née d'une intrigue, réussie : l'intrigue est déjouée.
        if (cochee.reussie) {
          try {
            await contrecarrerIntrigueDeQuete(supabase, { campaignId: params.campaignId, worldId: params.worldId, callerId: params.userId, questBlockId: etape.blockId, sessionId: params.sessionId });
          } catch (erreur) {
            console.error("Intrigue liée à la quête impossible à déjouer", erreur);
          }
        }
      } else console.warn(`Étape de quête refusée par le moteur (${cochee.raison})`);
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Étape de quête impossible à cocher", erreur);
    }
  }

  // V3.2-32 — un rendez-vous annoncé par un présent : le moteur le juge, l'inscrit ou consigne le refus.
  // AVANT l'horloge, pour que la présence recalculée à l'heure suivante en tienne compte.
  // Un tour déjà joué (« raconter autrement ») ne réinscrit rien. Best-effort.
  if (chosen.schedule && params.npcCheckAllowed !== false) {
    try {
      const inscrit = await inscrireRendezVous(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        sessionEventId: event.id,
        callerId: params.userId,
        propose: chosen.schedule,
        personnes: chosenNpcs.map((n) => n.id),
        lieux: firstContext.schedulePlaceIds,
      });
      if (!inscrit.ok) console.warn(`Rendez-vous refusé par le moteur (${inscrit.raison})`);
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Rendez-vous impossible à inscrire", erreur);
    }
  }

  // V3.2-38 — un présent a parlé d'un absent : le moteur juge, donne une page, note le témoignage attribué.
  // Un tour déjà joué (« raconter autrement ») ne renote rien. Best-effort.
  if (chosen.testimony && params.npcCheckAllowed !== false) {
    try {
      const note = await noterTemoignage(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        sessionId: params.sessionId,
        sessionEventId: event.id,
        callerId: params.userId,
        propose: chosen.testimony,
        informants: chosenNpcs.map((n) => ({ id: n.id, name: n.name })),
        absents: chosenAbsents,
      });
      if (!note.ok) console.warn(`Témoignage refusé par le moteur (${note.raison})`);
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Témoignage impossible à noter", erreur);
    }
  }

  // V3.2-18 — le temps que ce tour a pris, APRÈS la narration : best-effort,
  // même discipline que ci-dessus. Le moteur borne la proposition ; une
  // durée écrite par le joueur a déjà été appliquée par `playTurn`.
  let time: GameTime | null = null;
  try {
    time = await advanceSceneAfterNarration(supabase, {
      campaignId: params.campaignId,
      callerId: params.userId,
      playerAction: params.playerAction,
      elapsed: chosen.elapsed ?? null,
      npcReplyText: chosen.npcReaction?.text ?? null,
    });
  } catch (erreur) {
    // Ignoré volontairement : la narration ci-dessus est déjà acquise.
    console.error("Avance de l'horloge après la narration impossible", erreur);
  }

  // V3.2-19 — le déplacement proposé, APRÈS l'horloge : `setScene` relit la
  // scène, l'heure avancée ci-dessus est donc conservée. Best-effort.
  let scene: SceneView | null = null;
  if (chosen.moveTo) {
    try {
      const moved = await moveSceneAfterNarration(supabase, {
        sessionId: params.sessionId,
        campaignId: params.campaignId,
        worldId: params.worldId,
        callerId: params.userId,
        playerEntityId: params.playerEntityId,
        locationId: chosen.moveTo.locationId,
        followers: chosen.moveTo.with,
      });
      if (moved) scene = await loadSceneView(supabase, { campaignId: params.campaignId, worldId: params.worldId });
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Déplacement de la scène après la narration impossible", erreur);
    }
  }

  // V3.2-171 — une flânerie proposée vers une rue voisine, seulement sans déplacement de lieu. Best-effort.
  if (!chosen.moveTo && chosen.walkStreet) {
    try {
      const bouge = await flanerApresLaNarration(supabase, {
        campaignId: params.campaignId,
        worldId: params.worldId,
        userId: params.userId,
        streetId: chosen.walkStreet.streetId,
        suivent: [params.playerEntityId, ...chosen.walkStreet.with],
      });
      if (bouge) scene = await loadSceneView(supabase, { campaignId: params.campaignId, worldId: params.worldId });
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Flânerie proposée par la narration impossible", erreur);
    }
  }

  // V3.2-19 — la pièce proposée, seulement si la scène n'a pas changé de
  // lieu : un déplacement l'emporte, et laisse les pièces derrière.
  if (!chosen.moveTo && (chosen.enterRoom || chosen.leaveRoom || firstContext.inSketchRoom) && firstContext.locationName) {
    try {
      const roomChanged = await applyRoomAfterNarration(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        callerId: params.userId,
        viewer: params.viewer,
        sessionEventId: event.id,
        playerAction: params.playerAction,
        enter: chosen.enterRoom,
        leave: chosen.leaveRoom ?? false,
        playerEntityId: params.playerEntityId,
        followers: chosen.roomWith ?? [],
        wikiRooms: firstContext.wikiRooms,
        locationName: firstContext.locationName,
        neighbourNames: firstContext.moveTargets.map((l) => l.name),
      });
      if (roomChanged) scene = await loadSceneView(supabase, { campaignId: params.campaignId, worldId: params.worldId });
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Pièce proposée par la narration impossible à poser", erreur);
    }
  }

  // V3.2-128 — le détail que la narration montre dans la pièce, confronté au plan : seulement si elle n'a changé ni de lieu ni de pièce.
  if (chosen.roomFeature && !chosen.moveTo && !chosen.enterRoom && !chosen.leaveRoom) {
    try {
      const detail = await appliquerDetailDeLaPiece(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        sessionEventId: event.id,
        pcId: params.playerEntityId,
        callerId: params.userId,
        detail: chosen.roomFeature,
        roomsVues: firstContext.wikiRooms,
      });
      if (!detail.ok && detail.reason !== "refused") console.warn(`Détail de la pièce non posé (${detail.reason})`);
    } catch (erreur) {
      // Ignoré volontairement : la narration ci-dessus est déjà acquise.
      console.error("Détail de la pièce impossible à juger", erreur);
    }
  }

  // V3.2-95 — une étape cochée change la colonne Quêtes : la scène dans la réponse fait relire l'écran (docs/CABLAGE.md C5).
  if (queteChangee && !scene) {
    try {
      scene = await loadSceneView(supabase, { campaignId: params.campaignId, worldId: params.worldId });
    } catch (erreur) {
      console.error("Relecture de la scène après une étape de quête impossible", erreur);
    }
  }

  return {
    ok: true,
    eventId: event.id,
    narration: chosen.narration,
    npcReaction: chosen.npcReaction,
    ...(time ? { time } : {}),
    ...(scene ? { scene } : {}),
    // Le cout de CHAQUE essai (garde ou non) est deja dans `ai_usage_log`,
    // un appel = une ligne, sans exception (regle absolue 13) — ce qui est
    // rendu ici decrit seulement l'essai retenu, jamais un total a
    // recalculer a la main.
    inputTokens: chosen.inputTokens,
    outputTokens: chosen.outputTokens,
  };
}

export type ReconstructTurnResult =
  /** `npcCheckAllowed` : faux pour l'ouverture, où personne n'a encore rien tenté (aucun jet de PNJ, comme à sa première narration). */
  | { ok: true; playerAction: string; facts: string[]; changes: string[]; hints: string[]; npcCheckAllowed?: boolean }
  | { ok: false; reason: string };

/**
 * V3-B4 — « raconter autrement » relit un tour DÉJÀ journalisé plutôt que
 * de le rejouer : jamais un dé relancé, jamais un fait recalculé. Le bouton
 * lui-même n'a pas encore d'écran où vivre (le fil, V3-D4, n'existe pas) —
 * cette fonction est prête pour lui, même motif que `buildSoloTurnContext`
 * laissée prête pour un appelant à venir.
 *
 * L'action du joueur n'est PAS dans `payload.facts` d'un `player_action`
 * (elle EST le fait, la phrase entière) ; pour un `roll`, elle se retrouve
 * en tête de `intent.text` — les deux formes déjà écrites par
 * `turnIntent.ts`, jamais redevinées ici.
 */
export async function reconstructTurnForNarration(supabase: TypedClient, sessionId: string, fromEventId: string): Promise<ReconstructTurnResult> {
  const rollOrAction = await getSessionEventById(supabase, fromEventId);
  // V3.2-213 : l'ouverture se raconte comme un tour ; ses faits sont dans son propre événement, sa consigne est celle de l'ouverture.
  const ouverture = rollOrAction?.kind === "rule_application" ? (rollOrAction.payload as Record<string, unknown> | null) : null;
  if (ouverture?.source === OPENING_SOURCE) {
    const faits = Array.isArray(ouverture.changes_text) ? ouverture.changes_text.filter((f): f is string => typeof f === "string") : [];
    const apresAbsence = (ouverture.opening as { after_absence?: unknown } | undefined)?.after_absence === true;
    return { ok: true, playerAction: consigneDOuverture(apresAbsence), facts: faits, changes: [], hints: [], npcCheckAllowed: false };
  }
  if (!rollOrAction || (rollOrAction.kind !== "roll" && rollOrAction.kind !== "player_action")) {
    return { ok: false, reason: "tour introuvable ou pas un roll/player_action" };
  }
  const payload = rollOrAction.payload as { facts?: unknown; intent?: { text?: unknown } } | null;
  const facts = Array.isArray(payload?.facts) ? payload!.facts.filter((f): f is string => typeof f === "string") : [];
  const playerAction = typeof payload?.intent?.text === "string" ? payload.intent.text : (facts[0] ?? "");

  const application = await findEventByFromEvent(supabase, sessionId, "rule_application", fromEventId);
  const applicationPayload = application?.payload as { changes_text?: unknown; hints_text?: unknown } | null;
  const changes = Array.isArray(applicationPayload?.changes_text) ? applicationPayload!.changes_text.filter((c): c is string => typeof c === "string") : [];
  const hints = Array.isArray(applicationPayload?.hints_text) ? applicationPayload!.hints_text.filter((h): h is string => typeof h === "string") : [];

  return { ok: true, playerAction, facts, changes, hints };
}

/**
 * V3.1-223 — pourquoi la narration n'a pas abouti, pour l'écran. Le corps
 * d'erreur complet reste dans la console du serveur ; l'écran n'en reçoit que
 * la phrase utile (`detailSansNarration`).
 */
export function raisonSansNarration(erreur: unknown): RaisonSansNarration {
  if (erreur instanceof AiProviderError) return erreur.raison;
  if (erreur instanceof AiRateLimitError) return "limite_app";
  return "echec";
}

/** La phrase du fournisseur quand il a refusé l'appel ; rien pour les autres causes. */
export function detailSansNarration(erreur: unknown): string | undefined {
  return erreur instanceof AiProviderError ? erreur.detail : undefined;
}

/**
 * V3.2-261 (ADR 0143) — un pas d'indexation du wiki, APRÈS la réponse : le
 * tour s'affiche sans l'attendre, et le modèle local encode un petit lot
 * pendant que la personne lit. Sans modèle d'embedding déclaré, une lecture
 * des fournisseurs et rien d'autre. Hors d'une requête (script, test), `after`
 * refuse : le pas part alors sans attendre, avec le même journal d'erreur.
 */
function indexerApresLaReponse(supabase: TypedClient, params: { worldId: string; userId: string; campaignId: string }): void {
  const pas = async () => {
    try {
      await indexWorldStep(supabase, { worldId: params.worldId, userId: params.userId, campaignId: params.campaignId });
    } catch (erreur) {
      console.error("Indexation du wiki impossible après le tour", params.worldId, erreur);
    }
  };
  try {
    after(pas);
  } catch (horsRequete) {
    console.warn("Indexation du wiki lancée hors requête", horsRequete instanceof Error ? horsRequete.message : horsRequete);
    void pas();
  }
}

export type NarrationDuTour =
  | { ok: true; text: string; npcReaction: { npcId: string; text: string } | null; time: GameTime | null; scene: SceneView | null }
  | { ok: false; raison: RaisonSansNarration; detail?: string };

/**
 * V3.1-216 — la narration d'un tour solo, telle que les routes l'appellent :
 * toujours APRÈS que le tour est écrit, toujours best-effort (specs/
 * cible-locale-et-ia.md §4 : aucune fonction essentielle ne dépend du succès
 * d'un appel de modèle). Un échec, un fournisseur absent : le tour reste
 * joué, et la raison remonte à l'écran (V3.1-223), jamais une erreur.
 *
 * Elle existe parce qu'un quatrième chemin la demande (le tour repris après
 * une fenêtre de réaction) : quatre copies du même bloc `try` dans quatre
 * routes valaient une fonction.
 */
export async function narrerTourSoloSansFaillir(
  supabase: TypedClient,
  params: Omit<SoloNarrationParams, "viewer" | "sessionId">,
): Promise<NarrationDuTour> {
  try {
    // V3.1-224 (ADR 0103) : le fournisseur du COMPTE qui joue, sinon celui de
    // l'environnement, sinon aucun — et le tour reste joué, muet (V3.1-223).
    // V4-225 : au cran « sans récit », rien ne part, et ce n'est pas une panne.
    if (await partieSansRecit(supabase, params.campaignId)) return { ok: false, raison: "sans_recit" };
    const provider = await resolveProviderForUser(supabase, params.userId);
    if (!provider) return { ok: false, raison: "aucun_fournisseur" };
    const [viewer, sessionId] = await Promise.all([
      buildViewerForWorld(supabase, params.worldId, params.userId),
      getOrOpenSessionForCampaign(supabase, params.campaignId),
    ]);
    const narrated = await narrateSoloTurn(supabase, provider, { ...params, viewer, sessionId });
    indexerApresLaReponse(supabase, params);
    return narrated.ok && narrated.narration
      ? { ok: true, text: narrated.narration, npcReaction: narrated.npcReaction ?? null, time: narrated.time ?? null, scene: narrated.scene ?? null }
      : { ok: false, raison: "inutilisable" };
  } catch (erreur) {
    console.error("Narration du tour impossible", erreur);
    return { ok: false, raison: raisonSansNarration(erreur), detail: detailSansNarration(erreur) };
  }
}
