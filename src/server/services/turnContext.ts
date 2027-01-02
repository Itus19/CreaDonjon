import "server-only";
import { listTrueNamesForEntities } from "@/src/server/repos/entityTrueNames";
import { direLInterdit } from "@/src/i18n/enversFr";
import { OU_CELA_VIT } from "@/src/i18n/milieuxFr";
import { secretDeLEnvers } from "@/src/core/rules/secretDeLEnvers";
import { amitieDansLaScene, nouvellesNonDites, phraseDeNouvelle, secretDesMoeurs, secretDuPouvoir, secretDeLaDiplomatie, type SceneNews, secretDeLaLoi, secretDesFois, secretDeLaTerre, secretDesPuissances, secretDuTrone, secretDesNouvelles, secretDesTemoins, secretDesTraces, secretDeLaViolence, secretDeLaSociete, secretDeLaCondition, secretDeLIntime, secretDesCoutumes } from "@/src/core/rules/sceneLife";
import { type BlockRow, listBlockVisibilityForEntities, listBlocksByTypeForEntities, listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listPartOfRelationsForWorld, listUnionsOf } from "@/src/server/repos/relations";
import { lieuxVoisins } from "@/src/core/rules/moveTargets";
import { lieuxDeLaCarteNommes } from "@/src/server/services/lieuxAlentour";
import { filterBlocks, type VisibilityLevel } from "@/src/core/visibility";
import { pronomsDeLaPage } from "@/src/core/rules/genreDeLaPage";
import { pronounGuidance, zPronouns } from "@/src/core/rules/pronouns";
import type { SupabaseClient } from "@supabase/supabase-js";
import { secretsDesMenaces } from "@/src/core/threats/contact";
import type { ThreatState } from "@/src/core/threats/threats";
import { menacesDesBlocs } from "@/src/server/services/menaces";
import type { Database } from "@/src/types/database";
import type { Viewer } from "@/src/core/visibility";
import { listDiscoveredEntityIds } from "@/src/server/services/discoveries";
import { rueDuPlanCourant, rueDuRecit, type RueDeLaScene } from "@/src/core/worldgen/ville/marcheEnVille";
import { buildTurnContext, type TurnContextInput, type TurnContextNpc, type TurnContextPlayer, type TurnContextQuest } from "@/src/core/ai/turnContext";
import { contexteConteuse, contexteQuestionMj } from "@/src/core/ai/conteuse";
import { CRANS_DU_RECIT, type SectionDuCran } from "@/src/core/ai/cransDuRecit";
import { cranDeViolence, type CranConte } from "@/src/core/campaigns/recit";
import { npcAddressedBy } from "@/src/core/ai/npcAddressed";
import { listDiscoveriesForUser } from "@/src/server/repos/entityDiscoveries";
import { searchWikiPassages } from "@/src/server/ai/wikiSearch";
import { demandeLaCarte } from "@/src/core/rules/demandeCarte";
import { bandTierFor, relationshipAxisLabel } from "@/src/core/psyche/bands";
import { zRelationshipBlockData } from "@/src/core/schemas/blocks/relationship";
import { ecouteDe, saisitSesParoles } from "@/src/core/rules/barriereDeLaLangue";
import { pageDesLangues } from "@/src/core/rules/langues";
import { esquissesAilleurs, esquissesIci, pieceCourante, presentsAilleurs, presentsIci } from "@/src/core/rules/scenePresence";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { remarquesSurPnj, texteDeParole } from "@/src/core/rules/observations";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { zPriceListBlockData } from "@/src/core/schemas/blocks/priceList";
import { phraseDesServicesFr } from "@/src/i18n/logementFr";
import { ligneDuMarcheFr, lignesDeLaSaisonFr } from "@/src/i18n/denreesFr";
import { lotsPourLeRecit } from "@/src/server/services/comptoir";
import { etalPourLeRecit } from "@/src/server/services/etalDesObjets";
import { humeursIci, idsEnManque, signesDe } from "@/src/server/services/consommateurs";
import { carteDeLaScene } from "@/src/server/services/marche";
import { CURRENCY_ORDER, type Currency } from "@/src/core/rules/currency";
import { tabAt } from "@/src/core/rules/tab";
import { type SceneState } from "@/src/core/rules/scene";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { jaugesDeSurvie, phraseSurvie } from "@/src/core/rules/survival";
import { phraseTrainDeVie } from "@/src/core/rules/trainDeVie";
import { phrasesDesGages } from "@/src/core/rules/gages";
import { phraseDeLaCompagnie } from "@/src/core/rules/compagnie";
import { CURRENCY_LABELS_FR, formatCpFr, formatTableEntryPrice } from "@/src/i18n/fr";
import { listBlocksForEntity, listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { intrigueSecrets } from "@/src/core/intrigues/contact";
import { manqueDesIntrigues } from "@/src/core/intrigues/manque";
import { coutumesVivantes } from "@/src/core/worldgen/coutumesEnVille";
import { usagesDeLIntime } from "@/src/core/worldgen/intime";
import { fichesIntimes } from "@/src/server/services/intime";
import { secretDesVies } from "@/src/core/rules/viesDesGens";
import { aisanceApparente } from "@/src/core/worldgen/condition";
import { BLOCS_DE_CONDITION, fichesDeCondition } from "@/src/server/services/conditionDesGens";
import { zIntrigueBlockData } from "@/src/core/schemas/blocks/intrigue";
import type { IntrigueState } from "@/src/core/intrigues/progress";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listRecentEventsByKind, listRecentEventsByKinds } from "@/src/server/repos/sessions";
import { lireBudget } from "@/src/core/rules/questReward";
import { filtrerBlocsVisibles } from "@/src/server/services/blocks";
import { filterSegments, genericPlayerViewer, isAdminViewer } from "@/src/core/visibility";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { TRAITS_LABEL, lireLesTraits, traitsEnMots } from "@/src/core/worldgen/traits";
import { APPEARANCE_LABEL, blockLabel } from "@/src/core/ai/npcPortrait";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import { concealedMarks } from "@/src/core/rules/concealedMarks";
import { ceQueLaVilleDit } from "@/src/server/services/reputation";
import { premierParagraphe } from "@/src/core/entities/premierePhrase";
import { paragraphesDe, secretsEntre } from "@/src/core/ai/secretsMj";
import { zRoomsBlockData, type Room } from "@/src/core/schemas/blocks/rooms";
import { BLOCS_DU_PLAN, planDepuisBlocs } from "@/src/server/services/scenePlan";
import { planDuRecitPour } from "@/src/server/services/detailsDeLaPiece";
import { loadWeatherContext } from "@/src/server/services/sceneWeather";
import { weatherForScene } from "@/src/core/weather/sceneWeather";
import { describeWeatherForAi } from "@/src/core/ai/weatherText";
import { natureDuRecit } from "@/src/server/services/natureDuRecit";
import { ligneDeRoute } from "@/src/core/voyage/recit";
import { sceneDateLabel } from "@/src/core/calendar/sceneDateLabel";
import { estQuestionDirecte } from "@/src/core/ai/npcAddressed";
import { undoneEventIds } from "@/src/core/rules/turnUndo";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { axesDepuisJson } from "@/src/core/psyche/perception";
import { consigneFacade } from "@/src/core/psyche/attitudeFacade";
import { listActiveQuestsForWorld, listQuestsForWorld, type ActiveQuestSummary } from "@/src/server/services/quests";
import { NPC_CHECK_SOURCE } from "@/src/server/services/npcChecks";
import { getRuntimeState } from "@/src/server/repos/runtimeState";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { npcTemperamentText, playerStateText } from "@/src/core/ai/sceneCharacters";
import { zPersonalityBlockData, type PersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { attractionsOf, orientationText } from "@/src/core/psyche/orientation";
import { intimacyNarration } from "@/src/core/psyche/intimacyNarration";
import { ageFromCharacter } from "@/src/core/genealogy/lifeDates";
import { sceneCalendarDate } from "@/src/core/rules/scene";
import type { GameDate } from "@/src/core/calendar/types";
import { hiddenInterestsText, interestsAsShown, interestsText, isAdultAge, type IntimacyGate } from "@/src/core/psyche/interests";

/** V3-B4 — « les *n* dernières narrations » : même n que `RECENT_EVENTS_KEPT` (`src/core/rules/scene.ts`), pas de raison d'en choisir un autre. */
export const RECENT_NARRATIONS_KEPT = 5;

type TypedClient = SupabaseClient<Database>;

/**
 * V3-B3 — Résout les entrées côté base pour `buildTurnContext` (pur,
 * `src/core/ai/turnContext.ts`) : la scène courante, les présents avec
 * `known_as` appliqué et leur bande d'attitude nommée, les quêtes actives.
 *
 * **Toujours reconstruit, jamais mis en cache d'un tour à l'autre** — trou
 * n° 2 d'ADR 0009. Chaque appel relit `scene_states` : la boucle appelle
 * cette fonction après avoir écrit la scène du tour (`playTurn`), jamais
 * avant.
 *
 * **`viewer` vient TOUJOURS de l'appelant, jamais construit ici.** C'est ce
 * qui borne le contexte par l'audience (règle absolue 11) : cette fonction
 * ne peut pas s'élever elle-même à un viewer `gm`, elle transmet
 * simplement celui qu'on lui donne à `listActiveQuestsForWorld` — qui fait
 * déjà le filtrage réel (`filterBlocks`, éprouvé par
 * `visibilityRls.integration.test.ts`).
 */

/** L'axe "attitude générale" — le même mot que "cordial"/"hostile" déjà montré ailleurs dans l'écran solo (V3-D3). Les six autres axes (mefiance, respect...) restent hors de ce contexte : plus de nuance que ce dont une narration de deux phrases a besoin. */
const GENERAL_ATTITUDE_AXIS = "friendship_hostility" as const;

/** `relationship` blocks du PERSONNAGE JOUÉ, indexés par cible — c'est SA perception qui compte pour `known_as`, jamais celle du PNJ. */
export async function knownAsByTarget(supabase: TypedClient, playerEntityId: string): Promise<Map<string, string>> {
  const blocks = await listBlocksForEntity(supabase, playerEntityId);
  const map = new Map<string, string>();
  for (const block of blocks) {
    if (block.block_type !== "relationship") continue;
    const parsed = zRelationshipBlockData.safeParse(block.data);
    if (!parsed.success || parsed.data.target?.kind !== "entity" || parsed.data.knownAs.trim() === "") continue;
    map.set(parsed.data.target.id, parsed.data.knownAs);
  }
  return map;
}

/** Au-delà, la description d'un PNJ est coupée : il en faut assez pour savoir qui il est, pas sa biographie. */
const NPC_DESCRIPTION_MAX = 240;

/**
 * V3.2-81 — Pour ce que sait le personnage, un signe distinctif dissimulé
 * (tatouage sous la manche) n'est pas vu : il reste dans ce que sait le MJ
 * (`secretsByEntity`), que la narration ne dit pas. Le MJ, lui, le lit.
 */
function sansSignesCaches<T extends { concealed?: unknown }>(segments: readonly T[], viewer: Viewer): T[] {
  return isAdminViewer(viewer) ? [...segments] : segments.filter((segment) => !segment.concealed);
}

/**
 * Le premier paragraphe que CE viewer peut lire, par entité (premier bloc
 * `text` dans l'ordre d'affichage) : la même lecture que la description du
 * lieu (`resolveLocationPage`). Un secret de MJ n'y entre jamais (règle 11).
 */
export function firstParagraphByEntity(blocks: Awaited<ReturnType<typeof listBlocksByTypesForEntities>>, viewer: Viewer): Map<string, string> {
  const out = new Map<string, string>();
  for (const bloc of filtrerBlocsVisibles(blocks, viewer).sort((a, b) => a.display_order - b.display_order)) {
    if (out.has(bloc.entity_id)) continue;
    const parsed = zTextBlockData.safeParse(bloc.data);
    if (!parsed.success) continue;
    const aware = sansSignesCaches(parsed.data.segments, viewer).map((segment) => ({ ...segment, visibility: { ...segment.visibility, createdBy: null } }));
    const paragraphe = premierParagraphe(filterSegments(aware, viewer));
    if (!paragraphe) continue;
    out.set(bloc.entity_id, paragraphe.length <= NPC_DESCRIPTION_MAX ? paragraphe : `${paragraphe.slice(0, NPC_DESCRIPTION_MAX - 1).trimEnd()}…`);
  }
  return out;
}

/** V4-31 — Les traits physiques rangés sur chaque page, en quelques mots, que CE viewer peut lire. */
function traitsByEntity(blocks: Awaited<ReturnType<typeof listBlocksByTypesForEntities>>, viewer: Viewer): Map<string, string> {
  const out = new Map<string, string>();
  for (const bloc of filtrerBlocsVisibles(blocks.filter((b) => b.block_type === "infobox" && blockLabel(b) === TRAITS_LABEL), viewer)) {
    const lu = zInfoboxBlockData.safeParse(bloc.data);
    const enMots = lu.success ? traitsEnMots(lireLesTraits(lu.data.entries).mots) : null;
    if (enMots) out.set(bloc.entity_id, enMots);
  }
  return out;
}

/**
 * V4-31 — Qui sont les présents, pour le récit : leurs traits en quelques mots,
 * et le premier paragraphe de leur page. Le portrait « Apparence » est écrit
 * pour la personne qui joue : dès que les traits existent, il ne part plus au
 * modèle. Une page d'avant les traits garde le sien.
 */
export function quiSontLesPresents(blocks: Awaited<ReturnType<typeof listBlocksByTypesForEntities>>, viewer: Viewer): { traits: Map<string, string>; descriptions: Map<string, string> } {
  const traits = traitsByEntity(blocks, viewer);
  const textes = blocks.filter((b) => b.block_type === "text" && !(traits.has(b.entity_id) && blockLabel(b) === APPEARANCE_LABEL));
  return { traits, descriptions: firstParagraphByEntity(textes, viewer) };
}

/** Tous les paragraphes que CE viewer peut lire, par entité, blocs `text` dans l'ordre d'affichage (ADR 0117). */
function paragraphsByEntity(blocks: Awaited<ReturnType<typeof listBlocksByTypesForEntities>>, viewer: Viewer): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const bloc of filtrerBlocsVisibles(blocks, viewer).sort((a, b) => a.display_order - b.display_order)) {
    const parsed = zTextBlockData.safeParse(bloc.data);
    if (!parsed.success) continue;
    const aware = sansSignesCaches(parsed.data.segments, viewer).map((segment) => ({ ...segment, visibility: { ...segment.visibility, createdBy: null } }));
    out.set(bloc.entity_id, [...(out.get(bloc.entity_id) ?? []), ...paragraphesDe(filterSegments(aware, viewer))]);
  }
  return out;
}

