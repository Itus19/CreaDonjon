import "server-only";
import { poserDernierPas } from "@/src/core/rules/dernierPas";
import { disperserLesGaz, eteindreLesFlammes, eteindreLesFlammesPortees } from "@/src/server/services/souffleDuVent";
import { lanterneSuitLePas } from "@/src/server/services/lanterneAuPas";
import { estObjetDeSort, origineNommee } from "@/src/core/rules/targeting";
import { murQuiBloqueLePas } from "@/src/core/rules/zones";
import { lireLesZones } from "@/src/server/services/zonesLecture";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { esquissesIci, pieceCourante, presentsIci } from "@/src/core/rules/scenePresence";
import { vitesseRalentie } from "@/src/core/rules/weaponMastery";
import { refreshPositions } from "@/src/core/rules/scenePlacement";
import { approach, approachVerbAt, deLandmark, freePlaces, landmarkFor, readApproach } from "@/src/core/rules/scenePositions";
import { estRetraite, placeDeRecul } from "@/src/core/rules/opportunite";
import { approcheDeSaPeur } from "@/src/server/services/peurEtApproche";
import { opportunitesContreLePj, poursuitesContreLePj, pretsContreLePj, type DepartDuPj } from "@/src/server/services/opportunite";
import { retirerPreparation } from "@/src/core/rules/actionPreparee";
import type { Locale } from "@/src/i18n/request";
import { idDePiece, trouverPiece } from "@/src/core/rules/rooms";
import { abriSansPlan, lireSelle, mouvementEnSelle } from "@/src/core/rules/combatsParticuliers";
import { zRoomsBlockData, type Room, type RoomExposure, type RoomsBlockData } from "@/src/core/schemas/blocks/rooms";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import { concealedMarks, markFacet } from "@/src/core/rules/concealedMarks";
import { intrigueSeedOfSegment } from "@/src/core/intrigues/contact";
import { CONTACT_METRES, distance, zoneFromDistance, type Point } from "@/src/core/rules/geometry";
import { stepToward } from "@/src/core/rules/npcPlanMoves";
import { hauteurDuMeuble } from "@/src/core/worldgen/hauteurDesMeubles";
import { allureDuTexte, atterrissageDuSaut, DD_ATTERRISSAGE_DIFFICILE, FACTEUR_DU_PAS_PRUDENT, DD_OBSTACLE_BAS, elanDuSaut, obstacleDuSaut, placePourLElan, porteeDuSaut, surcoutDeLAllure, vitesseDeLAllure, type Allure, type ModeDeDeplacement } from "@/src/core/rules/deplacement";
import { solDifficileDuLieu, terrainDuPjEnCombat } from "@/src/server/services/deplacementSolo";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import { rollSkillCheck } from "@/src/server/services/checkRolls";
import { orderParticipants, patchCombatParticipant } from "@/src/server/services/combats";
import { cleDEtat, interditParEtats, nomDEtat, profilDEtats } from "@/src/core/rules/etats";
import { TAILLE_PJ_PAR_DEFAUT, tailleDe, vitesseEnTrainant, type Taille } from "@/src/core/rules/lutte";
import { empoignadesTenues } from "@/src/server/services/etatsPosesAvecSource";
import { walkPath } from "@/src/core/rules/planPaths";
import { planLight, planSight } from "@/src/core/rules/planSight";
import {
  ambientIn,
  clueSpace,
  clueSpot,
  noticesPassively,
  PASSIVE_NOTICE_METRES,
  withinSearch,
  type SearchScope,
} from "@/src/core/rules/searchReach";
import { exposureHere } from "@/src/core/weather/perceived";
import { drawSpacePlan, type CoverLevel, type SpacePlan } from "@/src/core/worldgen/spacePlan";
import { coverAcBonus, coverBetween } from "@/src/core/rules/planCover";
import { areaTargetsInScene, type ZoneDeSort } from "@/src/core/rules/npcSpells";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { quiTientLaPartie } from "@/src/server/services/quiJoue";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { immunitesDesLignesAvecEtats } from "@/src/server/services/combatAuras";
import { EMPTY_TURN_USAGE, zTurnUsage } from "@/src/core/rules/rollWindow";
import { EMPTY_TURN_BUDGET, budgetForTurn, ownTurnStamp, spendMovement } from "@/src/core/rules/turnBudget";
import { applyPlanEdits, editsForSpace, MAIN_SPACE_KEY, retoucheAvantLeBatiment, zSpacePlanBlockData, type PlanEdit } from "@/src/core/worldgen/spacePlanEdits";
import { spaceTemplateFor } from "@/src/core/worldgen/spaceTemplates";
import { gabaritDuLieu } from "@/src/core/worldgen/lieu/emboitement";
import { emboitementDeLaScene, graineDuLieu } from "@/src/core/worldgen/lieu/lieuDeLaScene";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { gabaritDuTroncon, rueDuPlanCourant, sortiesDuTroncon, type RueDeLaScene } from "@/src/core/worldgen/ville/marcheEnVille";
import { APPROACH_VERBS_FR, JUMP_OVER_WORDS_FR, MOVEMENT_MODE_VERBS_FR, RETREAT_VERBS_FR, RUN_UP_WORDS_FR, SEARCH_ROOM_WORDS_FR, CAUTIOUS_MOVE_WORDS_FR } from "@/src/i18n/fr";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { abriTotalDEngloutissement } from "@/src/core/rules/declencheursDeMonstre";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-125 (ADR 0132) — le plan de la pièce où se trouve le personnage, et les
 * positions de la scène dans ce plan.
 *
 * Le plan se tire à chaque tour (une fonction pure, quelques millisecondes) et
 * n'est jamais stocké : seules ses retouches le sont (bloc `space_plan`,
 * V3.2-124). Le moteur lit les blocs « Pièces » du lieu tels quels, secrets
 * compris : le plan n'est jamais envoyé au client ici, il ne sert qu'à poser
 * les positions et à mesurer un déplacement.
 *
 * Coût (`docs/QUOTAS.md`) : une lecture de blocs par tour hors combat, et une
 * lecture des noms des présents seulement quand la phrase contient un verbe de
 * déplacement.
 */

/** Une pièce pas encore entrée dans le wiki (une esquisse) n'a pas d'identifiant : on le dérive de son nom. */
function roomKeyOf(name: string, rooms: readonly Room[]): string {
  return trouverPiece(name, rooms)?.id ?? idDePiece(name, []);
}

/** V3.2-126 — Tout ce que le moteur tire des blocs du lieu pour la pièce où se trouve le personnage. */
export interface PlanDuLieu {
  plan: SpacePlan;
  ignored: PlanEdit[];
  rooms: Room[];
  /** L'espace courant : `@lieu`, ou l'identifiant de la pièce. */
  spaceKey: string;
  /** Les espaces du lieu où un indice peut se ranger : l'espace principal et les pièces du wiki. */
  spaces: string[];
  exposure: RoomExposure;
  /** La graine du lieu, celle du plan. */
  seed: number;
  /** Les paragraphes dissimulés des pages « texte » du lieu (indices, V3.2-81 et 109). */
  marks: { id: string; dc: number; text: string }[];
}

/** Les types de blocs à lire pour `planDepuisBlocs`, en une seule requête. */
export const BLOCS_DU_PLAN = ["rooms", "space_plan", "text"] as const;

/** Le plan de la pièce courante, tiré des blocs déjà lus du lieu. Sans lecture. */
export function planDepuisBlocs(
  blocks: readonly { block_type: string; data: unknown; display_order: number }[],
  scene: SceneState,
): PlanDuLieu {
  const roomBlocks = blocks.filter((b) => b.block_type === "rooms").sort((a, b) => a.display_order - b.display_order);
  const parsedRooms: RoomsBlockData[] = [];
  for (const b of roomBlocks) {
    const lu = zRoomsBlockData.safeParse(b.data);
    if (!lu.success) {
      console.warn(`Bloc « Pièces » illisible sur ${scene.locationId}, ignoré pour le plan`);
      continue;
    }
    parsedRooms.push(lu.data);
  }
  const rooms = parsedRooms.flatMap((r) => r.rooms);
  // V3.2-163 : dans la rue de la ville, le tronçon tient lieu de pièce.
  const rue = rueDuPlanCourant(scene);
  if (rue) return planDuTroncon(blocks, scene, rue);
  const mainExposure = parsedRooms.find((r) => r.main_exposure !== undefined)?.main_exposure;
  const name = pieceCourante(scene);
  const room = name ? trouverPiece(name, rooms) : null;
  const spaceKey = name ? roomKeyOf(name, rooms) : MAIN_SPACE_KEY;
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  const template = name ? spaceTemplateFor({ name, kind: room?.kind, exposure: room?.exposure }) : gabaritDuLieu(life?.placeType ?? null, mainExposure);
  const seed = graineDuLieu(scene);
  const planBlock = blocks.find((b) => b.block_type === "space_plan");
  const edits = planBlock ? zSpacePlanBlockData.safeParse(planBlock.data) : null;
  if (edits && !edits.success) console.warn(`Bloc « Plans des pièces » illisible sur ${scene.locationId}, retouches ignorées`);
  // V5-13 : les pièces tiennent dans le bâtiment, sauf si ce lieu a été retouché du temps de l'ancien tirage.
  const emboitement = edits?.success && retoucheAvantLeBatiment(edits.data) ? null : emboitementDeLaScene(scene, rooms, mainExposure);
  // V5-63 : les dimensions et les portes que dit la page l'emportent sur le tirage et sur le bâtiment. Une porte vers une
  // salle retirée depuis ne mène nulle part ; l'espace principal ne montre, des salles à portes, que celles qui donnent sur lui.
  const place = room?.size ?? emboitement?.places.get(spaceKey);
  const vers = (cle: string) => cle === MAIN_SPACE_KEY || rooms.some((r) => r.id === cle);
  const dites = room?.doors?.filter((d) => vers(d.to)) ?? [];
  const tirees = emboitement?.sortiesDe(spaceKey) ?? (name ? [{ to: MAIN_SPACE_KEY }] : [{ to: "dehors" }, ...rooms.filter((r) => !r.size).slice(0, 8).map((r) => ({ to: r.id }))]);
  const entrees = name ? [] : rooms.filter((r) => r.size && r.doors?.some((d) => d.to === MAIN_SPACE_KEY)).slice(0, 8);
  const exits = dites.length > 0 ? dites : [...tirees, ...entrees.map((r) => ({ to: r.id }))];
  const drawn = drawSpacePlan({
    template,
    roomId: spaceKey,
    exits,
    ...(place ? { size: { w: place.w, d: place.d } } : {}),
    wealth: life?.settlement.wealth ?? "correcte",
    seed,
    features: room?.features,
  });
  if (drawn.unplaced.length > 0) console.warn(`Plan de ${scene.locationId}/${spaceKey} : sans place pour ${drawn.unplaced.join(", ")}`);
  const { plan, ignored } = applyPlanEdits(drawn, edits?.success ? editsForSpace(edits.data, spaceKey) : []);
  if (ignored.length > 0) console.warn(`Plan de ${scene.locationId}/${spaceKey} : ${ignored.length} retouche(s) sans effet`);
  const marks = blocks
    .filter((b) => b.block_type === "text")
    .flatMap((b) => {
      const lu = zTextBlockData.safeParse(b.data);
      return lu.success ? concealedMarks(lu.data.segments) : [];
    });
  return {
    plan,
    ignored,
    rooms,
    spaceKey,
    spaces: [MAIN_SPACE_KEY, ...rooms.map((r) => r.id)],
    exposure: exposureHere({ roomBlocks: parsedRooms, roomName: name, buildingHint: life !== null && life.placeType !== "street" }),
    seed,
    marks,
  };
}

