import { z } from "zod";
import "server-only";
import { rumeurDeLaSemaine } from "@/src/core/voyage/bandes";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { poserLaMaison, semaineDeLaMaison, villeDeLaChaine } from "@/src/server/services/maisonDuPersonnage";
import { convoitiseDuPersonnage } from "@/src/server/services/artefactsJouables";
import { catchUpCity, consignerLesTorts, semainesDuRattrapage, type CityCatchUp, type CityCatchUpInput } from "@/src/core/intrigues/catchUp";
import { avecLaFamille, avecLesMaisons, habitantsDesTorts, libelleDuProche, liensDeFamille, maisonVoisine, type LiensDeFamille, type PersonneCalculee } from "@/src/core/family/links";
import { ANS_D_UN_OTAGE, etatDeLaVille, guerresDeLaVille, type EnfantPromis, type GuerreFinie } from "@/src/core/intrigues/querelles";
import { computeSortKey } from "@/src/core/calendar/sortKey";
import type { Lignee, MaisonVoisine } from "@/src/core/family/houses";
import { genreDeLaPage } from "@/src/core/rules/genreDeLaPage";
import { genreAEcrire, type Genre } from "@/src/core/family/family";
import { TRAITS_LABEL, encadreDesTraits, genreDit } from "@/src/core/worldgen/traits";
import { nommerLeProche } from "@/src/core/family/heritage";
import type { CastPerson, CastPool } from "@/src/core/intrigues/casting";
import { templateByKey } from "@/src/core/intrigues/gabaritsDeSuite";
import { INTRIGUE_TEMPLATES } from "@/src/core/intrigues/gabarits";
import { avecLesInstitutions } from "@/src/core/intrigues/appartenances";
import { avecLeManque, manqueDesIntrigues } from "@/src/core/intrigues/manque";
import { archetypesOfSheets, placesOfCity, poolFromWiki } from "@/src/core/intrigues/pool";
import { aDonnerUnePage, avecLesMoeurs, isComputedPersonId, notablesOfCity, replacePeople, withNotables, type Notable } from "@/src/core/intrigues/notables";
import { grudgeNotables, habitantsDeLaRancune, siftGrudges, type Grudge } from "@/src/core/intrigues/sifting";
import { personStatesOf } from "@/src/core/intrigues/catchUp";
import { ajouterAuBloc, chaineDesTorts, entretenirLeBloc, renommerLesIntrigues, renommerLIdentifiantDuTort, renommerLesPersonnes, renommerUnTort, tortsDesCrimesDeLaVille, tortsDesRancunes, zWrongsBlockData, DEFAULT_WRONGS_BLOCK_DATA, type Wrong, type WrongsBlockData } from "@/src/core/intrigues/wrongs";
import { figureDuResume, zHistorySummary, type HistorySummary } from "@/src/core/schemas/blocks/historySummary";
import { openedClues, type IntrigueEvent, type IntrigueState, type ResolvedClue, type ResolvedEffect } from "@/src/core/intrigues/progress";
import { clueSegment, clueTarget, cluesOnArrival, outdoorKindOf, parentsWithin, stateSegment, type ClueWorld, type PlaceKind } from "@/src/core/intrigues/clues";
import { formatGameDate } from "@/src/core/calendar/formatDate";
import { zCharacterBlockData } from "@/src/core/schemas/blocks/character";
import { threadForDressing, type IntrigueDressing } from "@/src/core/intrigues/dressing";
import { habillageDeSecours } from "@/src/core/intrigues/dressingDeSecours";
import { habillerIntrigue } from "@/src/server/ai/intrigueDressing";
import { resolveProviderAnnexe } from "@/src/server/ai/resolveProvider";
import { insertAiProposal } from "@/src/server/repos/aiProposals";
import { listTrueNamesForEntities } from "@/src/server/repos/entityTrueNames";
import { infoboxValueText, zInfoboxBlockData, type InfoboxEntry } from "@/src/core/schemas/blocks/infobox";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import { placeTypeOf } from "@/src/core/worldgen/placePresence";
import type { Segment } from "@/src/core/schemas/entities/segments";
import { DEFAULT_TABLE_SETTINGS } from "@/src/core/campaigns/tableSettings";
import type { IntrigueTemplate } from "@/src/core/intrigues/template";
import { enterScene, sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { hastenIntrigue, startIntrigue, thwartIntrigue } from "@/src/core/intrigues/progress";
import { faitDeLIntrigue, helpSeeker, questFromClue, questFromHelp } from "@/src/core/intrigues/contact";
import { destinyHasThread, type Destiny } from "@/src/core/intrigues/settings";
import { castChapter, chapterStakes, drawRedThread, hasChaptersLeft, RED_THREAD_CHAPTER_LEVELS, nextChapter, prophecyFacts, redThreadSourcesFromTimeline, redThreadStatus, toStoredRedThread, PROPHECY_FACET, type StoredRedThread } from "@/src/core/intrigues/redThread";
import { insertNpcKnowledge, listNpcKnowledge } from "@/src/server/repos/npcKnowledge";
import type { QuestStakes } from "@/src/core/rules/soloQuests";
import { zTimelineBlockData } from "@/src/core/schemas/blocks/timeline";
import { offrirQuete } from "@/src/server/services/soloQuests";
import { zQuestBlockData } from "@/src/core/schemas/blocks/quest";
import { deleteBlock, getBlockById } from "@/src/server/repos/blocks";
import { getAttitude, listAttitudesTowardTarget, upsertAttitude } from "@/src/server/repos/psyche";
import { NATURE_DU_TORT, palierDeLaVictime, pisteDuTort, prixDeLaReparation, tortAuquelIlRepond, tortDeRuine, tortDuHautFait, type RumeurDuTort } from "@/src/core/intrigues/personnage";
import { accepteLaReparation, approcheDeLEtape, faitDeLaFace, porteurDeLaFace, visePersonnage } from "@/src/core/intrigues/approche";
import type { JoueurDuRattrapage } from "@/src/core/intrigues/catchUp";
import type { WorldviewPoleKey } from "@/src/core/psyche/keys";
import { priorityFromPoles } from "@/src/core/psyche/random";
import type { PisteDeRecherche } from "@/src/core/intrigues/germination";
import { bandeDeRenommee, renommee } from "@/src/core/reputation/rumeur";
import { zWorldviewBlockData } from "@/src/core/schemas/blocks/worldview";
import { formatCpFr } from "@/src/i18n/fr";
import { lireLaReserveDeRumeurs } from "@/src/server/services/reputation";
import type { DeedGravity, DeedKind } from "@/src/core/reputation/natures";
import type { IntrigueSideEffect } from "@/src/core/rules/turnUndo";
import { mondeRetoucheDesBlocs, TYPES_DU_MONDE } from "@/src/server/services/carteDuMonde";
import { detruireMenaceDeQuete, ecrireLesMenaces, entreeDesMenaces, genresDuRuleset, instantaneDesMenaces, menacesDesBlocs, faitsDesMenaces, ouvrirQuetesDeMenace, type MenaceLue } from "@/src/server/services/menaces";
import { indicesALArrivee, indicesOuverts } from "@/src/core/threats/contact";
import type { InstantaneDesMenaces } from "@/src/core/threats/threats";
import { ecrireDansLaFrise, ecrireRegime, releveDuTour, releverIntrigue, weekOfDay, type Releve } from "@/src/server/services/effetsDIntrigue";
import { getSessionEventById } from "@/src/server/repos/sessions";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { zIntrigueBlockData } from "@/src/core/schemas/blocks/intrigue";
import { zPersonalityBlockData, type PersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zSettlementBlockData, type SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { repereDeLaVille } from "@/src/core/weather/sceneWeather";
import type { RepereDeLAnnee } from "@/src/core/worldgen/passages";
import { settlementForGame } from "@/src/core/worldgen/gameSeed";
import { applyRegimeEffect, initialRegime, regimeAt, zRegimeBlockData, type RegimeBlockData } from "@/src/core/worldgen/regime";
import { distanceEnSauts, rattraperLaVille, rumeursDue } from "@/src/core/worldgen/cityWeeks";
import { tortsDesFiefs } from "@/src/core/intrigues/fiefs";
import { eventPhrase, eventTypeOf, villeDEvenements, type CityEvent } from "@/src/core/worldgen/events";
import { ajouterLesFaits, faitVuIci, graviteDe, retirerLeFait, type FaitProche } from "@/src/core/rules/tamisDuPresent";
import { fetesDuJour } from "@/src/core/worldgen/coutumesEnVille";
import { parvientIci } from "@/src/core/rules/langues";
import { faitsDesDefaites, voixDeLaVille } from "@/src/core/rules/voixDuLieu";
import { semaineDesBruits } from "@/src/server/services/bruitsDeLaSemaine";
import { paroleDeLaScene } from "@/src/core/rules/sceneLife";
import { phraseDeLaNouvelle, type NouvelleQuIlPorterait } from "@/src/core/worldgen/nouvelles";
import type { PartOfEdge } from "@/src/core/entity-tree/build-tree";
import { listBlocksByTypeForEntities, listBlocksByTypesForEntities, listBlocksOfTypeForWorld, type BlockRow } from "@/src/server/repos/blocks";
import { getEntityById, listEntitiesByIds, softDeleteEntity } from "@/src/server/repos/entities";
import { insertRelation, listAllRelationsForWorld, listNotablePagesForCity, listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { upsertTrueName } from "@/src/server/repos/entityTrueNames";
import { promoteToEntity } from "@/src/server/services/promotion";
import { generateForScene } from "@/src/server/services/sceneGeneration";
import { NAME_SECTION_KEY, PNJ_TOOL_KEY } from "@/src/server/services/sceneSketches";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { createEntity, updateEntity } from "@/src/server/services/entities";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { addAttitudeEvent } from "@/src/server/services/psyche";
import { addRelation, removeRelation } from "@/src/server/services/relations";
import { placeChain } from "@/src/server/services/sceneGeneration";
import { readGameSeed, readTableSettings } from "@/src/server/services/tableSettings";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCalendar } from "@/src/server/services/worlds";
import { dettePourCetteSemaine, ecrireLaDette } from "@/src/server/services/detteDePacte";
import { niveauxDes } from "@/src/server/services/niveauDePersonnage";

export { weekOfDay };

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-109, étape 2 — Les intrigues vivent pendant la partie solo.
 *
 * Appelé quand le temps de la partie franchit une semaine, ou quand le
 * personnage arrive dans une autre ville : le moteur rattrape les semaines
 * de la ville où il se trouve (`catchUpCity`, borné à six mois), puis écrit
 * ce qui en sort par les chemins existants :
 * - une intrigue née devient une fiche réservée au MJ avec son bloc
 *   `intrigue` (ADR 0127) ; une intrigue qui avance met ce bloc à jour ;
 * - un effet sur le régime passe par `applyRegimeEffect` (V3.2-33) ; le bloc
 *   `regime` de la ville naît de `initialRegime` s'il n'existait pas ;
 * - un effet d'attitude passe par le journal de psyché (`applyDelta`) ;
 * - une relation ajoutée naît réservée au MJ ;
 * - un dénouement s'écrit dans la frise du monde, réservé au MJ ;
 * - V4-235 : une mort, une ruine, une geôle, une disparition voulues, ou un
 *   effet `wrong`, écrivent un tort dans le bloc `wrongs` de la ville
 *   (ADR 0184), avec les rancunes de la chronique devenues torts anciens.
 *
 * L'état d'une personne (morte, disparue…) ne s'écrit pas : il se relit des
 * intrigues (`personStatesOf`, règle 16).
 *
 * V4-240 : les menaces nées de l'histoire avancent dans le même passage
 * (`menaces.ts`), et leurs victimes entrent dans la même mémoire des torts.
 *
 * Coût (`docs/QUOTAS.md`) : rien aux tours ordinaires. Au passage d'une
 * semaine ou d'une ville, cinq lectures en parallèle puis une par type de
 * bloc ; les écritures suivent ce qui s'est passé (le plus souvent aucune ou
 * une ou deux).
 */

/** V4-364 — le cran où les personnes de pouvoir décident ; le reste de la carte ne se valide pas ici. */
const ELLES_VIVENT = z.object({ world: z.object({ personnes: z.literal("vivent") }) });

const STATUS_LABEL: Record<"succeeded" | "thwarted" | "fizzled", string> = {
  succeeded: "aboutie",
  thwarted: "contrecarrée",
  fizzled: "éteinte d'elle-même",
};

interface CityFound {
  cityId: string;
  cityName: string;
  settlementRaw: unknown;
  regime: BlockRow | null;
  /** V4-235 : la mémoire des torts de la ville, lue avec le régime. */
  wrongs: BlockRow | null;
}

/** La ville du lieu : le premier lieu de la chaîne `part_of` qui porte un bloc « Ville ». */
async function findCity(supabase: TypedClient, locationId: string, edges: PartOfEdge[]): Promise<CityFound | null> {
  const chain = placeChain(locationId, edges);
  const blocks = await listBlocksByTypesForEntities(supabase, chain, ["settlement", "regime", "wrongs"]);
  const cityId = chain.find((id) => blocks.some((b) => b.entity_id === id && b.block_type === "settlement"));
  if (!cityId) return null;
  const [city] = await listEntitiesByIds(supabase, [cityId]);
  return {
    cityId,
    cityName: city?.name ?? "la ville",
    settlementRaw: blocks.find((b) => b.entity_id === cityId && b.block_type === "settlement")!.data,
    regime: blocks.find((b) => b.entity_id === cityId && b.block_type === "regime") ?? null,
    wrongs: blocks.find((b) => b.entity_id === cityId && b.block_type === "wrongs") ?? null,
  };
}

/**
 * Rattrape les intrigues de la ville où se trouve la scène, et rend la scène
 * avec sa nouvelle semaine rattrapée. Sans ville connue, ou pour une
 * personne qui n'est pas MJ du monde, la scène revient telle quelle.
 */
export async function faireVivreLesIntrigues(
  supabase: TypedClient,
  params: {
    campaignId: string;
    worldId: string;
    callerId: string;
    playerEntityId: string | null;
    scene: SceneState;
    arrival?: boolean;
    /** V3.2-145 : la session du tour qui fait vivre les intrigues ; ses écritures sont relevées pour « Annuler ce tour ». Absente hors d'un tour. */
    sessionId?: string;
    /** V4-237 : la Perception passive du personnage, pour la filature d'une suite qui le vise. */
    perceptionPassive?: number | null;
    /** V4-237 : un passage même la semaine rattrapée, pour dénouer la réponse que le personnage vient de donner à une face. */
    force?: boolean;
    /** V4-237 : reçoit les faits que le personnage perçoit (une approche, la venue du porteur, le dénouement de sa réponse). */
    faits?: string[];
  }
): Promise<SceneState> {
  const { scene } = params;
  if (!scene.locationId) return scene;
  const toWeek = weekOfDay(scene.time.day);

  const edges = await listPartOfRelationsForWorld(supabase, params.worldId);
  const city = await findCity(supabase, scene.locationId, edges);
  if (!city) return scene;
  const lastWeek = scene.intrigueWeeks?.[city.cityId] ?? null;
  const caughtUp = lastWeek !== null && lastWeek >= toWeek;
  if (caughtUp && !params.arrival && !params.force) return scene;
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return scene;
  const releve = params.sessionId ? releveDuTour(supabase, { campaignId: params.campaignId, sessionId: params.sessionId, callerId: params.callerId }) : undefined;
  // V3.2-116 : la semaine est déjà rattrapée, mais on arrive dans un lieu : ses indices en attente s'y posent.
  const arrive = (relations?: { source: string; type: string; target: string }[]) =>
    params.arrival ? poserLesIndicesALArrivee(supabase, { worldId: params.worldId, callerId: params.callerId, city, edges, locationId: scene.locationId!, relations, releve }) : Promise.resolve();
  // V3.2-144 : à l'arrivée, un chapitre du fil rouge encore à ouvrir justifie un passage complet, même la semaine déjà rattrapée.
  const chapitreAttendu = hasChaptersLeft(scene.redThread);
  if (caughtUp && !chapitreAttendu && !params.force) {
    await arrive();
    return scene;
  }
  // V3.2-144 : à l'arrivée, la scène ne dit pas qui joue : le personnage de la partie, lu une fois.
  const player = params.playerEntityId ?? (params.arrival ? await personnageDeLaPartie(supabase, params.campaignId) : null);

  const settlementParsed = zSettlementBlockData.safeParse(city.settlementRaw);
  if (!settlementParsed.success) return scene;
  const [relations, intrigueBlocks, tableSettings, calendar, materialized] = await Promise.all([
    listAllRelationsForWorld(supabase, params.worldId),
    // V4-240 : les menaces se lisent avec les intrigues, dans la même requête.
    listBlocksOfTypeForWorld(supabase, params.worldId, ["intrigue", "threat"]),
    readTableSettings(supabase, params.campaignId),
    getCalendar(supabase, params.worldId),
    listNotablePagesForCity(supabase, params.worldId, city.cityId),
  ]);
  // V3.2-113 : la graine, la densité et la destinée de la partie, en une lecture ; une campagne introuvable garde les défauts.
  const settings = tableSettings === "not_found" ? DEFAULT_TABLE_SETTINGS : tableSettings;
  const gameSeed = settings.world_seed;
  const settlement = settlementForGame(settlementParsed.data, gameSeed);

  const places = placesOfCity(city.cityId, edges);
  // `listAllRelationsForWorld` rend tous les types, malgré son type de ligne « famille » : on relit le type comme une chaîne.
  const wikiRelations = relations.map((r) => ({ source: r.source_entity_id, type: String(r.relation_type), target: r.target_entity_id }));
  const dIci = new Set(wikiRelations.filter((r) => (r.type === "works_at" || r.type === "located_in") && places.has(r.target)).map((r) => r.source));
  // V4-239 : l'auteur d'un tort peut vivre dans une autre ville (une alliance rompue) ; il entre au vivier par ce seul tort, dans la même lecture.
  const lu = lireLesTorts(city.wrongs);
  const dAilleurs = new Map<string, string>();
  for (const t of lu?.live ?? []) {
    if (!t.authorId || isComputedPersonId(t.authorId) || t.authorId === player || dIci.has(t.authorId)) continue;
    const chezLui = lieuDe(wikiRelations, t.authorId);
    if (chezLui) dAilleurs.set(t.authorId, chezLui);
  }
  const candidates = [...dIci, ...dAilleurs.keys()];
  const personalities = new Map<string, PersonalityBlockData>();
  const infoboxes = new Map<string, InfoboxEntry[]>();
  // V4-237 : les convictions, pour savoir qui pardonne un aveu.
  const convictions = new Map<string, Partial<Record<WorldviewPoleKey, number>>>();
  // V4-329, V5-82 : le genre que disent les pronoms, sinon la page, lu seulement là où la parenté vit (la maison y dépend de qui est femme ou homme).
  const genres = new Map<string, Genre>();
  const fichesLues = new Map<string, { block_type: string; data: unknown }>();
  const typesLus = ["personality", "infobox", "worldview", ...(settlement.history_present?.kinship ? ["character"] : [])];
  // V3.2-37 : la fiche et l'infobox en une lecture ; le métier donne l'archétype quand aucun n'est choisi à la main.
  for (const b of candidates.length > 0 ? await listBlocksByTypesForEntities(supabase, candidates, typesLus) : []) {
    if (b.block_type === "personality") {
      const parsed = zPersonalityBlockData.safeParse(b.data);
      if (parsed.success) personalities.set(b.entity_id, parsed.data);
    } else if (b.block_type === "worldview") {
      const parsed = zWorldviewBlockData.safeParse(b.data);
      if (parsed.success) convictions.set(b.entity_id, Object.fromEntries(parsed.data.poles.map((x) => [x.key, x.value])));
    } else if (b.block_type === "character") {
      fichesLues.set(b.entity_id, b);
    } else {
      const parsed = zInfoboxBlockData.safeParse(b.data);
      if (parsed.success) infoboxes.set(b.entity_id, [...(infoboxes.get(b.entity_id) ?? []), ...parsed.data.entries]);
    }
  }

  if (settlement.history_present?.kinship) {
    for (const id of new Set([...fichesLues.keys(), ...infoboxes.keys()])) {
      const fiche = fichesLues.get(id);
      const genre = genreDeLaPage([...(fiche ? [fiche] : []), { block_type: "infobox", data: { __v: 1, entries: infoboxes.get(id) ?? [] } }]);
      if (genre) genres.set(id, genre);
    }
  }

  const regimeParsed = city.regime ? zRegimeBlockData.safeParse(city.regime.data) : null;
  // V3.2-35 — d'abord les événements de la semaine passés loin du personnage (ou la semaine qui vient de passer) : leurs effets sur le régime pèsent sur ce qui suit.
  const semaines = rattraperLaVille({
    city: villeDEvenements(settlement, repereDeLaVille(calendar, settlement)),
    settlement,
    regime: regimeParsed?.success ? regimeParsed.data : null,
    lastWeek,
    toWeek,
  });
  const regime: RegimeBlockData | null = semaines.regime;

  const menacesLues = menacesDesBlocs(intrigueBlocks);
  const stored = intrigueBlocks.flatMap((b) => {
    if (b.block_type === "threat") return [];
    const parsed = zIntrigueBlockData.safeParse(b.data);
    return parsed.success ? [{ block: b, state: parsed.data }] : [];
  });

  // Décision de l'auteur (29 novembre) : les habitants calculés de la ville tiennent aussi des rôles.
  // V3.2-115 : les rancunes que le tamis trouve dans la chronique vivent aussi dans la ville d'exil, en notables.
  const rancunes = await rancunesDeLaVille(supabase, { worldId: params.worldId, cityId: city.cityId, siteId: settlement.siteId });
  const notables = avecRancunes(notablesOfCity(settlement, city.cityId), rancunes);
  const wikiPoolNu = poolFromWiki({
    siteId: city.cityId,
    placeIds: places,
    relations: wikiRelations,
    personalities,
    archetypes: archetypesOfSheets(candidates, personalities, infoboxes),
    playerId: player,
    regime: regime ? regimeAt(regime, toWeek) : null,
  });
  const gensDAilleurs: CastPerson[] = [...dAilleurs].sort(([a], [b]) => a.localeCompare(b)).map(([id, siteId]) => {
    const fiche = personalities.get(id);
    return { id, siteId, motive: fiche?.motive ?? null, archetype: fiche?.routine ?? null, poles: Object.fromEntries((fiche?.poles ?? []).map((x) => [x.key, x.value])), isPlayer: false, familyOnly: true };
  });
  const wikiPool = { ...wikiPoolNu, people: wikiPoolNu.people.map((x) => (convictions.has(x.id) ? { ...x, valeurs: convictions.get(x.id)! } : x)) };
  // V4-235/236 : la mémoire des torts entre dans le rattrapage, avec les rancunes de la chronique devenues torts anciens
  // (leurs notables déjà devenus pages y prennent leur identifiant) : un tort peut faire naître une intrigue dès ce passage.
  const anciens = rancunes.presentYear === null ? [] : tortsDesRancunes(rancunes.grudges, { cityId: city.cityId, siteId: settlement.siteId }, rancunes.presentYear, toWeek);
  const swMat = (id: string) => materialized.get(id) ?? id;
  const torts = lu === null ? undefined : anciens.reduce((b, t) => ajouterAuBloc(b, renommerUnTort(t, swMat), toWeek), renommerLesPersonnes(lu, materialized));
  // V4-238 : les crimes des semaines rattrapées laissent leurs torts (victime et auteur : des habitants tirés à graine fixe).
  const semainesRattrapees = semainesDuRattrapage(lastWeek, toWeek);
  const regimeDeBase = regime ?? initialRegime(settlement);
  const crimes = torts === undefined ? [] : tortsDesCrimesDeLaVille(villeDEvenements(settlement, repereDeLaVille(calendar, settlement)), city.cityId, semainesRattrapees.map((week) => ({ week, regime: regimeAt(regimeDeBase, week) })));
  // V4-238 : la famille de chacun, calculée, jamais stockée ; ses proches n'ont de page qu'en entrant en jeu.
  const entreeFamille = { gameSeed, city, settlement, wikiPool, notables, materialized, wikiRelations, genres, torts: [...(torts?.live ?? []), ...crimes], rancunes, toWeek };
  let famille = familleDeLaVille(entreeFamille);
  // V4-238 (§16.3) : une maison seule dans sa ville s'allie chez une voisine ; on ne lit les voisines que dans ce cas,
  // ou (V4-239, §16.4) quand une guerre finie depuis peu n'a pas encore dit où est son otage.
  const guerresSansOtage = rancunes.guerres.filter((g) => g.camp !== "vaincu" && g.annees + toWeek / 52 < ANS_D_UN_OTAGE && !stored.some((x) => x.state.houseTrigger?.about === g.id));
  let voisines: MaisonVoisine[] = [];
  /** Les personnes calculées devenues pages, celles des maisons voisines comprises. */
  let pagesConnues: ReadonlyMap<string, string> = materialized;
  if (famille.liens.houses.length > 0 && (famille.liens.houses.some((h) => h.alliances.length === 0) || guerresSansOtage.length > 0)) {
    const lues = await maisonsVoisines(supabase, { worldId: params.worldId, edges, cityId: city.cityId, gameSeed, resume: rancunes.resume, ennemis: new Set(guerresSansOtage.flatMap((g) => g.ennemis)), relations: wikiRelations });
    voisines = lues.voisines;
    pagesConnues = new Map([...lues.pages, ...materialized]);
    if (voisines.length > 0) famille = familleDeLaVille({ ...entreeFamille, voisines });
  }
  const vivierNu = avecLaFamille(withNotables(wikiPool, notables, materialized), famille.gens, famille.liens.relations);
  // V4-221 : et ce que le manque pèse sur chacun (condition `in_need`) ; V4-39 : et l'institution dont il est. Sans lecture de plus.
  const vivier: CastPool = { ...vivierNu, people: avecLesInstitutions(avecLeManque(avecLesMaisons([...vivierNu.people, ...gensDAilleurs], famille.liens), settlement, vivierNu.siteId, manqueDesIntrigues(stored.map((s) => s.state))), settlement, vivierNu.siteId, materialized) };
  // V4-51, V4-410 : un artefact renommé ou un objet qui a son histoire, porté au vu de tous là où quelqu'un le réclame, devient un tort de cette semaine.
  const convoitise =
    player && torts && !caughtUp && settlement.siteId
      ? await convoitiseDuPersonnage(supabase, { player, carte: rancunes.carte, siteId: settlement.siteId, cityId: city.cityId, week: toWeek, gens: vivier.people, bloc: torts })
      : [];
  // V4-364 : là où les personnes de pouvoir vivent, un fief se convoite et une intendance prend dans la caisse. Sans lecture de plus.
  const fiefs = torts && !caughtUp && ELLES_VIVENT.safeParse(rancunes.carte).success ? tortsDesFiefs({ cityId: city.cityId, week: toWeek, gens: vivier.people, bloc: torts, settlement, playerId: player, tenues: (player && scene.fonctions?.[player]) || [] }) : [];
  const mortsDatees = await mortsDesMaisons(supabase, { liens: famille.liens, calendar, toWeek });
  // V4-237 : le personnage vu du rattrapage : revenu d'ailleurs, sa Perception, ce que la ville dit de lui.
  const joueur = player ? await joueurDuRattrapage(supabase, { worldId: params.worldId, campaignId: params.campaignId, pcEntityId: player, scene, edges, torts, vivier, gameSeed, toWeek, revient: params.arrival === true, perceptionPassive: params.perceptionPassive ?? null }) : undefined;
  // V4-240 : ce que l'histoire a laissé autour de la ville peut faire naître une menace.
  const menaces = entreeDesMenaces({
    city,
    siteId: settlement.siteId,
    instantane: rancunes.instantane,
    lues: menacesLues,
    intrigues: stored.map((s) => ({ id: s.block.entity_id, state: s.state })),
    regime: regimeAt(regimeDeBase, toWeek),
    societe: settlement.history_present?.society,
    density: settings.solo_intrigue_density,
  });
  const entree: CityCatchUpInput = {
    pool: vivier,
    menaces,
    crimes: [...crimes, ...convoitise, ...fiefs],
    familles: { mineurs: famille.liens.mineurs, morts: famille.liens.morts, maisons: famille.liens.maisons },
    // V4-239 : les maisons en détail (réservées au moteur, règle 5), et les morts datées de leurs membres.
    maisons: { houses: famille.liens.houses, voisines, reserve: avecLesMaisons(famille.liens.reserve.people, famille.liens), guerres: rancunes.guerres, ...(player ? { enfantsDuPersonnage: enfantsPromis(scene, player, city.cityId) } : {}) },
    mortsDatees,
    population: settlement.population,
    // V4-236 : une intrigue de suite nomme son tort par la victime ; un notable devenu page depuis y prend son identifiant.
    intrigues: stored.map((s) => ({
      ...s.state,
      ...(s.state.wrongId ? { wrongId: renommerLIdentifiantDuTort(s.state.wrongId, swMat) } : {}),
      ...(s.state.houseTrigger ? { houseTrigger: { ...s.state.houseTrigger, about: swMat(s.state.houseTrigger.about) } } : {}),
    })),
    density: settings.solo_intrigue_density,
    destiny: settings.solo_destiny,
    themesDurs: settings.recit.themes_durs,
    gameSeed,
    lastWeek,
    toWeek,
    ...(torts ? { wrongs: torts } : {}),
    intrigueIds: stored.map((x) => x.block.entity_id),
    ...(joueur ? { joueur } : {}),
  };
  let out = catchUpCity(entree);
  // V4-240 : une menace dont le ruleset n'a aucune créature ne naît pas ; le rattrapage, pur, se refait alors sans son genre.
  const nees = out.menaces.filter((m) => m.index === null);
  if (nees.length > 0) {
    const possibles = await genresDuRuleset(supabase, params.campaignId);
    if (nees.some((m) => !possibles.has(m.state.kind))) out = catchUpCity({ ...entree, menaces: { ...menaces, possibles } });
  }

  // V3.2-114 : en destinée héroïque ou élu·e, le fil rouge se tire au premier passage (le lancement, ou la semaine qui suit le changement de réglage).
  let redThread = scene.redThread ?? (destinyHasThread(settings.solo_destiny) ? await tirerLeFilRouge(supabase, { worldId: params.worldId, destiny: settings.solo_destiny, gameSeed, day: scene.time.day, calendar }) : null);
  // V3.2-114 : le chapitre dû au niveau du personnage s'ouvre ici, comme une intrigue née cette semaine.
  const chapitre =
    redThread && player && redThreadStatus(settings.solo_destiny) === "active"
      ? await chapitreDu(supabase, { campaignId: params.campaignId, thread: redThread, playerEntityId: player, pool: vivier, intrigues: [...stored.map((s) => s.state), ...out.changed.map((c) => c.state)], week: toWeek, themesDurs: settings.recit.themes_durs })
      : null;
  if (chapitre) out.changed.push(chapitre);
  // V5-35 : la puissance réclame son dû par quelqu'un d'ici ; si elle n'est plus, le pacte se ferme.
  const dette = player && !caughtUp ? await dettePourCetteSemaine(supabase, { campaignId: params.campaignId, playerEntityId: player, pool: vivier, scene, semaine: toWeek, resume: rancunes.resume }) : null;
  if (dette?.reclame) out.changed.push({ index: null, state: dette.reclame.state, events: dette.reclame.events });

  const pages = await donnerUnePageAuxNotables(supabase, {
    ...params,
    city,
    out,
    notables: { people: [...notables.people, ...famille.gens, ...famille.liens.reserve.people], relations: [...notables.relations, ...famille.liens.relations, ...famille.liens.reserve.relations] },
    materialized: pagesConnues,
    relations: wikiRelations,
    releve,
  });
  const resolved: CityCatchUp = { ...out, changed: out.changed.map((c) => replacePeople(c, pages)) };
  resolved.changed = await habillerUneIntrigue(supabase, { ...params, city, changes: resolved.changed, stored, thread: redThread });
  await appliquer(supabase, {
    ...params,
    city,
    places,
    edges,
    out: resolved,
    stored,
    regime,
    regimeTouched: semaines.touched,
    settlement,
    calendar,
    relations: wikiRelations,
    clueWorld: mondeDesIndices(wikiRelations, edges, city.cityId),
    releve,
    torts: { week: toWeek, playerId: player, pages, ...(torts ? { bloc: out.wrongs } : {}) },
    menaces: { changees: out.menaces, lues: menacesLues },
  });
  if (player && dette) params.faits?.push(...(await ecrireLaDette(supabase, { campaignId: params.campaignId, callerId: params.callerId, playerEntityId: player, sessionId: params.sessionId, dette })));
  // V4-236 : qui a fui un tort le porte sur sa fiche, réservé au MJ.
  for (const f of out.fuites) {
    const person = pages.get(f.personId) ?? f.personId;
    // Un notable sans page n'a pas de fiche où l'écrire : sa fuite vit dans la mémoire des torts.
    if (isComputedPersonId(person)) continue;
    const date = sceneCalendarDate(f.week * 7 + 1, calendar);
    await ecrireEtatSurLaFiche(supabase, { callerId: params.callerId, effect: { kind: "state", person, state: "fled" }, seed: gameSeed, name: "pour échapper à un tort", date, calendar, releve });
  }
  await arrive(wikiRelations);
  // V4-237 : ce que le personnage perçoit cette semaine des suites qui le visent, puis celle qui vient à lui.
  params.faits?.push(...out.approches.filter((a) => a.week === toWeek).map((a) => a.fait));
  let sceneDuTour = scene;
  if (player && !params.force && !scene.confrontation) {
    const venue = await faireVenirLePorteur(supabase, { worldId: params.worldId, scene, player, stored, changes: resolved.changed, bloc: out.wrongs, vivier, notables });
    if (venue) {
      sceneDuTour = venue.scene;
      params.faits?.push(venue.fait);
    }
  }

  // V4-387 : l'enfant qu'on n'a pas voulu rendre au personnage grandit chez qui l'a porté.
  const gardes = resolved.changed.filter((c) => c.state.templateKey === "enfant_garde" && c.state.status === "succeeded").map((c) => c.state.houseTrigger?.about);
  const sienne = player ? sceneDuTour.maisons?.[player] : undefined;
  if (player && sienne?.enfants?.some((e) => gardes.includes(e.id) && !e.confie))
    sceneDuTour = poserLaMaison(sceneDuTour, player, { ...sienne, enfants: sienne.enfants.map((e) => (gardes.includes(e.id) ? { ...e, confie: true as const } : e)) });

  // V4-331 : les morts des siens et ce qu'on propose au personnage, une fois par semaine, là où la parenté vit.
  if (player && !caughtUp && settlement.history_present?.kinship) {
    const semaine = await semaineDeLaMaison(supabase, {
      scene: sceneDuTour,
      qui: { campaignId: params.campaignId, worldId: params.worldId, pcEntityId: player, callerId: params.callerId },
      city, settlement, gameSeed, toWeek, places, personalities, liens: famille.liens,
      relations: wikiRelations.map((r) => ({ from: r.source, type: r.type, to: r.target })),
      villeDAilleurs: async (lieu) => {
        const ville = await villeDeLaChaine(supabase, placeChain(lieu, edges));
        return ville && { ...ville, settlement: settlementForGame(ville.settlement, gameSeed) };
      },
    });
    sceneDuTour = semaine.scene;
    params.faits?.push(...semaine.faits);
  }

  const opened = chapitre ? resolved.changed.find((c) => c.index === null && c.state.redThreadChapter === chapitre.state.redThreadChapter) : undefined;
  if (redThread && opened && player) {
    const template = templateByKey(opened.state.templateKey)!;
    const instigator = opened.state.roles[template.roles[0]!.key] ?? null;
    redThread = { ...redThread, chaptersOpened: (opened.state.redThreadChapter ?? 0) + 1, ...(redThread.enemyId || !instigator ? {} : { enemyId: instigator }) };
    if (redThread.prophecy) await faireConnaitreLaProphetie(supabase, { campaignId: params.campaignId, playerEntityId: player, thread: redThread, state: opened.state, template, releve });
  }
  // V4-222 : ce que la semaine a produit attend dans la scène ; le tamis du présent choisira ce qui vient au personnage.
  const ici = { villeId: city.cityId, jour: scene.time.day, destiny: settings.solo_destiny };
  const enCours = [...stored.map((x, index) => resolved.changed.find((c) => c.index === index)?.state ?? x.state), ...resolved.changed.filter((c) => c.index === null).map((c) => c.state)];
  // V4-216 : la bande dont on parle cette semaine, si l'histoire en connaît une par ici.
  const bande = rumeurDeLaSemaine(settlement.history_present?.bands ?? [], { villeId: city.cityId, semaine: toWeek, faits: scene.faitsQuiPesent ?? [] });
  // V4-348 : les bruits de la partie vivent leur semaine : fuites, démentis, enquêtes, et ce qu'ils pèsent.
  const bruits = semaineDesBruits({ scene: sceneDuTour, toWeek, calendrier: calendar });
  sceneDuTour = bruits.scene;
  params.faits?.push(...bruits.faits);
  const locaux: FaitProche[] = [
    ...(bande ? [bande] : []),
    ...bruits.locaux,
    ...semaines.events.filter((e) => e.day >= (toWeek - 1) * 7).flatMap((e) => {
      const fait = faitVuIci(e, city.cityId);
      const nouvelle = nouvelleDIci(e, city);
      return fait ? [{ ...fait, ...(nouvelle ? { nouvelle } : {}) }] : [];
    }),
    ...faitsDesMenaces(out.menaces, menacesLues, { ...ici, toWeek }),
    ...voixDeLaVille(sceneDuTour, { cityId: city.cityId, toWeek, fetes: fetesDuJour(settlement, calendar, sceneCalendarDate(scene.time.day, calendar)) }),
    ...enCours.filter((i) => i.siteId === city.cityId).flatMap((i) => faitDeLIntrigue(i, i.wrongId ? chaineDesTorts(out.wrongs, i.wrongId) : [], { ...ici, playerId: player }) ?? []),
  ];
  const avecRumeurs = await faireVoyagerLesNouvelles(supabase, { worldId: params.worldId, edges, cityId: city.cityId, gameSeed, toWeek, scene: sceneDuTour, locaux, annee: repereDeLaVille(calendar, settlement), playerId: player });
  const vie = avecRumeurs.life && semaines.regime ? { ...avecRumeurs.life, regime: regimeAt(semaines.regime, toWeek) } : avecRumeurs.life;
  return { ...avecRumeurs, ...(vie ? { life: vie } : {}), intrigueWeeks: { ...(scene.intrigueWeeks ?? {}), [city.cityId]: out.lastWeek }, ...(redThread ? { redThread } : {}) };
}

/** V4-387 — les enfants du personnage venus par quelqu'un de cette ville : de quoi ouvrir une querelle. */
const enfantsPromis = (scene: SceneState, player: string, cityId: string): EnfantPromis[] =>
  (scene.maisons?.[player]?.enfants ?? []).flatMap((e) =>
    e.role === "parent" && e.arrive && !e.confie && e.avec && e.cityId === cityId && (e.voie === "carried" || e.voie === "donor")
      ? [{ id: e.id, parentId: player, avecId: e.avec.id, voie: e.voie, contrat: e.maniere === "contract", semaine: Math.floor(e.attendu / 7) }]
      : []
  );

/** Les villes dont les nouvelles peuvent voyager : les plus peuplées, quarante au plus (le tirage de chacune est pur et rapide). */
const SOURCES_DE_RUMEURS_MAX = 40;

/** L'événement (`ev-…`) dont parle une rumeur ou sa correction. */
const evenementDeLaRumeur = (id: string): string => id.replace(/^(rumeur|correction)-/, "");

/** V4-46 — ce que le personnage verra ici et pourra porter ailleurs avant la route ; `null` si cela ne sort pas de la ville. */
function nouvelleDIci(e: CityEvent, city: { cityId: string; cityName: string }): NouvelleQuIlPorterait | null {
  if (!eventTypeOf(e.key)?.reach || !city.cityName) return null;
  return { id: e.id, key: e.key, cityId: city.cityId, ville: city.cityName.slice(0, 120), phrase: eventPhrase(e).slice(0, 300), heure: e.day * 24 + e.hour };
}

/**
 * V3.2-35 — Les nouvelles qui voyagent (`specs/vie-du-monde.md` §8) : les
 * événements de la semaine des autres villes, assez portés pour venir
 * jusqu'ici, arrivent comme rumeurs après leur délai de route (V4-46), une
 * seule fois : `scene.rumourWeek` garde la dernière semaine passée au crible.
 *
 * V4-222 — elles rejoignent les faits de la ville dans la réserve de la scène
 * (`scene.fils`), où le tamis du présent choisit ce qui se présente, au lieu
 * d'arriver toutes au même tour.
 *
 * Coût (docs/QUOTAS.md) : deux lectures (les blocs `settlement` et `regime`
 * du monde), une fois par semaine de jeu.
 */
async function faireVoyagerLesNouvelles(
  supabase: TypedClient,
  p: { worldId: string; edges: PartOfEdge[]; cityId: string; gameSeed: number; toWeek: number; scene: SceneState; locaux: FaitProche[]; annee: RepereDeLAnnee; playerId: string | null }
): Promise<SceneState> {
  const jour = p.scene.time.day;
  // V4-375 : une voix n'atteint que qui comprend sa langue.
  const voixDIci = paroleDeLaScene(p.scene)?.voix ?? [];
  const parvient = (f: FaitProche) => parvientIci(p.scene, p.playerId, voixDIci, f);
  const fromWeek = p.scene.rumourWeek ?? p.toWeek - 1;
  const rumeurs = fromWeek < p.toWeek ? await rumeursVenuesDAilleurs(supabase, { ...p, fromWeek }) : [];
  // Une correction dont la première version attend encore d'être dite n'a plus rien à corriger : la nouvelle juste prend sa place.
  const attend = (id: string) => (p.scene.fils?.faits.some((f) => f.id === id) ?? false) && !(p.scene.fils?.montres.some((m) => m.id === id) ?? false);
  let fils = p.scene.fils;
  const venues = rumeurs.map((r): FaitProche => {
    const premiere = r.id.startsWith("correction-") ? `rumeur-${evenementDeLaRumeur(r.id)}` : null;
    const jamaisDite = premiere !== null && attend(premiere);
    if (jamaisDite && fils) fils = retirerLeFait(fils, premiere);
    const type = r.key === undefined ? undefined : eventTypeOf(r.key);
    const phrase = jamaisDite && type && r.ville ? phraseDeLaNouvelle({ ville: r.ville, phrase: type.phrase, version: "fidele", autreVille: null }) : r.phrase;
    return {
      id: r.id.slice(0, 160),
      villeId: p.cityId,
      jour: Math.min(jour, r.week * 7),
      genre: r.genre,
      gravite: graviteDe(r.genre),
      sauts: r.sauts,
      ailleurs: true,
      origine: r.cityId,
      phrase: phrase.slice(0, 300),
      ...(r.source ? { causes: [r.source.slice(0, 160)] } : {}),
      // V4-347 : la voix qui l'apporte ; la version vraie attend dans la scène qu'on la lui confie (règle 5).
      ...(r.voix ? { voix: r.voix } : {}),
      ...(r.enConfidence ? { enConfidence: { phrase: r.enConfidence.slice(0, 300), ...(r.vraie ? { nouvelle: { id: evenementDeLaRumeur(r.id), key: r.vraie.key, cityId: r.cityId, ville: r.vraie.ville, phrase: r.vraie.phrase, heure: r.vraie.day * 24 } } : {}) } } : {}),
      // V4-46 : une fois dite, il pourra la porter ailleurs. Une version déformée n'a ni sorte ni ville : elle ne se porte pas.
      ...(type && r.day !== undefined && r.ville ? { nouvelle: { id: evenementDeLaRumeur(r.id), key: r.key!, cityId: r.cityId, ville: r.ville, phrase: type.phrase, heure: r.day * 24 } } : {}),
    };
  });
  return { ...p.scene, ...(fromWeek < p.toWeek ? { rumourWeek: p.toWeek } : {}), fils: ajouterLesFaits(fils, { villeId: p.cityId, jour, faits: [...p.locaux, ...venues, ...faitsDesDefaites(p.scene)].filter(parvient) }) };
}

async function rumeursVenuesDAilleurs(supabase: TypedClient, p: { worldId: string; edges: PartOfEdge[]; cityId: string; gameSeed: number; toWeek: number; fromWeek: number; scene: SceneState; annee: RepereDeLAnnee }) {
  const [villes, regimes] = await Promise.all([listBlocksOfTypeForWorld(supabase, p.worldId, "settlement"), listBlocksOfTypeForWorld(supabase, p.worldId, "regime")]);
  const sources = villes
    .flatMap((b) => {
      const parsed = zSettlementBlockData.safeParse(b.data);
      if (!parsed.success || b.entity_id === p.cityId) return [];
      const reg = regimes.find((r) => r.entity_id === b.entity_id);
      const regParsed = reg ? zRegimeBlockData.safeParse(reg.data) : null;
      return [{ cityId: b.entity_id, name: b.entity_name, settlement: settlementForGame(parsed.data, p.gameSeed), regime: regParsed?.success ? regParsed.data : null }];
    })
    .sort((a, b) => b.settlement.population - a.settlement.population)
    .slice(0, SOURCES_DE_RUMEURS_MAX);
  const annoncees = new Set((p.scene.nouvellesSues ?? []).filter((n) => n.dites.includes(p.cityId)).map((n) => n.id));
  return rumeursDue({ sources, hereId: p.cityId, edges: p.edges, fromWeek: p.fromWeek, toWeek: p.toWeek, annee: p.annee, ...(p.scene.delaisDeNouvelles ? { delais: p.scene.delaisDeNouvelles } : {}), annoncees, parole: paroleDeLaScene(p.scene) });
}

/**
 * V4-238 — La famille des gens de la ville (`specs/intrigues.md` §16) :
 * celle des habitants du wiki, des notables et des habitants nommés par un
 * tort, calculée à graine fixe (`liensDeFamille`). Les maisons se raccordent
 * aux lignées de l'histoire qui vivent dans la ville (les figures vivantes
 * du résumé, la maison déchue d'une rancune).
 *
 * Coût : aucune lecture. Tout est pur, sous 20 ms pour une ville de 5 000
 * habitants ; rien n'est matérialisé ici.
 */
function familleDeLaVille(p: {
  gameSeed: number;
  city: { cityId: string };
  settlement: SettlementBlockData;
  wikiPool: CastPool;
  notables: { people: readonly Notable[]; relations: readonly { from: string; type: string; to: string }[] };
  materialized: ReadonlyMap<string, string>;
  wikiRelations: readonly { source: string; type: string; target: string }[];
  torts: readonly Wrong[];
  rancunes: { grudges: Grudge[]; lignees: Lignee[] };
  toWeek: number;
  voisines?: MaisonVoisine[];
  genres?: ReadonlyMap<string, Genre>;
}): { gens: PersonneCalculee[]; liens: LiensDeFamille } {
  const sw = (id: string) => p.materialized.get(id) ?? id;
  const presents = new Set([...p.wikiPool.people.map((x) => x.id), ...p.notables.people.map((n) => sw(n.id))]);
  const habitants = habitantsDesTorts(p.gameSeed, p.city.cityId, p.torts, presents);
  const libelles = new Map(p.notables.people.map((n) => [sw(n.id), n.label] as const));
  const ancres = [
    // Le personnage joué a aussi sa famille, réservée au MJ : ses liens écrits sur sa fiche l'emportent.
    // V4-239 : un notable devenu page garde le libellé qui dit son âge, sans quoi sa famille changerait avec sa page.
    ...p.wikiPool.people.map((x) => ({ id: x.id, archetype: x.archetype, ...(libelles.has(x.id) ? { label: libelles.get(x.id)! } : {}), ...(p.genres?.has(x.id) ? { genre: p.genres.get(x.id)! } : {}) })),
    ...p.notables.people.filter((n) => !p.materialized.has(n.id)).map((n) => ({ id: n.id, label: n.label, archetype: n.archetype })),
    ...habitants.map((h) => ({ id: h.id })),
  ];
  const connues = new Map<string, Lignee>();
  for (const g of p.rancunes.grudges) {
    const { heir, envoy } = habitantsDeLaRancune(g, p.city.cityId);
    connues.set(sw(heir), { id: g.seeker.id, name: g.seeker.name });
    connues.set(sw(envoy), { id: g.target.id, name: g.target.name });
  }
  const liens = liensDeFamille({
    graine: p.gameSeed,
    cityId: p.city.cityId,
    population: p.settlement.population,
    semaine: p.toWeek,
    ancres,
    relations: [...p.wikiRelations.map((r) => ({ from: r.source, type: r.type, to: r.target })), ...p.notables.relations.map((r) => ({ from: sw(r.from), type: r.type, to: sw(r.to) }))],
    dejaAuVivier: new Set([...presents, ...habitants.map((h) => h.id)]),
    pages: p.materialized,
    ville: p.settlement,
    lignees: p.rancunes.lignees,
    connues,
    ...(p.voisines ? { voisines: p.voisines } : {}),
  });
  // V4-35 : ceux qui vivent ici ont les mœurs de la ville, à leur écart près.
  const dIci = (x: PersonneCalculee) => (x.siteId === p.city.cityId ? avecLesMoeurs(x, p.settlement.history_present?.mores, p.gameSeed) : x);
  return { gens: [...habitants, ...liens.people].map(dIci), liens };
}

/** Les villes voisines dont une maison peut s'allier : les trois plus proches dans l'arbre « fait partie de ». */
const VOISINES_MAX = 3;

/** Où vit une personne du wiki : son logis, sinon son travail. */
function lieuDe(relations: readonly { source: string; type: string; target: string }[], personId: string): string | undefined {
  return (relations.find((r) => r.source === personId && r.type === "located_in") ?? relations.find((r) => r.source === personId && r.type === "works_at"))?.target;
}

/**
 * V4-238 — Les maisons des villes voisines : pour chacune des trois villes
 * les plus proches qui a un noble, la maison de son premier noble, telle que
 * cette ville la calcule (`maisonVoisine`). V4-239 : avec son foyer, ses
 * gens déjà devenus pages, et l'État qui tient sa ville ; quand une guerre
 * attend son otage, la ville la plus proche d'un État ennemi s'y ajoute si
 * les trois premières n'en ont pas.
 *
 * Coût (docs/QUOTAS.md) : une lecture (les blocs `settlement` du monde),
 * puis une petite par ville retenue (quatre au plus), seulement quand une
 * maison de la ville n'a personne avec qui s'allier ou qu'une guerre finie
 * depuis moins de vingt ans n'a pas encore dit où est son otage.
 */
async function maisonsVoisines(
  supabase: TypedClient,
  p: { worldId: string; edges: PartOfEdge[]; cityId: string; gameSeed: number; resume: HistorySummary | null; ennemis: ReadonlySet<string>; relations: readonly { source: string; type: string; target: string }[] }
): Promise<{ voisines: MaisonVoisine[]; pages: Map<string, string> }> {
  const villes = (await listBlocksOfTypeForWorld(supabase, p.worldId, "settlement"))
    .filter((b) => b.entity_id !== p.cityId)
    .flatMap((b) => {
      const sauts = distanceEnSauts(b.entity_id, p.cityId, p.edges);
      return sauts === null ? [] : [{ b, sauts }];
    })
    .sort((a, b) => a.sauts - b.sauts || a.b.entity_id.localeCompare(b.b.entity_id))
    .flatMap(({ b }) => {
      const parsed = zSettlementBlockData.safeParse(b.data);
      if (!parsed.success) return [];
      const settlement = settlementForGame(parsed.data, p.gameSeed);
      const notables = notablesOfCity(settlement, b.entity_id);
      if (!notables.people.some((n) => n.archetype === "noble")) return [];
      return [{ cityId: b.entity_id, settlement, notables, stateId: p.resume && settlement.siteId ? etatDeLaVille(p.resume, settlement.siteId) : null }];
    });
  const retenues = villes.slice(0, VOISINES_MAX);
  const ennemie = (v: (typeof villes)[number]) => v.stateId !== null && p.ennemis.has(v.stateId);
  const otage = retenues.some(ennemie) ? undefined : villes.find(ennemie);
  if (otage) retenues.push(otage);

  const pagesParVille = await Promise.all(retenues.map((v) => listNotablePagesForCity(supabase, p.worldId, v.cityId)));
  const relations = p.relations.map((r) => ({ from: r.source, type: r.type, to: r.target }));
  const voisines = retenues.flatMap((v, i) => {
    const maison = maisonVoisine({ graine: p.gameSeed, cityId: v.cityId, population: v.settlement.population, stateId: v.stateId, notables: v.notables, relations, pages: pagesParVille[i]!, ville: v.settlement });
    return maison ? [maison] : [];
  });
  return { voisines, pages: new Map(pagesParVille.flatMap((m) => [...m])) };
}

/**
 * V4-239 — Les membres des maisons dont la fiche porte une date de mort
 * (`character.death`, écrite à la main ou par une intrigue), et la semaine
 * de jeu où ils sont morts : c'est elle qui ouvre une succession. Une mort
 * datée d'après le présent n'a pas encore eu lieu.
 *
 * Coût : une lecture (les fiches des membres qui ont une page), et aucune
 * quand aucun membre d'une maison n'en a.
 */
async function mortsDesMaisons(supabase: TypedClient, p: { liens: LiensDeFamille; calendar: Awaited<ReturnType<typeof getCalendar>>; toWeek: number }): Promise<Map<string, number | null>> {
  const out = new Map<string, number | null>();
  const membres = [...new Set(p.liens.houses.flatMap((h) => [...Object.keys(h.rangs), ...h.enfantsCaches.map((c) => c.id)]))].filter((id) => !isComputedPersonId(id));
  if (membres.length === 0) return out;
  const depart = p.calendar.currentDate;
  for (const b of await listBlocksByTypeForEntities(supabase, membres, "character")) {
    const parsed = zCharacterBlockData.safeParse(b.data);
    const mort = parsed.success ? parsed.data.death : null;
    if (!mort) continue;
    const semaine = depart ? Math.floor((computeSortKey(mort, p.calendar) - computeSortKey(depart, p.calendar)) / 7) : null;
    if (semaine === null || semaine <= p.toWeek) out.set(b.entity_id, semaine);
  }
  return out;
}

/**
 * V3.2-115 — Les rancunes de la chronique (`siftGrudges`) dont la lignée
 * déchue vit dans cette ville, en notables (`grudgeNotables`). Seule une
 * ville tirée d'une carte (son `settlement.siteId`) peut en avoir : les
 * entrées de la chronique citent les villes de la carte.
 *
 * Coût : les blocs `timeline` du monde et son bloc `generated_world` (deux
 * lectures en parallèle), à chaque rattrapage d'une ville tirée d'une carte.
 */
async function rancunesDeLaVille(
  supabase: TypedClient,
  p: { worldId: string; cityId: string; siteId: string | undefined }
): Promise<ReturnType<typeof grudgeNotables> & { grudges: Grudge[]; presentYear: number | null; lignees: Lignee[]; guerres: GuerreFinie[]; resume: HistorySummary | null; instantane: InstantaneDesMenaces | null; carte: unknown }> {
  if (!p.siteId) return { people: [], relations: [], grudges: [], presentYear: null, lignees: [], guerres: [], resume: null, instantane: null, carte: null };
  // V4-285 : le monde généré tient en trois blocs, lus ensemble et rassemblés.
  const [rows, generes] = await Promise.all([listBlocksOfTypeForWorld(supabase, p.worldId, "timeline"), listBlocksOfTypeForWorld(supabase, p.worldId, TYPES_DU_MONDE)]);
  const entries = rows.flatMap((r) => {
    const parsed = zTimelineBlockData.safeParse(r.data);
    return parsed.success ? parsed.data.entries : [];
  });
  // V3.2-193 : le résumé de l'histoire simulée, quand le monde en a un (rancunes d'États, royaumes disparus, villes perdues).
  const brut = mondeRetoucheDesBlocs(generes);
  const resume = typeof brut === "object" && brut !== null && "history" in brut ? zHistorySummary.safeParse(brut.history) : null;
  const histoire = resume?.success ? resume.data : null;
  const grudges = siftGrudges(entries, histoire);
  // V4-235 : l'année du présent date les torts anciens ; sans résumé, la plus récente entrée de la chronique.
  const presentYear = resume?.success ? resume.data.presentYear : entries.reduce<number | null>((m, e) => (m === null || e.date.year > m ? e.date.year : m), null);
  // V4-238 : les maisons de l'histoire qui vivent ici (ses figures vivantes au présent), pour les maisons des notables.
  const lignees: Lignee[] = [];
  for (const f of resume?.success ? (resume.data.figures ?? []).map(figureDuResume) : []) {
    if (f.siteId !== p.siteId || f.deathYear !== null || !f.houseId || !f.houseName || lignees.some((l) => l.id === f.houseId)) continue;
    lignees.push({ id: f.houseId, name: f.houseName });
  }
  return { ...grudgeNotables(grudges, { cityId: p.cityId, siteId: p.siteId }), grudges, presentYear, lignees, guerres: guerresDeLaVille(entries, histoire, p.siteId).guerres, resume: histoire, instantane: instantaneDesMenaces(brut, histoire, entries), carte: brut };
}

function avecRancunes<T extends ReturnType<typeof grudgeNotables>>(base: T, rancunes: Pick<ReturnType<typeof grudgeNotables>, "people" | "relations">): T {
  return rancunes.people.length === 0 ? base : { ...base, people: [...base.people, ...rancunes.people], relations: [...base.relations, ...rancunes.relations] };
}

/** V3.2-144 — Le personnage joué de la partie (le premier marqué PJ), ou `null`. Coût : une lecture, seulement à l'arrivée. */
async function personnageDeLaPartie(supabase: TypedClient, campaignId: string): Promise<string | null> {
  const rows = await listCampaignCharacters(supabase, campaignId);
  return rows.filter((r) => r.is_pc).map((r) => r.entity_id).sort()[0] ?? null;
}

/**
 * V3.2-114 — Le chapitre du fil rouge dû au niveau du personnage, distribué
 * dans cette ville (`castChapter`), ou `null` : un chapitre est déjà en
 * cours, le niveau n'y est pas, ou aucun gabarit ne trouve preneur ici (il
 * attendra une autre semaine, ou une autre ville).
 *
 * Coût : ce que coûte `niveauxDes`, seulement quand le fil a encore
 * des chapitres à ouvrir.
 */
async function chapitreDu(
  supabase: TypedClient,
  p: { campaignId: string; thread: StoredRedThread; playerEntityId: string; pool: Parameters<typeof castChapter>[0]["pool"]; intrigues: readonly IntrigueState[]; week: number; themesDurs: boolean }
): Promise<CityCatchUp["changed"][number] | null> {
  if ((p.thread.chaptersOpened ?? 0) >= p.thread.chapters.length) return null;
  if (p.intrigues.some((i) => i.status === "active" && i.redThreadChapter !== undefined)) return null;
  const level = Math.max(1, (await niveauxDes(supabase, { campaignId: p.campaignId, entityIds: [p.playerEntityId] })).get(p.playerEntityId) ?? 1);
  const chapter = nextChapter(p.thread, level);
  if (chapter === null) return null;
  const casting = castChapter({ thread: p.thread, chapter, templates: INTRIGUE_TEMPLATES, pool: p.pool, playerId: p.playerEntityId, themesDurs: p.themesDurs });
  const template = casting ? templateByKey(casting.templateKey) : undefined;
  if (!casting || !template) return null;
  const step = startIntrigue(casting, template, p.week);
  return { index: null, state: { ...step.state, redThreadChapter: chapter }, events: step.events };
}

/**
 * V3.2-114 — En destinée élu·e, l'instigateur et les alliés d'un chapitre
 * connaissent la prophétie (savoir des PNJ, ADR 0122) : la narration le sait,
 * et les fait agir en conséquence (ADR 0117). Un PNJ qui la connaît déjà ne
 * l'apprend pas deux fois.
 *
 * Coût : une lecture du savoir de ces PNJ, puis une écriture.
 */
async function faireConnaitreLaProphetie(
  supabase: TypedClient,
  p: { campaignId: string; playerEntityId: string; thread: StoredRedThread; state: IntrigueState; template: IntrigueTemplate; releve?: Releve }
): Promise<void> {
  const knowers = [
    ...new Set(
      p.template.roles
        .filter((r, i) => i === 0 || r.kind === "ally")
        .map((r) => p.state.roles[r.key] ?? null)
        .filter((id): id is string => id !== null && id !== p.playerEntityId && !isComputedPersonId(id))
    ),
  ];
  if (knowers.length === 0) return;
  const known = await listNpcKnowledge(supabase, { campaignId: p.campaignId, subjectId: p.playerEntityId, knowerIds: knowers });
  const facts = prophecyFacts(knowers.filter((k) => !known.some((f) => f.knowerId === k && f.facet === PROPHECY_FACET)), p.thread.sourceTitle ?? null);
  if (facts.length === 0) return;
  try {
    // V3.2-145 : pendant un tour, la prophétie apprise porte un relevé du tour, et s'oublie avec lui.
    const sourceEventId = p.releve ? await p.releve.evenement() : null;
    await insertNpcKnowledge(supabase, { campaignId: p.campaignId, subjectId: p.playerEntityId, facts, sourceEventId });
  } catch (erreur) {
    console.error("Prophétie non apprise par les PNJ du chapitre", erreur);
  }
}

/**
 * V3.2-114 — Tire le fil rouge depuis la chronique écrite dans la frise du
 * monde (guerres et fins de règne, `redThreadSourcesFromTimeline`). Sans date
 * au calendrier ou sans fait utilisable, pas de fil : rien ne s'invente.
 *
 * Coût : une fois par partie (le fil est ensuite gardé dans la scène). Les
 * blocs `timeline` du monde.
 */
async function tirerLeFilRouge(
  supabase: TypedClient,
  p: { worldId: string; destiny: Destiny; gameSeed: number; day: number; calendar: Awaited<ReturnType<typeof getCalendar>> }
): Promise<StoredRedThread | null> {
  const present = sceneCalendarDate(p.day, p.calendar);
  if (!present) return null;
  const rows = await listBlocksOfTypeForWorld(supabase, p.worldId, "timeline");
  const entries = rows.flatMap((r) => {
    const parsed = zTimelineBlockData.safeParse(r.data);
    return parsed.success ? parsed.data.entries : [];
  });
  const found = redThreadSourcesFromTimeline(entries);
  const thread = drawRedThread({ destiny: p.destiny, seed: p.gameSeed, sources: found.map((f) => f.source), presentYear: present.year });
  const source = thread ? found[thread.sourceIndex]! : null;
  return thread && source ? toStoredRedThread(thread, source.id, source.title) : null;
}

async function appliquer(
  supabase: TypedClient,
  p: {
    worldId: string;
    callerId: string;
    city: CityFound;
    places: ReadonlySet<string>;
    edges: PartOfEdge[];
    out: Pick<CityCatchUp, "changed"> & Partial<Pick<CityCatchUp, "tortsAilleurs">>;
    stored: { block: BlockRow; state: CityCatchUp["changed"][number]["state"] }[];
    regime: RegimeBlockData | null;
    /** V3.2-35 : les événements de la semaine ont déjà déplacé `regime`, à écrire même sans effet d'intrigue. */
    regimeTouched?: boolean;
    settlement: Parameters<typeof initialRegime>[0];
    calendar: Awaited<ReturnType<typeof getCalendar>>;
    relations: { source: string; type: string; target: string }[];
    clueWorld: ClueWorld;
    /** V3.2-112 : pendant un tour (intrigue déjouée), chaque effet de bord est relevé pour « Annuler ce tour ». */
    releve?: Releve;
    /**
     * V4-235 : la semaine du passage, le personnage joué (jamais dans `knownBy`) et les notables devenus pages.
     * V4-236 : `bloc`, la mémoire des torts que le rattrapage a déjà tenue pour ses intrigues ; absente (une
     * intrigue contrecarrée), le bloc de la ville. Les changements venus d'ailleurs (un chapitre) y sont consignés ici.
     */
    torts: { week: number; playerId: string | null; pages?: ReadonlyMap<string, string>; bloc?: WrongsBlockData };
    /** V4-240 : les menaces changées par le rattrapage, écrites après les intrigues. */
    menaces?: { changees: CityCatchUp["menaces"]; lues: readonly MenaceLue[] };
  }
): Promise<void> {
  const known = new Set(p.relations.map((r) => `${r.source}\u001f${r.type}\u001f${r.target}`));
  let regime = p.regime;
  let regimeTouched = p.regimeTouched ?? false;
  const dateOf = (week: number) => sceneCalendarDate(week * 7 + 1, p.calendar);
  const clues: { seed: number; clue: ResolvedClue }[] = [];
  const lu = p.torts.bloc ?? lireLesTorts(p.city.wrongs);
  let torts: WrongsBlockData | null = lu;
  // V4-239 : les torts dont la victime vit dans une autre ville s'écrivent dans la mémoire de sa ville.
  const tortsAilleurs = [...(p.out.tortsAilleurs ?? [])];
  const villeDe = (id: string) => (p.relations.some((r) => r.source === id && (r.type === "located_in" || r.type === "works_at") && p.places.has(r.target)) ? p.city.cityId : lieuDe(p.relations, id));
  /** Identifiant provisoire du rattrapage → fiche de l'intrigue. */
  const fiches = new Map<string, string>();

  for (const change of p.out.changed) {
    const template = templateByKey(change.state.templateKey);
    if (!template) continue;

    // 1. Le bloc de l'intrigue : mis à jour, ou né avec sa fiche.
    let intrigueId: string;
    if (change.index !== null) {
      const { block } = p.stored[change.index]!;
      intrigueId = block.entity_id;
      if (p.releve) await p.releve.intrigue(block.id, p.stored[change.index]!.state);
      const saved = await updateBlockContent(supabase, {
        id: block.id,
        expectedVersion: block.version,
        display: block.display,
        data: change.state,
        visibilityLevel: "gm",
        visibilityScopeId: null,
        changedBy: p.callerId,
      });
      // Une écriture concurrente : l'intrigue avancera au prochain rattrapage, sans appliquer deux fois ses effets.
      if (!saved.ok) {
        console.error("Intrigue non mise à jour, ses effets attendront", block.id, saved.reason);
        continue;
      }
      // V3.2-111 (écart) : habillée après sa naissance, la fiche prend le nom donné par l'IA.
      const before = p.stored[change.index]!.state;
      if (change.state.dressing && !before.dressing) await renommerLaFiche(supabase, { callerId: p.callerId, entityId: block.entity_id, name: nomDeLaFiche(change.state, template, p.city.cityName) });
    } else {
      const entity = await createEntity(supabase, { worldId: p.worldId, createdBy: p.callerId, name: nomDeLaFiche(change.state, template, p.city.cityName), entityKind: "event", aliases: [] });
      intrigueId = entity.id;
      if (p.releve) await p.releve.ecrire({ kind: "entity_created", entity_id: entity.id });
      const created = await createBlockWithData(supabase, {
        entityId: entity.id,
        blockType: "intrigue",
        label: "Intrigue",
        visibilityLevel: "gm",
        visibilityScopeId: null,
        createdBy: p.callerId,
        data: change.state,
      });
      if (!created.ok) {
        console.error("Intrigue née sans son bloc, ses effets ne s'appliquent pas", entity.id);
        continue;
      }
    }

    // V4-235/236 : les torts de ses événements, écrits plus bas en une fois dans le bloc de la ville. Le rattrapage
    // a déjà consigné les siens (ils ont un identifiant) ; il reste ceux d'un chapitre ou d'une intrigue contrecarrée.
    if (change.id) fiches.set(change.id, intrigueId);
    if (torts && (!p.torts.bloc || !change.id)) torts = consignerLesTorts(torts, change, template, intrigueId, p.torts.playerId, { villeDe, torts: tortsAilleurs }, p.relations.map((r) => ({ from: r.source, type: r.type, to: r.target })));

    // 2. Ce qui s'est passé, dans l'ordre.
    for (const event of change.events) {
      for (const effect of event.effects) {
        if (effect.kind === "wrong" || effect.kind === "reveal") continue;
        if (effect.kind === "regime") {
          regime = applyRegimeEffect(regime ?? initialRegime(p.settlement), event.week, effect.aggregate, effect.delta);
          regimeTouched = true;
        } else {
          await appliquerEffet(supabase, { ...p, effect, event, template, known, date: dateOf(event.week), releve: p.releve, seed: change.state.seed, name: change.state.dressing?.name ?? template.label });
        }
      }
      // V3.2-111 : le libellé donné par l'IA, s'il y en a un.
      for (const clue of event.clues) clues.push({ seed: change.state.seed, clue: { ...clue, label: change.state.dressing?.clues[clue.key] ?? clue.label } });
      // V3.2-112 : l'intrigue a abouti ou s'est éteinte sans que le personnage l'arrête : sa quête liée échoue.
      if ((event.kind === "succeeded" || event.kind === "fizzled") && change.state.questBlockId) await echouerQueteLiee(supabase, { callerId: p.callerId, questBlockId: change.state.questBlockId, releve: p.releve });
      if (event.kind !== "stage_started") await ecrireDenouement(supabase, { worldId: p.worldId, callerId: p.callerId, city: p.city, template, dressing: change.state.dressing ?? null, kind: event.kind, date: dateOf(event.week), releve: p.releve });
    }
  }

  // V4-240 : les menaces ensuite (un culte abouti a maintenant sa page) ; leurs torts prennent la page de la menace, leurs chocs vont au régime.
  if (p.menaces && p.menaces.changees.length > 0) {
    const ecrites = await ecrireLesMenaces(supabase, { worldId: p.worldId, callerId: p.callerId, cityName: p.city.cityName, ...p.menaces, fiches, pages: p.torts.pages ?? new Map(), dateDe: dateOf, releve: p.releve });
    for (const [id, page] of ecrites.fiches) fiches.set(id, page);
    for (const e of ecrites.regime) {
      regime = applyRegimeEffect(regime ?? initialRegime(p.settlement), e.week, e.aggregate, e.delta);
      regimeTouched = true;
    }
  }

  if (regimeTouched && regime) await ecrireRegime(supabase, { ...p, regime, releve: p.releve });
  if (torts) await ecrireTorts(supabase, {
    callerId: p.callerId,
    city: p.city,
    bloc: renommerLesIntrigues(torts, fiches),
    week: p.torts.week,
    pages: p.torts.pages ?? new Map(),
    intrigues: [...p.stored.map((x) => x.state), ...p.out.changed.map((c) => c.state)],
    releve: p.releve,
  });
  if (tortsAilleurs.length > 0) await ecrireLesTortsAilleurs(supabase, {
    callerId: p.callerId,
    edges: p.edges,
    torts: renommerLesPersonnes(renommerLesIntrigues({ __v: 1, live: tortsAilleurs, past: [] }, fiches), p.torts.pages ?? new Map()).live,
    week: p.torts.week,
    releve: p.releve,
  });
  if (clues.length > 0) await poserLesIndices(supabase, { callerId: p.callerId, world: p.clueWorld, clues, releve: p.releve });
}

async function appliquerEffet(
  supabase: TypedClient,
  p: {
    worldId: string;
    callerId: string;
    effect: Exclude<ResolvedEffect, { kind: "regime" | "wrong" | "reveal" }>;
    event: IntrigueEvent;
    template: IntrigueTemplate;
    known: Set<string>;
    date: ReturnType<typeof sceneCalendarDate>;
    releve?: Releve;
    seed: number;
    name: string;
    calendar: Awaited<ReturnType<typeof getCalendar>>;
  }
): Promise<void> {
  const { effect } = p;
  if (effect.kind === "attitude") {
    if (p.releve) {
      const avant = await getAttitude(supabase, { campaignId: p.releve.campaignId, sourceEntityId: effect.from, targetEntityId: effect.toward });
      await p.releve.ecrire({ kind: "attitude_before", campaign_id: p.releve.campaignId, source: effect.from, target: effect.toward, axes: avant?.axes ?? null });
    }
    const deltas = Object.fromEntries((["trust", "affinity", "respect", "fear"] as const).filter((k) => effect[k] !== undefined).map((k) => [k, effect[k]!]));
    const stage = p.template.stages.find((s) => s.key === p.event.stageKey);
    const res = await addAttitudeEvent(supabase, {
      sourceEntityId: effect.from,
      targetEntityId: effect.toward,
      summary: stage ? `${p.template.label} : ${stage.label}` : p.template.label,
      deltas,
      occurredAtIngame: p.date,
      origin: "system",
    });
    if (!res.ok) console.error("Attitude d'intrigue non appliquée", effect.from, effect.toward, res.reason);
  } else if (effect.kind === "relation") {
    const key = `${effect.from}\u001f${effect.type}\u001f${effect.to}`;
    if (p.known.has(key)) return;
    p.known.add(key);
    const added = await addRelation(supabase, {
      worldId: p.worldId,
      sourceEntityId: effect.from,
      targetEntityId: effect.to,
      relationType: effect.type,
      visibilityLevel: "gm",
      visibilityScopeId: null,
      createdBy: p.callerId,
    });
    if (added.ok && p.releve) await p.releve.ecrire({ kind: "relation_added", source: effect.from, type: effect.type, target: effect.to });
  }
  else await ecrireEtatSurLaFiche(supabase, { callerId: p.callerId, effect, seed: p.seed, name: p.name, date: p.date, calendar: p.calendar, releve: p.releve });
}

/**
 * V3.2-109 (écart) — Un sort durable (mort, prison, fuite, ruine,
 * disparition) s'écrit sur la fiche de la personne : un paragraphe réservé au
 * MJ (`stateSegment`), et pour une mort datée, la date de mort du bloc
 * `character` (« défunt » = `death` renseigné, ADR 0063), qui la fait entrer
 * dans la frise. L'état reste relu des intrigues (règle 16) : ce sont des
 * traces. Une fiche sans bloc texte en reçoit un, réservé au MJ.
 */
async function ecrireEtatSurLaFiche(
  supabase: TypedClient,
  p: {
    callerId: string;
    effect: Extract<ResolvedEffect, { kind: "state" | "release" }>;
    seed: number;
    name: string;
    date: ReturnType<typeof sceneCalendarDate>;
    calendar: Awaited<ReturnType<typeof getCalendar>>;
    releve?: Releve;
  }
): Promise<void> {
  const { person } = p.effect;
  const state = p.effect.kind === "release" ? ("released" as const) : p.effect.state;
  const segment = stateSegment(p.seed, person, state, p.name, p.date ? formatGameDate(p.date, p.calendar) : null);
  const blocks = await listBlocksByTypesForEntities(supabase, [person], ["text", "character"]);
  const text = blocks.filter((b) => b.block_type === "text").sort((a, b) => a.display_order - b.display_order)[0];
  if (!text) {
    const created = await createBlockWithData(supabase, {
      entityId: person,
      blockType: "text",
      label: "Description",
      visibilityLevel: "gm",
      visibilityScopeId: null,
      createdBy: p.callerId,
      data: { __v: 1, segments: [segment], dropCap: false },
    });
    if (!created.ok) console.error("Sort d'intrigue non écrit sur la fiche", person);
    else if (p.releve) await p.releve.ecrire({ kind: "block_created", entity_id: person, block_type: "text" });
  } else {
    const parsed = zTextBlockData.safeParse(text.data);
    if (parsed.success && !parsed.data.segments.some((s) => s.id === segment.id)) {
      if (p.releve) await p.releve.ecrire({ kind: "block_before", block_id: text.id, data: text.data });
      const saved = await updateBlockContent(supabase, {
        id: text.id,
        expectedVersion: text.version,
        display: text.display,
        data: { ...parsed.data, segments: [...parsed.data.segments, segment] },
        visibilityLevel: text.visibility_level,
        visibilityScopeId: text.visibility_scope_id,
        changedBy: p.callerId,
      });
      if (!saved.ok) console.error("Sort d'intrigue non écrit sur la fiche", text.id, saved.reason);
    }
  }

  if (state !== "dead" || !p.date) return;
  const character = blocks.find((b) => b.block_type === "character");
  const data = character ? zCharacterBlockData.safeParse(character.data) : null;
  if (!character || !data?.success || data.data.death) return;
  if (p.releve) await p.releve.ecrire({ kind: "block_before", block_id: character.id, data: character.data });
  const saved = await updateBlockContent(supabase, {
    id: character.id,
    expectedVersion: character.version,
    display: character.display,
    data: { ...data.data, death: p.date },
    visibilityLevel: character.visibility_level,
    visibilityScopeId: character.visibility_scope_id,
    changedBy: p.callerId,
  });
  if (!saved.ok) console.error("Date de mort non écrite", character.id, saved.reason);
}

async function ecrireDenouement(
  supabase: TypedClient,
  p: {
    worldId: string;
    callerId: string;
    city: CityFound;
    template: IntrigueTemplate;
    dressing: IntrigueDressing | null;
    kind: "succeeded" | "thwarted" | "fizzled";
    date: ReturnType<typeof sceneCalendarDate>;
    releve?: Releve;
  }
): Promise<void> {
  await ecrireDansLaFrise(supabase, {
    worldId: p.worldId,
    callerId: p.callerId,
    title: `${p.dressing?.name ?? p.template.label} (${p.city.cityName}) : ${STATUS_LABEL[p.kind]}`,
    summary: p.dressing?.summary ?? p.template.summary,
    date: p.date,
    releve: p.releve,
  });
}

/** V4-236 — La mémoire des torts de la ville, lue ; `null` si le bloc est illisible (rien n'y sera écrit). */
function lireLesTorts(row: BlockRow | null): WrongsBlockData | null {
  if (!row) return DEFAULT_WRONGS_BLOCK_DATA;
  const parsed = zWrongsBlockData.safeParse(row.data);
  if (parsed.success) return parsed.data;
  console.error("Mémoire des torts illisible, rien n'y est écrit", row.id);
  return null;
}

/**
 * V4-235 — La mémoire des torts de la ville (bloc `wrongs`, ADR 0184), telle
 * que le passage l'a tenue (V4-236 : le rattrapage y a écrit ses torts, ses
 * réponses et ses dénouements) : les notables devenus pages y prennent leur
 * identifiant, puis l'entretien de la semaine (auteur mort : orphelin ; usé :
 * éteint). Rien ne s'écrit quand rien ne change. L'écriture est relevée
 * (`block_before` ou `block_created`) : « Annuler ce tour » défait les torts du tour.
 *
 * Coût : aucune lecture (le bloc est lu avec le régime) ; une écriture au plus.
 */
async function ecrireTorts(
  supabase: TypedClient,
  p: {
    callerId: string;
    city: CityFound;
    bloc: WrongsBlockData;
    week: number;
    pages: ReadonlyMap<string, string>;
    intrigues: readonly IntrigueState[];
    releve?: Releve;
  }
): Promise<void> {
  const existing = p.city.wrongs;
  const avant = lireLesTorts(existing);
  if (avant === null) return;
  const sw = (id: string) => p.pages.get(id) ?? id;
  let bloc = renommerLesPersonnes(p.bloc, p.pages);
  const morts = new Set(Object.entries(personStatesOf(p.intrigues)).filter(([, s]) => s === "dead").map(([id]) => sw(id)));
  bloc = entretenirLeBloc(bloc, p.week, morts);
  if (JSON.stringify(bloc) === JSON.stringify(avant)) return;

  if (existing) {
    if (p.releve) await p.releve.ecrire({ kind: "block_before", block_id: existing.id, data: existing.data });
    const saved = await updateBlockContent(supabase, {
      id: existing.id,
      expectedVersion: existing.version,
      display: existing.display,
      data: bloc,
      visibilityLevel: "gm",
      visibilityScopeId: null,
      changedBy: p.callerId,
    });
    if (!saved.ok) console.error("Mémoire des torts non mise à jour", existing.id, saved.reason);
    return;
  }
  if (bloc.live.length === 0 && bloc.past.length === 0) return;
  const created = await createBlockWithData(supabase, {
    entityId: p.city.cityId,
    blockType: "wrongs",
    label: "Torts",
    visibilityLevel: "gm",
    visibilityScopeId: null,
    createdBy: p.callerId,
    data: bloc,
  });
  if (!created.ok) console.error("Mémoire des torts non créée", p.city.cityId);
  else if (p.releve) await p.releve.ecrire({ kind: "block_created", entity_id: p.city.cityId, block_type: "wrongs" });
}

/**
 * V4-239 — Les torts qu'une intrigue d'ici fait à quelqu'un d'une autre ville
 * (une alliance rompue, un otage) : ils s'écrivent dans la mémoire de la
 * ville de la victime, relevés comme ceux d'ici (« Annuler ce tour » les
 * défait aussi). C'est là-bas qu'une suite en naîtra, quand on y passera.
 *
 * Coût : deux lectures et une écriture par ville touchée, seulement quand un
 * tel tort s'écrit (le plus souvent jamais).
 */
async function ecrireLesTortsAilleurs(supabase: TypedClient, p: { callerId: string; edges: PartOfEdge[]; torts: readonly Wrong[]; week: number; releve?: Releve }): Promise<void> {
  for (const lieu of new Set(p.torts.map((t) => t.siteId))) {
    const city = await findCity(supabase, lieu, p.edges);
    if (!city) {
      console.error("Tort sans ville où l'écrire", lieu);
      continue;
    }
    const avant = lireLesTorts(city.wrongs);
    if (avant === null) continue;
    const bloc = p.torts.filter((t) => t.siteId === lieu).reduce((b, t) => ajouterAuBloc(b, { ...t, siteId: city.cityId }, p.week), avant);
    await ecrireTorts(supabase, { callerId: p.callerId, city, bloc, week: p.week, pages: new Map(), intrigues: [], releve: p.releve });
  }
}

/**
 * Les notables qu'une intrigue vient de choisir reçoivent leur page,
 * réservée au MJ (décision de l'auteur, 29 novembre) : personnalité (motif et
 * pôles), lien `located_in` vers la ville portant l'identifiant du notable,
 * vrai nom tiré au générateur PNJ et gardé secret (le libellé sert de nom
 * pour la table, comme une personne calculée ancrée, V3.2-45). Puis leurs
 * liens calculés vers les autres notables devenus pages, réservés au MJ.
 * V4-240 : de même, le proche d'une victime qui demandera de l'aide contre une menace.
 *
 * Rend notable → entité, pages anciennes comprises.
 */
async function donnerUnePageAuxNotables(
  supabase: TypedClient,
  p: {
    campaignId: string;
    worldId: string;
    callerId: string;
    city: CityFound;
    out: CityCatchUp;
    notables: { people: readonly Notable[]; relations: readonly { from: string; type: string; to: string }[] };
    materialized: ReadonlyMap<string, string>;
    relations: { source: string; type: string; target: string }[];
    releve?: Releve;
  }
): Promise<Map<string, string>> {
  const pages = new Map(p.materialized);
  const wanted = aDonnerUnePage([...p.out.changed.flatMap((c) => Object.values(c.state.roles)), ...p.out.menaces.flatMap((m) => m.state.petitionerId ?? [])], pages);
  if (wanted.size === 0) return pages;

  const fresh: string[] = [];
  const creer = async (notable: Notable, nomDeLAncre: string | null) => {
    // V4-239 : quelqu'un d'une maison voisine a sa page dans sa propre ville.
    const entityId = await creerPageDeNotable(supabase, { campaignId: p.campaignId, worldId: p.worldId, callerId: p.callerId, cityId: notable.siteId, notable, nomPublic: false, nomDeLAncre });
    if (!entityId) return;
    // V3.2-145 : une page née pendant un tour part avec lui, et ses liens aussi.
    if (p.releve) await p.releve.ecrire({ kind: "entity_created", entity_id: entityId });
    pages.set(notable.id, entityId);
    fresh.push(notable.id);
  };
  const choisis = p.notables.people.filter((n) => wanted.has(n.id));
  // Les notables et les habitants d'abord : un proche choisi avec son ancre prend ensuite son nom de famille.
  const proche = (n: Notable) => "ancreId" in n && typeof n.ancreId === "string";
  for (const n of choisis.filter((x) => !proche(x))) await creer(n, null);
  const parents = choisis.filter(proche).map((n) => (n as PersonneCalculee).ancreId!);
  const pagesDesAncres = [...new Set(parents.map((a) => pages.get(a) ?? (isComputedPersonId(a) ? null : a)).filter((x): x is string => x !== null))];
  // V4-238 : le nom de famille est celui de l'ancre (son vrai nom, sinon le nom de sa page). Coût : deux lectures, seulement quand un proche entre en jeu.
  const [vrais, fiches] = pagesDesAncres.length > 0 ? await Promise.all([listTrueNamesForEntities(supabase, pagesDesAncres), listEntitiesByIds(supabase, pagesDesAncres)]) : [[], []];
  const nomDe = (ancre: string) => {
    const page = pages.get(ancre) ?? ancre;
    return vrais.find((v) => v.entityId === page)?.trueName ?? fiches.find((f) => f.id === page)?.name ?? null;
  };
  for (const n of choisis.filter(proche)) {
    const pc = n as PersonneCalculee;
    // Le nom de page dit le lien par le nom public de l'ancre (jamais son vrai nom, qui reste secret).
    const nomPublic = fiches.find((f) => f.id === (pages.get(pc.ancreId!) ?? pc.ancreId))?.name;
    await creer(nomPublic && pc.lien ? { ...pc, label: libelleDuProche(pc.lien, nomPublic) } : pc, nomDe(pc.ancreId!));
  }

  // Les liens calculés entre notables devenus pages, une fois chacun.
  const known = new Set(p.relations.map((r) => `${r.source}|${r.type}|${r.target}`));
  const freshSet = new Set(fresh);
  // V5-83 : un enfant adopté l'est aussi sur le wiki ; le vivier, lui, n'y voit qu'un enfant.
  const adoptes = new Map(choisis.flatMap((n) => { const pc = n as PersonneCalculee; return pc.adopte && pc.ancreId ? [[pc.id, pc.ancreId] as const] : []; }));
  for (const calcule of p.notables.relations) {
    const r = calcule.type === "parent_of" && adoptes.get(calcule.to) === calcule.from ? { from: calcule.to, type: "adopted_by", to: calcule.from } : calcule;
    if (!freshSet.has(r.from) && !freshSet.has(r.to)) continue;
    // V4-238 : un proche se lie aussi à une ancre qui est déjà une page du wiki.
    const page = (id: string) => pages.get(id) ?? (isComputedPersonId(id) ? undefined : id);
    const from = page(r.from);
    const to = page(r.to);
    if (!from || !to || known.has(`${from}|${r.type}|${to}`)) continue;
    known.add(`${from}|${r.type}|${to}`);
    const res = await insertRelation(supabase, { worldId: p.worldId, sourceEntityId: from, targetEntityId: to, relationType: r.type, visibilityLevel: "gm", visibilityScopeId: null, createdBy: p.callerId });
    if (!res.ok && res.reason !== "duplicate") console.error("Lien entre notables non créé", r.type, res.reason);
  }
  return pages;
}

/**
 * La page d'un notable : son libellé pour nom, sa personnalité tirée (réservée
 * au MJ), un lien `located_in` vers sa ville qui garde son identifiant de
 * notable. Son vrai nom est tiré au générateur PNJ : secret (ADR 0105), ou
 * V3.2-38, pour une personnalité publique (`nomPublic`), son nom de page.
 * `null` si la page n'a pas pu être créée.
 */
export async function creerPageDeNotable(
  supabase: TypedClient,
  p: { campaignId: string; worldId: string; callerId: string; cityId: string; notable: Notable; nomPublic: boolean; nomDeLAncre?: string | null }
): Promise<string | null> {
  const { notable } = p;
  const drawn = await generateForScene(supabase, { campaignId: p.campaignId, worldId: p.worldId, toolKey: PNJ_TOOL_KEY, callerId: p.callerId });
  const tire = "error" in drawn ? null : (drawn.sections.find((s) => s.key === NAME_SECTION_KEY)?.text.trim() ?? null);
  // V4-238 : un proche porte le nom de famille de son ancre.
  const trueName = tire && p.nomDeLAncre !== undefined ? nommerLeProche(tire, p.nomDeLAncre, "nomDeMaison" in notable ? (notable as PersonneCalculee).nomDeMaison : undefined) : tire;
  const label = notable.label.charAt(0).toUpperCase() + notable.label.slice(1);
  const parsed = zPersonalityBlockData.parse({ __v: 1, poles: [], motive: notable.motive, routine: notable.archetype ?? null });
  const personalityRest = { priority: parsed.priority, aspirations: parsed.aspirations, motive: parsed.motive, routine: parsed.routine, interests: parsed.interests, intimacy: parsed.intimacy, lines: parsed.lines, limits: parsed.limits, baseline: parsed.baseline, speech: parsed.speech };
  const dit = genreDit(label, "");
  const genre = dit !== null && dit !== "ambigu" ? dit : genreAEcrire(await readGameSeed(supabase, p.campaignId), notable.id, "genre" in notable ? (notable as PersonneCalculee).genre : undefined);
  const convictions = (Object.entries(notable.valeurs ?? {}) as [WorldviewPoleKey, number][]).map(([key, value]) => ({ key, value }));
  const created = await promoteToEntity(supabase, {
    worldId: p.worldId,
    createdBy: p.callerId,
    name: p.nomPublic && trueName ? trueName : label,
    entityKind: "character",
    visibilityLevel: "gm",
    visibilityScopeId: null,
    blocks: [],
    personality: { label: "Personnalité", poleDeltas: notable.poles as Record<string, number>, rest: personalityRest },
    // V4-35 : ce qu'elle croit, tiré autour des mœurs de sa ville (`avecLesMoeurs`) ; rien dans un monde sans mœurs.
    ...(convictions.length > 0 ? { worldview: { label: "Convictions", poleDeltas: Object.fromEntries(convictions.map((c) => [c.key, c.value])), rest: { priority: priorityFromPoles(convictions) } } } : {}),
  });
  if (!created.ok) {
    console.error("Page de notable non créée", notable.id, created.reason);
    return null;
  }
  const entityId = created.entity.id;
  // V5-82 : son genre, gardé dès sa naissance, au MJ. Ses autres traits viendront à la première rencontre.
  const traits = await createBlockWithData(supabase, { entityId, blockType: "infobox", label: TRAITS_LABEL, visibilityLevel: "gm", visibilityScopeId: null, createdBy: p.callerId, data: encadreDesTraits({ gender: genre }) });
  if (!traits.ok) console.error("Genre du notable non écrit", notable.id);
  const lien = await insertRelation(supabase, {
    worldId: p.worldId,
    sourceEntityId: entityId,
    targetEntityId: p.cityId,
    relationType: "located_in",
    visibilityLevel: "gm",
    visibilityScopeId: null,
    createdBy: p.callerId,
    metadata: { notable: notable.id },
  });
  if (!lien.ok) console.error("Lien du notable à sa ville non créé", notable.id, lien.reason);
  if (!trueName) console.warn("Notable sans vrai nom : il garde son libellé", notable.id);
  else if (!p.nomPublic) await upsertTrueName(supabase, { entityId, worldId: p.worldId, secret: { trueName, trueAliases: [] } });
  return entityId;
}

/** V3.2-116 — Le logis (`located_in`) et le travail (`works_at`) d'une personne, et les lieux qui contiennent un lieu, lus dans les liens du wiki. */
function mondeDesIndices(relations: readonly { source: string; type: string; target: string }[], edges: readonly PartOfEdge[], cityId: string): ClueWorld {
  const first = (person: string, type: string) =>
    relations
      .filter((r) => r.source === person && r.type === type)
      .map((r) => r.target)
      .sort()[0] ?? null;
  return { homeOf: (p) => first(p, "located_in"), workOf: (p) => first(p, "works_at"), parentsOf: (id) => parentsWithin(id, edges, cityId) };
}

/**
 * V3.2-109, étape 3 — Les indices des étapes ouvertes, posés comme des
 * signes dissimulés (V3.2-81) : un paragraphe `gm` avec sa difficulté, sur
 * la page de la personne, ou du logis ou du travail de la personne près de
 * qui il se trouve (`clueTarget`). Les autres attendent dans l'intrigue
 * qu'on arrive dans un lieu qui leur convient (V3.2-116,
 * `poserLesIndicesALArrivee`) : jamais sur la ville.
 *
 * Coût : une lecture des blocs texte des pages visées, puis une écriture par page.
 */
async function poserLesIndices(
  supabase: TypedClient,
  p: { callerId: string; world: ClueWorld; clues: { seed: number; clue: ResolvedClue }[]; releve?: Releve }
): Promise<void> {
  const byTarget = new Map<string, Segment[]>();
  for (const { seed, clue } of p.clues) {
    const target = clueTarget(clue, p.world);
    if (target) byTarget.set(target, [...(byTarget.get(target) ?? []), clueSegment(seed, clue)]);
  }
  await ecrireIndices(supabase, { callerId: p.callerId, byTarget, releve: p.releve });
}

/** Ajoute les paragraphes dissimulés aux pages, dans leur premier bloc texte (créé s'il manque) ; un paragraphe déjà là n'est pas doublé. Rend les pages écrites. */
async function ecrireIndices(supabase: TypedClient, p: { callerId: string; byTarget: ReadonlyMap<string, Segment[]>; releve?: Releve }): Promise<Set<string>> {
  const written = new Set<string>();
  if (p.byTarget.size === 0) return written;
  const texts = await listBlocksByTypeForEntities(supabase, [...p.byTarget.keys()], "text");
  for (const [target, segments] of p.byTarget) {
    const block = texts.filter((b) => b.entity_id === target).sort((a, b) => a.display_order - b.display_order)[0];
    if (!block) {
      const created = await createBlockWithData(supabase, {
        entityId: target,
        blockType: "text",
        label: "Description",
        visibilityLevel: "gm",
        visibilityScopeId: null,
        createdBy: p.callerId,
        data: { __v: 1, segments, dropCap: false },
      });
      if (created.ok) {
        written.add(target);
        if (p.releve) await p.releve.ecrire({ kind: "block_created", entity_id: target, block_type: "text" });
      } else console.error("Indices d'intrigue non posés", target);
      continue;
    }
    const parsed = zTextBlockData.safeParse(block.data);
    if (!parsed.success) {
      console.error("Bloc texte illisible, indices d'intrigue non posés", block.id);
      continue;
    }
    const present = new Set(parsed.data.segments.map((s) => s.id));
    const fresh = segments.filter((s) => !present.has(s.id));
    if (fresh.length === 0) {
      written.add(target);
      continue;
    }
    if (p.releve) await p.releve.ecrire({ kind: "block_before", block_id: block.id, data: block.data });
    const saved = await updateBlockContent(supabase, {
      id: block.id,
      expectedVersion: block.version,
      display: block.display,
      data: { ...parsed.data, segments: [...parsed.data.segments, ...fresh] },
      visibilityLevel: block.visibility_level,
      visibilityScopeId: block.visibility_scope_id,
      changedBy: p.callerId,
    });
    if (saved.ok) written.add(target);
    else console.error("Indices d'intrigue non posés", block.id, saved.reason);
  }
  return written;
}

/**
 * V3.2-116 — En arrivant dans un lieu de la ville, les indices en attente
 * qui lui conviennent s'y posent (une rue près du logis d'une personne, une
 * taverne pour une rumeur de taverne…), comme paragraphes dissimulés : seule
 * une fouille sur place les révèle, et ils restent ensuite dans la page du
 * lieu. L'intrigue note où chacun a été posé, pour ne le poser qu'une fois.
 * Idée de l'auteur (29 novembre) : un indice ne se dévoile qu'à portée des sens.
 *
 * Coût : à chaque arrivée dans une ville, les blocs `intrigue` du monde ; s'il
 * reste des indices en attente, les liens du monde (sauf s'ils sont déjà
 * lus), le nom et l'infobox du lieu, puis une écriture par indice posé.
 */
async function poserLesIndicesALArrivee(
  supabase: TypedClient,
  p: { worldId: string; callerId: string; city: CityFound; edges: PartOfEdge[]; locationId: string; relations?: { source: string; type: string; target: string }[]; releve?: Releve }
): Promise<void> {
  if (p.locationId === p.city.cityId) return;
  const blocks = await listBlocksOfTypeForWorld(supabase, p.worldId, ["intrigue", "threat"]);
  const here = blocks.flatMap((b) => {
    const parsed = zIntrigueBlockData.safeParse(b.data);
    if (!parsed.success || parsed.data.siteId !== p.city.cityId || parsed.data.status !== "active") return [];
    const template = templateByKey(parsed.data.templateKey);
    return template ? [{ block: b, state: parsed.data, template }] : [];
  });
  const waiting = here.filter(({ state, template }) => openedClues(state, template).some((c) => !c.person && state.placedClues?.[c.key] === undefined));
  // V4-240 : les indices d'une menace attendent de même.
  const menaces = menacesDesBlocs(blocks).filter(({ state }) => state.siteId === p.city.cityId && indicesOuverts(state).some((c) => state.placedClues?.[c.key] === undefined));
  if (waiting.length === 0 && menaces.length === 0) return;

  const [relations, entities, infoboxes] = await Promise.all([
    p.relations ?? listAllRelationsForWorld(supabase, p.worldId).then((rows) => rows.map((r) => ({ source: r.source_entity_id, type: String(r.relation_type), target: r.target_entity_id }))),
    listEntitiesByIds(supabase, [p.locationId]),
    listBlocksByTypeForEntities(supabase, [p.locationId], "infobox"),
  ]);
  const name = entities[0]?.name ?? "";
  const entries = infoboxes.flatMap((b) => {
    const parsed = zInfoboxBlockData.safeParse(b.data);
    return parsed.success ? parsed.data.entries : [];
  });
  const typeEntry = entries.find((e) => e.label.trim().toLowerCase() === "type");
  const kind: PlaceKind | null = placeTypeOf(name, entries) ?? (typeEntry ? outdoorKindOf(infoboxValueText(typeEntry.value)) : null) ?? outdoorKindOf(name);
  const monde = mondeDesIndices(relations, p.edges, p.city.cityId);
  const found = cluesOnArrival(waiting, { id: p.locationId, kind }, monde);
  const deMenace = indicesALArrivee(menaces.map((m) => m.state), { id: p.locationId, kind }, monde);
  if (found.length === 0 && deMenace.length === 0) return;

  const written = await ecrireIndices(supabase, { callerId: p.callerId, byTarget: new Map([[p.locationId, [...found, ...deMenace].map((f) => clueSegment(f.seed, f.clue))]]), releve: p.releve });
  if (!written.has(p.locationId)) return;
  const poses = (trouves: typeof found, index: number) => Object.fromEntries(trouves.filter((f) => f.index === index).map((f) => [f.clue.key, p.locationId]));
  const aNoter = [
    ...waiting.map(({ block, state }, i) => ({ block, state, cles: poses(found, i), relever: () => p.releve?.intrigue(block.id, state) })),
    ...menaces.map(({ block, state }, i) => ({ block, state, cles: poses(deMenace, i), relever: () => p.releve?.ecrire({ kind: "block_before", block_id: block.id, data: block.data }) })),
  ];
  for (const { block, state, cles, relever } of aNoter) {
    if (Object.keys(cles).length === 0) continue;
    const placedClues = { ...(state.placedClues ?? {}), ...cles };
    await relever();
    const saved = await updateBlockContent(supabase, {
      id: block.id,
      expectedVersion: block.version,
      display: block.display,
      data: { ...state, placedClues },
      visibilityLevel: "gm",
      visibilityScopeId: null,
      changedBy: p.callerId,
    });
    // Le paragraphe est posé ; sans la note, il serait reposé ailleurs plus tard. On le dit.
    if (!saved.ok) console.error("Indice posé sans être noté dans son intrigue", block.id, saved.reason);
  }
}

/**
 * V3.2-111 — Une intrigue par rattrapage reçoit son habillage par l'IA :
 * d'abord une intrigue qui vient de naître, sinon une intrigue en cours de
 * la ville restée avec les libellés du gabarit (un fournisseur absent la
 * dernière fois). Une seule par passage, pour qu'un tour ne s'allonge que
 * d'un appel (deux au plus, avec la nouvelle tentative).
 *
 * La sortie est consignée dans `ai_proposals` (règle 9) : appliquée si elle
 * passe la validation, refusée sinon, avec les raisons.
 *
 * V4-26 — Sans fournisseur, ou quand l'IA ne fait que conter
 * (`resolveProviderAnnexe`), le moteur l'habille lui-même
 * (`habillageDeSecours`), et toutes celles qui viennent de naître : rien à
 * attendre, donc rien à étaler. Ce n'est pas une proposition d'IA : aucune
 * ligne dans `ai_proposals`.
 */
async function habillerUneIntrigue(
  supabase: TypedClient,
  p: {
    campaignId: string;
    worldId: string;
    callerId: string;
    city: CityFound;
    changes: CityCatchUp["changed"];
    stored: { block: BlockRow; state: CityCatchUp["changed"][number]["state"] }[];
    thread: StoredRedThread | null;
  }
): Promise<CityCatchUp["changed"]> {
  const undressed = (s: CityCatchUp["changed"][number]["state"]) => s.status === "active" && !s.dressing && s.siteId === p.city.cityId;
  // V3.2-114 : un chapitre du fil rouge qui vient de s'ouvrir passe en premier.
  const born = p.changes.find((c) => c.index === null && undressed(c.state) && c.state.redThreadChapter !== undefined) ?? p.changes.find((c) => c.index === null && undressed(c.state));
  const changedIndexes = new Set(p.changes.map((c) => c.index));
  const waitingIndex = born ? -1 : p.stored.findIndex((s, i) => undressed(s.state) && !changedIndexes.has(i));
  const candidate = born ?? (waitingIndex >= 0 ? { index: waitingIndex, state: p.stored[waitingIndex]!.state, events: [] } : p.changes.find((c) => c.index !== null && undressed(c.state)));
  if (!candidate) return p.changes;
  const template = templateByKey(candidate.state.templateKey);
  if (!template) return p.changes;
  const provider = await resolveProviderAnnexe(supabase, { userId: p.callerId, campaignId: p.campaignId });
  if (!provider) {
    const habiller = (c: typeof candidate): typeof candidate => {
      const gabarit = undressed(c.state) ? templateByKey(c.state.templateKey) : undefined;
      return gabarit ? { ...c, state: { ...c.state, dressing: habillageDeSecours(gabarit, c.state.seed) } } : c;
    };
    return (p.changes.includes(candidate) ? p.changes : [...p.changes, candidate]).map(habiller);
  }

  const holders = [...new Set(Object.values(candidate.state.roles).filter((id): id is string => id !== null))];
  const [entities, trueNames] = await Promise.all([listEntitiesByIds(supabase, holders), listTrueNamesForEntities(supabase, holders)]);
  const nameOf = (id: string) => trueNames.find((t) => t.entityId === id)?.trueName ?? entities.find((e) => e.id === id)?.name ?? null;
  const cast = Object.entries(candidate.state.roles).flatMap(([roleKey, id]) => {
    const name = id ? nameOf(id) : null;
    return name ? [{ roleKey, name }] : [];
  });

  const { dressing, attempts } = await habillerIntrigue(supabase, provider, { userId: p.callerId, campaignId: p.campaignId, input: { template, cityName: p.city.cityName, cast, thread: threadForDressing(candidate.state, p.thread) } });
  const targetEntityId = candidate.index !== null ? (p.stored[candidate.index]?.block.entity_id ?? null) : null;
  try {
    await insertAiProposal(supabase, {
      worldId: p.worldId,
      campaignId: p.campaignId,
      kind: "update_block",
      targetEntityId,
      payload: JSON.parse(JSON.stringify({ intrigue: { templateKey: template.key, siteId: candidate.state.siteId, seed: candidate.state.seed }, attempts, dressing })),
      status: dressing ? "applied" : "rejected",
      validationErrors: dressing ? null : attempts.flatMap((a) => a.errors),
      appliedAt: dressing ? new Date().toISOString() : null,
    });
  } catch (erreur) {
    console.error("Habillage d'intrigue non consigné", erreur);
  }
  if (!dressing) return p.changes;

  const withDressing = { ...candidate, state: { ...candidate.state, dressing } };
  return candidate === born || p.changes.includes(candidate)
    ? p.changes.map((c) => (c === candidate ? withDressing : c))
    : [...p.changes, withDressing];
}

/** V3.2-112 — La quête liée à une intrigue qui a abouti sans le personnage échoue, si elle n'était pas finie. */
async function echouerQueteLiee(supabase: TypedClient, p: { callerId: string; questBlockId: string; releve?: Releve }): Promise<void> {
  const bloc = await getBlockById(supabase, p.questBlockId);
  const data = bloc?.block_type === "quest" ? zQuestBlockData.safeParse(bloc.data) : null;
  if (!bloc || !data?.success) return;
  if (data.data.state !== "not_started" && data.data.state !== "in_progress") return;
  if (p.releve) await p.releve.ecrire({ kind: "block_before", block_id: bloc.id, data: bloc.data });
  const saved = await updateBlockContent(supabase, {
    id: bloc.id,
    expectedVersion: bloc.version,
    display: bloc.display,
    data: { ...data.data, state: "failed" },
    visibilityLevel: bloc.visibility_level,
    visibilityScopeId: bloc.visibility_scope_id,
    changedBy: p.callerId,
  });
  if (!saved.ok) console.error("Quête liée à une intrigue non passée en échec", bloc.id, saved.reason);
}

/**
 * V3.2-112 — La quête née d'une intrigue est réussie : le personnage l'a
 * déjouée. L'intrigue est contrecarrée à la semaine du jour, ses effets
 * d'échec s'appliquent par les mêmes chemins que le rattrapage (régime,
 * attitudes, relations), et le dénouement entre dans la frise.
 *
 * Coût : seulement à la réussite d'une quête. Les intrigues du monde, la
 * scène, la ville, ses lieux et ses relations, puis les écritures.
 */
export async function contrecarrerIntrigueDeQuete(
  supabase: TypedClient,
  p: { campaignId: string; worldId: string; callerId: string; sessionId: string } & ({ questBlockId: string } | { /** V4-354 : déjouée par une autre compagnie, sans quête du personnage. */ seed: number })
): Promise<boolean> {
  const blocks = await listBlocksOfTypeForWorld(supabase, p.worldId, "intrigue");
  const found = blocks
    .map((b) => ({ block: b, parsed: zIntrigueBlockData.safeParse(b.data) }))
    .find((x) => x.parsed.success && ("seed" in p ? x.parsed.data.seed === p.seed : x.parsed.data.questBlockId === p.questBlockId) && x.parsed.data.status === "active");
  // V4-240 : pas une intrigue ; la quête vient peut-être d'une menace, dont la source est alors détruite.
  if (!found || !found.parsed.success) return "seed" in p ? false : detruireMenaceDeQuete(supabase, p);
  const state = found.parsed.data;
  const template = templateByKey(state.templateKey);
  const scene = await getSceneState(supabase, p.campaignId);
  if (!template || !scene) return false;
  const week = weekOfDay(scene.time.day);
  const step = thwartIntrigue(state, template, week);

  const [cityBlocks, cities, edges, relations, gameSeed, calendar] = await Promise.all([
    listBlocksByTypesForEntities(supabase, [state.siteId], ["settlement", "regime", "wrongs"]),
    listEntitiesByIds(supabase, [state.siteId]),
    listPartOfRelationsForWorld(supabase, p.worldId),
    listAllRelationsForWorld(supabase, p.worldId),
    readGameSeed(supabase, p.campaignId),
    getCalendar(supabase, p.worldId),
  ]);
  const settlementRow = cityBlocks.find((b) => b.block_type === "settlement");
  const settlementParsed = settlementRow ? zSettlementBlockData.safeParse(settlementRow.data) : null;
  if (!settlementParsed?.success) return false;
  const regimeRow = cityBlocks.find((b) => b.block_type === "regime") ?? null;
  const regimeParsed = regimeRow ? zRegimeBlockData.safeParse(regimeRow.data) : null;
  const city: CityFound = { cityId: state.siteId, cityName: cities[0]?.name ?? "la ville", settlementRaw: settlementRow!.data, regime: regimeRow, wrongs: cityBlocks.find((b) => b.block_type === "wrongs") ?? null };
  const wikiRelations = relations.map((r) => ({ source: r.source_entity_id, type: String(r.relation_type), target: r.target_entity_id }));

  // L'état d'avant de l'intrigue est relevé par `appliquer`, comme pour toute intrigue changée pendant un tour.
  const releve = releveDuTour(supabase, { campaignId: p.campaignId, sessionId: p.sessionId, callerId: p.callerId });
  await appliquer(supabase, {
    releve,
    worldId: p.worldId,
    callerId: p.callerId,
    city,
    places: placesOfCity(state.siteId, edges),
    edges,
    out: { changed: [{ index: 0, state: step.state, events: step.events }] },
    stored: [{ block: found.block, state }],
    regime: regimeParsed?.success ? regimeParsed.data : null,
    settlement: settlementForGame(settlementParsed.data, gameSeed),
    calendar,
    relations: wikiRelations,
    clueWorld: mondeDesIndices(wikiRelations, edges, state.siteId),
    // V4-235 : une mort à l'échec écrit son tort ; le personnage joué n'entre pas dans `knownBy`.
    torts: { week, playerId: await personnageDeLaPartie(supabase, p.campaignId) },
  });
  return true;
}

/** Note sur l'intrigue la quête qui en est née : elle n'en ouvre qu'une. Relevé pour « Annuler ce tour ». */
async function noterLaQuete(supabase: TypedClient, p: { sessionId: string; callerId: string }, row: BlockRow, data: IntrigueState, questBlockId: string): Promise<void> {
  await releverIntrigue(supabase, { sessionId: p.sessionId, callerId: p.callerId, blockId: row.id, data });
  const saved = await updateBlockContent(supabase, {
    id: row.id,
    expectedVersion: row.version,
    display: row.display,
    data: { ...data, questBlockId },
    visibilityLevel: "gm",
    visibilityScopeId: null,
    changedBy: p.callerId,
  });
  if (!saved.ok) console.error("Quête née d'une intrigue non notée sur son bloc", row.id, saved.reason);
}

/** V4-353 — la quête qu'un tableau vient d'offrir sur cette intrigue. Coût : une lecture, une écriture. */
export async function lierLIntrigue(supabase: TypedClient, p: { worldId: string; sessionId: string; callerId: string; seed: number; questBlockId: string }): Promise<void> {
  for (const row of await listBlocksOfTypeForWorld(supabase, p.worldId, "intrigue")) {
    const lue = zIntrigueBlockData.safeParse(row.data);
    if (lue.success && lue.data.seed === p.seed && lue.data.status === "active" && !lue.data.questBlockId) return noterLaQuete(supabase, p, row, lue.data, p.questBlockId);
  }
}

/**
 * V3.2-112 — Le personnage vient de découvrir l'indice d'une intrigue : le
 * moteur ouvre une offre de quête liée, une annonce sans donneur
 * (`questFromClue`), par le chemin de V3.2-94. Une intrigue n'ouvre qu'une
 * quête ; la quête est notée sur son bloc (`questBlockId`). Rend les faits
 * établis pour la narration.
 *
 * Coût : seulement quand un indice d'intrigue est découvert. Les intrigues du
 * monde, le nom de la ville, puis l'offre (V3.2-94) et l'écriture du bloc.
 */
export async function ouvrirQuetesDIntrigue(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; sessionId: string; sessionEventId: string; callerId: string; playerEntityId: string; clues: readonly { seed: number; text: string }[] }
): Promise<string[]> {
  if (p.clues.length === 0) return [];
  const blocks = await listBlocksOfTypeForWorld(supabase, p.worldId, "intrigue");
  const facts: string[] = [];
  const vues = new Set<number>();
  const faitDePiste = (title: string) => `Cet indice ouvre une piste : la quête « ${title} » est proposée au personnage. Ne dis rien de plus que l'indice lui-même.`;
  for (const clue of p.clues) {
    const row = blocks.find((b) => {
      const parsed = zIntrigueBlockData.safeParse(b.data);
      return parsed.success && parsed.data.seed === clue.seed;
    });
    if (row) vues.add(clue.seed);
    const parsed = row ? zIntrigueBlockData.safeParse(row.data) : null;
    if (!row || !parsed?.success || parsed.data.status !== "active" || parsed.data.questBlockId) continue;
    const [city] = await listEntitiesByIds(supabase, [parsed.data.siteId]);
    const offre = await offrirQuete(supabase, {
      worldId: p.worldId,
      campaignId: p.campaignId,
      sessionId: p.sessionId,
      sessionEventId: p.sessionEventId,
      callerId: p.callerId,
      playerEntityId: p.playerEntityId,
      offre: { kind: "annonce", quete: questFromClue(clue.text, city?.name ?? "la ville", clue.seed, enjeuDe(parsed.data)) },
    });
    if (!offre.ok) {
      console.warn(`Offre de quête d'intrigue refusée par le moteur (${offre.raison})`);
      continue;
    }
    await noterLaQuete(supabase, p, row, parsed.data, offre.blockId);
    facts.push(faitDePiste(offre.title));
  }
  // V4-240 : un indice qui n'est d'aucune intrigue est peut-être celui d'une menace.
  const autres = p.clues.filter((c) => !vues.has(c.seed));
  for (const { title } of autres.length > 0 ? await ouvrirQuetesDeMenace(supabase, { ...p, clues: autres }) : []) facts.push(faitDePiste(title));
  return facts;
}

