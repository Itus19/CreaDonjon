import "server-only";
import { tenuesAccordees } from "@/src/server/services/registreDesBiens";
import { auSolIci } from "@/src/core/rules/auSol";
import { aTaireIci, connaitreLesDelais, saitUnSujetTu } from "@/src/server/services/nouvelles";
import { rattraperLaVilleDeLaScene } from "@/src/server/services/rattrapageDeLaVille";
import { resumeDuVoyage } from "@/src/core/voyage/recit";
import { marcherEnVille } from "@/src/server/services/ruesDeLaScene";
import { faireConnaitreLesFiguresPubliques } from "@/src/server/services/testimony";
import type { SupabaseClient } from "@supabase/supabase-js";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import { facetteDeLoi } from "@/src/core/worldgen/loi";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { jaugesDeSurvie } from "@/src/core/rules/survival";
import type { Database } from "@/src/types/database";
import { dropRoomsOutsideLocation, dropSketchesOutsideLocation, emptyScene, enterScene, leaveScene, type SceneState } from "@/src/core/rules/scene";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { listCombatsForCampaign } from "@/src/server/repos/combats";
import { listEntitiesByIds, listEntitiesByKinds } from "@/src/server/repos/entities";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { discoverEntity, listDiscoveredEntityIds } from "@/src/server/services/discoveries";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { axesDepuisJson, perceptionPercue } from "@/src/core/psyche/perception";
import { enversToi } from "@/src/core/psyche/enversToi";
import { zRelationshipBlockData } from "@/src/core/schemas/blocks/relationship";
import { genericPlayerViewer } from "@/src/core/visibility";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { filtrerBlocsVisibles } from "@/src/server/services/blocks";
import { etatVisible } from "@/src/core/rules/etatVisible";
import { listLatestCombatLinesForEntities } from "@/src/server/repos/combats";
import { listEntityIdsWithPortrait } from "@/src/server/repos/entityPortraits";
import { loadWeatherContext } from "@/src/server/services/sceneWeather";
import { weatherForScene } from "@/src/core/weather/sceneWeather";
import { esquissesIci, oublierLesPieces, pieceCourante, presentsIci, ramenerIci } from "@/src/core/rules/scenePresence";
import { poserLaVie } from "@/src/core/rules/sceneLife";
import { lireLaVieDuLieu } from "@/src/server/services/sceneLife";
import { enHeures } from "@/src/core/worldgen/agenda";
import { faireNaitreAlentour } from "@/src/server/services/lieuxAlentour";
import { faireVivreLesIntrigues } from "@/src/server/services/intrigues";
import { recitDUniqueALArrivee } from "@/src/server/services/uniquesEnJeu";
import { chansonALArrivee } from "@/src/server/services/conteurs";
import { histoireDeLieuALArrivee } from "@/src/server/services/lieuxAventure";
import { rumeurDePrixALArrivee } from "@/src/server/services/comptoir";
import { laReputationQuiPrecede } from "@/src/server/services/reputation";
import { rejouerLesSavoirsPortes } from "@/src/server/services/etudes";
import { readGameSeed } from "@/src/server/services/tableSettings";
import type { SceneView } from "@/lib/solo/types";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { sansRecit } from "@/src/core/campaigns/recit";
import { lecteursDuTour, resolveLocationPage, resolveMoveTargets } from "@/src/server/services/turnContext";
import { getCampaignTableSettingsRaw, listClaimedCharacterEntityIds } from "@/src/server/repos/campaigns";
import { listTrueNamesForEntities } from "@/src/server/repos/entityTrueNames";
import { setTableName } from "@/src/server/services/nomPourLaTable";
import { esquisseInconnue, presentsAVoiler, titreVu } from "@/src/core/rules/inconnus";
import { APPEARANCE_LABEL, HIDDEN_LABEL, blockLabel } from "@/src/core/ai/npcPortrait";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import { excerptFromSegments } from "@/src/core/richtext/excerpt";

type TypedClient = SupabaseClient<Database>;

/**
 * V3-B2 — Poser la scene, et la relire nommee.
 *
 * Le moteur tient la scene depuis V3-A4, mais **rien ne la creait** : aucun
 * ecran ne disait ou l'on est ni qui est la. Sans elle, une regle qui
 * deplace quelqu'un n'a personne a deplacer, le budget de tour n'a nulle
 * part ou se poser, et l'heure n'avance jamais. C'est le plus petit
 * necessaire pour que la boucle de tour ait un monde autour d'elle.
 *
 * Volontairement manuel. Le lot C fera entrer et sortir les PNJ tout seul,
 * depuis les generateurs et le wiki ; ici c'est le joueur qui le dit, ce
 * qui suffit a jouer et n'engage rien de ce que le lot C decidera.
 */