/**
 * ADR 0117 — deux lectures de la même page : ce que le personnage sait (le
 * lecteur « joueur » de la campagne : le propriétaire du monde qui joue en
 * solo verrait sinon tout comme s'il le savait) et ce que le MJ sait. Pour un
 * lecteur qui n'est pas MJ, les deux sont le même lecteur : aucun secret.
 */
export function lecteursDuTour(viewer: Viewer, campaignId: string): { joueur: Viewer; mj: Viewer } {
  return { joueur: isAdminViewer(viewer) ? genericPlayerViewer(campaignId) : viewer, mj: viewer };
}

/** Les secrets du MJ par entité : ce que `mj` lit et que `joueur` ne lit pas. */
export function secretsByEntity(blocks: Awaited<ReturnType<typeof listBlocksByTypesForEntities>>, lecteurs: { joueur: Viewer; mj: Viewer }): Map<string, string> {
  const out = new Map<string, string>();
  if (lecteurs.joueur === lecteurs.mj) return out;
  const connus = paragraphsByEntity(blocks, lecteurs.joueur);
  for (const [entityId, complets] of paragraphsByEntity(blocks, lecteurs.mj)) {
    const secret = secretsEntre(complets, connus.get(entityId) ?? []);
    if (secret) out.set(entityId, secret);
  }
  return out;
}

/**
 * V3.2-100 — le tempérament de chaque présent (`npcTemperamentText`). Un bloc
 * `personality` que le personnage peut lire va dans la ligne du PNJ ; un bloc
 * que seul le MJ lit va dans ses secrets (ADR 0117) : l'IA le joue sans le dire.
 *
 * V3.2-40 — et ses centres d'intérêt : dans la ligne, les trois plus forts et
 * le dégoût le plus fort tels qu'il les MONTRE ; dans les secrets, ce qu'il
 * cache derrière une façade ou la posture qu'il a prise face à la norme.
 */
function temperamentsByEntity(
  blocks: Awaited<ReturnType<typeof listBlocksByTypesForEntities>>,
  lecteurs: { joueur: Viewer; mj: Viewer },
  gateFor: (entityId: string) => IntimacyGate
): { connu: Map<string, string>; secret: Map<string, string> } {
  const lire = (viewer: Viewer) => {
    const out = new Map<string, PersonalityBlockData>();
    for (const bloc of filtrerBlocsVisibles(blocks, viewer)) {
      if (out.has(bloc.entity_id)) continue;
      const parsed = zPersonalityBlockData.safeParse(bloc.data);
      if (!parsed.success) {
        console.error("Bloc de personnalité illisible, omis du contexte", bloc.entity_id, parsed.error.issues);
        continue;
      }
      out.set(bloc.entity_id, parsed.data);
    }
    return out;
  };
  const ligne = (id: string, data: PersonalityBlockData) =>
    [npcTemperamentText(data), interestsText(interestsAsShown(data.interests), gateFor(id))].filter((t): t is string => t !== null).join(" ; ") || null;
  const connusBruts = lire(lecteurs.joueur);
  const connu = new Map<string, string>();
  for (const [id, data] of connusBruts) {
    const texte = ligne(id, data);
    if (texte) connu.set(id, texte);
  }
  const secret = new Map<string, string>();
  for (const [id, data] of lecteurs.joueur === lecteurs.mj ? new Map<string, PersonalityBlockData>() : lire(lecteurs.mj)) {
    const temperament = connusBruts.has(id) ? null : ligne(id, data);
    const facades = hiddenInterestsText(data.interests, gateFor(id));
    const texte = [temperament ? `Son ${temperament}.` : null, facades ? `En secret, ${facades}.` : null].filter((t): t is string => t !== null).join(" ");
    if (texte) secret.set(id, texte);
  }
  return { connu, secret };
}

/** V3.2-45 — le vrai nom d'un PNJ que le personnage ne connaît que par son libellé, en secret du MJ (ADR 0117). */
function vraiNomSecret(trueName: string): string {
  return `Son vrai nom est ${trueName}. Le personnage ne le connaît pas : ne l'écris pas, sauf si ce PNJ se présente ou qu'on le lui apprend.`;
}

/** Le mot de l'attitude générale ; `null` quand on ne sait rien : une personne inconnue ne se dit que si l'accueil de sa ville penche (V4-35). */
function motDeLAttitude(value: number | null, connue: boolean): string | null {
  if (value === null || (!connue && bandTierFor(value) === "neutral")) return null;
  return relationshipAxisLabel(GENERAL_ATTITUDE_AXIS, value);
}

/** V4-378 — les présents dont le personnage ne comprend aucune langue ; une bête n'en est pas une. */
function lesIncompris(scene: SceneState | null, pc: string, blocs: readonly BlockRow[], ids: readonly string[]): Set<string> {
  if (!pageDesLangues(scene)) return new Set();
  return new Set(
    ids.filter((id) => {
      const fiche = zStatblockBlockData.safeParse(blocs.find((b) => b.entity_id === id && b.block_type === "statblock")?.data).data;
      if (fiche && !/^human/i.test(fiche.creature_type.trim())) return false;
      return !saisitSesParoles(ecouteDe(scene, pc, { id, langues: fiche?.languages }));
    })
  );
}