/** L'offre qu'une demande d'aide ou une prime vient de poser ; sans donneur, elle se lit sur une affiche. */
export interface OffreDAide {
  donneur: string | null;
  title: string;
  etapes: string[];
}

/**
 * V3.2-112 — Un PNJ du casting présent (la cible, la victime, un allié) vient
 * demander de l'aide au personnage, quand la destinée le permet
 * (`helpSeeker`). Le moteur ouvre l'offre par le chemin de V3.2-94, confiée
 * par ce PNJ, et la note sur le bloc de l'intrigue (`questBlockId`) : une
 * intrigue ne demande qu'une fois. La narration du tour sait alors l'intrigue
 * touchée (`intrigueSecrets`). Rend l'offre posée, ou `null`.
 *
 * Coût : aucune lecture quand personne ne demande (les intrigues viennent du
 * contexte du tour) ; sinon le bloc de l'intrigue, l'offre et l'écriture du bloc.
 */
export async function demanderDeLAide(
  supabase: TypedClient,
  p: {
    worldId: string;
    campaignId: string;
    sessionId: string;
    sessionEventId: string;
    callerId: string;
    playerEntityId: string;
    destiny: Destiny;
    intrigues: readonly IntrigueState[];
    presents: readonly { id: string; name: string }[];
  }
): Promise<OffreDAide | null> {
  const seeker = helpSeeker(p.intrigues, p.presents, p.destiny, p.playerEntityId);
  if (!seeker) return null;
  const blocks = await listBlocksOfTypeForWorld(supabase, p.worldId, "intrigue");
  const row = blocks.find((b) => {
    const parsed = zIntrigueBlockData.safeParse(b.data);
    return parsed.success && parsed.data.seed === seeker.seed;
  });
  const parsed = row ? zIntrigueBlockData.safeParse(row.data) : null;
  if (!row || !parsed?.success || parsed.data.status !== "active" || parsed.data.questBlockId) return null;
  const offre = await offrirQuete(supabase, {
    worldId: p.worldId,
    campaignId: p.campaignId,
    sessionId: p.sessionId,
    sessionEventId: p.sessionEventId,
    callerId: p.callerId,
    playerEntityId: p.playerEntityId,
    nomDuDonneur: seeker.npcName,
    offre: { kind: "nouvelle", quete: questFromHelp(seeker.npcId, seeker.npcName, seeker.seed, enjeuDe(parsed.data)) },
  });
  if (!offre.ok) {
    console.warn(`Demande d'aide refusée par le moteur (${offre.raison})`);
    return null;
  }
  await noterLaQuete(supabase, p, row, parsed.data, offre.blockId);
  return { donneur: seeker.npcName, title: offre.title, etapes: offre.etapes };
}