const PRESENCE_KINDS = ["character", "npc", "creature", "monster"] as const;

/** Les lieux et les presents possibles d'un monde, pour les deux listes de l'ecran. */
export async function listSceneChoices(
  supabase: TypedClient,
  worldId: string
): Promise<{ locations: { id: string; name: string }[]; candidates: { id: string; name: string }[] }> {
  const [locations, candidates] = await Promise.all([
    listEntitiesByKinds(supabase, worldId, ["location"]),
    listEntitiesByKinds(supabase, worldId, PRESENCE_KINDS),
  ]);
  return {
    locations: locations.map((e) => ({ id: e.id, name: e.name })),
    candidates: candidates.map((e) => ({ id: e.id, name: e.name })),
  };
}

/**
 * La scene courante, ses identifiants resolus en noms — `null` si la
 * campagne n'en a pas encore.
 *
 * `worldId` (V3-D2) : sert uniquement a retrouver le parent `part_of` du
 * lieu (la "ville la plus proche" de l'en-tete). Un aller-retour de plus
 * que l'ancienne version, accepte parce que cette fonction ne tourne pas a
 * chaque tour — seulement au chargement de l'ecran et quand la scene
 * change.
 *
 * `perceivedBy` (V3.2-14, ADR 0111) : l'entite jouee. Fournie, chaque
 * present porte l'attitude qu'il LAISSE VOIR envers elle, en bandes — une
 * requete groupee de plus. La valeur ressentie ne quitte jamais cette
 * fonction (regle absolue 5) : seul le resultat de `perceptionPercue` part.
 */