/**
 * V3.2-163 — Le plan du tronçon de rue où se tient le personnage : la rue a la
 * longueur de son tronçon, ses sorties sont les tronçons voisins et les portes
 * des lieux qui y donnent (une porte se voit de la rue, connue ou non ; le
 * récit ne nomme que les lieux connus). Les retouches sont celles de la ville,
 * rangées sous l'identifiant du tronçon. Aucun indice ne s'y range.
 */
function planDuTroncon(blocks: readonly { block_type: string; data: unknown }[], scene: SceneState, rue: RueDeLaScene): PlanDuLieu {
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  const seed = deriveSeed(life?.settlement.seed ?? 0, scene.locationId, rue.piece);
  const drawn = drawSpacePlan({
    template: gabaritDuTroncon(rue),
    roomId: rue.piece,
    exits: sortiesDuTroncon(rue),
    wealth: life?.settlement.wealth ?? "correcte",
    seed,
  });
  const planBlock = blocks.find((b) => b.block_type === "space_plan");
  const edits = planBlock ? zSpacePlanBlockData.safeParse(planBlock.data) : null;
  if (edits && !edits.success) console.warn(`Bloc « Plans des pièces » illisible sur ${scene.locationId}, retouches ignorées`);
  const { plan, ignored } = applyPlanEdits(drawn, edits?.success ? editsForSpace(edits.data, rue.piece) : []);
  return { plan, ignored, rooms: [], spaceKey: rue.piece, spaces: [], exposure: "outdoor", seed, marks: [] };
}

export async function planDeLaPiece(supabase: TypedClient, scene: SceneState): Promise<PlanDuLieu | null> {
  const blocks = await listBlocksByTypesForEntities(supabase, [scene.locationId], [...BLOCS_DU_PLAN]);
  return planDepuisBlocs(blocks, scene);
}

/** La position du personnage dans le plan courant, si elle est connue et à jour (même lieu, même pièce). */
export function positionDuPj(scene: SceneState, pcId: string): Point | null {
  const pos = scene.positions;
  if (!pos || pos.locationId !== scene.locationId || pos.room !== pieceCourante(scene)) return null;
  return pos.at[pcId] ?? null;
}

/** Les mots qui font fouiller toute la pièce : les génériques, et le nom de la pièce où l'on est. */
export function motsDeLaPiece(scene: SceneState): string[] {
  const piece = pieceCourante(scene);
  return piece ? [...SEARCH_ROOM_WORDS_FR, piece] : SEARCH_ROOM_WORDS_FR;
}

/**
 * V3.2-126 — Les indices de la pièce que cette fouille atteint, avec leur
 * repère. `null` quand la position du personnage n'est pas connue : la fouille
 * couvre alors tout le lieu, comme avant les plans.
 */
export function indicesAPortee(lu: PlanDuLieu, scene: SceneState, params: { pcId: string; scope: SearchScope }): { id: string; landmark: string | null }[] | null {
  const pc = positionDuPj(scene, params.pcId);
  if (!pc) return null;
  return lu.marks.flatMap((m) => {
    if (clueSpace(lu.seed, m.id, lu.spaces) !== lu.spaceKey) return [];
    const spot = clueSpot(lu.plan, lu.seed, m.id);
    return withinSearch(params.scope, pc, spot.point) ? [{ id: m.id, landmark: spot.landmark }] : [];
  });
}

/** Ce que le personnage sent sans chercher : sa Perception passive, sa vision dans le noir, la lumière qu'il porte. */
export interface SensDuPj {
  passive: number;
  darkvision: number;
  light: { bright: number; dim: number } | null;
}

/** V3.2-126 — Les indices de la pièce que la Perception passive remarque, d'après la vue et la lumière du plan. */
export function indicesRemarques(lu: PlanDuLieu, scene: SceneState, params: { pcId: string; sens: SensDuPj }): { id: string; dc: number; text: string; landmark: string | null }[] {
  const pc = positionDuPj(scene, params.pcId);
  if (!pc) return [];
  const ici = lu.marks.filter((m) => clueSpace(lu.seed, m.id, lu.spaces) === lu.spaceKey);
  if (ici.length === 0) return [];
  const light = planLight(lu.plan, {
    ambient: ambientIn(scene.lighting, lu.exposure),
    daylight: scene.lighting,
    carried: params.sens.light ? [{ pos: pc, ...params.sens.light }] : [],
  });
  const sight = planSight(lu.plan, pc, { range: PASSIVE_NOTICE_METRES });
  return ici.flatMap((m) => {
    const spot = clueSpot(lu.plan, lu.seed, m.id);
    const vu = noticesPassively({ plan: lu.plan, light, sight, from: pc, spot: spot.point, passive: params.sens.passive, dc: m.dc, darkvision: params.sens.darkvision });
    return vu ? [{ ...m, landmark: spot.landmark }] : [];
  });
}

/** « près du comptoir », ou rien sans repère. */
export function presDe(landmark: string | null): string {
  return landmark ? `près ${deLandmark(landmark)}` : "";
}

/**
 * Tient les positions à jour avant que la scène du tour soit écrite, et joue
 * un déplacement écrit par le joueur (« je m'approche du comptoir »). Rend la
 * phrase du déplacement pour la narration. Rien en combat.
 */
export async function placerDansLePlan(
  supabase: TypedClient,
  scene: SceneState,
  params: {
    pcId: string;
    text: string;
    /** Le plan déjà tiré ce tour (une fouille de toute la pièce l'a lu pour mesurer son temps). */
    lu?: PlanDuLieu | null;
    /** V3.2-126 — de quoi remarquer un indice sans chercher, et l'écrire lié au tour. */
    remarquer?: { sens: SensDuPj; campaignId: string; worldId: string; callerId: string; eventId: string | null };
    /** V3.2-127 — la vitesse du personnage, en mètres : en combat, il ne va pas plus loin en un tour. */
    vitesse?: number;
    /** V4-58 — la taille du personnage, lue sur sa fiche (Moyenne si absente) : traîner une prise dépend d'elle. */
    taille?: Taille;
    /** V4-65 — de quoi jouer les attaques d'opportunité quand le personnage quitte une allonge, en combat. */
    opportunite?: { campaignId: string; callerId: string; locale: Locale };
    /**
     * V4-91 — de quoi bouger autrement en combat : ses vitesses spéciales (mètres), son saut (pieds, `sheet.jump`),
     * et le monde (le sol du lieu, sa météo).
     */
    autrement?: { vitesses: Allure["vitesses"]; saut: { long: number; high: number }; worldId: string };
  },
): Promise<{ scene: SceneState; faits: string[]; remarques: { seed: number; text: string }[] }> {
  if (scene.activeCombatId) {
    if (params.opportunite && estRetraite(params.text, RETREAT_VERBS_FR)) {
      const recul = await reculerEnCombat(supabase, scene, { ...params, opportunite: params.opportunite, combatId: scene.activeCombatId });
      return { ...recul, remarques: [] };
    }
    const bouge = await deplacerEnCombat(supabase, scene, { ...params, combatId: scene.activeCombatId });
    return { ...bouge, remarques: [] };
  }
  const lu = params.lu ?? (await planDeLaPiece(supabase, scene));
  if (!lu) return { scene, faits: [], remarques: [] };
  const placed = await deplacer(supabase, scene, lu, { ...params, campaignId: params.remarquer?.campaignId ?? params.opportunite?.campaignId });
  if (!params.remarquer) return { ...placed, remarques: [] };

  // V3.2-126 — la Perception passive, sur ce que le personnage voit de la pièce depuis sa place.
  const r = params.remarquer;
  const vus = indicesRemarques(lu, placed.scene, { pcId: params.pcId, sens: r.sens });
  if (vus.length === 0) return { ...placed, remarques: [] };
  // Les paragraphes dissimulés sont réservés au MJ du monde : en solo, la personne qui joue.
  if (!(await isWorldAdmin(supabase, { worldId: r.worldId, userId: r.callerId }))) return { ...placed, remarques: [] };
  const { revealed } = await revealFacets(supabase, {
    campaignId: r.campaignId,
    entityId: scene.locationId,
    facets: vus.map((v) => markFacet(v.id)),
    userId: r.callerId,
    sourceEventId: r.eventId,
  });
  const fresh = new Set(revealed);
  const neufs = vus.filter((v) => fresh.has(markFacet(v.id)));
  const faits = neufs.map((v) => {
    const ou = presDe(v.landmark);
    const quoi = intrigueSeedOfSegment(v.id) !== null ? "un indice" : "un détail";
    return `Sans chercher, le personnage remarque ${quoi}${ou ? `, ${ou}` : ""} : ${v.text}`;
  });
  const remarques = neufs.flatMap((v) => {
    const seed = intrigueSeedOfSegment(v.id);
    return seed !== null ? [{ seed, text: v.text }] : [];
  });
  return { scene: placed.scene, faits: [...placed.faits, ...faits], remarques };
}