/**
 * V3.2-112, V4-24 — Le personnage a servi une intrigue qu'il a touchée
 * (`intrigueServie`, lu sur son geste et sa cible) : l'étape en cours se termine
 * cette semaine (`hastenIntrigue`), et le moteur la fait avancer au prochain
 * passage. Rend vrai si le bloc a changé.
 *
 * Coût : les intrigues du monde, la scène, l'écriture du bloc.
 */
export async function aiderIntrigue(supabase: TypedClient, p: { worldId: string; campaignId: string; callerId: string; seed: number; sessionId: string }): Promise<boolean> {
  const [blocks, scene] = await Promise.all([listBlocksOfTypeForWorld(supabase, p.worldId, "intrigue"), getSceneState(supabase, p.campaignId)]);
  if (!scene) return false;
  const row = blocks.find((b) => {
    const parsed = zIntrigueBlockData.safeParse(b.data);
    return parsed.success && parsed.data.seed === p.seed;
  });
  const parsed = row ? zIntrigueBlockData.safeParse(row.data) : null;
  if (!row || !parsed?.success) return false;
  const next = hastenIntrigue(parsed.data, weekOfDay(scene.time.day));
  if (next === parsed.data) return false;
  await releverIntrigue(supabase, { sessionId: p.sessionId, callerId: p.callerId, blockId: row.id, data: parsed.data });
  const saved = await updateBlockContent(supabase, {
    id: row.id,
    expectedVersion: row.version,
    display: row.display,
    data: next,
    visibilityLevel: "gm",
    visibilityScopeId: null,
    changedBy: p.callerId,
  });
  if (!saved.ok) console.error("Intrigue aidée non écrite", row.id, saved.reason);
  return saved.ok;
}