export async function loadSceneView(
  supabase: TypedClient,
  params: { campaignId: string; worldId: string; perceivedBy?: string; /** Qui regarde : ce qu'il a découvert (V4-347). */ userId?: string }
): Promise<SceneView | null> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene) return null;

  const edges = await listPartOfRelationsForWorld(supabase, params.worldId);
  const nearestCityId = edges.find((e) => e.source_entity_id === scene.locationId)?.target_entity_id ?? null;

  // V3.2-28 : seulement ceux qui partagent la pièce du personnage.
  const ici = presentsIci(scene);
  const ids = [scene.locationId, ...ici.map((p) => p.entityId), ...(nearestCityId ? [nearestCityId] : [])];
  const presentIds = ici.map((p) => p.entityId);
  // V3.2-61 : et les blocs Relation des présents, pour « T'appelle » (une lecture groupée, seulement en solo).
  // V3.2-60 : les portraits et la dernière ligne de combat de chacun (blessure, conditions), deux lectures groupées de plus en solo.
  const solo = Boolean(params.perceivedBy) && presentIds.length > 0;
  const [entities, attitudes, relationBlocks, portraits, lignesDeCombat, voiles] = await Promise.all([
    listEntitiesByIds(supabase, ids),
    params.perceivedBy
      ? listAttitudesTowardTarget(supabase, { campaignId: params.campaignId, sourceEntityIds: presentIds, targetEntityId: params.perceivedBy })
      : Promise.resolve([]),
    solo ? listBlocksByTypeForEntities(supabase, presentIds, "relationship") : Promise.resolve([]),
    solo ? listEntityIdsWithPortrait(supabase, presentIds) : Promise.resolve(new Set<string>()),
    solo ? listLatestCombatLinesForEntities(supabase, { campaignId: params.campaignId, entityIds: presentIds }) : Promise.resolve(new Map<string, { hpCurrent: number | null; hpMax: number | null; conditions: string[] }>()),
    // V3.2-268 : qui porte un nom pour la table (une lecture groupée de plus, en solo) ; le vrai nom lu ne sort pas d'ici (règle 5).
    solo ? listTrueNamesForEntities(supabase, presentIds) : Promise.resolve([]),
  ]);
  const inconnus = new Set(voiles.map((v) => v.entityId));
  const byId = new Map(entities.map((e) => [e.id, e]));
  // ADR 0111 : la facade l'emporte axe par axe ; sans elle, le percu est le ressenti.
  const perceptionById = new Map(attitudes.map((a) => [a.source_entity_id, perceptionPercue(axesDepuisJson(a.axes), axesDepuisJson(a.shown_axes))]));
  // V3.2-61 (ADR 0120 §6) : les barres perçues, arrondies à 5 ; le ressenti couvert par une façade ne sort pas d'ici (règle 5).
  const enversById = new Map(attitudes.map((a) => [a.source_entity_id, enversToi(axesDepuisJson(a.axes), axesDepuisJson(a.shown_axes))]));
  // « T'appelle » : le `knownAs` du bloc Relation du présent envers le personnage, seulement si une personne qui joue peut lire ce bloc (règle 5).
  const appelleById = new Map<string, string>();
  for (const bloc of filtrerBlocsVisibles(relationBlocks, genericPlayerViewer(params.campaignId))) {
    const lu = zRelationshipBlockData.safeParse(bloc.data);
    if (lu.success && lu.data.target?.kind === "entity" && lu.data.target.id === params.perceivedBy && lu.data.knownAs.trim() !== "") appelleById.set(bloc.entity_id, lu.data.knownAs.trim());
  }

  // ME-5 : la météo se calcule à l'heure de la scène, jamais relue d'un tirage stocké.
  const weatherCtx = await loadWeatherContext(supabase, { worldId: params.worldId, campaignId: params.campaignId, locationId: scene.locationId, partOfEdges: edges, ciel: scene.ciel, ...(scene.voyage ? { voyage: scene.voyage } : {}) });
  const meteo = weatherForScene(weatherCtx, scene.time, pieceCourante(scene));

  const location = byId.get(scene.locationId);
  // V3.2-106 : la scène ne garde la faim et la soif que quand la survie est allumée.
  const survie = params.perceivedBy ? scene.survival?.[params.perceivedBy] : undefined;
  const nearestCityEntity = nearestCityId ? byId.get(nearestCityId) : undefined;
  const nearestCity =
    nearestCityEntity && nearestCityEntity.entity_kind === "location"
      ? { name: nearestCityEntity.name, slug: nearestCityEntity.slug }
      : null;

  // V4-225 : sans récit, personne ne décrit le lieu. La scène porte ce que le wiki en laisse voir au personnage
  // (lecteur « joueur » de la partie, jamais le secret du MJ : règle 5) et ses sorties connues.
  // Une lecture de plus (la page du lieu et ses voisins), seulement en solo et seulement à ce cran.
  const lieu = params.perceivedBy && !scene.voyage && sansRecit(parseTableSettings(await getCampaignTableSettingsRaw(supabase, params.campaignId)).recit) ? await lieuVisible(supabase, { campaignId: params.campaignId, worldId: params.worldId, locationId: scene.locationId }) : null;

  // V4-347 : une lecture (les facettes de la ville), seulement quand il sait quelque chose que le pouvoir d'ici tait.
  const cityId = params.perceivedBy && saitUnSujetTu(scene) ? villeDeLaScene(scene) : null;
  const loiConnue = cityId !== null && ((await listFacetDiscoveries(supabase, { campaignId: params.campaignId, entityIds: [cityId], userId: params.userId ?? null })).get(cityId)?.has(facetteDeLoi("sedition")) ?? false);
  const aTaire = aTaireIci(scene, loiConnue);

  const aGages = new Set((params.perceivedBy ? (scene.gages?.[params.perceivedBy] ?? []) : []).map((e) => e.entityId));
  return {
    ...(scene.voyage ? { voyage: resumeDuVoyage(scene.voyage) } : {}),
    locationId: scene.locationId,
    locationName: location?.name ?? "Lieu inconnu",
    locationSlug: location?.slug ?? null,
    nearestCity,
    roomName: scene.room && scene.room.locationId === scene.locationId ? scene.room.name : null,
    time: scene.time,
    // ADR 0130 : la partie attend le personnage qui reprend après une mort.
    ...(scene.releve ? { releve: true as const } : {}),
    lighting: scene.lighting,
    weather: { ...meteo.weather, exposure: meteo.exposure },
    inCombat: scene.activeCombatId !== null,
    combatId: scene.activeCombatId,
    // V4-180 (esquisse C) : ce qu'il a lâché ici, pour « Au sol, ici ».
    ...(params.perceivedBy && auSolIci(scene, params.perceivedBy).length > 0 ? { auSol: auSolIci(scene, params.perceivedBy) } : {}),
    // V4-299 : tient-il quelque chose ? Un oui ou rien ; le volet « Mes charges » lit le reste.
    ...(params.perceivedBy && tenuesAccordees(scene, params.perceivedBy, 0).length > 0 ? { charges: true as const } : {}),
    survival: survie ? jaugesDeSurvie(survie, scene.time.hour) : null,
    ...(lieu ? { lieu } : {}),
    ...(aTaire.length > 0 ? { aTaire } : {}),
    present: ici.map((p) => ({
      entityId: p.entityId,
      name: byId.get(p.entityId)?.name ?? p.entityId,
      slug: byId.get(p.entityId)?.slug ?? null,
      zone: p.zone,
      disposition: p.disposition,
      perception: perceptionById.get(p.entityId) ?? null,
      ...(params.perceivedBy
        ? {
            envers: enversById.get(p.entityId) ?? null,
            appelle: appelleById.get(p.entityId) ?? null,
            hasPortrait: portraits.has(p.entityId),
            // Sans combat passé : indemne, sans condition. Les PV ne sortent jamais d'ici (règle 5), seul le mot.
            etat: etatVisible(lignesDeCombat.get(p.entityId) ?? { hpCurrent: null, hpMax: null, conditions: [] }),
            inconnu: inconnus.has(p.entityId),
            // V4-97 (esquisse A) : engagé à gages par le personnage.
            ...(aGages.has(p.entityId) ? { aGages: true } : {}),
          }
        : {}),
    })),
    sketches: esquissesIci(scene).map((s) => ({ id: s.id, name: s.name, trait: s.trait, zone: s.zone, disposition: s.disposition, inconnu: esquisseInconnue(s) })),
  };
}