/**
 * Les positions de la pièce tenues à jour : les nouveaux venus posés, les zones
 * changées par le récit respectées (`refreshPositions`). Pure, sans lecture.
 */
export function positionsAJour(scene: SceneState, lu: PlanDuLieu, pcId: string): { scene: SceneState; entry: string } {
  const { plan, rooms } = lu;
  const prev = scene.positions;
  // V3.2-163 : en arrivant sur un tronçon de rue, le personnage sort de la porte d'où il vient.
  const rue = rueDuPlanCourant(scene);
  const entry = prev && prev.locationId === scene.locationId ? (prev.room === null ? (rue?.piece ?? MAIN_SPACE_KEY) : roomKeyOf(prev.room, rooms)) : (rue?.from ?? "dehors");
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  const archetypes = new Map((life?.workers ?? []).map((w) => [w.entityId, w.archetype ?? null]));
  const next = refreshPositions(scene, plan, {
    pcId,
    entry,
    nearOf: (id) => landmarkFor(archetypes.get(id), plan),
    seed: deriveSeed(life?.settlement.seed ?? 0, scene.locationId, "positions"),
  });
  return { scene: next, entry };
}

/** V3.2-140 — Le personnage posé en `point` ; les zones des présents relues depuis là. */
export function poserLePj(scene: SceneState, lu: PlanDuLieu, params: { pcId: string; entry: string; point: Point }): SceneState {
  if (!scene.positions) return scene;
  return refreshPositions({ ...scene, positions: { ...scene.positions, at: { ...scene.positions.at, [params.pcId]: params.point } } }, lu.plan, {
    pcId: params.pcId,
    entry: params.entry,
    nearOf: () => null,
    seed: 0,
  });
}

/** Les positions tenues à jour, et le déplacement écrit s'il y en a un. */
async function deplacer(
  supabase: TypedClient,
  scene: SceneState,
  lu: PlanDuLieu,
  params: { pcId: string; text: string; /** V4-187 : la partie, pour que la lanterne sourde suive le pas. */ campaignId?: string },
): Promise<{ scene: SceneState; faits: string[] }> {
  const { plan } = lu;
  const tenu = positionsAJour(scene, lu, params.pcId);
  const entry = tenu.entry;
  let next = tenu.scene;

  // Un déplacement écrit : seulement si la phrase en a le verbe, pour ne lire les noms qu'à ce moment-là.
  if (approachVerbAt(params.text, APPROACH_VERBS_FR) === -1 || !next.positions) return { scene: next, faits: [] };
  const landmarks = [...new Set(plan.furniture.map((f) => f.landmark))];
  const presentIds = presentsIci(next).map((p) => p.entityId);
  const names = presentIds.length > 0 ? await listEntitiesByIds(supabase, presentIds) : [];
  const people = [
    ...names.map((e) => ({ id: e.id, name: e.name })),
    ...esquissesIci(next).map((s) => ({ id: s.id, name: s.name })),
  ];
  const target = readApproach(params.text, APPROACH_VERBS_FR, landmarks, people);
  if (!target) return { scene: next, faits: [] };
  const moved = approach(plan, next.positions.at, params.pcId, target);
  if (!moved) return { scene: next, faits: [] };
  const avant = next.positions.at[params.pcId];
  next = poserLePj(next, lu, { pcId: params.pcId, entry, point: moved.point });
  // V4-187 (esquisse A) : sa lanterne sourde regarde dans le sens de son pas.
  if (params.campaignId && avant) {
    try {
      await lanterneSuitLePas(supabase, { campaignId: params.campaignId, entityId: params.pcId, de: avant, a: moved.point });
    } catch (e) {
      console.error("V4-187 : lanterne sourde non tournée après le pas", params.pcId, e);
    }
  }
  const vers = "landmark" in target ? target.landmark : (people.find((p) => p.id === target.person)?.name ?? "");
  return { scene: next, faits: [`Le personnage se déplace près ${deLandmark(vers)} (${String(moved.metres).replace(".", ",")} m).`] };
}

/**
 * V3.2-127 (ADR 0132) — En combat, « je m'approche du comptoir » ou « je
 * rejoins le garde » déplace la ligne du personnage dans le combat, pas plus
 * loin que sa vitesse en un tour ; les zones des présents sont relues depuis
 * sa nouvelle place (c'est d'elles que dépend une attaque au contact). Les
 * positions de la scène, figées à l'ouverture du combat, ne bougent pas.
 * Le mouvement du round est compté (`pasDuPjEnCombat`) : toucher le plan
 * puis écrire « je rejoins Garin » partagent la même vitesse.
 *
 * Coût : seulement si la phrase a un verbe de déplacement — les lignes du
 * combat, le combat, les blocs du lieu (le plan), une écriture de la ligne du
 * personnage.
 */