async function resolvePresentNpcs(
  supabase: TypedClient,
  params: {
    worldId: string;
    campaignId: string;
    playerEntityId: string;
    viewer: Viewer;
    present: { entityId: string; zone: TurnContextNpc["zone"]; disposition?: string }[];
    /** V3.2-137 — la date du jour du monde, pour l'âge tiré de la naissance (sans elle, seul l'ancien champ `age` compte). */
    today?: Promise<GameDate | null>;
    /** V3.2-137 — le réglage « Récit » permet-il les scènes intimes ? Lu une fois par tour, à la demande (`docs/QUOTAS.md` Q1). */
    scenesIntimes?: () => Promise<boolean>;
    /** V4-35 — la scène, pour l'accueil que sa ville fait à qui on ne connaît pas. */
    scene: SceneState | null;
  }
): Promise<{ npcs: TurnContextNpc[]; secrets: { name: string; text: string }[]; trueNames: { entityId: string; trueName: string }[]; ages: ReadonlyMap<string, number | null>; incompris: ReadonlySet<string>; blocsDeCondition: { entity_id: string; block_type: string; data: unknown }[]; blocsIntimes: { entity_id: string; block_type: string; data: unknown }[] }> {
  const others = params.present.filter((p) => p.entityId !== params.playerEntityId);
  if (others.length === 0) return { npcs: [], secrets: [], trueNames: [], ages: new Map(), incompris: new Set(), blocsDeCondition: [], blocsIntimes: [] };
  const lecteurs = lecteursDuTour(params.viewer, params.campaignId);

  // V3.1-193 : les blocs `character` des présents, en UNE requête avec le reste (client du joueur : la RLS ne rend que ce qu'il peut voir).
  // 26 nov. : et leurs blocs `text`, pour dire au modèle qui ils sont (une lecture de plus, groupée).
  // V3.2-45 : les vrais noms tenus secrets (nom pour la table, ADR 0105), seulement pour le MJ du monde.
  // V3.2-15 : et leurs attitudes envers le personnage, ressenti et façade, en une lecture (avant : une par présent).
  // V3.2-64 : et ce que le personnage en a découvert (une lecture des facettes), avec leurs inventaires dans la lecture des blocs.
  const [entities, knownAs, characterBlocks, textBlocks, trueNames, attitudes, facettes] = await Promise.all([
    listEntitiesByIds(supabase, others.map((p) => p.entityId)),
    knownAsByTarget(supabase, params.playerEntityId),
    listBlocksByTypeForEntities(
      supabase,
      others.map((p) => p.entityId),
      "character"
    ),
    // V3.2-100 : et leur bloc `personality`, dans la même lecture. V4-221 : et leurs convictions et leur métier, pour leur condition matérielle.
    listBlocksByTypesForEntities(
      supabase,
      others.map((p) => p.entityId),
      ["text", "inventory", ...BLOCS_DE_CONDITION, ...(pageDesLangues(params.scene) ? ["statblock"] : [])]
    ),
    lecteurs.joueur !== lecteurs.mj ? listTrueNamesForEntities(supabase, others.map((p) => p.entityId)) : Promise.resolve([]),
    listAttitudesTowardTarget(supabase, { campaignId: params.campaignId, sourceEntityIds: others.map((p) => p.entityId), targetEntityId: params.playerEntityId }),
    listFacetDiscoveries(supabase, { campaignId: params.campaignId, entityIds: others.map((p) => p.entityId), userId: params.viewer.kind === "user" ? params.viewer.userId : null }),
  ]);
  const remarques = await remarquesDesPresents(supabase, { worldId: params.worldId, others, blocs: textBlocks, facettes });
  const attitudeById = new Map(attitudes.map((a) => [a.source_entity_id, { ressenti: axesDepuisJson(a.axes) ?? {}, facade: axesDepuisJson(a.shown_axes) }]));
  const textes = textBlocks.filter((b) => b.block_type === "text");
  const { traits: traitsById, descriptions: descriptionById } = quiSontLesPresents(textBlocks, lecteurs.joueur);
  const secretById = secretsByEntity(textes, lecteurs);
  // V3.2-40 : la sexualité ne part au modèle que si le réglage « Récit » permet les scènes intimes et que le PNJ est adulte (âge connu).
  // Une lecture de la campagne, seulement quand un présent a l'intérêt « sexualité » (`docs/QUOTAS.md` Q1).
  const sexualiteEnJeu = textBlocks.some(
    (b) => b.block_type === "personality" && (zPersonalityBlockData.safeParse(b.data).data?.interests.some((i) => i.key === "sexuality") ?? false)
  );
  const lireScenesIntimes = params.scenesIntimes ?? (async () => parseTableSettings(await getCampaignTableSettingsRaw(supabase, params.campaignId)).recit.scenes_intimes);
  const intimateScenesAllowed = sexualiteEnJeu && (await lireScenesIntimes());
  // V3.2-137 : l'âge vient aussi de la naissance (V3.1-48), à la date du jour du monde ; avant, seul l'ancien champ `age` comptait.
  const today = (await params.today) ?? null;
  const ageById = new Map<string, number | null>();
  for (const b of characterBlocks) ageById.set(b.entity_id, ageFromCharacter(b.data, today));
  const gateFor = (id: string): IntimacyGate => ({ romancesActive: true, intimateScenesAllowed, isAdult: isAdultAge(ageById.get(id)) });
  const temperaments = temperamentsByEntity(textBlocks.filter((b) => b.block_type === "personality"), lecteurs, gateFor);
  const nameById = new Map(entities.map((e) => [e.id, e.name]));
  const pronounsById = new Map<string, string>();
  // V5-82 : à défaut de fiche, le genre écrit sur la page. Le récit n'accorde que sur ce que le personnage peut en lire.
  const encadres = textBlocks.filter((b) => b.block_type === "infobox");
  const lisibles = filtrerBlocsVisibles(encadres, lecteurs.joueur);
  const pronomsDe = (id: string, encadresLus: readonly (typeof textBlocks)[number][]) => pronomsDeLaPage([...characterBlocks, ...encadresLus].filter((b) => b.entity_id === id)) ?? undefined;
  for (const { entityId } of others) {
    const guidance = pronounGuidance(pronomsDe(entityId, lisibles));
    if (guidance) pronounsById.set(entityId, guidance);
  }

  const npcs: TurnContextNpc[] = [];
  for (const p of others) {
    // V3.2-15 (ADR 0111) : le mot dit ce que le PNJ LAISSE VOIR ; ce qu'il ressent, s'il feint, part dans ses secrets.
    const attitude = attitudeById.get(p.entityId);
    // V4-35 : sans façade, l'accueil de sa ville compte tant qu'aucun vrai lien n'est fait.
    const connue = attitude?.ressenti[GENERAL_ATTITUDE_AXIS] ?? null;
    const facade = attitude?.facade?.[GENERAL_ATTITUDE_AXIS];
    const value = facade ?? amitieDansLaScene(params.scene, p.entityId, connue);
    npcs.push({
      id: p.entityId,
      name: knownAs.get(p.entityId) ?? nameById.get(p.entityId) ?? p.entityId,
      attitudeLabel: motDeLAttitude(value, connue !== null || facade !== undefined),
      zone: p.zone,
      ...(pronounsById.has(p.entityId) ? { pronouns: pronounsById.get(p.entityId) } : {}),
      ...(descriptionById.has(p.entityId) ? { description: descriptionById.get(p.entityId) } : {}),
      ...(traitsById.has(p.entityId) ? { traits: traitsById.get(p.entityId) } : {}),
      ...(temperaments.connu.has(p.entityId) ? { temperament: temperaments.connu.get(p.entityId) } : {}),
      ...(remarques.has(p.entityId) ? { noticed: remarques.get(p.entityId) } : {}),
    });
  }
  const trueNameById = new Map(trueNames.map((t) => [t.entityId, t.trueName]));
  // V3.2-65 : l'orientation de chaque présent adulte, celle de la fiche ou tirée à graine fixe, en secret du MJ (le moteur plafonne l'attirance avec elle).
  // V3.2-137 : et ses penchants d'intimité nommés, seulement si le réglage « Récit » permet les scènes intimes.
  const orientationParId = new Map<string, string>();
  const intimiteParId = new Map<string, string>();
  if (lecteurs.joueur !== lecteurs.mj) {
    const blocsMj = filtrerBlocsVisibles(
      textBlocks.filter((b) => b.block_type === "personality"),
      lecteurs.mj
    );
    for (const n of npcs) {
      if (!isAdultAge(ageById.get(n.id))) continue;
      const bloc = blocsMj.find((b) => b.entity_id === n.id);
      const intimacy = bloc ? zPersonalityBlockData.safeParse(bloc.data).data?.intimacy : null;
      const orientation = intimacy?.orientation ?? null;
      const penchants = intimacyNarration(intimacy);
      if (penchants && (await lireScenesIntimes())) intimiteParId.set(n.id, `Intimité : ${penchants}.`);
      const { sexual, romantic } = attractionsOf(n.id, orientation, pronomsDe(n.id, encadres)?.sets ?? []);
      const texte = orientationText(sexual, romantic, orientation);
      if (texte) orientationParId.set(n.id, `Orientation : ${texte}.`);
    }
  }
  const secrets = npcs.flatMap((n) => {
    const temperamentSecret = temperaments.secret.get(n.id);
    const attitude = attitudeById.get(n.id);
    const facade = attitude ? (consigneFacade(attitude.ressenti, attitude.facade) ?? undefined) : undefined;
    const text = [secretById.get(n.id), temperamentSecret, orientationParId.get(n.id), intimiteParId.get(n.id), facade, trueNameById.has(n.id) ? vraiNomSecret(trueNameById.get(n.id)!) : undefined]
      .filter((t): t is string => t !== undefined)
      .join(" ");
    return text ? [{ name: n.name, text }] : [];
  });
  return { npcs, secrets, trueNames, ages: ageById, incompris: lesIncompris(params.scene, params.playerEntityId, textBlocks, others.map((p) => p.entityId)), blocsDeCondition: textBlocks.filter((b) => BLOCS_DE_CONDITION.includes(b.block_type)), blocsIntimes: [...textBlocks.filter((b) => b.block_type === "personality" || b.block_type === "infobox"), ...characterBlocks.map((b) => ({ entity_id: b.entity_id, block_type: "character", data: b.data }))] };
}

/**
 * V3-C2 — Les esquisses de la scène (`SceneState.sketches`) rejoignent les
 * PNJ réels dans le MÊME `npcIds` fermé : un identifiant local, jamais une
 * ligne `entities`, donc aucun aller-retour à `getCurrentAttitude`/
 * `knownAsByTarget` (les deux supposent une vraie entité). Le modèle peut
 * ainsi la faire parler (`npc_reaction`) sans jamais inventer son nom — le
 * générateur l'a déjà tiré (`sceneSketches.ts`).
 */
/**
 * V3.2-28 — Les présents du lieu qui sont dans une autre pièce, nommés comme
 * le joueur les connaît. Deux lectures (entités, `known_as`), seulement
 * quand quelqu'un est ailleurs : le cas courant (tout le monde ensemble) ne
 * coûte rien de plus.
 */
async function resolveElsewhere(
  supabase: TypedClient,
  params: { playerEntityId: string; scene: SceneState | null }
): Promise<{ name: string; room: string | null }[]> {
  if (!params.scene) return [];
  const reels = presentsAilleurs(params.scene).filter((p) => p.entityId !== params.playerEntityId);
  const esquisses = esquissesAilleurs(params.scene).map((s) => ({ name: s.name, room: s.room ?? null }));
  if (reels.length === 0) return esquisses;
  const [entities, knownAs] = await Promise.all([listEntitiesByIds(supabase, reels.map((p) => p.entityId)), knownAsByTarget(supabase, params.playerEntityId)]);
  const nameById = new Map(entities.map((e) => [e.id, e.name]));
  // Une entité que la RLS cache au joueur ne sort pas de son nom (règle 11) : on la tait.
  const nommes = reels.flatMap((p) => {
    const name = knownAs.get(p.entityId) ?? nameById.get(p.entityId);
    return name ? [{ name, room: p.room ?? null }] : [];
  });
  return [...nommes, ...esquisses];
}