/**
 * V3.2-112 — « Annuler ce tour » remet les intrigues que le tour a changées
 * telles qu'elles étaient (relevés `intrigue_before`). L'état des personnes se
 * relit des intrigues : il revient avec elles. Rend le nombre de blocs remis.
 */
export async function restaurerIntrigues(supabase: TypedClient, p: { avant: readonly { block_id: string; data: unknown }[]; callerId: string }): Promise<number> {
  let n = 0;
  for (const r of p.avant) {
    const data = zIntrigueBlockData.safeParse(r.data);
    const bloc = await getBlockById(supabase, r.block_id);
    if (!data.success || !bloc) {
      console.error("Intrigue relevée illisible ou disparue, non restaurée", r.block_id);
      continue;
    }
    const ecrit = await updateBlockContent(supabase, {
      id: bloc.id,
      expectedVersion: bloc.version,
      display: bloc.display,
      data: data.data,
      visibilityLevel: "gm",
      visibilityScopeId: null,
      changedBy: p.callerId,
    });
    if (ecrit.ok) n += 1;
    else console.error("Intrigue non restaurée à l'annulation", r.block_id, ecrit.reason);
  }
  return n;
}

/**
 * V3.2-112 — « Annuler ce tour » défait ce qu'une intrigue déjouée pendant le
 * tour a écrit ailleurs : le régime revient (ou disparaît s'il venait de
 * naître), l'entrée de frise et les liens ajoutés partent, les attitudes
 * reviennent à leurs axes d'avant. L'historique des attitudes garde sa ligne :
 * il est en ajout seul. Rend le nombre d'effets défaits.
 */