async function deplacerEnCombat(
  supabase: TypedClient,
  scene: SceneState,
  params: {
    pcId: string;
    text: string;
    lu?: PlanDuLieu | null;
    vitesse?: number;
    taille?: Taille;
    combatId: string;
    opportunite?: { campaignId: string; callerId: string; locale: Locale };
    autrement?: { vitesses: Allure["vitesses"]; saut: { long: number; high: number }; worldId: string };
  },
): Promise<{ scene: SceneState; faits: string[] }> {
  const rien = { scene, faits: [] };
  // V4-91 : « je grimpe vers… », « je nage jusqu'à… », « je saute par-dessus… » déplacent aussi, à leur coût.
  const verbes = [...APPROACH_VERBS_FR, ...Object.values(MOVEMENT_MODE_VERBS_FR).flat()];
  if (approachVerbAt(params.text, verbes) === -1) return rien;
  const allureLue = allureDuTexte(params.text, MOVEMENT_MODE_VERBS_FR);
  const rows = await listCombatParticipants(supabase, params.combatId);
  const at = positionsDuCombat(rows);
  const pj = rows.find((r) => r.entity_id === params.pcId);
  if (!pj || !at[pj.id]) return rien;
  const lu = params.lu ?? (await planDeLaPiece(supabase, scene));
  if (!lu) return rien;
  const landmarks = [...new Set(lu.plan.furniture.map((f) => f.landmark))];
  const people = rows.filter((r) => r.id !== pj.id && at[r.id]).map((r) => ({ id: r.id, name: r.label }));
  const target = readApproach(params.text, verbes, landmarks, people);
  if (!target) return rien;
  const visee = approach(lu.plan, at, pj.id, target);
  if (!visee) return rien;
  // V4-91 : le sol du lieu (marais, éboulis, neige dehors) ; une panne le laisse ordinaire.
  let lieuDifficile = false;
  if (params.opportunite && params.autrement) {
    try {
      lieuDifficile = await solDifficileDuLieu(supabase, { scene, exposure: lu.exposure, worldId: params.autrement.worldId, campaignId: params.opportunite.campaignId });
    } catch (e) {
      console.error("Sol du lieu illisible pour le coût du pas", scene.locationId, e);
    }
  }
  if (allureLue === "saut" && params.opportunite && params.autrement) {
    const parDessus = JUMP_OVER_WORDS_FR.some((m) => normalizeForMatching(params.text).includes(m)) && "landmark" in target ? lu.plan.furniture.filter((f) => f.landmark === target.landmark) : [];
    return sauterEnCombat(supabase, scene, {
      combatId: params.combatId,
      rows,
      plan: lu.plan,
      pcId: params.pcId,
      vitesse: params.vitesse ?? 9,
      saut: params.autrement.saut,
      demandeElan: RUN_UP_WORDS_FR.some((m) => normalizeForMatching(params.text).includes(m)),
      ...(parDessus.length > 0 ? { parDessus } : { vers: visee.point }),
      quoi: "landmark" in target ? target.landmark : (people.find((p) => p.id === target.person)?.name ?? ""),
      lieuDifficile,
      taille: params.taille ?? TAILLE_PJ_PAR_DEFAUT,
      ...params.opportunite,
    });
  }
  // V4-105 (D10) : Effrayé, il ne s'approche pas volontairement de la source de sa peur ; le moteur refuse le pas.
  if (params.opportunite) {
    const campagne = params.opportunite.campaignId;
    // V4-146 : sous sa propre Aura de courage, le paladin n'est plus tenu par la peur déjà posée.
    const immunites = async () =>
      (await immunitesDesLignesAvecEtats(supabase, { campaignId: campagne, locale: params.opportunite!.locale, participants: rows, pcEntityIds: new Set([params.pcId]), lignes: [pj] }))[pj.id] ?? [];
    const peur = await approcheDeSaPeur(supabase, { campaignId: campagne, lignes: rows, porteur: pj, avant: at[pj.id]!, apres: visee.point, immunites });
    if (peur.length > 0) return { scene, faits: [`Effrayé par ${peur.join(", ")}, le personnage ne peut pas s'en approcher : il reste où il est.`] };
  }
  const allure = allureLue === "escalade" || allureLue === "nage" || allureLue === "vol" ? allureLue : "marche";
  // V4-132 (règles 2014) : « j'avance prudemment » : à la moitié de sa Vitesse.
  const prudent = CAUTIOUS_MOVE_WORDS_FR.some((m) => normalizeForMatching(params.text).includes(m));
  const pas = await pasDuPjEnCombat(supabase, {
    combatId: params.combatId,
    rows,
    plan: lu.plan,
    dest: visee.point,
    vitesse: params.vitesse ?? 9,
    taille: params.taille,
    pcId: params.pcId,
    ...(params.opportunite ? { campaignId: params.opportunite.campaignId } : {}),
    allure: { mode: allure, vitesses: params.autrement?.vitesses ?? {} },
    lieuDifficile,
    ...(prudent ? { prudent: true } : {}),
  });
  if (pas?.immobile) return { scene, faits: [`Le personnage ne peut pas bouger (${pas.immobile.toLowerCase()} : Vitesse 0).`] };
  if (pas?.mur) return { scene, faits: [`${pas.mur} bloque le passage : le personnage reste où il est.`] };
  if (!pas || pas.metres === 0) {
    return { scene, faits: pas && pas.reste <= 0 ? ["Le personnage a déjà fait tout son mouvement ce tour-ci."] : [] };
  }
  const next = zonesDepuis(scene, rows, { ...at, ...pas.suivent, [pj.id]: pas.point }, pas.point);
  const trainant = pas.traines ? ` en traînant ${pas.traines.join(", ")}` : "";
  const vers = "landmark" in target ? target.landmark : (people.find((p) => p.id === target.person)?.name ?? "");
  const m = String(pas.metres).replace(".", ",");
  // V4-65 : en chemin, il peut quitter l'allonge d'un ennemi ; on suit le chemin marché, qui contourne le mobilier.
  const opportunites = params.opportunite
    ? await opportunitesContreLePj(supabase, { ...params.opportunite, combatId: params.combatId, pcEntityId: params.pcId, depart: { kind: "plan", avant: at[pj.id]!, apres: pas.point, at: { ...at, ...pas.suivent }, trajet: walkPath(lu.plan, at[pj.id]!, pas.point) }, scene })
    : [];
  // V4-67 : il entre dans l'allonge d'un PNJ qui se tenait prêt ; celui-ci frappe avec sa réaction.
  const prets = params.opportunite
    ? await pretsContreLePj(supabase, { ...params.opportunite, combatId: params.combatId, pcEntityId: params.pcId, avant: at[pj.id]!, apres: pas.point, at, scene: next })
    : { faits: [], declenches: [] };
  const sansPrets: SceneState = prets.declenches.reduce((sc, id) => ({ ...sc, actionsPreparees: retirerPreparation(sc.actionsPreparees, id) }), next);
  // V4-184 : il finit son pas à portée d'un nalfeshnie, qui le poursuit en se téléportant à côté de lui.
  const poursuites = params.opportunite
    ? await poursuitesContreLePj(supabase, { ...params.opportunite, combatId: params.combatId, pcEntityId: params.pcId, apres: pas.point, at: { ...at, ...pas.suivent }, plan: lu.plan, scene: sansPrets })
    : { faits: [], places: {} };
  const apresPrets: SceneState = Object.keys(poursuites.places).length > 0 ? zonesDepuis(sansPrets, rows, { ...at, ...pas.suivent, [pj.id]: pas.point, ...poursuites.places }, pas.point) : sansPrets;
  const comment = commentIlBouge(allure, params.autrement?.vitesses ?? {});
  const cout = pas.cout > pas.metres + 0.05 ? `, ${String(pas.cout).replace(".", ",")} m de mouvement` : "";
  return {
    scene: apresPrets,
    faits: [
      pas.reached
        ? `Le personnage ${comment}${prudent ? " prudemment" : ""} près ${deLandmark(vers)}${trainant} (${m} m${cout}).`
        : `Le personnage ${comment}${prudent ? " prudemment" : ""} vers ${vers}${trainant} (${m} m${cout}) : ${pas.retenu ? "il s'arrête là" : "sa vitesse ne le mène pas plus loin ce tour-ci"}.`,
      ...(pas.frappes ?? []).map((x) => `${x}.`),
      ...(pas.disperses ?? []).map((x) => `${x}.`),
      ...opportunites,
      ...prets.faits,
      ...poursuites.faits,
    ],
  };
}

/** V4-91 — le verbe du fait : « se déplace », « grimpe », « nage », « vole » (sans vitesse de vol, il marche). */
function commentIlBouge(mode: ModeDeDeplacement, vitesses: Allure["vitesses"]): string {
  if (mode === "escalade") return "grimpe";
  if (mode === "nage") return "nage";
  if (mode === "vol" && (vitesses.fly ?? 0) > 0) return "vole";
  return "se déplace";
}

/**
 * V4-91 — « je saute par-dessus la table », « je saute vers Garin » en combat,
 * sur le plan. La portée vient de la fiche (`sheet.jump`) : avec élan si le
 * personnage a déjà couru 3 m ce tour ou dit prendre son élan (les 3 m se
 * paient alors), sinon la moitié. Le saut va en ligne droite et se paie sur
 * le mouvement ; trop court, il ne part pas. S'il retombe en terrain
 * difficile, un test de Dextérité (Acrobaties) DD 10, dés du serveur, ou À terre.
 *
 * Coût : le combat, une écriture de la ligne, le terrain du point d'arrivée
 * (`terrainDuPjEnCombat`), et le test s'il retombe en terrain difficile.
 */