/**
 * V3.2-31 — Les allées et venues que le personnage a vues depuis la dernière
 * narration (`sceneLife.ts`), en faits établis : l'IA les raconte, elle ne
 * les invente pas (§9). Une esquisse garde le libellé qu'elle avait ; une
 * entité est nommée comme le joueur la connaît, et tue si la RLS la cache
 * (règle 11). Une lecture de plus seulement quand une entité partie n'est
 * plus parmi les présents, ce qui reste rare.
 */
async function resolveLifeNews(
  supabase: TypedClient,
  params: { scene: SceneState; playerEntityId: string; npcs: TurnContextNpc[]; violenceCrue: () => Promise<boolean> }
): Promise<string[]> {
  const nommees = await nommerLesNouvelles(supabase, { news: nouvellesNonDites(params.scene), playerEntityId: params.playerEntityId, connus: params.npcs });
  const crue = nommees.some((n) => n.change === "event") && (await params.violenceCrue());
  return nommees.map((n) => phraseDeNouvelle(n.nom, n.change, crue));
}

/** Des allées et venues, sous le nom que le personnage connaît ; une entité que la RLS cache est tue. */
export async function nommerLesNouvelles(
  supabase: TypedClient,
  params: { news: readonly SceneNews[]; playerEntityId: string; connus: readonly { id: string; name: string }[] }
): Promise<{ nom: string; change: SceneNews["change"] }[]> {
  const { news } = params;
  if (news.length === 0) return [];
  const known = new Map(params.connus.map((n) => [n.id, n.name]));
  const missing = news.filter((n) => n.name === null && !known.has(n.id)).map((n) => n.id);
  if (missing.length > 0) {
    const [entities, knownAs] = await Promise.all([listEntitiesByIds(supabase, missing), knownAsByTarget(supabase, params.playerEntityId)]);
    for (const e of entities) known.set(e.id, knownAs.get(e.id) ?? e.name);
  }
  return news.flatMap((n) => {
    const nom = n.name ?? known.get(n.id);
    return nom ? [{ nom, change: n.change }] : [];
  });
}

function sketchesAsNpcs(scene: SceneState): TurnContextNpc[] {
  return esquissesIci(scene).map((s) => {
    // V3.2-64 : l'humeur qu'une narration a vue chez une esquisse, comme fait établi.
    const noticed = remarquesSurPnj({ objets: [], parle: null, humeur: s.disposition ?? null });
    return { id: s.id, name: s.name, attitudeLabel: motDeLAttitude(amitieDansLaScene(scene, s.id, null), false), zone: s.zone, note: s.trait, ...(noticed ? { noticed } : {}) };
  });
}

/**
 * V3.2-64 — Ce que le personnage a déjà remarqué de chaque présent, retenu
 * par le moteur : son humeur dans la scène, les objets découverts de son
 * inventaire, sa façon de parler une fois entendue (facette `speech`). Rien
 * qui ne soit découvert : un objet caché non trouvé n'apparaît pas.
 *
 * Coût : aucune lecture de plus que les blocs et les facettes déjà lus, sauf
 * une résolution des noms de règle quand un objet découvert renvoie à une
 * fiche de règle (deux lectures).
 */
async function remarquesDesPresents(
  supabase: TypedClient,
  params: {
    worldId: string;
    others: { entityId: string; disposition?: string }[];
    blocs: { entity_id: string; block_type: string; data: unknown }[];
    facettes: Map<string, Set<string>>;
  }
): Promise<Map<string, string>> {
  const objetsVus = new Map<string, { label?: string; key?: string }[]>();
  for (const p of params.others) {
    const connus = params.facettes.get(p.entityId);
    const bloc = params.blocs.find((b) => b.entity_id === p.entityId && b.block_type === "inventory");
    const sac = connus && bloc ? zInventoryBlockData.safeParse(bloc.data) : null;
    if (!sac?.success || !connus) continue;
    objetsVus.set(
      p.entityId,
      sac.data.items
        .filter((i) => connus.has(`item:${i.id}`))
        .map((i) => ("ref" in i ? (i.ref.kind === "rule" ? { key: i.ref.key } : {}) : { label: i.label }))
    );
  }
  const cles = [...new Set([...objetsVus.values()].flat().flatMap((o) => (o.key ? [o.key] : [])))];
  const rulesetId = cles.length > 0 ? await getWorldDefaultRulesetId(supabase, params.worldId) : null;
  const noms = rulesetId ? await resolveRuleNames(supabase, rulesetId, "fr", cles) : new Map<string, string>();

  const resultat = new Map<string, string>();
  for (const p of params.others) {
    const objets = (objetsVus.get(p.entityId) ?? []).flatMap((o) => (o.label ? [o.label] : o.key ? [noms.get(o.key) ?? o.key] : []));
    const fiche = params.facettes.get(p.entityId)?.has("speech") ? params.blocs.find((b) => b.entity_id === p.entityId && b.block_type === "personality") : undefined;
    const lue = fiche ? zPersonalityBlockData.safeParse(fiche.data) : null;
    const texte = remarquesSurPnj({ objets, parle: lue?.success ? texteDeParole(lue.data.speech) : null, humeur: p.disposition ?? null });
    if (texte) resultat.set(p.entityId, texte);
  }
  return resultat;
}

/**
 * Le personnage joué, que la narration tutoie : son nom, ses pronoms,
 * V3.2-100 son état (PV, états, épuisement), et V3.2-104 son apparence et ses
 * signes dissimulés, écrits par la personne qui joue dans le bloc Texte de sa
 * fiche. Trois lectures de plus par tour narré (l'entité, ses blocs
 * `character` et `text` ensemble, son état de jeu), en parallèle du reste. Les
 * PV max sont une valeur dérivée (règle 16) : l'appelant qui a déjà calculé la
 * fiche les passe ; sans eux, l'état dit les PV seuls.
 */
async function resolvePlayer(
  supabase: TypedClient,
  params: {
    playerEntityId: string;
    campaignId: string;
    hpMax: number | null;
    lecteurs: { joueur: Viewer; mj: Viewer };
    today: Promise<GameDate | null>;
    scenesIntimes: () => Promise<boolean>;
  }
): Promise<TurnContextPlayer | null> {
  const [entities, blocks, runtimeRow] = await Promise.all([
    listEntitiesByIds(supabase, [params.playerEntityId]),
    // V3.2-137 : et son bloc `personality`, dans la même lecture.
    listBlocksByTypesForEntities(supabase, [params.playerEntityId], ["character", "text", "personality"]),
    getRuntimeState(supabase, params.playerEntityId, params.campaignId),
  ]);
  const entity = entities[0];
  if (!entity) return null;
  const characterData = blocks.find((b) => b.block_type === "character")?.data;
  const lu = zPronouns.safeParse((characterData as { pronouns?: unknown } | null)?.pronouns);
  const pronouns = lu.success ? pronounGuidance(lu.data) : null;
  // V3.2-137 : ses penchants d'intimité nommés, seulement adulte et si le réglage « Récit » permet les scènes intimes (la lecture du réglage n'a lieu que si la facette dit quelque chose).
  const personnalite = filtrerBlocsVisibles(
    blocks.filter((b) => b.block_type === "personality"),
    params.lecteurs.mj
  )[0];
  const penchants = personnalite ? intimacyNarration(zPersonalityBlockData.safeParse(personnalite.data).data?.intimacy) : null;
  const intimacy = penchants && isAdultAge(ageFromCharacter(characterData, await params.today)) && (await params.scenesIntimes()) ? penchants : null;
  const textBlocks = blocks.filter((b) => b.block_type === "text");
  // Coupée comme celle d'un PNJ, lue comme le personnage se voit : un signe dissimulé n'y entre pas.
  const description = firstParagraphByEntity(textBlocks, params.lecteurs.joueur).get(params.playerEntityId);
  // L'IA sait ce que sait le MJ (ADR 0117) : les signes dissimulés partent à part, avec la consigne de discrétion.
  const marks = filtrerBlocsVisibles(textBlocks, params.lecteurs.mj)
    .sort((a, b) => a.display_order - b.display_order)
    .flatMap((b) => {
      const parsed = zTextBlockData.safeParse(b.data);
      return parsed.success ? concealedMarks(parsed.data.segments).map((m) => m.text).filter((t) => t !== "") : [];
    });
  // Sans ligne, l'état par défaut dirait « 0 PV » d'une fiche jamais ouverte (`getOrInitializeRuntimeState`) : on se tait.
  const runtime = runtimeRow ? zRuntimeState.safeParse(runtimeRow.state) : null;
  if (runtime && !runtime.success) console.error("État de jeu illisible, omis du contexte", params.playerEntityId, runtime.error.issues);
  const state = runtime?.success
    ? playerStateText({
        hpCurrent: runtime.data.hp.current,
        hpMax: params.hpMax,
        hpTemp: runtime.data.hp.temp,
        conditions: runtime.data.conditions,
        exhaustion: runtime.data.exhaustion,
        deathSaves: runtime.data.death_saves,
      })
    : null;
  return {
    name: entity.name,
    ...(pronouns ? { pronouns } : {}),
    ...(state ? { state } : {}),
    ...(description ? { description } : {}),
    ...(marks.length > 0 ? { concealedMarks: marks } : {}),
    ...(intimacy ? { intimacy } : {}),
  };
}

async function resolveQuests(supabase: TypedClient, worldId: string, viewer: Viewer): Promise<TurnContextQuest[]> {
  return toContextQuests(await listActiveQuestsForWorld(supabase, worldId, viewer));
}

function toContextQuests(quests: ActiveQuestSummary[]): TurnContextQuest[] {
  return quests.map((q) => ({
    title: q.label,
    openObjectives: q.data.objectives.filter((o) => !o.done).map((o) => o.text),
  }));
}

/** Assez d'événements récents pour retrouver la carte d'une offre de la soirée ; une offre plus ancienne n'est simplement pas rappelée au narrateur. */
const QUEST_OFFER_EVENTS_READ = 300;

/**
 * V3.2-116 — ce qu'un donneur présent peut payer pour sa quête (pas finie),
 * tiré à l'offre : un secret du MJ que la narration reçoit pour jouer la
 * négociation juste, avec la consigne de ne jamais le dire (le moteur fixe la
 * somme). Une lecture du journal récent, seulement si un donneur est là.
 */
async function budgetsDesDonneurs(
  supabase: TypedClient,
  params: { sessionId: string; quests: ActiveQuestSummary[]; npcs: TurnContextNpc[] }
): Promise<{ name: string; text: string }[]> {
  const nomDe = new Map(params.npcs.map((n) => [n.id, n.name]));
  const visees = params.quests.filter((q) => (q.data.state === "not_started" || q.data.state === "in_progress") && q.data.giver?.kind === "entity" && nomDe.has(q.data.giver.id));
  if (visees.length === 0) return [];
  const rows = await listRecentEventsByKinds(supabase, params.sessionId, ["world_update", "system"], QUEST_OFFER_EVENTS_READ);
  const journal = rows.map((e) => ({ id: e.id, seq: e.seq, kind: e.kind, actor: e.actor, payload: (e.payload as Record<string, unknown> | null) ?? {} }));
  return visees.flatMap((q) => {
    const tire = lireBudget(journal, q.blockId);
    const nom = q.data.giver?.kind === "entity" ? nomDe.get(q.data.giver.id) : undefined;
    if (!tire || !nom) return [];
    return [{ name: nom, text: `Pour la quête « ${q.label} », peut payer jusqu'à ${tire.budget} po. Ne dis jamais ce montant ni aucune somme : le moteur fixe ce qui est convenu.` }];
  });
}