export async function defaireEffetsDIntrigue(supabase: TypedClient, p: { worldId: string; effets: readonly IntrigueSideEffect[]; callerId: string }): Promise<number> {
  let n = 0;
  const relations = p.effets.some((e) => e.kind === "relation_added") ? await listAllRelationsForWorld(supabase, p.worldId) : [];
  const frises = p.effets.some((e) => e.kind === "timeline_entry_added") ? await listBlocksOfTypeForWorld(supabase, p.worldId, "timeline") : [];
  for (const effet of p.effets) {
    try {
      if (effet.kind === "block_before") {
        const bloc = await getBlockById(supabase, effet.block_id);
        if (!bloc) continue;
        const ecrit = await updateBlockContent(supabase, {
          id: bloc.id,
          expectedVersion: bloc.version,
          display: bloc.display,
          data: effet.data as Json,
          visibilityLevel: bloc.visibility_level,
          visibilityScopeId: bloc.visibility_scope_id,
          changedBy: p.callerId,
        });
        if (ecrit.ok) n += 1;
      } else if (effet.kind === "block_created") {
        const blocs = await listBlocksByTypesForEntities(supabase, [effet.entity_id], [effet.block_type]);
        for (const b of blocs) await deleteBlock(supabase, b.id);
        n += blocs.length > 0 ? 1 : 0;
      } else if (effet.kind === "entity_created") {
        // V3.2-145 : la fiche née pendant le tour (une intrigue, une page de notable) part, avec ses liens.
        for (const r of relations.filter((x) => x.source_entity_id === effet.entity_id || x.target_entity_id === effet.entity_id)) await removeRelation(supabase, r.id);
        const { deleted } = await softDeleteEntity(supabase, effet.entity_id);
        if (deleted) n += 1;
      } else if (effet.kind === "relation_added") {
        const r = relations.find((x) => x.source_entity_id === effet.source && String(x.relation_type) === effet.type && x.target_entity_id === effet.target);
        if (r) {
          await removeRelation(supabase, r.id);
          n += 1;
        }
      } else if (effet.kind === "timeline_entry_added") {
        const bloc = frises.find((b) => zTimelineBlockData.safeParse(b.data).data?.entries.some((e) => e.id === effet.entry_id));
        const data = bloc ? zTimelineBlockData.safeParse(bloc.data).data : undefined;
        if (!bloc || !data) continue;
        const ecrit = await updateBlockContent(supabase, {
          id: bloc.id,
          expectedVersion: bloc.version,
          display: bloc.display,
          data: { ...data, entries: data.entries.filter((e) => e.id !== effet.entry_id) },
          visibilityLevel: bloc.visibility_level,
          visibilityScopeId: bloc.visibility_scope_id,
          changedBy: p.callerId,
          sansRevision: true,
        });
        if (ecrit.ok) n += 1;
      } else {
        await upsertAttitude(supabase, { campaignId: effet.campaign_id, sourceEntityId: effet.source, targetEntityId: effet.target, axes: (effet.axes ?? {}) as Json });
        n += 1;
      }
    } catch (erreur) {
      console.error("Effet d'intrigue non défait à l'annulation", effet.kind, erreur);
    }
  }
  return n;
}