async function sauterEnCombat(
  supabase: TypedClient,
  scene: SceneState,
  p: {
    combatId: string;
    rows: readonly LigneDeCombat[];
    plan: SpacePlan;
    pcId: string;
    vitesse: number;
    saut: { long: number; high: number };
    demandeElan: boolean;
    vers?: Point;
    parDessus?: readonly { x: number; y: number; w: number; d: number }[];
    quoi: string;
    lieuDifficile: boolean;
    taille: Taille;
    campaignId: string;
    callerId: string;
    locale: Locale;
  },
): Promise<{ scene: SceneState; faits: string[] }> {
  const pj = p.rows.find((r) => r.entity_id === p.pcId);
  const at = positionsDuCombat(p.rows);
  if (!pj || !at[pj.id]) return { scene, faits: [] };
  const etatsPj = (Array.isArray(pj.conditions) ? pj.conditions.filter((c): c is string => typeof c === "string") : []).map(cleDEtat);
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, p.campaignId);
  const immobile = interditParEtats(profilDEtats({ conditions: etatsPj.map((key) => ({ key, sourceId: null })), definitions }), "movement", EMPTY_TURN_BUDGET);
  if (immobile) return { scene, faits: [`Le personnage ne peut pas sauter (${(immobile === "effect" ? "un effet" : nomDEtat(immobile, definitions)).toLowerCase()} : Vitesse 0).`] };
  if (etatsPj.includes("prone")) return { scene, faits: ["À terre, le personnage ne peut pas sauter : il doit d'abord se relever."] };
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat) return { scene, faits: [] };
  const vitesse = vitesseRalentie(p.vitesse, etatsPj);
  const ordre = orderParticipants(p.rows as LigneDeCombat[]);
  const stamp = ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, Math.max(0, ordre.findIndex((o) => o.id === pj.id)));
  const lu = zTurnUsage.safeParse(pj.turn_usage);
  const usage = lu.success ? lu.data : EMPTY_TURN_USAGE;
  const budget = budgetForTurn(usage.budget, stamp);
  const reste = Math.max(0, vitesse + (budget.extraMovement ?? 0) - (budget.moved ?? 0));

  const avecElan = porteeDuSaut({ saut: p.saut, genre: "longueur", elan: true });
  const elan = elanDuSaut({ dejaParcouru: budget.moved ?? 0, demandeElan: p.demandeElan, reste, saut: avecElan });
  const portee = elan.elan ? avecElan : porteeDuSaut({ saut: p.saut, genre: "longueur", elan: false });
  const m = (n: number) => String(n).replace(".", ",");
  const commentElan = elan.elan ? "avec élan" : "sans élan";
  const chute = atterrissageDuSaut({ plan: p.plan, at, actorId: pj.id, portee, ...(p.vers ? { vers: p.vers } : {}), ...(p.parDessus ? { parDessus: p.parDessus } : {}) });
  if (!chute) return { scene, faits: [`Le personnage ne trouve pas où retomber de l'autre côté ${deLandmark(p.quoi)}.`] };
  // V4-182 : l'élan payé se court sur 3 m derrière lui ; dos à un mur ou à un meuble, il ne le prend pas.
  if (!("trop" in chute) && elan.coutElan > 0 && !placePourLElan({ plan: p.plan, depart: at[pj.id]!, vers: chute.point }))
    return { scene, faits: [`Le personnage n'a pas la place de prendre son élan (3 m derrière lui) : il ne s'élance pas.`] };
  if ("trop" in chute) return { scene, faits: [`Le saut est trop court : il faudrait ${m(chute.trop)} m, le personnage saute ${m(portee)} m ${commentElan}. Il ne s'élance pas.`] };
  const cout = Math.round((elan.coutElan + chute.metres) * 100) / 100;
  if (cout > reste + 1e-9) return { scene, faits: [`Il ne reste au personnage que ${m(reste)} m de mouvement : pas assez pour ce saut (${m(cout)} m${elan.coutElan > 0 ? ", élan compris" : ""}).`] };
  // V4-182 : par-dessus un meuble de hauteur connue (SRD, Saut en longueur, option du MJ) : plus haut que le quart du
  // saut, il ne s'élance pas ; plus bas, Athlétisme DD 10, sinon il le heurte et reste devant (l'élan couru est dépensé).
  const hauteur = p.parDessus ? hauteurDuMeuble(p.quoi) : null;
  const obstacle = obstacleDuSaut({ hauteur, longueur: chute.metres });
  if (obstacle === "trop_haut") return { scene, faits: [`${p.quoi.charAt(0).toUpperCase()}${p.quoi.slice(1)} est trop haut (${m(hauteur ?? 0)} m) pour un saut de ${m(chute.metres)} m : le personnage ne s'élance pas.`] };
  const faitsObstacle: string[] = [];
  if (obstacle === "test") {
    const jet = await rollSkillCheck(supabase, { entityId: p.pcId, campaignId: p.campaignId, callerId: p.callerId, advantage: "normal", dc: DD_OBSTACLE_BAS, hidden: false, locale: p.locale, skill: "athletics" });
    if (!jet.ok) return { scene, faits: [`Le test d'Athlétisme pour franchir ${p.quoi} n'a pas pu être lancé : le personnage ne saute pas.`] };
    if (jet.roll.rollWindowId) return { scene, faits: [`Pour franchir ${p.quoi}, test d'Athlétisme en attente d'une réaction.`] };
    if (jet.roll.verdict === "fail") {
      const elanPaye = elan.coutElan > 0 ? spendMovement(budget, elan.coutElan, vitesse).budget : budget;
      if (elan.coutElan > 0) await updateCombatParticipant(supabase, pj.id, { turnUsage: { ...usage, budget: elanPaye } as unknown as Json });
      return { scene, faits: [`Le personnage s'élance mais heurte ${p.quoi} (Athlétisme ${jet.roll.total} contre DD ${DD_OBSTACLE_BAS}) : il reste devant${elan.coutElan > 0 ? `, ${m(elan.coutElan)} m d'élan dépensés` : ""}.`] };
    }
    faitsObstacle.push(`Il franchit ${p.quoi} (Athlétisme ${jet.roll.total} contre DD ${DD_OBSTACLE_BAS}).`);
  }
  const depense = spendMovement(budget, cout, vitesse);
  await updateCombatParticipant(supabase, pj.id, { position: chute.point, turnUsage: { ...usage, budget: depense.budget } as unknown as Json });
  const next = zonesDepuis(scene, p.rows, { ...at, [pj.id]: chute.point }, chute.point);
  const faits = [`Le personnage saute ${p.parDessus ? `par-dessus ${p.quoi}` : `jusqu'${p.quoi ? `à ${p.quoi}` : "au point visé"}`}, ${commentElan} (${m(chute.metres)} m sur ${m(portee)} m possibles${elan.coutElan > 0 ? `, plus ${m(elan.coutElan)} m d'élan` : ""}).`, ...faitsObstacle];

  // Retomber en terrain difficile : Acrobaties DD 10, sinon À terre (SRD, Saut en longueur).
  const terrain = await terrainDuPjEnCombat(supabase, { campaignId: p.campaignId, combatId: p.combatId, rows: p.rows, pj, at: { ...at, [pj.id]: chute.point }, taille: p.taille, allure: { mode: "marche", aTerre: false, traine: false, vitesses: {} }, lieuDifficile: p.lieuDifficile });
  const enjambe = p.plan.furniture.some((f) => (f.difficult || f.broken) && chute.point.x > f.x && chute.point.x < f.x + f.w && chute.point.y > f.y && chute.point.y < f.y + f.d);
  if ((terrain.facteur?.(chute.point) ?? 1) > 1 || enjambe) {
    const jet = await rollSkillCheck(supabase, { entityId: p.pcId, campaignId: p.campaignId, callerId: p.callerId, advantage: "normal", dc: DD_ATTERRISSAGE_DIFFICILE, hidden: false, locale: p.locale, skill: "acrobatics" });
    if (!jet.ok) faits.push("Il retombe en terrain difficile ; le test d'Acrobaties n'a pas pu être lancé.");
    else if (jet.roll.rollWindowId) faits.push(`Il retombe en terrain difficile : test d'Acrobaties en attente d'une réaction.`);
    else if (jet.roll.verdict === "fail") {
      await patchCombatParticipant(supabase, { participantId: pj.id, patch: { conditions: [...etatsPj, "prone"] }, actorUserId: p.callerId, note: "Retombé à terre après un saut" });
      faits.push(`Il retombe en terrain difficile et rate son test d'Acrobaties (${jet.roll.total} contre DD ${DD_ATTERRISSAGE_DIFFICILE}) : il est À terre.`);
    } else faits.push(`Il retombe en terrain difficile et garde l'équilibre (Acrobaties ${jet.roll.total} contre DD ${DD_ATTERRISSAGE_DIFFICILE}).`);
  }
  // V4-65 : en sautant, il peut quitter l'allonge d'un ennemi.
  const opportunites = await opportunitesContreLePj(supabase, { campaignId: p.campaignId, callerId: p.callerId, locale: p.locale, combatId: p.combatId, pcEntityId: p.pcId, depart: { kind: "plan", avant: at[pj.id]!, apres: chute.point, at, trajet: [at[pj.id]!, chute.point] }, scene: next });
  return { scene: next, faits: [...faits, ...opportunites] };
}

/**
 * V4-65 — « je recule », « je m'éloigne », « je bats en retraite » en combat
 * (`RETREAT_VERBS_FR`). Sur le plan, le personnage gagne la place libre qui
 * l'éloigne le plus de l'ennemi le plus proche, au plus du mouvement qui lui
 * reste (`placeDeRecul`, `pasDuPjEnCombat`) ; sans plan, ceux qui étaient au
 * contact passent à « proche ». Quitter l'allonge d'un ennemi sans s'être
 * désengagé lui donne une attaque d'opportunité (`opportunitesContreLePj`).
 *
 * Coût : seulement sur une phrase de recul en combat ; les lignes du combat,
 * le plan s'il y en a un (une écriture de la ligne du personnage), puis ce
 * que coûtent les attaques d'opportunité.
 */
async function reculerEnCombat(
  supabase: TypedClient,
  scene: SceneState,
  params: { pcId: string; text: string; lu?: PlanDuLieu | null; vitesse?: number; taille?: Taille; combatId: string; opportunite: { campaignId: string; callerId: string; locale: Locale }; autrement?: { worldId: string } },
): Promise<{ scene: SceneState; faits: string[] }> {
  const rows = await listCombatParticipants(supabase, params.combatId);
  const pj = rows.find((r) => r.entity_id === params.pcId);
  if (!pj) return { scene, faits: [] };
  const at = positionsDuCombat(rows);
  const lu = at[pj.id] ? (params.lu ?? (await planDeLaPiece(supabase, scene))) : null;
  const opportunites = (depart: DepartDuPj, apres: SceneState) =>
    opportunitesContreLePj(supabase, { ...params.opportunite, combatId: params.combatId, pcEntityId: params.pcId, depart, scene: apres });

  if (lu && at[pj.id]) {
    const vitesse = params.vitesse ?? 9;
    const ennemis = rows.filter((r) => r.is_ally !== pj.is_ally && (r.hp_current ?? 0) > 0 && at[r.id]).map((r) => at[r.id]!);
    const dest = placeDeRecul({ places: freePlaces(lu.plan, at, pj.id), depuis: at[pj.id]!, ennemis, portee: vitesse });
    if (!dest) return { scene, faits: ["Le personnage ne trouve pas où reculer."] };
    // V4-91 : le sol du lieu ralentit aussi le recul ; une panne le laisse ordinaire.
    let lieuDifficile = false;
    if (params.autrement) {
      try {
        lieuDifficile = await solDifficileDuLieu(supabase, { scene, exposure: lu.exposure, worldId: params.autrement.worldId, campaignId: params.opportunite.campaignId });
      } catch (e) {
        console.error("Sol du lieu illisible pour le coût du pas", scene.locationId, e);
      }
    }
    const pas = await pasDuPjEnCombat(supabase, { combatId: params.combatId, rows, plan: lu.plan, dest, vitesse, taille: params.taille, pcId: params.pcId, campaignId: params.opportunite.campaignId, lieuDifficile });
    if (pas?.immobile) return { scene, faits: [`Le personnage ne peut pas reculer (${pas.immobile.toLowerCase()} : Vitesse 0).`] };
    if (pas?.mur) return { scene, faits: [`${pas.mur} bloque le passage : le personnage ne peut pas reculer par là.`] };
    if (!pas || pas.metres === 0) return { scene, faits: pas && pas.reste <= 0 ? ["Le personnage a déjà fait tout son mouvement ce tour-ci."] : ["Le personnage ne trouve pas où reculer."] };
    const next = zonesDepuis(scene, rows, { ...at, ...pas.suivent, [pj.id]: pas.point }, pas.point);
    return { scene: next, faits: [`Le personnage recule${pas.traines ? ` en traînant ${pas.traines.join(", ")}` : ""} (${String(pas.metres).replace(".", ",")} m).`, ...(await opportunites({ kind: "plan", avant: at[pj.id]!, apres: pas.point, at: { ...at, ...pas.suivent }, trajet: walkPath(lu.plan, at[pj.id]!, pas.point) }, next))] };
  }

  // Sans plan : ceux du combat qui étaient au contact passent à « proche » (un familier suit son maître).
  // V4-68 : empoigné, il ne recule pas ; ceux qu'il empoigne le suivent (il les traîne), et restent à son contact.
  const etatsPj = (Array.isArray(pj.conditions) ? pj.conditions.filter((c): c is string => typeof c === "string") : []).map(cleDEtat);
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.opportunite.campaignId);
  const immobile = interditParEtats(profilDEtats({ conditions: etatsPj.map((key) => ({ key, sourceId: null })), definitions }), "movement", EMPTY_TURN_BUDGET);
  if (immobile) return { scene, faits: [`Le personnage ne peut pas reculer (${(immobile === "effect" ? "un effet" : nomDEtat(immobile, definitions)).toLowerCase()} : Vitesse 0).`] };
  const tenus = new Set(
    (await empoignadesTenues(supabase, { campaignId: params.opportunite.campaignId, lignes: rows }))
      .filter((x) => x.sourceId === pj.id)
      .flatMap((x) => rows.find((r) => r.id === x.cibleId)?.entity_id ?? [])
  );
  const duCombat = new Set(rows.flatMap((r) => (r.entity_id && r.entity_id !== params.pcId && !tenus.has(r.entity_id) ? [r.entity_id] : [])));
  const avant = new Map(scene.present.map((p) => [p.entityId, p.zone] as const));
  const quittes = scene.present.filter((p) => duCombat.has(p.entityId) && p.zone === "engaged" && p.disposition !== "familier");
  if (quittes.length === 0) return { scene, faits: ["Le personnage recule : personne n'était à son contact."] };
  const ids = new Set(quittes.map((p) => p.entityId));
  const next: SceneState = { ...scene, present: scene.present.map((p) => (ids.has(p.entityId) ? { ...p, zone: "near" } : p)) };
  const noms = rows.filter((r) => r.entity_id && ids.has(r.entity_id)).map((r) => r.label);
  return {
    scene: next,
    faits: [`Le personnage recule : il n'est plus au contact de ${noms.join(", ")}.`, ...(await opportunites({ kind: "zones", avant, apres: new Map(next.present.map((p) => [p.entityId, p.zone] as const)) }, next))],
  };
}