/** Les derniers `rule_application` relus pour y trouver les jets de PNJ à raconter : un tour en écrit un ou deux. */
const NPC_OUTCOME_EVENTS_READ = 8;

/** Combien d'actions passées du joueur la narration reçoit : assez pour suivre le fil d'une scène, peu pour ne pas noyer le tour présent. */
export const RECENT_PLAYER_ACTIONS_KEPT = 3;

/**
 * Les dernières narrations (plus récente en tête, comme avant) et les
 * dernières actions du joueur AVANT ce tour (plus ancienne en tête), en une
 * seule lecture de plus que l'existant : les deux sortes viennent de la même
 * requête, les annulations (V3-F2) de la seconde. Le tour en cours est déjà
 * journalisé quand la narration part : `fromEventId` l'écarte, et tout ce
 * qui le suit. V3.2-52 : une troisième lecture, les derniers
 * `rule_application`, pour les issues des jets de PNJ (`npcOutcomes`).
 */
async function resolveRecentHistory(
  supabase: TypedClient,
  sessionId: string,
  fromEventId: string | null
): Promise<{ narrations: string[]; narrationsDAvant: string[]; playerActions: string[]; npcOutcomes: string[]; derniersFaits: string[] }> {
  const [events, annulations, regles] = await Promise.all([
    listRecentEventsByKinds(supabase, sessionId, ["narration", "player_action", "roll"], RECENT_NARRATIONS_KEPT * 3 + RECENT_PLAYER_ACTIONS_KEPT * 3),
    listRecentEventsByKind(supabase, sessionId, "system", 50),
    listRecentEventsByKind(supabase, sessionId, "rule_application", NPC_OUTCOME_EVENTS_READ),
  ]);
  const defaits = undoneEventIds(annulations.map((e) => ({ id: e.id, seq: e.seq, kind: e.kind, actor: e.actor, payload: (e.payload as Record<string, unknown> | null) ?? {} })));
  const vivants = events.filter((e) => !defaits.has(e.id));
  const textes = (rows: typeof vivants) =>
    rows
      .slice(0, RECENT_NARRATIONS_KEPT)
      .map((e) => (e.payload as { text?: unknown } | null)?.text)
      .filter((text): text is string => typeof text === "string");
  const recits = vivants.filter((e) => e.kind === "narration");
  const narrations = textes(recits);
  // V4-17 : sans les récits de CE tour (« raconter autrement ») : la conteuse enchaîne sur ce qui précède, pas sur elle-même.
  const narrationsDAvant = textes(recits.filter((e) => fromEventId === null || (e.payload as { from_event?: unknown } | null)?.from_event !== fromEventId));
  const courant = fromEventId ? vivants.find((e) => e.id === fromEventId) : undefined;
  const playerActions = vivants
    .filter((e) => (e.kind === "player_action" || e.kind === "roll") && e.id !== fromEventId && (courant === undefined || e.seq < courant.seq))
    .slice(0, RECENT_PLAYER_ACTIONS_KEPT)
    .map((e) => (e.payload as { intent?: { text?: unknown } } | null)?.intent?.text)
    .filter((text): text is string => typeof text === "string" && text.trim() !== "")
    .reverse();
  // V3.2-52 — les jets de PNJ lancés depuis la dernière narration AVANT ce tour : la narration en raconte l'issue.
  const avant = (e: { seq: number }) => courant === undefined || e.seq < courant.seq;
  const derniereNarration = vivants.find((e) => e.kind === "narration" && avant(e));
  const npcOutcomes = regles
    .filter((e) => !defaits.has(e.id) && avant(e) && (derniereNarration === undefined || e.seq > derniereNarration.seq))
    .map((e) => e.payload as { source?: unknown; changes_text?: unknown } | null)
    .filter((p) => p?.source === NPC_CHECK_SOURCE && Array.isArray(p.changes_text))
    .flatMap((p) => (p!.changes_text as unknown[]).filter((t): t is string => typeof t === "string"))
    .reverse();
  // V4-19 — les faits et les changements du dernier tour joué, pour une question au MJ : les mêmes lignes, déjà lues.
  const phrases = (v: unknown) => (Array.isArray(v) ? v.filter((t): t is string => typeof t === "string") : []);
  const dernierTour = vivants.find((e) => e.kind === "player_action" || e.kind === "roll");
  const derniersFaits = dernierTour
    ? [
        ...phrases((dernierTour.payload as { facts?: unknown } | null)?.facts),
        ...regles
          .filter((e) => !defaits.has(e.id) && e.seq > dernierTour.seq)
          .reverse()
          .flatMap((e) => {
            const p = e.payload as { changes_text?: unknown; faits?: unknown } | null;
            // V4-21 : ce que les présents ont fait n'est dans la ligne du tour qu'au cran « sans récit ».
            return phrases(p?.faits).length > 0 ? phrases(p?.faits) : phrases(p?.changes_text);
          }),
      ]
    : [];
  return { narrations, narrationsDAvant, playerActions, npcOutcomes, derniersFaits };
}

/**
 * Le premier paragraphe visible de la page du lieu (ses blocs `text`,
 * filtrés pour CE viewer, règle 5, puis leurs segments) et ses pièces
 * visibles (blocs `rooms`, V3.2-19). Une seule lecture de plus par tour narré.
 */
export async function resolveLocationPage(
  supabase: TypedClient,
  locationId: string,
  lecteurs: { joueur: Viewer; mj: Viewer }
): Promise<{ description: string | null; rooms: Room[]; secret: string | null; lignes: Awaited<ReturnType<typeof listBlocksByTypesForEntities>> }> {
  // V3.2-128 : les retouches du plan viennent dans la même lecture ; le plan se tire de ces lignes, sans autre requête.
  const lignes = await listBlocksByTypesForEntities(supabase, [locationId], [...BLOCS_DU_PLAN]);
  // ADR 0117 : la description et les pièces sont ce que le personnage sait ; le reste de la page, le secret du MJ.
  const viewer = lecteurs.joueur;
  const secret = secretsByEntity(lignes.filter((l) => l.block_type === "text"), lecteurs).get(locationId) ?? null;
  const blocs = filtrerBlocsVisibles(lignes, viewer).sort((a, b) => a.display_order - b.display_order);
  let description: string | null = null;
  const rooms: Room[] = [];
  for (const bloc of blocs) {
    if (bloc.block_type === "rooms") {
      const lu = zRoomsBlockData.safeParse(bloc.data);
      if (lu.success) rooms.push(...lu.data.rooms);
      continue;
    }
    if (description !== null) continue;
    const parsed = zTextBlockData.safeParse(bloc.data);
    if (!parsed.success) continue;
    const aware = parsed.data.segments.map((segment) => ({ ...segment, visibility: { ...segment.visibility, createdBy: null } }));
    description = premierParagraphe(filterSegments(aware, viewer));
  }
  return { description, rooms, secret, lignes };
}

/**
 * V3.2-19 — Les lieux voisins (`lieuxVoisins`, relation `part_of`) que CE
 * viewer peut voir : un lieu compte s'il a au moins un bloc visible pour lui
 * (même règle que la liste du wiki, sans les cas du Livre de séance, qui ne
 * sont jamais des lieux). Trois lectures par tour narré : les arêtes, la
 * visibilité des blocs, les noms.
 */
export async function resolveMoveTargets(supabase: TypedClient, worldId: string, locationId: string, viewer: Viewer): Promise<{ id: string; name: string }[]> {
  return resolveMoveTargetsFromEdges(supabase, locationId, viewer, await listPartOfRelationsForWorld(supabase, worldId));
}

/** V4-20 — la même liste, quand l'appelant a déjà lu les arêtes `part_of` (une lecture de moins). */
export async function resolveMoveTargetsFromEdges(supabase: TypedClient, locationId: string, viewer: Viewer, edges: Awaited<ReturnType<typeof listPartOfRelationsForWorld>>): Promise<{ id: string; name: string }[]> {
  const voisins = lieuxVoisins(locationId, edges);
  if (voisins.length === 0) return [];
  const [rows, entities] = await Promise.all([listBlockVisibilityForEntities(supabase, voisins), listEntitiesByIds(supabase, voisins)]);
  const visibles = new Set(
    filterBlocks(
      rows.map((r) => ({ ...r, visibility: { level: r.visibility_level as VisibilityLevel, scopeId: r.visibility_scope_id, createdBy: r.created_by } })),
      viewer
    ).map((r) => r.entity_id)
  );
  return entities.filter((e) => e.entity_kind === "location" && visibles.has(e.id)).map((e) => ({ id: e.id, name: e.name }));
}

/**
 * V3.2-163 — Le tronçon de rue dit au récit. Les noms des lieux viennent des
 * lieux accessibles déjà lus (les lieux de la ville, depuis la ville) ; seuls
 * ceux que la personne qui joue a découverts sont nommés. Une lecture des
 * découvertes, dans la rue seulement.
 */
async function rueRacontee(
  supabase: TypedClient,
  p: { rue: RueDeLaScene; townName: string; campaignId: string; viewer: Viewer; moveTargets: readonly { id: string; name: string }[] },
): Promise<ReturnType<typeof rueDuRecit>> {
  const connus = p.viewer.kind === "user" ? await listDiscoveredEntityIds(supabase, p.campaignId, p.viewer.userId) : new Set<string>();
  const noms = new Map(p.moveTargets.filter((l) => connus.has(l.id)).map((l) => [l.id, l.name]));
  return rueDuRecit(p.rue, { townName: p.townName, nomsConnus: noms });
}