/** V3.2-111 (écart) — La fiche d'une intrigue habillée après sa naissance prend le nom donné par l'IA (droits vérifiés par `updateEntity`). */
/** Le nom de la fiche d'une intrigue : son nom habillé (ou celui du gabarit) et sa ville ; un chapitre du fil rouge le dit. */
function nomDeLaFiche(state: IntrigueState, template: IntrigueTemplate, cityName: string): string {
  const name = `${state.dressing?.name ?? template.label} (${cityName})`;
  return state.redThreadChapter !== undefined ? `Fil rouge, chapitre ${state.redThreadChapter + 1} : ${name}` : name;
}

/** V3.2-114 — L'enjeu d'une quête née d'une intrigue : sérieux, ou celui de son chapitre du fil rouge. */
function enjeuDe(state: IntrigueState): QuestStakes {
  return state.redThreadChapter !== undefined ? chapterStakes(state.redThreadChapter, RED_THREAD_CHAPTER_LEVELS.length) : "serieux";
}

async function renommerLaFiche(supabase: TypedClient, p: { callerId: string; entityId: string; name: string }): Promise<void> {
  const entity = await getEntityById(supabase, p.entityId);
  if (!entity || entity.name === p.name) return;
  const res = await updateEntity(supabase, {
    id: entity.id,
    changedBy: p.callerId,
    expectedVersion: entity.version,
    name: p.name,
    entityKind: entity.entity_kind,
    aliases: entity.aliases,
    isPublic: entity.is_public,
  });
  if (!res.ok) console.error("Fiche d'intrigue non renommée après son habillage", p.entityId, res.reason);
}