type LigneDeCombat = Awaited<ReturnType<typeof listCombatParticipants>>[number];

/** Les places des participants posés, par identifiant de ligne. */
export function positionsDuCombat(rows: readonly LigneDeCombat[]): Record<string, Point> {
  const at: Record<string, Point> = {};
  for (const r of rows) if (r.pos_x !== null && r.pos_y !== null) at[r.id] = { x: Number(r.pos_x), y: Number(r.pos_y) };
  return at;
}

/** Les zones des présents relues depuis la place du personnage (c'est d'elles que dépend une attaque au contact). */
export function zonesDepuis(scene: SceneState, rows: readonly LigneDeCombat[], at: Record<string, Point>, pc: Point): SceneState {
  const zoneDe = new Map(rows.filter((r) => r.entity_id && at[r.id]).map((r) => [r.entity_id!, zoneFromDistance(distance(at[r.id]!, pc))]));
  return { ...scene, present: scene.present.map((p) => (zoneDe.has(p.entityId) ? { ...p, zone: zoneDe.get(p.entityId)! } : p)) };
}

/**
 * V3.2-127 — Un pas du personnage en combat vers `dest`, au plus du mouvement
 * qui lui reste ce round : le compte de tour de sa ligne (`turn_usage`, daté
 * comme le reste de l'économie d'action, ADR 0076) garde ce qu'il a déjà
 * parcouru, au toucher du plan comme par une phrase. En solo, le round avance
 * après le tour des PNJ : le mouvement revient alors. Une seule écriture, la
 * place et le compte ensemble. `null` si le personnage n'est pas posé.
 */