export interface SoloTurnContext {
  /** Le texte pret a poser en message `user`. */
  text: string;
  /** Les ids des PNJ presents (esquisses comprises) — jamais devine par l'appelant : c'est ce qui borne l'enum `npc_id` d'un outil de narration (meme garde-fou que le spike, generalise). */
  npcIds: string[];
  /** V3-C3 — le lieu et les PNJ REELS (jamais une esquisse, qui n'a pas de fiche) : ce qui borne l'enum `entity_id` de `world_note`, une suggestion redactionnelle jamais ecrite directement. */
  knownEntityIds: string[];
  /** V3-B4 — Rendues telles quelles (pas seulement injectees dans `text`) pour que l'appelant (`narrateSoloTurn`) puisse mesurer la similarite d'un essai SANS relire la session une seconde fois. */
  recentNarrations: string[];
  /** Le PNJ à qui le joueur parle, s'il est clairement désigné. */
  addressedNpcId: string | null;
  /** V3.2-19 — les mêmes avec leur nom : le contrôle d'une pièce inventée refuse le nom d'un lieu voisin. */
  moveTargets: { id: string; name: string }[];
  /** V3.2-19 — les pièces du bloc « Pièces » visibles du joueur, telles qu'écrites. */
  wikiRooms: Room[];
  /** V3.2-19 — le nom du lieu courant, pour le même contrôle. */
  locationName: string | null;
  /** V3.2-80 — le nom du personnage joué, pour les faits sur ce que les PNJ savent de lui. */
  playerName: string | null;
  /** Vrai si le joueur pose une question : `narrateSoloTurn` n'exige la réplique du PNJ désigné (et ne réessaie) que dans ce cas. */
  addressedIsQuestion: boolean;
  /** Les présents tels que le modèle les a vus (nom déjà résolu par `known_as`, bande d'attitude) : la réplique retenue garde le nom et l'attitude de son PNJ pour le fil. */
  npcs: TurnContextNpc[];
  /** V3.2-45 — les vrais noms secrets des présents : une narration qui en écrit un le révèle (`revelerNomsDits`). */
  trueNames: { entityId: string; trueName: string }[];
}

/** Au-delà, la carte est tronquée : le contexte d'un modèle local est compté. */
const MAX_PRICE_LIST_LINES = 40;

/** « 1 po, 12 pa, 3 pc » : les pièces telles qu'elles sont dans la bourse, sans les recomposer ; « vide » sinon. */
function purseText(currency: Currency | null): string {
  if (!currency) return "vide";
  const parts = CURRENCY_ORDER.filter((coin) => currency[coin] > 0).map((coin) => `${currency[coin]} ${CURRENCY_LABELS_FR[coin]}`);
  for (const [key, amount] of Object.entries(currency.extra ?? {})) if (amount > 0) parts.push(`${amount} ${key}`);
  return parts.length > 0 ? parts.join(", ") : "vide";
}

/**
 * V3.2-11 (ADR 0110) — ce que la personne a, ce qu'elle doit ici, et ce que le
 * lieu vend : la bourse (bloc `inventory` du personnage), la carte (bloc
 * `price_list` du lieu) et l'ardoise du lieu (dans la scène, déjà lue). Une
 * seule lecture de plus par tour narré, sous la RLS de la personne qui joue :
 * une carte qu'elle ne voit pas n'entre pas dans le contexte (règle 11).
 * V4-85 : les prix sont ceux de la ville (`carteDeLaScene`), suivis d'une ligne
 * par denrée dont le prix s'écarte nettement ou qui manque, avec la raison.
 */
async function resolveMoney(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; playerEntityId: string; scene: SceneState | null }
): Promise<Pick<TurnContextInput, "purse" | "priceList" | "tab">> {
  if (!params.scene) return {};
  const locationId = params.scene.locationId;
  const rows = await listBlocksByTypesForEntities(supabase, [params.playerEntityId, locationId], ["inventory", "price_list"]);
  const inventoryRow = rows.find((r) => r.entity_id === params.playerEntityId && r.block_type === "inventory");
  const priceListRow = rows.find((r) => r.entity_id === locationId && r.block_type === "price_list");
  const inventory = inventoryRow ? zInventoryBlockData.safeParse(inventoryRow.data) : null;
  const priceList = priceListRow ? zPriceListBlockData.safeParse(priceListRow.data) : null;
  if (inventory && !inventory.success) console.error("Inventaire illisible, bourse omise du contexte", params.playerEntityId, inventory.error.issues);
  if (priceList && !priceList.success) console.error("Carte du lieu illisible, omise du contexte", locationId, priceList.error.issues);

  const carte = priceList?.success ? await carteDeLaScene(supabase, { worldId: params.worldId, campaignId: params.campaignId, carte: priceList.data, scene: params.scene }) : null;

  // V4-86 : devant un comptoir, une ligne de plus : les denrées en gros qui sortent de l'ordinaire.
  // V4-409 : et ce que montre l'étal d'un marché ou d'un atelier.
  const lots = (await Promise.all([lotsPourLeRecit(supabase, { worldId: params.worldId, scene: params.scene }), etalPourLeRecit(supabase, { worldId: params.worldId, scene: params.scene })])).flat();

  return {
    purse: purseText(inventory?.success ? inventory.data.currency : null),
    // V4-48 : une mauvaise monnaie renchérit chaque famille de la carte ; la phrase ne se dit qu'une fois (`Set`).
    priceList: carte || lots.length > 0
      ? [...(carte?.offers ?? []).slice(0, MAX_PRICE_LIST_LINES).map((o) => `${o.label} : ${formatTableEntryPrice(o.price) ?? ""}`), ...new Set((carte?.ecarts ?? []).map(ligneDuMarcheFr)), ...lignesDeLaSaisonFr(carte?.nature), ...(carte?.services ? [phraseDesServicesFr(carte.services)] : []), ...lots]
      : [],
    tab: tabAt(params.scene, locationId).map((line) => `« ${line.label} », ${formatCpFr(line.priceCp)}, ${line.creditor ? `due à ${line.creditor}` : "due au lieu"}`),
  };
}

/**
 * V3.2-261 (ADR 0143) — ce que le wiki dit de lié à l'action, tel que le
 * JOUEUR le sait : lecteur joueur (`lecteursDuTour`), fiches qu'il connaît
 * (découvertes `known` ou `detailed` ; un nom seulement entendu ne livre pas
 * sa page), sans le lieu, le personnage ni les présents déjà dans le contexte.
 * Best-effort : une recherche qui échoue laisse le tour sans passages.
 * Coût : sans modèle d'embedding déclaré, la lecture des fournisseurs seule ;
 * sinon aussi un appel d'embedding (journalisé), la recherche, les blocs
 * trouvés et les découvertes.
 */
async function passagesDuWikiPourLeTour(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; userId: string; viewer: Viewer; playerAction: string; locationName: string; exclude: string[] },
): Promise<string[]> {
  try {
    const connues = async () => {
      const decouvertes = await listDiscoveriesForUser(supabase, params.campaignId, params.userId);
      return new Set([...decouvertes].filter(([, niveau]) => niveau !== "mentioned").map(([id]) => id));
    };
    return await searchWikiPassages(supabase, {
      worldId: params.worldId,
      campaignId: params.campaignId,
      userId: params.userId,
      viewer: lecteursDuTour(params.viewer, params.campaignId).joueur,
      query: [params.locationName, params.playerAction].filter(Boolean).join(" — "),
      knownEntityIds: connues,
      excludeEntityIds: new Set(params.exclude),
      limit: 5,
    });
  } catch (erreur) {
    console.error("Recherche dans le wiki impossible, tour sans passages", params.worldId, erreur);
    return [];
  }
}

/**
 * Ce que l'endroit contient : ses pièces connues, celle où l'on est, son plan.
 * Partagé par le tour et la question au MJ (V4-19). Une lecture de plus dans la
 * rue seulement (les lieux que le personnage connaît).
 */
async function decorDeLaScene(
  supabase: TypedClient,
  p: {
    scene: SceneState | null;
    locationPage: Pick<Awaited<ReturnType<typeof resolveLocationPage>>, "rooms" | "lignes">;
    townName: string | null;
    moveTargets: readonly { id: string; name: string }[];
    npcs: readonly TurnContextNpc[];
    campaignId: string;
    viewer: Viewer;
    playerEntityId: string;
  }
): Promise<Pick<TurnContextInput, "rooms" | "currentRoom" | "plan">> {
  const { scene, locationPage } = p;
  // V3.2-19 : les pièces connues ici, celles du wiki puis les esquisses de la scène ; et celle où l'on est.
  const esquisses = (scene?.roomSketches ?? []).filter((r) => r.locationId === scene?.locationId);
  const rooms = [...locationPage.rooms, ...esquisses].map((r) => ({ name: r.name, description: r.description }));
  // V3.2-163 : dans la rue, le tronçon tient lieu de pièce ; il ne nomme que les lieux que le personnage connaît.
  const rue = scene ? rueDuPlanCourant(scene) : null;
  const rueDite = rue && p.townName ? await rueRacontee(supabase, { rue, townName: p.townName, campaignId: p.campaignId, viewer: p.viewer, moveTargets: p.moveTargets }) : null;
  const currentRoom = rueDite ? rueDite.piece : scene?.room && scene.room.locationId === scene.locationId ? { name: scene.room.name, description: scene.room.description } : null;
  if (!scene) return { rooms, currentRoom };
  // V3.2-128 : ce que l'espace contient vraiment, d'après les blocs déjà lus. Le plan l'emporte sur le récit.
  const plan = planDuRecitPour(planDepuisBlocs(locationPage.lignes, scene), scene, {
    pcId: p.playerEntityId,
    roomsVues: locationPage.rooms,
    people: p.npcs.map((n) => ({ id: n.id, name: n.name })),
    ...(rueDite ? { nomDeSortie: rueDite.nomDeSortie } : {}),
  });
  return { rooms, currentRoom, plan };
}