/**
 * V4-225 — Ce que le personnage voit du lieu où il se tient : le premier paragraphe visible de sa page, les pièces
 * et les sorties que le wiki lui laisse voir. Filtré côté serveur, par le lecteur « joueur » de la partie.
 */
async function lieuVisible(
  supabase: TypedClient,
  params: { campaignId: string; worldId: string; locationId: string }
): Promise<NonNullable<SceneView["lieu"]>> {
  const lecteurs = lecteursDuTour(genericPlayerViewer(params.campaignId), params.campaignId);
  const [page, sorties] = await Promise.all([resolveLocationPage(supabase, params.locationId, lecteurs), resolveMoveTargets(supabase, params.worldId, params.locationId, lecteurs.joueur)]);
  return { description: page.description, pieces: page.rooms.map((r) => r.name), sorties: sorties.map((l) => l.name) };
}

/**
 * Pose ou deplace la scene.
 *
 * L'heure, les budgets et les evenements recents d'une scene existante sont
 * CONSERVES : changer de lieu est un deplacement dans la partie, pas un
 * redemarrage. Seule une campagne qui n'avait pas de scene en recoit une
 * neuve, a huit heures du matin le premier jour.
 *
 * `activeCombatId` n'est pas un choix du joueur : il est relu du combat qui
 * tourne. Deux sources pour un meme fait donneraient un jour deux reponses.
 *
 * **V3-C4** — poser une scène ici découvre : le lieu et les présents passent
 * `known` (le joueur y est, ou les y voit), le lieu qui les contient
 * (« la ville la plus proche », déjà résolu pour l'en-tête, V3-D2) passe
 * `mentioned` — le joueur en a entendu parler sans y être allé. Jamais de
 * régression (`discoverEntity`) : rejouer la même scène ne rétrograde rien.
 *
 * **ME-5** — plus de météo tirée ici (V3-C6) : elle se calcule à la lecture
 * de la scène (`loadSceneView`, specs/meteo.md). L'ancienne valeur stockée
 * est effacée au passage.
 */