export async function pasDuPjEnCombat(
  supabase: TypedClient,
  params: {
    combatId: string;
    rows: readonly LigneDeCombat[];
    plan: SpacePlan;
    dest: Point;
    vitesse: number;
    taille?: Taille;
    pcId: string;
    /** V4-124 : la partie, pour lire ses états sur leurs fiches. */
    campaignId?: string;
    /** V4-91 : comment il bouge (grimper, nager, voler) et ses vitesses spéciales, en mètres ; à pied par défaut. */
    allure?: { mode: ModeDeDeplacement; vitesses: Allure["vitesses"] };
    /** V4-91 : le sol du lieu est difficile (`solDifficileDuLieu`). */
    lieuDifficile?: boolean;
    /** V4-132 (règles 2014) : « prudemment », à la moitié de sa Vitesse : chaque mètre en coûte deux, pas de jet dans les chausse-trappes ni les billes. */
    prudent?: boolean;
  },
): Promise<{ /** V4-132 : les zones où il est entré pendant ce pas (dégâts, états, traversée prudente). */ frappes?: string[]; /** V4-132 : une zone l'a retenu (Vitesse 0) là où il y est entré. */ retenu?: true; point: Point; /** La distance parcourue. */ metres: number; /** V4-91 : le mouvement dépensé (terrain, allure). */ cout: number; reached: boolean; reste: number; immobile?: string; /** V4-179 : le mur qui bloque le passage sur son pas. */ mur?: string; traines?: string[]; /** Les places de ceux qu'il traîne. */ suivent?: Record<string, Point>; /** V4-187 : les gaz que sa Bourrasque disperse à sa nouvelle place. */ disperses?: string[] } | null> {
  const pj = params.rows.find((r) => r.entity_id === params.pcId);
  const at = positionsDuCombat(params.rows);
  if (!pj || !at[pj.id]) return null;
  // V4-68 : Vitesse 0 (empoigné, entravé…) : il ne bouge pas.
  const etatsPj = (Array.isArray(pj.conditions) ? pj.conditions.filter((c): c is string => typeof c === "string") : []).map(cleDEtat);
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.campaignId);
  const immobile = interditParEtats(profilDEtats({ conditions: etatsPj.map((key) => ({ key, sourceId: null })), definitions }), "movement", EMPTY_TURN_BUDGET);
  if (immobile) return { point: at[pj.id]!, metres: 0, cout: 0, reached: false, reste: 0, immobile: immobile === "effect" ? "un effet" : nomDEtat(immobile, definitions) };
  // V4-91 : la vitesse de l'allure (escalade, nage, vol) s'il en a une ; V4-119 : Ralenti (botte Ralentissement), 3 m de moins, sans cumul.
  const mode = params.allure?.mode ?? "marche";
  const vitessesSpeciales = params.allure?.vitesses ?? {};
  const vitesse = vitesseRalentie(vitesseDeLAllure({ mode, aTerre: false, traine: false, vitesses: vitessesSpeciales }, params.vitesse), Array.isArray(pj.conditions) ? pj.conditions.filter((c): c is string => typeof c === "string") : []);
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat) return null;
  const ordre = orderParticipants(params.rows as LigneDeCombat[]);
  const stamp = ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, Math.max(0, ordre.findIndex((o) => o.id === pj.id)));
  const lu = zTurnUsage.safeParse(pj.turn_usage);
  const usage = lu.success ? lu.data : EMPTY_TURN_USAGE;
  // V4-188 : au tour neuf, en selle d'une monture contrôlée, il va à la vitesse de sa monture.
  const budget = mouvementEnSelle(budgetForTurn(usage.budget, stamp), etatsPj, usage.budget?.at !== stamp);
  const reste = Math.max(0, vitesse + (budget.extraMovement ?? 0) - (budget.moved ?? 0));
  // V4-68 : à terre, il rampe ; s'il traîne sa prise (empoignée par lui), elle le ralentit : chaque mètre en coûte un de plus, pour chacun.
  const prises = (await empoignadesTenues(supabase, { campaignId: combat.campaign_id, lignes: params.rows })).filter((x) => x.sourceId === pj.id);
  const traines = prises.flatMap((x) => {
    const r = params.rows.find((l) => l.id === x.cibleId);
    return r && at[r.id] ? [r] : [];
  });
  const fiches = traines.length > 0 ? await listBlocksByTypesForEntities(supabase, traines.flatMap((r) => (r.entity_id ? [r.entity_id] : [])), ["statblock"]) : [];
  const tailleDuTraine = (r: LigneDeCombat) => {
    const bloc = fiches.find((b) => b.entity_id === r.entity_id);
    const size = bloc && typeof bloc.data === "object" && bloc.data !== null && !Array.isArray(bloc.data) ? bloc.data.size : undefined;
    return tailleDe(typeof size === "string" ? size : null);
  };
  const ralentit = traines.some((r) => vitesseEnTrainant(vitesse, params.taille ?? TAILLE_PJ_PAR_DEFAUT, tailleDuTraine(r)) < vitesse);
  // V4-91 : chaque mètre coûte un mètre de plus par gêne (ramper, traîner sa prise, grimper ou nager sans la vitesse),
  // et double en terrain difficile (zones, sol du lieu, espace d'une autre créature) ; un ennemi de sa taille barre le passage.
  const allure: Allure = { mode, aTerre: etatsPj.includes("prone"), traine: ralentit, vitesses: vitessesSpeciales };
  const vole = mode === "vol" && (vitessesSpeciales.fly ?? 0) > 0;
  const terrain = params.campaignId
    ? await terrainDuPjEnCombat(supabase, { campaignId: params.campaignId, combatId: params.combatId, rows: params.rows, pj, at, taille: params.taille ?? TAILLE_PJ_PAR_DEFAUT, allure, lieuDifficile: !vole && (params.lieuDifficile ?? false), vers: params.dest })
    : { surcout: surcoutDeLAllure(allure) };
  // En vol, il passe au-dessus des meubles.
  const planDuPas = vole ? { ...params.plan, furniture: [] } : params.plan;
  // V4-132 (règles 2014) : prudent, il ne va qu'à la moitié de ce qui lui reste, et chaque mètre en coûte deux.
  const facteur = params.prudent ? FACTEUR_DU_PAS_PRUDENT : 1;
  const trace = stepToward(planDuPas, at, pj.id, params.dest, reste / facteur, terrain);
  const pas = trace ? { ...trace, metres: Math.round(trace.metres * facteur * 100) / 100 } : null;
  if (!pas || pas.metres === 0) return { point: at[pj.id]!, metres: 0, cout: 0, reached: pas?.reached ?? false, reste };
  // V4-179 : un mur qui bloque le passage (Mur de force, Mur de pierre) arrête le pas ; rien n'est lu sans objet de sort posé.
  // V4-181 : le Mur de vent n'arrête que le personnage qui vole ce pas-ci en étant de taille P ou moins, ou sous Forme gazeuse.
  let scene: Awaited<ReturnType<typeof lireLesZones>> | null = null;
  if (params.rows.some((r) => estObjetDeSort(r) && r.pos_x !== null && r.pos_y !== null)) {
    scene = await lireLesZones(supabase, { campaignId: combat.campaign_id, combatId: combat.id, lignes: params.rows, pcEntityIds: new Set([params.pcId]), callerIsGm: true });
    const mur = murQuiBloqueLePas(scene.zones, at[pj.id]!, pas.point, { vole, taille: params.taille ?? TAILLE_PJ_PAR_DEFAUT, etats: etatsPj });
    if (mur) return { point: at[pj.id]!, metres: 0, cout: 0, reached: false, reste, mur: mur.label };
  }
  const depense = spendMovement(budget, pas.metres, vitesse);
  // V4-197 (Fente, esquisse A) : le pas qui le rapproche, lu par une réaction à élan.
  await updateCombatParticipant(supabase, pj.id, { position: pas.point, turnUsage: { ...usage, budget: depense.budget, once: poserDernierPas(usage.once, stamp, pas.metres) } as unknown as Json });
  // V4-132 : les zones où il entre le frappent pendant son pas (chausse-trappes, billes, piège) ; retenu, il s'arrête où il est entré.
  const frappes: string[] = [];
  let retenu = false;
  if (scene && scene.zones.length > 0 && params.campaignId) {
    try {
      const partie = await getCampaignById(supabase, params.campaignId);
      const tenuePar = partie ? await quiTientLaPartie(supabase, partie) : null;
      if (partie && tenuePar) {
        const { zonesAuPas } = await import("@/src/server/services/zonesALaTable");
        let arret: Point | null = null;
        frappes.push(
          ...(await zonesAuPas(supabase, {
            campaignId: params.campaignId,
            worldId: partie.world_id,
            combat,
            lignes: [...params.rows] as CombatParticipantRow[],
            pcEntityIds: new Set([params.pcId]),
            scene,
            moverId: pj.id,
            avant: at[pj.id]!,
            apres: pas.point,
            callerId: tenuePar,
            callerIsGm: true,
            ...(params.prudent ? { prudent: true } : {}),
            retenu: (pt) => {
              arret = pt;
            },
          })),
        );
        if (arret) {
          pas.point = arret;
          pas.reached = false;
          retenu = true;
          await updateCombatParticipant(supabase, pj.id, { position: arret });
        }
      }
    } catch (e) {
      console.error("V4-132 : zones non jouées au pas du personnage", combat.id, e);
    }
  }
  // V4-187 : la Bourrasque suit le personnage : à sa nouvelle place, elle disperse les gaz qu'elle touche (un gaz a un objet de sort posé).
  const disperses: string[] = [];
  const vents = scene ? scene.zones.filter((z) => z.zone.aimed && z.zone.wind?.disperses_gas && z.bearer === params.pcId) : [];
  if (scene && vents.length > 0) {
    for (const vent of vents) {
      try {
        disperses.push(...(await disperserLesGaz(supabase, { campaignId: combat.campaign_id, combat, lignes: params.rows, scene, vent: { ...vent, centre: pas.point }, callerIsGm: true })));
      } catch (e) {
        console.error("V4-187 : dispersion des gaz impossible après le pas du personnage", combat.id, e);
      }
    }
  }
  // V4-187 : à sa nouvelle place, sa Bourrasque éteint aussi les flammes nues : celles du plan (chandelles, chandeliers),
  // et celles que portent les créatures de fiche dans sa ligne (torche, bougie, lampe). Rien n'est lu sans l'une ni l'autre.
  const flammesAuPlan = params.plan.furniture.some((f) => f.light?.open === true);
  const porteurs = params.rows.some((r) => r.entity_id !== null && r.entity_id !== params.pcId);
  // Le vent d'un autre (Bourrasque d'un PNJ, sous concentration) souffle aussi la flamme du personnage qui y entre.
  const ventsDAutrui = params.rows.some((r) => r.id !== pj.id && r.concentration);
  if (params.campaignId && (flammesAuPlan || porteurs || ventsDAutrui)) {
    try {
      const zones = scene ?? (await lireLesZones(supabase, { campaignId: combat.campaign_id, combatId: combat.id, lignes: params.rows, pcEntityIds: new Set([params.pcId]), callerIsGm: true }));
      const siens = zones.zones.filter((z) => z.zone.aimed && z.zone.wind && z.bearer === params.pcId).map((z) => ({ ...z, centre: pas.point }));
      for (const vent of siens) disperses.push(...(await eteindreLesFlammesPortees(supabase, { campaignId: combat.campaign_id, lignes: params.rows, vent, callerIsGm: true })));
      const ligneAuPas = { ...pj, pos_x: pas.point.x, pos_y: pas.point.y };
      for (const vent of zones.zones.filter((z) => z.zone.aimed && z.zone.wind && z.bearer !== params.pcId)) {
        disperses.push(...(await eteindreLesFlammesPortees(supabase, { campaignId: combat.campaign_id, lignes: [ligneAuPas], vent, callerIsGm: true })));
      }
      const sceneDuJeu = flammesAuPlan && siens.length > 0 ? await getSceneState(supabase, params.campaignId) : null;
      const lu = sceneDuJeu ? await planDeLaPiece(supabase, sceneDuJeu) : null;
      const partie = lu ? await getCampaignById(supabase, params.campaignId) : null;
      const callerId = partie ? await quiTientLaPartie(supabase, partie) : null;
      if (sceneDuJeu && lu && callerId) {
        for (const vent of siens) disperses.push(...(await eteindreLesFlammes(supabase, { locationId: sceneDuJeu.locationId, spaceKey: lu.spaceKey, plan: params.plan, vent, callerId, scene: sceneDuJeu })));
      }
    } catch (e) {
      console.error("V4-187 : flammes non soufflées après le pas du personnage", combat.id, e);
    }
  }
  // V4-187 (esquisse A) : sa lanterne sourde regarde dans le sens de son pas.
  try {
    await lanterneSuitLePas(supabase, { campaignId: combat.campaign_id, entityId: params.pcId, de: at[pj.id]!, a: pas.point });
  } catch (e) {
    console.error("V4-187 : lanterne sourde non tournée après le pas du personnage", combat.id, e);
  }
  // Sa prise le suit, à son contact : la place libre la plus proche de là où elle était par rapport à lui.
  const ici = { ...at, [pj.id]: pas.point };
  const suivis: string[] = [];
  const suivent: Record<string, Point> = {};
  // V4-188 : sa monture le porte : elle le suit, à son contact, comme sa prise.
  const selle = lireSelle(etatsPj);
  const monture = selle?.role === "cavalier" ? params.rows.find((l) => l.id === selle.autreId && at[l.id]) : undefined;
  for (const r of monture ? [...traines, monture] : traines) {
    const vise = { x: pas.point.x + (at[r.id]!.x - at[pj.id]!.x), y: pas.point.y + (at[r.id]!.y - at[pj.id]!.y) };
    const place = freePlaces(params.plan, ici, r.id)
      .filter((q) => distance(q, pas.point) <= CONTACT_METRES + 1e-6)
      .sort((a, b) => distance(a, vise) - distance(b, vise))[0];
    if (!place) continue;
    ici[r.id] = place;
    suivent[r.id] = place;
    await updateCombatParticipant(supabase, r.id, { position: place });
    suivis.push(r.label);
  }
  return { point: pas.point, metres: pas.longueur, cout: pas.metres, reached: pas.reached, reste: Math.max(0, reste - pas.metres), ...(frappes.length > 0 ? { frappes } : {}), ...(retenu ? { retenu: true as const } : {}), ...(suivis.length > 0 ? { traines: suivis, suivent } : {}), ...(disperses.length > 0 ? { disperses } : {}) };
}

/**
 * V3.2-127 (ADR 0132) — L'abri que le mobilier de la pièce, et les créatures
 * sur la ligne (demi-abri), donnent à la cible d'une attaque : demi (+2 à la CA), trois quarts (+5) ou total (on ne peut
 * pas la viser). En combat, les positions sont celles des participants ;
 * avant, celles de la scène. `null` quand le plan ou les positions manquent :
 * l'attaque se joue alors comme sans plan.
 *
 * Coût : la scène, les blocs du lieu (la lecture du plan), et en combat les
 * lignes des participants. Une fois par attaque.
 */