export async function buildSoloTurnContext(
  supabase: TypedClient,
  params: {
    worldId: string;
    campaignId: string;
    playerEntityId: string;
    /** Le viewer du JOUEUR qui joue ce tour — jamais un viewer `gm`, c'est lui qui borne l'audience. */
    viewer: Viewer;
    /** V3-B4 — sert à relire les dernières narrations de CETTE session, pour la consigne de ne pas les répéter. */
    sessionId: string;
    playerAction: string;
    /** L'événement que ce tour raconte, déjà journalisé : écarté des « actions précédentes ». */
    fromEventId?: string;
    facts: string[];
    changes: string[];
    hints: string[];
    /** V3.2-100 — les PV max du personnage, quand l'appelant a déjà calculé sa fiche. */
    playerHpMax?: number | null;
    /** V4-17 — le cran de l'IA conteuse : `text` est alors son contexte court (`contexteConteuse`). Absent : l'ancien récit structuré. */
    conteuse?: CranConte;
  }
): Promise<SoloTurnContext> {
  const scene = await getSceneState(supabase, params.campaignId);
  // ME-5 : de quoi calculer la météo de la scène (calendrier, climat, pièces). V3.2-137 : sa date sert aussi à l'âge des présents.
  const weatherP = scene ? loadWeatherContext(supabase, { worldId: params.worldId, campaignId: params.campaignId, locationId: scene.locationId, ciel: scene.ciel, ...(scene.voyage ? { voyage: scene.voyage } : {}) }) : Promise.resolve(null);
  // L'échec de la lecture remonte par `Promise.all` plus bas ; ici, il ne fait que retirer l'âge tiré de la naissance (sans rejet orphelin).
  const today = weatherP.then(
    (ctx) => (scene && ctx ? sceneCalendarDate(scene.time.day, ctx.calendar) : null),
    (e: unknown) => {
      console.error("Date du jour illisible, âges tirés de la naissance omis", e);
      return null;
    }
  );
  const recit = memoOnce(async () => parseTableSettings(await getCampaignTableSettingsRaw(supabase, params.campaignId)).recit);
  const scenesIntimes = async () => (await recit()).scenes_intimes;

  // V3.2-28 : l'IA ne voit avec le personnage que ceux de sa pièce ; les autres, à part.
  const [locationEntity, presents, allQuests, history, player, money, locationPage, moveTargets, elsewhere, weatherCtx] = await Promise.all([
    scene ? listEntitiesByIds(supabase, [scene.locationId]).then((rows) => rows[0] ?? null) : Promise.resolve(null),
    scene
      ? resolvePresentNpcs(supabase, { worldId: params.worldId, campaignId: params.campaignId, playerEntityId: params.playerEntityId, viewer: params.viewer, present: presentsIci(scene), today, scenesIntimes, scene })
      : Promise.resolve({ npcs: [], secrets: [], trueNames: [], ages: new Map<string, number | null>(), incompris: new Set<string>(), blocsDeCondition: [], blocsIntimes: [] }),
    listQuestsForWorld(supabase, params.worldId, params.viewer),
    resolveRecentHistory(supabase, params.sessionId, params.fromEventId ?? null),
    resolvePlayer(supabase, {
      playerEntityId: params.playerEntityId,
      campaignId: params.campaignId,
      hpMax: params.playerHpMax ?? null,
      lecteurs: lecteursDuTour(params.viewer, params.campaignId),
      today,
      scenesIntimes,
    }),
    resolveMoney(supabase, { worldId: params.worldId, campaignId: params.campaignId, playerEntityId: params.playerEntityId, scene }),
    scene
      ? resolveLocationPage(supabase, scene.locationId, lecteursDuTour(params.viewer, params.campaignId))
      : Promise.resolve({ description: null, rooms: [] as Room[], secret: null, lignes: [] }),
    // V3.2-225 : sur la route, la narration n'emmène nulle part ; seul le voyage avance (ADR 0139).
    scene && !scene.voyage ? resolveMoveTargets(supabase, params.worldId, scene.locationId, params.viewer) : Promise.resolve([]),
    resolveElsewhere(supabase, { playerEntityId: params.playerEntityId, scene }),
    weatherP,
  ]);
  // V3.2-261 (ADR 0143) : les passages du wiki liés à l'action, pour le joueur seul (règle 11), en parallèle du reste.
  // V4-17 : seulement si le cran les montre ; sinon l'appel d'embedding, un second modèle à charger, n'a pas lieu.
  const wikiVoulu = !params.conteuse || CRANS_DU_RECIT[params.conteuse].sections.has("wiki");
  const wikiPassagesP = wikiVoulu && scene && params.viewer.kind === "user" ? passagesDuWikiPourLeTour(supabase, { ...params, userId: params.viewer.userId, locationName: locationEntity?.name ?? "", exclude: [scene.locationId, params.playerEntityId, ...presents.npcs.map((n) => n.id)] }) : Promise.resolve([] as string[]);
  // V3.2-155 : un lieu de la carte proche que l'action nomme naît depuis la carte au lieu d'être inventé.
  // V3.2-225 (ADR 0139) : il n'est plus un lieu où la narration emmène d'un pas ; on n'y va qu'en voyageant.
  if (scene && params.viewer.kind === "user") {
    await lieuxDeLaCarteNommes(supabase, { worldId: params.worldId, userId: params.viewer.userId, campaignId: params.campaignId, scene, playerAction: params.playerAction });
  }
  const recentNarrations = params.conteuse ? history.narrationsDAvant : history.narrations;
  const locationDescription = locationPage.description;
  const realNpcs = presents.npcs;
  // ADR 0117 : ce que seul le MJ sait du lieu et des présents, à part. V4-22 : ce que chacun sait du personnage n'y est plus, le moteur le fait dire.
  const budgets = await budgetsDesDonneurs(supabase, { sessionId: params.sessionId, quests: allQuests, npcs: realNpcs });
  // V3.2-112 : le rôle des présents dans les intrigues actives, et les intrigues que le personnage a touchées. Une lecture par tour, en scène seulement.
  const { intrigueStates, menaceStates } = scene ? await lireLesIntrigues(supabase, params.worldId) : { intrigueStates: [], menaceStates: [] };
  // V4-240 : la menace qui pèse sur la ville où l'on se trouve, et le proche présent d'une victime.
  const pageDeLaVille = scene?.life && scene.life.locationId === scene.locationId ? (scene.life.cityId ?? null) : null;
  const intrigues = [...intrigueSecrets(intrigueStates, presents.npcs), ...secretsDesMenaces(menaceStates, presents.npcs, pageDeLaVille)];
  // V3.2-268 (ADR 0144) : le vrai nom d'une esquisse inconnue, en secret du MJ, comme celui d'une fiche voilée.
  const secretsDesEsquisses = (scene ? esquissesIci(scene) : []).flatMap((s) => (s.trueName ? [{ name: s.name, text: vraiNomSecret(s.trueName) }] : []));
  // V3.2-201 : ce qui a changé dans la ville depuis la dernière visite, chiffres et causes lointaines, que seul le MJ sait.
  const retour = scene?.retourEnVille && scene.life?.cityId === scene.retourEnVille.cityId && scene.life.locationId === scene.locationId ? [{ name: scene.retourEnVille.nom, text: scene.retourEnVille.secret }] : [];
  // V4-36 : ce que la ville garde de ses crises ; le réglage de la partie n'est lu que si elle en garde quelque chose.
  const coutumes = secretDesTraces(scene, true).length > 0 ? secretDesTraces(scene, (await recit()).themes_durs) : [];
  // V4-41 : qui, parmi les présents, a vu de ses yeux l'histoire de la ville.
  const pnjDIci = realNpcs.map((n) => ({ entityId: n.id, name: n.name, age: presents.ages.get(n.id) ?? null }));
  const annee = (await today)?.year ?? null;
  const temoins = secretDesTemoins(scene, annee, pnjDIci);
  // V4-50 : le moteur a les mêmes faits quels que soient les réglages ; ils disent seulement jusqu'où on les montre.
  const violence = scene?.life ? secretDeLaViolence(scene, annee, await recit(), pnjDIci) : [];
  // V4-218 : ce qui se voit d'une personne en manque, ou qui vient de prendre sa dose ; V4-221 : ce manque pèse aussi sur elle.
  const humeurs = scene ? await humeursIci(supabase, { worldId: params.worldId, scene }) : [];
  const signes = signesDe(humeurs);
  // V4-221 : les présents que le manque tient le plus ; ils jugent le personnage à sa mise (train de vie vécu), jamais à sa bourse.
  const manque = scene?.life
    ? secretDeLaCondition(
        scene,
        fichesDeCondition(realNpcs.map((n) => ({ entityId: n.id, age: presents.ages.get(n.id) ?? null })), presents.blocsDeCondition, manqueDesIntrigues(intrigueStates)).map((f) => ({ ...f, name: realNpcs.find((n) => n.id === f.entityId)?.name ?? "" })),
        aisanceApparente(scene.trainDeVie?.[params.playerEntityId]?.vecu ?? null),
        idsEnManque(humeurs),
      )
    : [];
  // V4-49 : les usages de l'intime du lieu, et les présents adultes qu'ils gênent ; les unions du wiki ne se lisent que dans une ville qui en a.
  const usagesIntimes = usagesDeLIntime(scene?.life?.settlement.history_present) !== null;
  const unions = usagesIntimes ? await listUnionsOf(supabase, { worldId: params.worldId, entityIds: realNpcs.map((n) => n.id) }) : [];
  const intime = usagesIntimes
    ? secretDeLIntime(
        scene,
        await scenesIntimes(),
        fichesIntimes(realNpcs.map((n) => ({ entityId: n.id, age: presents.ages.get(n.id) ?? null })), presents.blocsIntimes, unions, manqueDesIntrigues(intrigueStates)).map((f) => ({ ...f, name: realNpcs.find((n) => n.id === f.entityId)?.name ?? "" })),
      )
    : [];
  // V4-271 : ce que les gens d'ici portent et tiennent pour l'usage ; le réglage n'est lu que là où les coutumes vivent.
  const usagesDIci = coutumesVivantes(scene?.life?.settlement) ? secretDesCoutumes(scene, await scenesIntimes(), pnjDIci) : [];
  const secrets = [...(locationPage.secret && locationEntity ? [{ name: locationEntity.name, text: locationPage.secret }] : []), ...presents.secrets, ...secretsDesEsquisses, ...budgets, ...intrigues, ...retour, ...secretDesMoeurs(scene), ...coutumes, ...usagesDIci, ...intime, ...manque, ...secretDesVies(scene, realNpcs), ...secretDeLaTerre(scene), ...secretDesPuissances(scene), ...secretDuTrone(scene), ...secretDuPouvoir(scene), ...secretDeLaDiplomatie(scene), ...secretDesFois(scene, pnjDIci), ...secretDeLaSociete(scene, pnjDIci), ...secretDeLaLoi(scene), ...secretDeLEnvers(scene, params.playerEntityId, { interdit: direLInterdit, ou: OU_CELA_VIT }), ...secretDesNouvelles(scene), ...violence, ...temoins];
  const npcs = [...realNpcs, ...(scene ? sketchesAsNpcs(scene) : [])].map((n) => (signes.has(n.id) ? { ...n, note: [n.note, signes.get(n.id)].filter(Boolean).join(", ") } : n));
  const { rooms, currentRoom, plan } = await decorDeLaScene(supabase, { scene, locationPage, townName: locationEntity?.name ?? null, moveTargets, npcs, ...params });
  const addressedNpcId = npcAddressedBy(params.playerAction, npcs);
  // V4-378 : personne ne répond en clair dans une langue que le personnage ne comprend pas.
  const incompris = scene ? npcs.filter((n) => presents.incompris.has(n.id) || (!realNpcs.some((r) => r.id === n.id) && !saisitSesParoles(ecouteDe(scene, params.playerEntityId, { id: n.id })))) : [];
  const addressedIsQuestion = estQuestionDirecte(params.playerAction) && !incompris.some((n) => n.id === addressedNpcId);
  const quests: TurnContextQuest[] = allQuests.filter((q) => q.data.state === "in_progress").map((q) => ({ title: q.label, openObjectives: q.data.objectives.filter((o) => !o.done).map((o) => o.text) }));
  const lifeFacts = scene ? await resolveLifeNews(supabase, { scene, playerEntityId: params.playerEntityId, npcs: realNpcs, violenceCrue: async () => cranDeViolence(await recit()) !== "modest" }) : [];

  // V3.2-106 : la faim et la soif, seulement quand la survie est allumée (la scène ne les garde qu'alors).
  const survie = scene?.survival?.[params.playerEntityId];
  // V4-97 : le train de vie vécu (il se voit à la mise) et les personnes à gages présentes, dits comme un état du personnage.
  const vie = scene?.trainDeVie?.[params.playerEntityId];
  const presentsDuTour = new Set((scene?.present ?? []).map((p) => p.entityId));
  const etatsEnPlus = [
    survie && scene ? phraseSurvie(jaugesDeSurvie(survie, scene.time.hour)) : null,
    vie ? phraseTrainDeVie(vie) : null,
    ...phrasesDesGages(scene?.gages?.[params.playerEntityId] ?? [], presentsDuTour),
    // V4-354 : sa compagnie, et qui de ses membres est là.
    phraseDeLaCompagnie(scene?.compagnies?.[params.playerEntityId], presentsDuTour),
  ].filter((x): x is string => x !== null);
  const joueurSurvie = player && etatsEnPlus.length > 0 ? { ...player, state: [player.state, ...etatsEnPlus].filter(Boolean).join(" ; ") } : player;
  // V3.2-170 : ce que la rue montre de lui dans cette ville, et si elle peut lui donner un surnom. Best-effort : sans elle, le tour continue.
  const rueDit =
    joueurSurvie && scene
      ? await ceQueLaVilleDit(supabase, { worldId: params.worldId, campaignId: params.campaignId, pcEntityId: params.playerEntityId, locationId: scene.locationId, hour: scene.time.day * 24 + scene.time.hour }).catch((erreur: unknown) => {
          console.error("Ce que la rue dit du personnage, non lu", erreur);
          return null;
        })
      : null;
  const joueur = joueurSurvie && rueDit ? { ...joueurSurvie, standing: rueDit.phrase } : joueurSurvie;

  // V4-81 : ce qui pousse et vit là, seulement dehors et loin des rues.
  const nature = scene && weatherCtx ? await natureDuRecit(supabase, { ...params, scene, contexte: weatherCtx, motsDuLieu: [locationEntity?.name ?? "", pieceCourante(scene) ?? ""].join(" ") }) : [];

  const input: TurnContextInput = {
    locationName: locationEntity?.name ?? "Hors scène",
    player: joueur,
    addressedNpcId,
    time: scene?.time ?? { day: 1, hour: 8, minute: 0 },
    lighting: scene?.lighting ?? "bright",
    npcs,
    quests,
    facts: [...history.npcOutcomes, ...params.facts, ...lifeFacts],
    changes: params.changes,
    hints: params.hints,
    playerAction: params.playerAction,
    recentNarrations,
    ...money,
    locationDescription,
    // V3.2-59 : la date du monde, lue sur le calendrier déjà chargé pour la météo (aucune lecture de plus). La saison est dans la ligne météo.
    dateLabel: scene && weatherCtx ? sceneDateLabel(scene.time.day, weatherCtx.calendar) : null,
    weather: scene && weatherCtx ? describeWeatherForAi(weatherForScene(weatherCtx, scene.time, pieceCourante(scene))) : null,
    ...(nature.length > 0 ? { nature } : {}),
    ...(scene?.voyage ? { road: ligneDeRoute(scene.voyage) } : {}),
    recentPlayerActions: history.playerActions,
    addressedIsQuestion,
    ...(incompris.length > 0 ? { incompris: incompris.map((n) => n.name) } : {}),
    moveTargets,
    rooms,
    currentRoom,
    ...(plan ? { plan } : {}),
    elsewhere,
    secrets,
    wikiPassages: await wikiPassagesP,
  };

  const knownEntityIds = [...(locationEntity ? [locationEntity.id] : []), ...realNpcs.map((n) => n.id)];
  return { text: params.conteuse ? contexteConteuse(input, params.conteuse) : buildTurnContext(input), npcIds: npcs.map((n) => n.id), knownEntityIds, recentNarrations, addressedNpcId, addressedIsQuestion, npcs, trueNames: presents.trueNames, moveTargets, wikiRooms: locationPage.rooms, locationName: locationEntity?.name ?? null, playerName: player?.name ?? null };
}