export async function setScene(
  supabase: TypedClient,
  params: {
    campaignId: string;
    worldId: string;
    locationId: string;
    present: string[];
    callerId: string;
    /** V3.2-145 : un déplacement pendant un tour ; ce que les intrigues écrivent à l'arrivée est relevé pour « Annuler ce tour ». */
    sessionId?: string;
    /** V3.2-168 : le personnage joué, quand on le connaît ; sa réputation peut le précéder dans une ville nouvelle. */
    pcEntityId?: string;
  }
): Promise<SceneState> {
  const existing = await getSceneState(supabase, params.campaignId);
  const locationChanged = !existing || existing.locationId !== params.locationId;
  let scene = existing ? { ...existing, locationId: params.locationId } : emptyScene(params.locationId);
  // V3-C2 : une esquisse ne survit qu'a son lieu de tirage — changer de lieu la laisse derriere.
  scene = dropSketchesOutsideLocation(scene, params.locationId);
  // V3.2-19 : la pièce et ses esquisses ne survivent pas non plus au changement de lieu.
  scene = dropRoomsOutsideLocation(scene, params.locationId);
  // V3.2-28 : un autre lieu, pas de pièce ; ceux qui y arrivent avec le personnage sont avec lui.
  // Ceux qui ne suivent pas restent dans l'ancien lieu, quelle que soit leur pièce.
  const wanted = new Set(params.present);
  if (locationChanged) scene = oublierLesPieces({ ...scene, present: scene.present.filter((p) => wanted.has(p.entityId)) });

  // V3.2-28 : la liste dit « qui est avec moi ». Ceux d'une autre pièce du lieu
  // n'en sortent pas parce que le panneau ne les montrait pas ; nommés, ils viennent ici.
  for (const current of presentsIci(scene)) {
    if (!wanted.has(current.entityId)) scene = leaveScene(scene, current.entityId);
  }
  scene = ramenerIci(scene, params.present.filter((id) => scene.present.some((p) => p.entityId === id)));
  for (const entityId of params.present) {
    scene = enterScene(scene, { entityId, zone: "near" });
  }

  const running = (await listCombatsForCampaign(supabase, params.campaignId)).find((c) => c.status === "running");
  // ME-5 : la météo n'est plus tirée au changement de lieu, elle se calcule à la lecture
  // (`loadSceneView`). Une ancienne valeur tirée (V3-C6) est effacée pour ne jamais ressurgir.
  scene = { ...scene, activeCombatId: running?.id ?? null, weather: null };

  // V3.2-31 : un autre lieu (ou une scène d'avant ce ticket), on relit ce qui le fait vivre ; ensuite l'heure suffit.
  const edges = await listPartOfRelationsForWorld(supabase, params.worldId);
  // V3.2-163 — dans une ville, on change de lieu par ses rues : le tronçon devant la porte, le temps de marche.
  // Avant la vie du lieu, qui se lit à l'heure d'arrivée.
  if (locationChanged) {
    try {
      scene = await marcherEnVille(supabase, { scene, avant: existing?.locationId ?? null, edges, worldId: params.worldId, userId: params.callerId });
    } catch (e) {
      console.error("Marche dans les rues de la ville interrompue", e);
    }
  }
  if (locationChanged || !scene.life) {
    const gameSeed = await readGameSeed(supabase, params.campaignId);
    scene = poserLaVie(scene, await lireLaVieDuLieu(supabase, { worldId: params.worldId, campaignId: params.campaignId, locationId: params.locationId, edges, gameSeed, now: enHeures(scene.time) }));
  }
  // V3.2-155 — à l'ouverture comme à l'arrivée dans une autre ville de la carte, les lieux à une journée de marche naissent.
  if (locationChanged) {
    try {
      scene = await faireNaitreAlentour(supabase, { worldId: params.worldId, userId: params.callerId, scene });
    } catch (e) {
      console.error("Lieux alentour non nés à l'arrivée", e);
    }
  }
  // V3.2-109 — en arrivant dans une ville, ses intrigues rattrapent les semaines passées loin d'elle.
  if (locationChanged) {
    // V4-46 — d'abord le temps que les nouvelles mettent jusqu'ici : les rumeurs, la réputation et le récit en dépendent.
    try {
      scene = await connaitreLesDelais(supabase, { worldId: params.worldId, scene });
    } catch (e) {
      console.error("Délais des nouvelles non lus à l'arrivée", e);
    }
    try {
      scene = await faireVivreLesIntrigues(supabase, { campaignId: params.campaignId, worldId: params.worldId, callerId: params.callerId, playerEntityId: null, scene, arrival: true, sessionId: params.sessionId });
    } catch (e) {
      console.error("Rattrapage des intrigues à l'arrivée interrompu", e);
    }
    // V3.2-38 — et le personnage y connaît de nom ses personnalités publiques.
    try {
      scene = await faireConnaitreLesFiguresPubliques(supabase, { worldId: params.worldId, campaignId: params.campaignId, callerId: params.callerId, scene });
    } catch (e) {
      console.error("Personnalités publiques non connues à l'arrivée", e);
    }
    // V3.2-201 — et la ville rattrape les saisons vécues loin du personnage ; ce qui a changé depuis sa dernière visite se raconte.
    try {
      scene = await rattraperLaVilleDeLaScene(supabase, { campaignId: params.campaignId, worldId: params.worldId, userId: params.callerId, scene });
    } catch (e) {
      console.error("Rattrapage de la ville à l'arrivée interrompu", e);
    }
    // V3.2-168 — et sa réputation l'y précède parfois.
    if (params.pcEntityId) {
      try {
        scene = await laReputationQuiPrecede(supabase, { worldId: params.worldId, campaignId: params.campaignId, pcEntityId: params.pcEntityId, callerId: params.callerId, scene, avant: existing?.locationId ?? null, edges });
      } catch (e) {
        console.error("Réputation à l'arrivée non lue", e);
      }
    }
    // V4-86 — à l'auberge, à la taverne ou au marché, on y parle parfois des prix d'ailleurs.
    try {
      scene = await rumeurDePrixALArrivee(supabase, { worldId: params.worldId, campaignId: params.campaignId, callerId: params.callerId, scene });
    } catch (e) {
      console.error("Rumeur de prix à l'arrivée non lue", e);
    }
    // V4-43 — et l'on y raconte parfois l'histoire d'un lieu des environs.
    try {
      scene = await histoireDeLieuALArrivee(supabase, { worldId: params.worldId, campaignId: params.campaignId, callerId: params.callerId, scene });
    } catch (e) {
      console.error("Histoire d'un lieu à l'arrivée non lue", e);
    }
    // V5-45 — ou d'une créature que personne n'a écrite.
    try {
      scene = await recitDUniqueALArrivee(supabase, { worldId: params.worldId, campaignId: params.campaignId, callerId: params.callerId, scene });
    } catch (e) {
      console.error("Récit d'une créature unique à l'arrivée non lu", e);
    }
    // V4-45 — sinon, une chanson ou une veillée y dit un fait d'autrefois, dans la version du pays.
    if (params.pcEntityId) {
      try {
        scene = await chansonALArrivee(supabase, { worldId: params.worldId, campaignId: params.campaignId, callerId: params.callerId, pcEntityId: params.pcEntityId, scene });
      } catch (e) {
        console.error("Chanson à l'arrivée non chantée", e);
      }
    }
  }

  // V4-345 — la ville a gardé les savoirs que le personnage y a portés.
  scene = rejouerLesSavoirsPortes(scene);
  await putSceneState(supabase, { campaignId: params.campaignId, state: scene, updatedBy: params.callerId });

  const nearestCityId = edges.find((e) => e.source_entity_id === params.locationId)?.target_entity_id ?? null;
  await discoverEntity(supabase, { campaignId: params.campaignId, userId: params.callerId, entityId: params.locationId, level: "known" });
  if (nearestCityId) {
    await discoverEntity(supabase, { campaignId: params.campaignId, userId: params.callerId, entityId: nearestCityId, level: "mentioned" });
  }
  for (const entityId of params.present) {
    await discoverEntity(supabase, { campaignId: params.campaignId, userId: params.callerId, entityId, level: "known" });
  }

  return scene;
}