export async function abriDeLaCible(
  supabase: TypedClient,
  params: { campaignId: string; actorEntityId: string; targetId: string },
): Promise<{ level: CoverLevel; bonus: number | null; source?: string } | null> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene) return null;
  /** V4-188 : la zone d'une ligne vue du personnage (une ligne sans entité est au contact, comme au tour des PNJ). */
  const zoneDeLEntite = (entityId: string | null | undefined): string | undefined =>
    entityId === null ? "engaged" : entityId === undefined ? undefined : (scene.present ?? []).find((p) => p.entityId === entityId)?.zone;
  let auContact = true;
  let from: Point | null = null;
  let to: Point | null = null;
  // Les autres créatures posées : sur la ligne, elles donnent un demi-abri.
  let autres: Point[] = [];
  if (scene.activeCombatId) {
    const rows = await listCombatParticipants(supabase, scene.activeCombatId);
    const posOf = (r: (typeof rows)[number] | undefined): Point | null =>
      r && r.pos_x !== null && r.pos_y !== null ? { x: Number(r.pos_x), y: Number(r.pos_y) } : null;
    const tireur = rows.find((r) => r.entity_id === params.actorEntityId);
    const cible = params.targetId.startsWith("participant:")
      ? rows.find((r) => r.id === params.targetId.slice("participant:".length))
      : rows.find((r) => `entity:${r.entity_id}` === params.targetId);
    // V4-142 : une créature engloutie n'atteint que celle qui l'a engloutie, et seule celle-ci l'atteint.
    const etatsDe = (r: (typeof rows)[number]) => (Array.isArray(r.conditions) ? r.conditions.filter((c): c is string => typeof c === "string") : []);
    if (tireur && cible && abriTotalDEngloutissement({ id: tireur.id, conditions: etatsDe(tireur) }, { id: cible.id, conditions: etatsDe(cible) })) return { level: "total", bonus: null };
    from = posOf(tireur);
    to = posOf(cible);
    auContact = (zoneDeLEntite(cible?.entity_id) ?? zoneDeLEntite(tireur?.entity_id) ?? "engaged") === "engaged";
    // Une créature à terre (0 PV) ne fait pas écran.
    autres = rows.filter((r) => r !== tireur && r !== cible && r.hp_current !== 0).flatMap((r) => posOf(r) ?? []);
  } else if (params.targetId.startsWith("entity:")) {
    auContact = (zoneDeLEntite(params.targetId.slice("entity:".length)) ?? "engaged") === "engaged";
    const pos = scene.positions;
    if (pos && pos.locationId === scene.locationId && pos.room === pieceCourante(scene)) {
      const cibleId = params.targetId.slice("entity:".length);
      from = pos.at[params.actorEntityId] ?? null;
      to = pos.at[cibleId] ?? null;
      autres = Object.entries(pos.at).filter(([id]) => id !== params.actorEntityId && id !== cibleId).map(([, p]) => p);
    }
  }
  if (!from || !to) {
    // V4-188 : sans positions sur le plan, le combat se joue par zones : le mobilier que la pièce contient
    // (un comptoir, des tonneaux) abrite une cible qui n'est pas au contact. Rien n'est lu au contact.
    return auContact ? null : abriDuLieuSansPlan(supabase, scene);
  }
  const lu = await planDeLaPiece(supabase, scene);
  if (!lu) return null;
  const level = coverBetween(lu.plan, from, to, autres);
  return { level, bonus: coverAcBonus(level) };
}

/**
 * V4-188 — l'abri que la pièce donne, sans positions sur le plan, à une cible
 * qui n'est pas au contact de son attaquant : son mobilier (`features`), son
 * nom, le nom du lieu (`abriSansPlan`). `null` : rien pour s'abriter.
 *
 * Coût : l'entité du lieu et ses blocs du plan. Une fois par attaque (une fois par tour des PNJ).
 */
export async function abriDuLieuSansPlan(supabase: TypedClient, scene: SceneState): Promise<{ level: CoverLevel; bonus: number; source: string } | null> {
  const [lieu] = await listEntitiesByIds(supabase, [scene.locationId]);
  const lu = await planDeLaPiece(supabase, scene);
  const piece = pieceCourante(scene);
  const room = piece && lu ? trouverPiece(piece, lu.rooms) : null;
  return abriSansPlan({ noms: [lieu?.name ?? "", piece ?? ""], elements: room?.features ?? [], auContact: false });
}

/**
 * V4-120 — Qui la zone du sort d'un personnage couvre sur le plan de l'espace :
 * les présents posés (positions du combat, sinon de la scène), alliés compris,
 * et le personnage lui-même s'il se tient dans une zone posée sur un point.
 * Même règle que les PNJ (`areaTargetsInScene`). `null` quand le lanceur ou la
 * cible visée n'est pas posé : la liste reste celle que la phrase nomme.
 *
 * Rend les identifiants des présents (`participant:…`, `entity:…`), la cible
 * visée toujours dedans ; le personnage, sous l'identifiant `casterEntityId`.
 * Coût : la scène, et en combat les lignes des participants. Une fois par sort de zone.
 */
export async function ciblesDeZoneDuPj(
  supabase: TypedClient,
  params: {
    campaignId: string;
    casterEntityId: string;
    aimId: string;
    zone: ZoneDeSort;
    presents: readonly { id: string }[];
    /** V4-197 (Invocation de réplique, Incantation) : la phrase qui lance le sort, et les règles dont l'objet de sort peut servir d'origine. */
    origine?: { phrase: string; regles: readonly string[] };
  },
): Promise<string[] | null> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene) return null;
  const at = new Map<string, Point>();
  let lanceur: Point | null = null;
  if (scene.activeCombatId) {
    const rows = await listCombatParticipants(supabase, scene.activeCombatId);
    for (const r of rows) {
      if (r.pos_x === null || r.pos_y === null) continue;
      const pos = { x: Number(r.pos_x), y: Number(r.pos_y) };
      if (r.entity_id === params.casterEntityId) lanceur = pos;
      // Une créature à terre (0 PV) n'est plus une cible de la zone.
      else if (r.hp_current !== 0 && !estObjetDeSort(r)) at.set(`participant:${r.id}`, pos);
    }
    // V4-197 (Incantation) : « depuis <son objet> » — la zone part de l'objet de sort que la phrase nomme, comme s'il s'y tenait.
    const sienne = rows.find((r) => r.entity_id === params.casterEntityId);
    const objet = params.origine && sienne ? rows.find((r) => estObjetDeSort(r) && r.summoned_by === sienne.id && r.rule_key !== null && params.origine!.regles.includes(r.rule_key) && r.pos_x !== null && r.pos_y !== null && origineNommee(params.origine!.phrase, r.label)) : undefined;
    if (objet) lanceur = { x: Number(objet.pos_x), y: Number(objet.pos_y) };
  } else {
    const pos = scene.positions;
    if (!pos || pos.locationId !== scene.locationId || pos.room !== pieceCourante(scene)) return null;
    lanceur = pos.at[params.casterEntityId] ?? null;
    for (const [id, p] of Object.entries(pos.at)) if (id !== params.casterEntityId) at.set(`entity:${id}`, p);
  }
  const vise = at.get(params.aimId) ?? null;
  if (!lanceur || !vise) return null;
  const autres = params.presents.flatMap((p) => {
    const pos = at.get(p.id);
    return pos ? [{ id: p.id, pos, ennemi: true, zone: "engaged" as const }] : [];
  });
  return areaTargetsInScene({ zone: params.zone, lanceur: { id: params.casterEntityId, pos: lanceur }, cible: { id: params.aimId, pos: vise }, autres, lanceurDedans: true });
}

/**
 * V4-181 — en solo, un mur que les sorts ne traversent pas (Mur prismatique), ou qui bloque tout (Mur de force),
 * entre le lanceur et la cible du sort : son nom, ou `null`. Coût : les lignes du combat en cours ; les effets
 * seulement si un objet de sort est posé. V4-184 : une cible engloutie (ou sur le plan éthéré), ou un lanceur
 * englouti par une autre créature, ne s'atteint pas : le nom de la cible, sans plan aussi.
 */
export async function murQuiArreteLeSortSolo(
  supabase: TypedClient,
  params: { campaignId: string; actorEntityId: string; targetId: string },
): Promise<string | null> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene?.activeCombatId) return null;
  const rows = await listCombatParticipants(supabase, scene.activeCombatId);
  const tireur = rows.find((r) => r.entity_id === params.actorEntityId);
  const cible = params.targetId.startsWith("participant:") ? rows.find((r) => r.id === params.targetId.slice("participant:".length)) : rows.find((r) => `entity:${r.entity_id}` === params.targetId);
  // V4-184 : une créature engloutie (ou passée sur le plan éthéré) n'est atteinte par aucun sort du dehors, ni ne l'atteint.
  const etatsDe = (r: (typeof rows)[number]) => (Array.isArray(r.conditions) ? r.conditions.filter((c): c is string => typeof c === "string") : []);
  if (tireur && cible && abriTotalDEngloutissement({ id: tireur.id, conditions: etatsDe(tireur) }, { id: cible.id, conditions: etatsDe(cible) })) return cible.label;
  if (!tireur || !cible || tireur.pos_x === null || tireur.pos_y === null || cible.pos_x === null || cible.pos_y === null) return null;
  const { murEntreLesLignes } = await import("@/src/server/services/zonesLecture");
  const mur = await murEntreLesLignes(supabase, {
    campaignId: params.campaignId,
    combatId: scene.activeCombatId,
    lignes: rows,
    pcEntityIds: new Set([params.actorEntityId]),
    callerIsGm: true,
    de: { x: Number(tireur.pos_x), y: Number(tireur.pos_y) },
    vers: { x: Number(cible.pos_x), y: Number(cible.pos_y) },
    sort: true,
  });
  return mur && mur.bonus === null ? mur.label : null;
}

/**
 * V4-181 — en solo, un mur qui arrête le tir du personnage vers la cible (Mur de vent : une flèche ordinaire ;
 * Mur prismatique : un tir non magique tant que la rouge tient, magique tant que l'orange tient) : son nom, ou
 * `null`. Coût : les lignes du combat en cours ; les effets seulement si un objet de sort est posé.
 */
export async function murQuiArreteLeTirSolo(
  supabase: TypedClient,
  params: { campaignId: string; actorEntityId: string; targetId: string; tir: { projectile: boolean; magique: boolean } },
): Promise<string | null> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene?.activeCombatId) return null;
  const rows = await listCombatParticipants(supabase, scene.activeCombatId);
  const tireur = rows.find((r) => r.entity_id === params.actorEntityId);
  const cible = params.targetId.startsWith("participant:") ? rows.find((r) => r.id === params.targetId.slice("participant:".length)) : rows.find((r) => `entity:${r.entity_id}` === params.targetId);
  if (!tireur || !cible || tireur.pos_x === null || tireur.pos_y === null || cible.pos_x === null || cible.pos_y === null) return null;
  const { murQuiDevieEntreLesLignes } = await import("@/src/server/services/zonesLecture");
  return murQuiDevieEntreLesLignes(supabase, {
    campaignId: params.campaignId,
    combatId: scene.activeCombatId,
    lignes: rows,
    pcEntityIds: new Set([params.actorEntityId]),
    callerIsGm: true,
    de: { x: Number(tireur.pos_x), y: Number(tireur.pos_y) },
    vers: { x: Number(cible.pos_x), y: Number(cible.pos_y) },
    tir: params.tir,
  });
}