/**
 * V3-D4, V4-19 — Le contexte du bouton « MJ » : la même scène que le tour, au
 * même cran, pour une question posée HORS DU TEMPS DE JEU
 * (`contexteQuestionMj`). Il ne fait que lire : rien ne naît de la carte,
 * aucune nouvelle n'est tenue pour dite. Ce que seul le MJ sait n'est jamais
 * transmis (ADR 0117 : le personnage n'a pas à l'apprendre par ce bouton).
 */
export async function buildSoloGmQuestionContext(
  supabase: TypedClient,
  params: {
    worldId: string;
    campaignId: string;
    playerEntityId: string;
    /** Le viewer du JOUEUR qui pose la question — jamais un viewer `gm`. */
    viewer: Viewer;
    sessionId: string;
    question: string;
    cran: CranConte;
    scenesIntimes: boolean;
  }
): Promise<{ text: string }> {
  const scene = await getSceneState(supabase, params.campaignId);
  const lecteurs = lecteursDuTour(params.viewer, params.campaignId);
  const veut = (section: SectionDuCran) => CRANS_DU_RECIT[params.cran].sections.has(section);
  const meteoP = scene ? loadWeatherContext(supabase, { worldId: params.worldId, campaignId: params.campaignId, locationId: scene.locationId, ciel: scene.ciel, ...(scene.voyage ? { voyage: scene.voyage } : {}) }) : Promise.resolve(null);
  const today = meteoP.then(
    (ctx) => (scene && ctx ? sceneCalendarDate(scene.time.day, ctx.calendar) : null),
    // L'échec remonte par le `Promise.all` plus bas, qui attend la même lecture.
    () => null
  );
  const scenesIntimes = async () => params.scenesIntimes;

  const [locationEntity, presents, quests, history, player, money, locationPage, elsewhere, moveTargets, meteo] = await Promise.all([
    scene ? listEntitiesByIds(supabase, [scene.locationId]).then((rows) => rows[0] ?? null) : Promise.resolve(null),
    scene
      ? resolvePresentNpcs(supabase, { worldId: params.worldId, campaignId: params.campaignId, playerEntityId: params.playerEntityId, viewer: params.viewer, present: presentsIci(scene), today, scenesIntimes, scene })
      : Promise.resolve({ npcs: [], secrets: [], trueNames: [], ages: new Map<string, number | null>() }),
    veut("quetes") ? resolveQuests(supabase, params.worldId, lecteurs.joueur) : Promise.resolve([]),
    resolveRecentHistory(supabase, params.sessionId, null),
    resolvePlayer(supabase, { playerEntityId: params.playerEntityId, campaignId: params.campaignId, hpMax: null, lecteurs, today, scenesIntimes }),
    demandeLaCarte(params.question) ? resolveMoney(supabase, { worldId: params.worldId, campaignId: params.campaignId, playerEntityId: params.playerEntityId, scene }) : Promise.resolve({}),
    scene ? resolveLocationPage(supabase, scene.locationId, lecteurs) : Promise.resolve({ description: null, rooms: [] as Room[], secret: null, lignes: [] }),
    veut("ailleurs") ? resolveElsewhere(supabase, { playerEntityId: params.playerEntityId, scene }) : Promise.resolve([]),
    // Seulement dans la rue, où la pièce se dit par les lieux voisins.
    scene && !scene.voyage && rueDuPlanCourant(scene) ? resolveMoveTargets(supabase, params.worldId, scene.locationId, params.viewer) : Promise.resolve([]),
    meteoP,
  ]);
  const npcs = [...presents.npcs, ...(scene ? sketchesAsNpcs(scene) : [])];
  const [decor, wikiPassages] = await Promise.all([
    decorDeLaScene(supabase, { scene, locationPage, townName: locationEntity?.name ?? null, moveTargets, npcs, ...params }),
    veut("wiki") && scene && params.viewer.kind === "user"
      ? passagesDuWikiPourLeTour(supabase, { ...params, playerAction: params.question, userId: params.viewer.userId, locationName: locationEntity?.name ?? "", exclude: [scene.locationId, params.playerEntityId, ...presents.npcs.map((n) => n.id)] })
      : Promise.resolve([] as string[]),
  ]);

  const input: TurnContextInput = {
    locationName: locationEntity?.name ?? "Hors scène",
    player,
    addressedNpcId: npcAddressedBy(params.question, npcs),
    addressedIsQuestion: false,
    time: scene?.time ?? { day: 1, hour: 8, minute: 0 },
    lighting: scene?.lighting ?? "bright",
    npcs,
    quests,
    facts: [],
    changes: [],
    hints: [],
    playerAction: "",
    recentNarrations: history.narrations,
    ...money,
    locationDescription: locationPage.description,
    dateLabel: scene && meteo ? sceneDateLabel(scene.time.day, meteo.calendar) : null,
    weather: scene && meteo ? describeWeatherForAi(weatherForScene(meteo, scene.time, pieceCourante(scene))) : null,
    ...(scene?.voyage ? { road: ligneDeRoute(scene.voyage) } : {}),
    recentPlayerActions: history.playerActions,
    moveTargets: [],
    ...decor,
    elsewhere,
    wikiPassages,
  };
  return { text: contexteQuestionMj(input, params.cran, { question: params.question, derniersFaits: history.derniersFaits }) };
}

/** Une lecture paresseuse partagée : faite au premier appel, jamais deux fois dans le même tour. */
function memoOnce<T>(f: () => Promise<T>): () => Promise<T> {
  let p: Promise<T> | null = null;
  return () => (p ??= f());
}

/**
 * V3.2-112 — Les intrigues du monde, pour ce que la narration en sait à part
 * (ADR 0117) et pour la demande d'aide d'un PNJ du casting : les blocs
 * `intrigue`, réservés au MJ, lus avec le client de la personne qui mène la
 * partie. Un bloc illisible est ignoré.
 *
 * Coût : une requête par tour (les blocs `intrigue` et, V4-240, `threat` du monde).
 */
async function lireLesIntrigues(supabase: TypedClient, worldId: string): Promise<{ intrigueStates: IntrigueState[]; menaceStates: ThreatState[] }> {
  const rows = await listBlocksOfTypeForWorld(supabase, worldId, ["intrigue", "threat"]);
  const intrigueStates = rows.flatMap((r) => {
    const parsed = r.block_type === "intrigue" ? zIntrigueBlockData.safeParse(r.data) : null;
    return parsed?.success ? [parsed.data] : [];
  });
  return { intrigueStates, menaceStates: menacesDesBlocs(rows).map((m) => m.state) };
}