/**
 * V3.2-53 — Qui partage la pièce du personnage, il le voit : chaque tour,
 * le moteur marque `known` ceux du volet Présents que le joueur n'a pas
 * encore découverts, pour que leur fiche entre dans l'onglet Wiki.
 * `setScene` le faisait seulement pour la liste qu'on lui passe : un PNJ
 * arrivé par un autre chemin restait présent, nommé, interpellé, et absent
 * du Wiki (retour de jeu du 27 novembre, Mabelle au Gué-aux-Corbeaux).
 *
 * Une lecture des découvertes, puis une écriture par personne nouvelle,
 * une seule fois (`docs/QUOTAS.md`). Sans événement source : comme poser
 * une scène, annuler un tour ne fait pas oublier un visage vu. Rend le
 * nombre de personnes découvertes, pour que l'écran relise son Wiki.
 */
export async function discoverWhoIsHere(supabase: TypedClient, params: { campaignId: string; callerId: string }): Promise<number> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene) return 0;
  const ici = presentsIci(scene).map((p) => p.entityId);
  if (ici.length === 0) return 0;
  const connus = await listDiscoveredEntityIds(supabase, params.campaignId, params.callerId);
  const nouveaux = ici.filter((id) => !connus.has(id));
  // V3.2-268 : avant de les marquer vus, ceux dont le personnage ignore le nom prennent un titre.
  if (nouveaux.length > 0) await voilerLesInconnus(supabase, { ...params, scene, decouverts: connus });
  for (const entityId of nouveaux) {
    await discoverEntity(supabase, { campaignId: params.campaignId, userId: params.callerId, entityId, level: "known" });
  }
  return nouveaux.length;
}