/** V4-237 — Un haut fait tel qu'il vient d'être écrit (`pc_deeds`), pour le tort qu'il laisse. */
export interface HautFaitEcrit {
  id: string;
  kind: DeedKind;
  gravity: DeedGravity;
  victimId: string | null;
  witnessIds: readonly string[];
  anonymousWitnesses: number;
  named: boolean;
}

/**
 * V4-237 (specs/intrigues.md §15.1) — Les actes du personnage écrivent des
 * torts dans la mémoire de la ville de leur lieu, dans le même tour que leur
 * haut fait : c'est le moteur qui les a jugés, jamais le récit.
 *
 * Un témoin sait que c'est lui si son nom a été dit, ou s'il le connaissait
 * déjà : il l'a déjà vu faire (`npc_knowledge`, source `observation`) ou il a
 * une attitude envers lui (`entity_attitudes`). Frapper qui menait contre lui
 * une intrigue de suite (le vengeur) écrit un tort de rang supérieur, qui
 * répond au premier.
 *
 * « Annuler ce tour » défait le tort avec le haut fait : le bloc `wrongs` est
 * relevé avant l'écriture (`block_before`, ou `block_created`), comme le
 * reste du tour, et le haut fait part par son `source_event_id`.
 *
 * Coût, seulement pour un acte qui écrit un tort (rare) : l'arbre des lieux,
 * les blocs de la ville, ce que les témoins savent du personnage et leurs
 * attitudes, les intrigues du monde ; une écriture du bloc et un relevé.
 */