/**
 * V3.2-268 (ADR 0144 §2) — Les présents du wiki que le personnage voit pour la
 * première fois, sans rien savoir d'eux (pas même par ouï-dire), prennent un
 * nom pour la table : ce qu'on voit d'eux (`titreVu`). Le vrai nom part en
 * secret du MJ (ADR 0105), et la narration qui le dit le rend (V3.2-45).
 *
 * Seulement dans une partie qui a son propre monde (ADR 0126) : un monde
 * partagé avec une table humaine n'est jamais renommé. Appelé au début du tour
 * (avant que le modèle ne voie les noms) et quand le moteur marque qui est là.
 *
 * Coût : rien sans présent nouveau ; sinon les réglages, les fiches, les vrais
 * noms et les fiches revendiquées (quatre lectures groupées), puis les blocs
 * texte et une écriture par personne voilée, une seule fois.
 */
export async function voilerLesInconnus(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; scene?: SceneState; decouverts?: ReadonlySet<string> }
): Promise<string[]> {
  const scene = params.scene ?? (await getSceneState(supabase, params.campaignId));
  if (!scene) return [];
  const ici = presentsIci(scene).map((p) => p.entityId);
  if (ici.length === 0) return [];
  const decouverts = params.decouverts ?? (await listDiscoveredEntityIds(supabase, params.campaignId, params.callerId));
  const candidats = ici.filter((id) => !decouverts.has(id));
  if (candidats.length === 0) return [];

  const reglages = parseTableSettings(await getCampaignTableSettingsRaw(supabase, params.campaignId));
  if (reglages.world_seed === 0 && reglages.source_world_id === null) return [];

  const [entites, vraisNoms, revendiques] = await Promise.all([
    listEntitiesByIds(supabase, candidats),
    listTrueNamesForEntities(supabase, candidats),
    listClaimedCharacterEntityIds(supabase, params.campaignId),
  ]);
  const aVoiler = presentsAVoiler(candidats, {
    kinds: new Map(entites.map((e) => [e.id, e.entity_kind])),
    decouverts,
    voiles: new Set(vraisNoms.map((v) => v.entityId)),
    revendiques: new Set(revendiques),
  });
  if (aVoiler.length === 0) return [];

  const blocs = filtrerBlocsVisibles(await listBlocksByTypeForEntities(supabase, aVoiler, "text"), genericPlayerViewer(params.campaignId));
  const voiles: string[] = [];
  for (const id of aVoiler) {
    const entite = entites.find((e) => e.id === id);
    if (!entite) continue;
    const titre = titreVu(ceQuOnVoit(blocs.filter((b) => b.entity_id === id)), [entite.name, ...entite.aliases]);
    const r = await setTableName(supabase, { entityId: id, userId: params.callerId, expectedVersion: entite.version, tableName: titre });
    if (r.ok) voiles.push(id);
    else console.warn(`Inconnu non voilé (${r.reason}) pour ${id}`);
  }
  return voiles;
}

/** Ce qu'on voit d'une fiche : son bloc « Apparence » d'abord, sinon son premier texte ; jamais « Ce qui ne se voit pas », ni un paragraphe dissimulé. */
function ceQuOnVoit(blocs: readonly { display: unknown; data: unknown }[]): string | undefined {
  const textes = blocs.filter((b) => blockLabel(b) !== HIDDEN_LABEL);
  const ordre = [...textes.filter((b) => blockLabel(b) === APPEARANCE_LABEL), ...textes.filter((b) => blockLabel(b) !== APPEARANCE_LABEL)];
  for (const b of ordre) {
    const lu = zTextBlockData.safeParse(b.data);
    if (!lu.success) continue;
    const extrait = excerptFromSegments(lu.data.segments.filter((s) => !s.concealed && (s.visibility.level === "public" || s.visibility.level === "players")));
    if (extrait) return extrait;
  }
  return undefined;
}