export async function consignerLesTortsDuPersonnage(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; callerId: string; sessionEventId: string; pcEntityId: string; placeId: string | null; hour: number; faits: readonly HautFaitEcrit[] }
): Promise<number> {
  const utiles = p.faits.filter((f) => f.victimId !== null && f.gravity !== "mineur" && NATURE_DU_TORT[f.kind] !== undefined);
  if (utiles.length === 0 || !p.placeId) return 0;
  const edges = await listPartOfRelationsForWorld(supabase, p.worldId);
  const city = await findCity(supabase, p.placeId, edges);
  if (!city) return 0;
  const avant = lireLesTorts(city.wrongs);
  if (avant === null) return 0;
  const temoins = [...new Set(utiles.flatMap((f) => f.witnessIds))];
  const [savoirs, attitudes, intrigueBlocks, evenement] = await Promise.all([
    listNpcKnowledge(supabase, { campaignId: p.campaignId, subjectId: p.pcEntityId, knowerIds: temoins }),
    listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: temoins, targetEntityId: p.pcEntityId }),
    listBlocksOfTypeForWorld(supabase, p.worldId, "intrigue"),
    getSessionEventById(supabase, p.sessionEventId),
  ]);
  const connaissent = new Set([...savoirs.filter((k) => k.source === "observation").map((k) => k.knowerId), ...attitudes.map((a) => a.source_entity_id)]);
  const intrigues = intrigueBlocks.flatMap((b) => {
    const lu = zIntrigueBlockData.safeParse(b.data);
    const template = lu.success ? templateByKey(lu.data.templateKey) : undefined;
    return lu.success && template ? [{ state: lu.data, template }] : [];
  });
  const semaine = weekOfDay(Math.floor(p.hour / 24));
  let bloc = avant;
  for (const f of utiles) {
    const repondA = tortAuquelIlRepond(f.victimId!, intrigues, bloc, p.pcEntityId);
    const tort = tortDuHautFait({ ...f, isTrue: true }, { semaine, siteId: city.cityId, pcId: p.pcEntityId, connaissentLePersonnage: connaissent, repondA });
    if (tort) bloc = ajouterAuBloc(bloc, tort, semaine);
  }
  if (bloc === avant) return 0;
  const releve = evenement ? releveDuTour(supabase, { campaignId: p.campaignId, sessionId: evenement.session_id, callerId: p.callerId }) : undefined;
  await ecrireTorts(supabase, { callerId: p.callerId, city, bloc, week: semaine, pages: new Map(), intrigues: intrigues.map((i) => i.state), releve });
  return bloc.live.length - avant.live.length;
}

/**
 * V4-301 — Le commerce du personnage a fait fermer celui de quelqu'un : un tort
 * de ruine, dont cette personne connaît l'auteur. Sa réponse (se venger, se
 * plaindre, réclamer, faire chanter, ou rien) se choisit comme pour tout tort,
 * au passage de la ville. Relevé : « Annuler ce tour » le défait.
 *
 * Coût, seulement quand un commerce ferme par sa faute (très rare) : l'arbre des
 * lieux, les blocs de la ville, l'événement du tour ; une écriture et un relevé.
 */
export async function consignerLesRuines(
  supabase: TypedClient,
  p: { scene: SceneState; worldId: string; campaignId: string; callerId: string; sessionEventId: string | null; pcEntityId: string; victimes: readonly string[] }
): Promise<number> {
  if (p.victimes.length === 0) return 0;
  const [edges, evenement] = await Promise.all([listPartOfRelationsForWorld(supabase, p.worldId), p.sessionEventId ? getSessionEventById(supabase, p.sessionEventId) : null]);
  const city = await findCity(supabase, p.scene.locationId, edges);
  const avant = city ? lireLesTorts(city.wrongs) : null;
  if (!city || !avant) return 0;
  const semaine = weekOfDay(p.scene.time.day);
  const bloc = p.victimes.reduce((b, v) => ajouterAuBloc(b, tortDeRuine(v, { semaine, siteId: city.cityId, pcId: p.pcEntityId }), semaine), avant);
  const releve = evenement ? releveDuTour(supabase, { campaignId: p.campaignId, sessionId: evenement.session_id, callerId: p.callerId }) : undefined;
  await ecrireTorts(supabase, { callerId: p.callerId, city, bloc, week: semaine, pages: new Map(), intrigues: [], releve });
  return bloc.live.length - avant.live.length;
}

/**
 * V4-275 — Quelqu'un vient d'apprendre du personnage ce que cache `auteur` :
 * si cette personne porte un tort dont il est l'auteur sans le savoir, elle le
 * sait désormais, et sa réponse en naîtra au prochain passage de la ville. Rend
 * le nombre de torts éclairés. Relevé comme un tort : « Annuler ce tour » le défait.
 *
 * Coût, seulement quand un secret se vend à une victime : l'arbre des lieux et
 * les blocs de la ville ; une écriture et un relevé si un tort s'éclaire.
 */
export async function eclairerLesTorts(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; sessionId: string; callerId: string; placeId: string; week: number; victimes: readonly string[]; apprend: string; auteur: string }
): Promise<number> {
  const city = await findCity(supabase, p.placeId, await listPartOfRelationsForWorld(supabase, p.worldId));
  const avant = city ? lireLesTorts(city.wrongs) : null;
  if (!city || !avant) return 0;
  let eclaires = 0;
  const live = avant.live.map((t) => {
    if (t.authorId !== p.auteur || !p.victimes.includes(t.victimId) || t.knownBy.includes(p.apprend) || t.knownBy.length >= 12) return t;
    eclaires += 1;
    return { ...t, knownBy: [...t.knownBy, p.apprend] };
  });
  if (eclaires > 0) {
    const releve = releveDuTour(supabase, { campaignId: p.campaignId, sessionId: p.sessionId, callerId: p.callerId });
    await ecrireTorts(supabase, { callerId: p.callerId, city, bloc: { ...avant, live }, week: p.week, pages: new Map(), intrigues: [], releve });
  }
  return eclaires;
}

/**
 * V4-237 (specs/intrigues.md §15.4) — Le personnage vu du rattrapage de la
 * ville : revenu d'ailleurs (les suites qui le visent l'ont attendu), sa
 * Perception passive, sa renommée ici et ce que la rumeur apporte à la
 * recherche de chaque tort (`pisteDuTort`).
 *
 * Coût : rien de plus sans tort vivant ; sinon la réserve de rumeurs
 * (`lireLaReserveDeRumeurs` : les hauts faits, rien d'autre s'il n'y en a pas).
 */
async function joueurDuRattrapage(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; pcEntityId: string; scene: SceneState; edges: PartOfEdge[]; torts: WrongsBlockData | undefined; vivier: CastPool; gameSeed: number; toWeek: number; revient: boolean; perceptionPassive: number | null }
): Promise<JoueurDuRattrapage> {
  const base: JoueurDuRattrapage = { perceptionPassive: p.perceptionPassive, ...(p.revient ? { absentJusqua: p.toWeek - 1 } : {}) };
  if (!p.torts || p.torts.live.length === 0) return base;
  const reserve = await lireLaReserveDeRumeurs(supabase, { worldId: p.worldId, campaignId: p.campaignId, pcEntityId: p.pcEntityId, locationId: p.scene.locationId, hour: p.scene.time.day * 24 + p.scene.time.hour, edges: p.edges, delais: p.scene.delaisDeNouvelles });
  if (!reserve) return base;
  const rumeurs: RumeurDuTort[] = reserve.ville.map((r) => ({ deedId: r.deedId, deedKind: r.deedKind, victimId: reserve.victimes.get(r.deedId) ?? null, isTrue: r.isTrue, portee: r.portee, kind: r.kind }));
  const pistes = new Map<string, PisteDeRecherche>();
  for (const t of p.torts.live) {
    const piste = pisteDuTort(t, rumeurs, { pcId: p.pcEntityId, vivier: p.vivier, graine: p.gameSeed });
    if (piste.portee !== undefined) pistes.set(t.id, piste);
  }
  return { ...base, renommee: bandeDeRenommee(renommee(reserve.ville)), ...(pistes.size > 0 ? { pistes } : {}) };
}

/**
 * V4-237 (§15.3) — Une suite qui vise le personnage est arrivée à sa face :
 * son porteur vient à lui. Il entre dans la scène, la scène retient la
 * confrontation (`scene.confrontation`), et le fait dit ce qu'il veut et à
 * quel prix. La réponse se lit au tour suivant (`repondreALaConfrontation`).
 * Une face à la fois ; un porteur sans page (un notable) attend d'en avoir une.
 *
 * Coût : rien sans face en attente ; sinon les noms du porteur et de la
 * victime, et les intrigues du monde seulement pour une suite née ce passage.
 */
async function faireVenirLePorteur(
  supabase: TypedClient,
  p: {
    worldId: string;
    scene: SceneState;
    player: string;
    stored: { block: BlockRow; state: IntrigueState }[];
    changes: CityCatchUp["changed"];
    bloc: WrongsBlockData;
    vivier: CastPool;
    notables: { people: readonly Notable[] };
  }
): Promise<{ scene: SceneState; fait: string } | null> {
  if (!p.scene.locationId) return null;
  const changes = new Map(p.changes.map((c) => [c.index, c]));
  const etats: { index: number | null; state: IntrigueState }[] = [
    ...p.stored.map((s, index) => ({ index, state: changes.get(index)?.state ?? s.state })),
    ...p.changes.filter((c) => c.index === null).map((c) => ({ index: null, state: c.state })),
  ];
  for (const e of etats) {
    const template = templateByKey(e.state.templateKey);
    if (!template || e.state.status !== "active" || !e.state.face || e.state.face.answer || !visePersonnage(e.state, template, p.player)) continue;
    const approche = approcheDeLEtape(e.state, template);
    const porteurId = e.state.roles[template.roles[0]!.key] ?? null;
    const tort = p.bloc.live.find((t) => t.id === e.state.wrongId);
    if (approche?.kind !== "face" || !porteurId || isComputedPersonId(porteurId) || !tort) continue;
    let blockId = e.index !== null ? p.stored[e.index]!.block.id : null;
    if (blockId === null) {
      const blocs = await listBlocksOfTypeForWorld(supabase, p.worldId, "intrigue");
      blockId = blocs.find((b) => {
        const lu = zIntrigueBlockData.safeParse(b.data);
        return lu.success && lu.data.seed === e.state.seed;
      })?.id ?? null;
      if (blockId === null) continue;
    }
    const [porteur, victimePage] = await listEntitiesByIds(supabase, [porteurId, tort.victimId]).then((rows) => [rows.find((r) => r.id === porteurId), rows.find((r) => r.id === tort.victimId)] as const);
    if (!porteur) continue;
    const victime = victimePage?.name ?? p.notables.people.find((n) => n.id === tort.victimId)?.label ?? "la victime";
    const archetype = p.vivier.people.find((x) => x.id === tort.victimId)?.archetype ?? null;
    const prixCp = approche.sorte === "embuscade" ? null : prixDeLaReparation(tort, palierDeLaVictime(archetype));
    const scene = enterScene(p.scene, { entityId: porteurId, zone: approche.sorte === "embuscade" ? "engaged" : "near", disposition: "vient à vous" });
    return {
      scene: { ...scene, confrontation: { blockId, porteurId, sorte: approche.sorte, prixCp, accepteLArgent: accepteLaReparation(approche.sorte, porteurDeLaFace(p.vivier, porteurId), tort), locationId: p.scene.locationId } },
      fait: faitDeLaFace(approche.sorte, { porteur: porteur.name, tort, victime, prix: prixCp === null ? null : formatCpFr(prixCp) }),
    };
  }
  return null;
}

/**
 * V4-237 (§15.4) — La réponse du personnage à une face, notée sur
 * l'intrigue (`face.answer`) avec son relevé pour « Annuler ce tour » ; le
 * passage forcé qui suit la dénoue (`denouerLaFace`). Rend vrai si le bloc a
 * changé.
 *
 * Coût : une lecture du bloc, un relevé, une écriture.
 */
export async function noterLaReponseALaFace(
  supabase: TypedClient,
  p: { blockId: string; callerId: string; sessionId: string | undefined; answer: NonNullable<NonNullable<IntrigueState["face"]>["answer"]> }
): Promise<boolean> {
  const row = await getBlockById(supabase, p.blockId);
  const lu = row ? zIntrigueBlockData.safeParse(row.data) : null;
  if (!row || !lu?.success || !lu.data.face || lu.data.status !== "active") return false;
  const next: IntrigueState = { ...lu.data, face: { ...lu.data.face, answer: p.answer } };
  if (p.sessionId) await releverIntrigue(supabase, { sessionId: p.sessionId, callerId: p.callerId, blockId: row.id, data: lu.data });
  const saved = await updateBlockContent(supabase, {
    id: row.id,
    expectedVersion: row.version,
    display: row.display,
    data: next,
    visibilityLevel: "gm",
    visibilityScopeId: null,
    changedBy: p.callerId,
  });
  if (!saved.ok) console.error("Réponse à la face non notée", row.id, saved.reason);
  return saved.ok;
}
