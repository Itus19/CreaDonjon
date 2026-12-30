import "server-only";
import { lanterneSuitLePas } from "@/src/server/services/lanterneAuPas";
import { lePartenaireSuit, profilDeLaLigne, selleApresUnePoussee } from "@/src/server/services/selleALaTable";
import { z } from "zod";
import type { Taille } from "@/src/core/rules/tailles";
import { hauteurEnVol, MARQUE_SUSPENDU } from "@/src/core/rules/enVol";
import { sousFormeGazeuse } from "@/src/core/rules/formeGazeuse";
import { randomUUID } from "node:crypto";
import { insertSaveRequest } from "@/src/server/repos/saveRequests";
import type { SaveRequestEffect } from "@/src/core/rules/saveRequest";
import { coutDuPas, murQuiBloqueLePas, type Passant } from "@/src/core/rules/zones";
import { lireObstacles, terrainDifficilePeint } from "@/src/server/services/obstaclesDuCombat";
import { auDessusDuVide, metresSurLesCases, obstaclesSousLeSaut, traceDElan, traverseLeVide, type Obstacle } from "@/src/core/rules/obstaclesDuCombat";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { distance, feetToPlanMetres, type Point } from "@/src/core/rules/geometry";
import { getCombatById, getCombatParticipantById, listCombatParticipants, listPlayerCombatViewRows, setOwnPosition, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { approcheDeSaPeur } from "@/src/server/services/peurEtApproche";
import { getClaimedCharacterEntityId, getCampaignById } from "@/src/server/repos/campaigns";
import { parseTableSettings, planVisibleAuxJoueuses } from "@/src/core/campaigns/tableSettings";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { piegesAuPas } from "@/src/server/services/piegesAuPas";
import { immunitesDesLignesAvecEtats } from "@/src/server/services/combatAuras";
import { vitesseDesAurasPour } from "@/src/server/services/combatAuras";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { poserLeDernierPasDe, spendMovementFor, spendSpellObjectMovement } from "@/src/server/services/turnBudgetWrite";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { cleTeleportHorsCombat, poserDepart } from "@/src/core/rules/departDeTeleportation";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { recomputeMasking } from "@/src/server/services/combatPerception";
import { proposerOpportunitesALaTable } from "@/src/server/services/opportunitesTable";
import type { Locale } from "@/src/i18n/request";
import { vitesseRalentie } from "@/src/core/rules/weaponMastery";
import { getCampaign } from "@/src/server/services/campaigns";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { applySignedEngineChange, cleDesJetons, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { lirePlacement } from "@/src/server/services/jetonsDeDeplacement";
import { typeDeLaLigne } from "@/src/server/services/typesDesSources";
import { serverRng } from "@/src/server/services/rng";
import { targetSaveBonus } from "@/src/server/services/participantSave";
import { apparitionDesZonesDeLObjet, zonesAuPas } from "@/src/server/services/zonesALaTable";
import { disperserLesGaz, eteindreLesFlammesPortees } from "@/src/server/services/souffleDuVent";
import { effetsDuCombat, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { horsDeLaLaisse, MARQUE_EN_LAISSE } from "@/src/core/rules/laisse";
import { passageDuPortail, portailsSousLePas } from "@/src/core/rules/portail";
import { emporterAvecLeMoine } from "@/src/server/services/porteParLeVent";
import { campDeLaLigne, coutDuPasPour, lireLesZones, type ScèneDesZones } from "@/src/server/services/zonesLecture";
import { DD_ATTERRISSAGE_DIFFICILE, DD_OBSTACLE_BAS, METRES_D_ELAN, espaceDifficilePour, FACTEUR_DU_PAS_PRUDENT, rayonDeLEspace, sautALaTable, surcoutDeLAllure, vitesseDeLAllure, type Allure } from "@/src/core/rules/deplacement";
import { facteurDesZonesPour } from "@/src/server/services/deplacementSolo";
import { turnUsageOf } from "@/src/core/rules/rollWindow";
import { cleDEtat } from "@/src/core/rules/etats";
import { lancerUnDeDeBonus } from "@/src/core/dice/roll";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-181 — ce qu'un mur qui n'arrête que certains (Mur de vent) sait du pas posé à la main : ses états
 * (Forme gazeuse). V4-186 : et s'il vole ce pas-ci (allure « vol » ou jeton en l'air, marque `en_vol`), avec sa taille.
 */
function passantDe(etats: unknown, vol?: { vole: boolean; taille: Taille | null }): Passant {
  return {
    etats: (Array.isArray(etats) ? etats.filter((c): c is string => typeof c === "string") : []).map(cleDEtat),
    ...(vol?.vole ? { vole: true, ...(vol.taille ? { taille: vol.taille } : {}) } : {}),
  };
}

export type MoveResult =
  | {
      ok: true;
      participantId: string;
      position: Point | null;
      /** Le mouvement du tour, quand le déplacement a eu lieu pendant le tour d'un PJ ; jamais bloquant. */
      movement: { moved: number; speed: number; over: boolean } | null;
    }
  | {
      ok: false;
      reason: "not_found" | "ended" | "no_character" | "not_yours" | "refused" | /** V4-107 : l'objet de sort irait plus loin que son pas. */ "too_far" | /** V4-182 */ "no_fly" | /** V4-247 (Duel forcé) : le pas sortirait de la laisse (`portee`, ses mètres). */ "leashed" | "jump_too_far" | "void" | "jump_blocked" | "no_run_up" | /** V4-179 : le pas d'une joueuse traverse un mur qui bloque le passage. */ "wall";
      /** V4-182 : la portée du saut refusé, en mètres. */
      portee?: number;
    };

/** V4-182 (esquisse A) : comment le jeton bouge, choisi dans la capsule du tour. */
export type AllureDuPas = "marche" | "escalade" | "nage" | "vol";
export type SautDuPas = { genre: "longueur" | "hauteur"; elan: boolean };

const NOMS_D_ALLURE: Record<Exclude<AllureDuPas, "marche">, string> = { escalade: "en grimpant", nage: "à la nage", vol: "en volant" };

const arrondi = (n: number) => Math.round(n * 2) / 2;

/** V4-182 : ce que le pas lit du budget du tour (le reste ne compte pas ici). */
const zBudgetDuPas = z.object({ at: z.string(), moved: z.number().optional(), extraMovement: z.number().optional() }).passthrough();

/** V4-182 : les vitesses d'escalade, de nage et de vol de la fiche, en mètres du plan ; absentes sans elles. */
export function vitessesSpecialesEnMetres(sheet: { speeds: Partial<Record<"climb" | "swim" | "fly", { value: number } | undefined>> }): Allure["vitesses"] {
  const v: Allure["vitesses"] = {};
  for (const k of ["climb", "swim", "fly"] as const) {
    const s = sheet.speeds[k];
    if (s && s.value > 0) v[k] = feetToPlanMetres(s.value);
  }
  return v;
}
const libellePosition = (p: Point | null) => (p ? `(${arrondi(p.x)} ; ${arrondi(p.y)})` : "retiré du plan");

/**
 * V3.1-169 (ADR 0077) — déplacer un jeton sur le plan. Le MJ déplace tout le
 * monde, et peut retirer un jeton (`null`) ; une joueuse, son seul PJ, par
 * `public.set_own_position` qui refait les vérifications. Chaque déplacement
 * est journalisé (annulable par le MJ). Pendant le tour d'un PJ, la distance
 * parcourue dépense son mouvement (ADR 0076) : un dépassement est signalé,
 * jamais bloqué. La première pose d'un jeton ne coûte rien.
 *
 * Coût (QUOTAS) : une lecture du combat et du participant, une écriture, une
 * ligne de journal ; pendant le tour d'un PJ seulement, une fiche et le
 * compte de tour en plus. V4-182 : les cases peintes, lues une fois par pas
 * en combat (le vide se refuse avant d'écrire).
 */
/**
 * V4-91 — les espaces des autres créatures non alliées posées, en terrain
 * difficile pour celle qui bouge (SRD : « L'espace d'une autre créature est
 * considéré pour vous comme Terrain difficile, sauf si elle est votre alliée »).
 * `undefined` s'il n'y en a aucune.
 */
function espacesTraverses(lignes: readonly CombatParticipantRow[], bouge: CombatParticipantRow, pcIds: ReadonlySet<string>): ((p: Point) => boolean) | undefined {
  const camp = campDeLaLigne(bouge, pcIds);
  const autres = lignes.flatMap((l) =>
    l.id !== bouge.id && l.pos_x !== null && l.pos_y !== null && !estObjetDeSort(l) && espaceDifficilePour({ autre: "medium", allie: campDeLaLigne(l, pcIds) === camp })
      ? [{ x: Number(l.pos_x), y: Number(l.pos_y) }]
      : [],
  );
  if (autres.length === 0) return undefined;
  const r = rayonDeLEspace("medium");
  return (p) => autres.some((a) => distance(a, p) < r - 1e-9);
}

export async function moveParticipant(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; userId: string; participantId: string; position: Point | null; locale: Locale; allure?: AllureDuPas; saut?: SautDuPas; prudent?: boolean },
): Promise<MoveResult> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status === "ended" || combat.status === "draft") return { ok: false, reason: "ended" };

  const access = await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.participantId });
  const callerIsGm = access === "ok";

  let before: Point | null;
  let entityId: string | null;
  let label: string;
  /** V4-119 : ses états, pour Ralenti. */
  let etats: unknown;
  /** V4-107 : un objet de sort (l'Arme spirituelle), compté au tour de son lanceur. */
  let objetDeSort = false;
  /** Le pas de l'objet déjà compté (joueuse), pour ne pas le compter deux fois. */
  let objetCompte: { moved: number; speed: number; over: boolean } | null | undefined;
  let written: { before: unknown; after: unknown };
  /** V4-108 : le PJ de la joueuse (ses propres écritures, directes). */
  let mine: string | null = null;
  /** V4-182 : la fiche du PJ, lue AVANT d'écrire quand l'allure ou le saut se vérifient (et reprise ensuite). */
  let ficheLue: Awaited<ReturnType<typeof resolveCharacterActionContext>> | undefined;
  // Assigné dans `verifierLaManiere` : l'assertion garde le type entier (TypeScript ne suit pas l'affectation dans la fonction).
  let sautCompte = null as { cout: number; elan: boolean; portee: number } | null;
  // V4-182 (esquisse A) : un jeton en l'air (marque `en_vol`) vole, quelle que soit la pastille ; « Marcher » le pose d'abord.
  /** V4-132 (règles 2014) : un pas prudent, à la moitié de sa Vitesse ; pas un saut. */
  const prudent = params.prudent === true && !params.saut;
  let autrement: Exclude<AllureDuPas, "marche"> | null = params.allure !== undefined && params.allure !== "marche" ? params.allure : null;
  /** V4-195 (Lévitation) : suspendue en l'air, elle passe au-dessus du vide peint. */
  let suspendue = false;
  const enLAir = (c: unknown) => {
    // V4-195 (Lévitation) : suspendue, elle ne vole pas : elle avance en prenant appui, comme si elle grimpait.
    if (Array.isArray(c) && c.includes(MARQUE_SUSPENDU) && hauteurEnVol(c) !== null) suspendue = true;
    if (autrement === null && !params.saut && hauteurEnVol(c) !== null) autrement = suspendue ? "escalade" : "vol";
  };
  /**
   * V4-182 — avant d'écrire : voler demande une vitesse de vol ; un saut ne va pas au-delà de sa portée.
   * Seulement pendant le tour de ce PJ (le budget du tour dit ce qu'il a déjà couru, pour l'élan).
   */
  /** V4-182 : les cases peintes, lues une fois (avant d'écrire pour le vide, puis pour le coût du pas). */
  let obstaclesLus: Obstacle[] | undefined;
  /** V4-182 : la place devant le premier obstacle bas sauté (Athlétisme DD 10 raté : le jeton y revient). */
  let retourDevantLObstacle = null as Point | null;
  const obstaclesDuPlan = async () => (obstaclesLus ??= await lireObstacles(supabase, combat.id));
  const verifierLaManiere = async (avant: Point | null, entite: string | null, budgetBrut: unknown): Promise<MoveResult | null> => {
    // V4-182 (esquisse A) : le vide peint ne se traverse ni ne se gagne à pied ; un saut ne peut pas y retomber.
    if (avant && params.position && combat.status === "running" && autrement !== "vol" && !suspendue) {
      const obstacles = await obstaclesDuPlan();
      if (params.saut ? auDessusDuVide(obstacles, params.position) : traverseLeVide(obstacles, avant, params.position)) return { ok: false, reason: "void" };
      // V4-182 (esquisse A) : un obstacle haut peint ne se saute pas ; un bas demandera Athlétisme DD 10 (après le saut).
      if (params.saut) {
        const sous = obstaclesSousLeSaut(obstacles, avant, params.position);
        if (sous.haut) return { ok: false, reason: "jump_blocked" };
        retourDevantLObstacle = sous.retour;
      }
    }
    if ((autrement !== "vol" && !params.saut) || !avant || !params.position || !entite || combat.status !== "running") return null;
    ficheLue = await resolveCharacterActionContext(supabase, entite, params.campaignId, params.locale);
    if (!ficheLue) return null;
    const vitesses = vitessesSpecialesEnMetres(ficheLue.sheet);
    if (autrement === "vol" && !vitesses.fly) return { ok: false, reason: "no_fly" };
    if (!params.saut) return null;
    const lu = zBudgetDuPas.safeParse(budgetBrut);
    const dejaParcouru = lu.success && lu.data.at === `${combat.round}:${combat.turn_index}` ? (lu.data.moved ?? 0) : 0;
    const vitesse = feetToPlanMetres(ficheLue.sheet.speed.value) + (lu.success && lu.data.at === `${combat.round}:${combat.turn_index}` ? (lu.data.extraMovement ?? 0) : 0);
    const r = sautALaTable({ saut: ficheLue.sheet.jump, genre: params.saut.genre, demandeElan: params.saut.elan, dejaParcouru, reste: Math.max(0, vitesse - dejaParcouru), horizontal: distance(avant, params.position) });
    if (!r.ok) return { ok: false, reason: "jump_too_far", portee: r.portee };
    // V4-182 (esquisse A, élan) : un élan payé (moins de 3 m courus ce tour) se court sur 3 m libres derrière le jeton.
    if (r.elan && dejaParcouru < METRES_D_ELAN - 1e-9) {
      const lignes = callerIsGm ? await listCombatParticipants(supabase, combat.id) : ((await listPlayerCombatViewRows(supabase, combat.id)) ?? []);
      const autres = lignes.filter((l) => l.id !== params.participantId && l.pos_x != null && l.pos_y != null).map((l) => ({ x: Number(l.pos_x), y: Number(l.pos_y) }));
      if (!traceDElan({ obstacles: await obstaclesDuPlan(), autres, depart: avant, vers: params.position }).libre) return { ok: false, reason: "no_run_up" };
    }
    sautCompte = r;
    return null;
  };

  if (callerIsGm) {
    const row = await getCombatParticipantById(supabase, params.participantId);
    if (!row || row.combat_id !== combat.id) return { ok: false, reason: "not_found" };
    before = row.pos_x !== null && row.pos_y !== null ? { x: Number(row.pos_x), y: Number(row.pos_y) } : null;
    entityId = row.entity_id;
    label = row.label;
    etats = row.conditions;
    enLAir(etats);
    objetDeSort = estObjetDeSort(row);
    // L'objet de sort (l'Arme spirituelle) flotte : ni vide, ni allure.
    const refus = objetDeSort ? null : await verifierLaManiere(before, entityId, turnUsageOf(row.turn_usage).budget);
    if (refus) return refus;
    const after = await updateCombatParticipant(supabase, row.id, { position: params.position });
    written = { before: row, after };
  } else {
    if (!params.position) return { ok: false, reason: "refused" };
    // V4-174 : plan caché aux joueuses à distance, elles ne posent pas non plus leur jeton (le MJ le fait).
    const campagne = await getCampaignById(supabase, params.campaignId);
    if (!campagne || !planVisibleAuxJoueuses(parseTableSettings(campagne.table_settings))) return { ok: false, reason: "refused" };
    mine = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    if (!mine) return { ok: false, reason: "no_character" };
    // La joueuse ne lit pas `combat_participants` : elle trouve son jeton dans sa vue filtrée.
    const rows = await listPlayerCombatViewRows(supabase, combat.id);
    const row = rows?.find((r) => r.id === params.participantId);
    if (!row) return { ok: false, reason: "not_found" };
    // Son PJ, ou (V3.1-183) la créature qu'elle pilote ; la base le revérifie (`set_own_position`).
    if (row.side !== "ally" || (row.entity_id !== mine && row.mine !== true)) return { ok: false, reason: "not_yours" };
    before = row.pos_x != null && row.pos_y != null ? { x: Number(row.pos_x), y: Number(row.pos_y) } : null;
    entityId = row.entity_id;
    label = row.label;
    etats = row.conditions;
    enLAir(etats);
    objetDeSort = row.spell_object === true;
    const refus = objetDeSort ? null : await verifierLaManiere(before, entityId, row.budget);
    if (refus) return refus;
    // V4-107 : la joueuse ne mène pas son Arme spirituelle plus loin que son pas ; compté AVANT d'écrire la position.
    if (objetDeSort && before && combat.status === "running") {
      const pas = await spendSpellObjectMovement(supabase, { campaignId: params.campaignId, participantId: row.id, metres: distance(before, params.position), callerIsGm: false, bloquer: true });
      if (pas?.over) return { ok: false, reason: "too_far" };
      objetCompte = pas;
    }
    // V4-179 : un mur qui bloque le passage (Mur de force, Mur de pierre) arrête le pas d'une joueuse, lu AVANT d'écrire.
    // Rien n'est lu sans objet de sort posé (le cas courant) ; le MJ, lui, déplace librement (le journal le signale).
    if (!objetDeSort && before && combat.status === "running" && (rows ?? []).some((r) => r.spell_object === true && r.pos_x != null && r.pos_y != null)) {
      const pcIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
      const lignes = await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
      const scene = await lireLesZones(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes, pcEntityIds: pcIds, callerIsGm: false });
      // V4-186 : le Mur de vent arrête son pas en vol s'il est de taille P ou moins (la taille de sa fiche, lue pour le vol).
      const taille = ficheLue ? ficheLue.sheet.size.value : null;
      if (murQuiBloqueLePas(scene.zones, before, params.position, passantDe(etats, { vole: autrement === "vol", taille }))) return { ok: false, reason: "wall" };
    }
    // V4-247 (Duel forcé) : en laisse, son pas ne l'éloigne pas volontairement de sa source au-delà de la laisse.
    // Lu seulement quand sa ligne porte la marque (les lignes et les effets du combat).
    if (!objetDeSort && before && combat.status === "running" && Array.isArray(etats) && etats.includes(MARQUE_EN_LAISSE)) {
      const pcIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
      const lignes = await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
      const effets = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIds, callerIsGm: false });
      const moi = lignes.find((l) => l.id === row.id);
      const porteur = moi ? porteurDeLaLigne(moi, pcIds) : null;
      for (const e of effets) {
        if (e.laisse === undefined || e.bearer !== porteur) continue;
        const source = lignes.find((l) => porteurDeLaLigne(l, pcIds) === e.source || `participant:${l.id}` === e.source);
        const ancre = source && source.pos_x !== null && source.pos_y !== null ? { x: Number(source.pos_x), y: Number(source.pos_y) } : null;
        if (ancre && horsDeLaLaisse(before, params.position, ancre, e.laisse)) return { ok: false, reason: "leashed", portee: e.laisse };
      }
    }
    const r = await setOwnPosition(supabase, { participantId: row.id, x: params.position.x, y: params.position.y });
    if (!r) return { ok: false, reason: "refused" };
    written = r;
  }

  // V4-108 (D5, D6) : les zones qui durent du combat, lues une fois après l'écriture (terrain difficile, entrées).
  // Une panne n'annule pas le déplacement : le pas se compte alors à plat, et le MJ résout la zone à la main.
  let zones: { scene: ScèneDesZones; lignes: CombatParticipantRow[]; pcIds: Set<string>; worldId: string } | null = null;
  if (params.position && combat.status === "running") {
    try {
      const campagne = await getCampaign(supabase, params.campaignId);
      const pcIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
      const lignes = callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
      if (campagne) zones = { scene: await lireLesZones(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes, pcEntityIds: pcIds, callerIsGm }), lignes, pcIds, worldId: campagne.worldId };
    } catch (e) {
      console.error("Lecture des zones impossible après un déplacement", params.participantId, e);
    }
  }
  const ligneBougee = zones?.lignes.find((l) => l.id === params.participantId);

  // V4-187 (esquisse A) : la lanterne sourde d'un personnage regarde dans le sens de son glissé, comme en solo
  // (une lecture de ses effets par pas ; une écriture seulement s'il en porte une allumée).
  if (before && params.position && entityId && combat.status === "running" && !objetDeSort) {
    try {
      await lanterneSuitLePas(supabase, { campaignId: params.campaignId, entityId, de: before, a: params.position });
    } catch (e) {
      console.error("V4-187 : lanterne sourde non tournée après le glissé", params.participantId, e);
    }
  }

  // V4-197 (Charge de la bête des terres) : le pas d'une créature convoquée (pas un objet de sort) n'est pas compté, mais
  // son dernier geste s'écrit, pour le coup à élan. Une panne n'annule pas le déplacement.
  if (before && params.position && !entityId && ligneBougee?.summoned_by && !objetDeSort && combat.status === "running" && distance(before, params.position) > 0) {
    try {
      await poserLeDernierPasDe(supabase, { campaignId: params.campaignId, actor: { participantId: params.participantId }, metres: distance(before, params.position), callerIsGm });
    } catch (e) {
      console.error("V4-197 : dernier pas de la créature convoquée non écrit", params.participantId, e);
    }
  }

  // Le mouvement : seulement pour un PJ (fiche de personnage), seulement si le jeton était déjà posé.
  let movement: { moved: number; speed: number; over: boolean } | null = null;
  /** V4-172 : les aptitudes du PJ qui bouge (Porté par le vent, Credo accru). */
  let aptitudes: string[] = [];
  /** V4-182 : un saut qui retombe sur un sol difficile (Acrobaties DD 10, au journal). */
  let atterrissageDifficile = false;
  /** V4-195 (Clignotement) : le pas était la réapparition au retour du Plan Éthéré (ni mouvement, ni opportunité). */
  let reapparition = false;
  if (before && params.position && entityId && combat.status === "running") {
    // V4-108 (D6) : un mètre en terrain difficile en coûte deux.
    // V4-161 : et un mètre sur une case de terrain difficile peinte par le MJ.
    const obstacles = await obstaclesDuPlan();
    const peint = terrainDifficilePeint(obstacles);
    // V4-182 : en volant, le sol peint ne gêne pas (les zones et les espaces des autres, si).
    const terrainPeint = autrement === "vol" ? undefined : peint;
    // V4-91 : l'espace d'une autre créature (non alliée) qu'on traverse est un terrain difficile ;
    // la taille n'est pas lue à la table, chacun compte comme Moyen (un demi-mètre, comme au plan).
    const espaces = zones && ligneBougee ? espacesTraverses(zones.lignes, ligneBougee, zones.pcIds) : undefined;
    const terrain = terrainPeint && espaces ? (pt: Point) => terrainPeint(pt) || espaces(pt) : (terrainPeint ?? espaces);
    // V4-182 : retomber d'un saut sur une case peinte difficile ou dans une zone de terrain difficile.
    if (sautCompte) {
      const arrivee = params.position;
      atterrissageDifficile = (peint?.(arrivee) ?? false) || (zones && ligneBougee ? (facteurDesZonesPour(zones, ligneBougee)?.(arrivee) ?? 1) > 1 : false);
    }
    const etatsBouge = (Array.isArray(etats) ? etats.filter((c): c is string => typeof c === "string") : []).map(cleDEtat);
    // V4-195 (Forme gazeuse) : l'eau est pour le nuage de brume une surface solide : il la traverse sans nager.
    const gazeuse = sousFormeGazeuse(etatsBouge);
    // V4-91 : à terre, il rampe : chaque mètre en coûte un de plus (le terrain difficile s'y ajoute).
    // V4-182 : grimper ou nager sans la vitesse qui va avec coûte un mètre de plus par mètre.
    const ctx = distance(before, params.position) > 0 ? (ficheLue !== undefined ? ficheLue : await resolveCharacterActionContext(supabase, entityId, params.campaignId, params.locale)) : null;
    const allure: Allure = { mode: autrement ?? "marche", aTerre: etatsBouge.includes("prone"), traine: false, vitesses: ctx ? vitessesSpecialesEnMetres(ctx.sheet) : {} };
    // V4-182 (esquisse A) : l'eau peinte se nage, la paroi peinte se grimpe, sans choisir l'allure (un mètre de plus
    // par mètre sans la vitesse qui va avec) ; l'allure déjà choisie (Nager, Grimper) les paie déjà ; en vol, rien.
    const surLesCases = (k: "water" | "sheer" | "high", mode: "nage" | "escalade", v: number | undefined) =>
      autrement === "vol" || suspendue || autrement === mode || (v ?? 0) > 0 || (k === "water" && gazeuse) ? 0 : metresSurLesCases(obstacles, before, params.position!, k);
    const surcout =
      surcoutDeLAllure(allure) * distance(before, params.position) + surLesCases("water", "nage", allure.vitesses.swim) + surLesCases("sheer", "escalade", allure.vitesses.climb) + surLesCases("high", "escalade", allure.vitesses.climb);
    // V4-182 : un saut coûte sa longueur (et la hauteur franchie), sans le terrain survolé.
    // V4-132 (règles 2014) : le pas prudent, à la moitié de sa Vitesse, coûte double (un saut ne l'est jamais).
    const metres = sautCompte
      ? sautCompte.cout
      : Math.round(((zones && ligneBougee ? coutDuPasPour(zones.scene, ligneBougee, zones.pcIds, before, params.position, terrain) : coutDuPas([], before, params.position, terrain)) + surcout) * (prudent ? FACTEUR_DU_PAS_PRUDENT : 1) * 100) / 100;
    if (ctx && metres > 0) {
      aptitudes = ctx.sheet.features.map((f) => f.key);
      // V4-119 : Ralenti par une botte, 3 m de moins jusqu'au début du prochain tour de son auteur.
      // V4-182 : la vitesse de l'allure (de vol, d'escalade, de nage) remplace celle au sol.
      // V4-197 (Aura d'entrain) : la Vitesse que donnent les auras des autres PJ, lue là où il était en partant.
      const ligneAvant = zones && ligneBougee ? { ...ligneBougee, pos_x: before.x, pos_y: before.y } : null;
      // Là où il arrive aussi (« pénètre dans l'aura ») : le bonus gagné se garde jusqu'à la fin de son tour suivant.
      const auras = zones && ligneAvant ? await vitesseDesAurasPour(supabase, { campaignId: params.campaignId, lignes: zones.lignes, pcEntityIds: zones.pcIds, cible: ligneAvant, locale: params.locale, arrivee: params.position }) : { depart: 0, arrivee: 0 };
      const etatsDuPas = Array.isArray(etats) ? etats.filter((c): c is string => typeof c === "string") : [];
      const vitessePour = (enPlus: number) => vitesseRalentie(vitesseDeLAllure(allure, feetToPlanMetres(ctx.sheet.speed.value + enPlus)), etatsDuPas);
      const spent = await spendMovementFor(supabase, { campaignId: params.campaignId, actor: { participantId: params.participantId }, metres, speedMetres: vitessePour(auras.depart), callerIsGm, aura: { ...auras, vitessePour }, droit: distance(before, params.position) });
      if (spent) movement = { moved: spent.moved, speed: spent.interdit ? 0 : spent.speedMetres, over: spent.over };
      if (spent?.reapparition) reapparition = true;
    }
  } else if (objetCompte !== undefined) {
    movement = objetCompte;
  } else if (before && params.position && objetDeSort && combat.status === "running") {
    const metres = distance(before, params.position);
    if (metres > 0) movement = await spendSpellObjectMovement(supabase, { campaignId: params.campaignId, participantId: params.participantId, metres, callerIsGm });
  }

  // V4-65 (esquisse A) : le pas sort de l'allonge d'ennemis : chacun qui peut réagir reçoit une offre sur sa ligne.
  // Un échec ici n'annule pas le déplacement, déjà écrit : il est signalé, et le MJ peut frapper à la main.
  let opportunites: string[] = [];
  if (before && params.position && combat.status === "running" && !reapparition) {
    try {
      opportunites = await proposerOpportunitesALaTable(supabase, { campaignId: params.campaignId, combat, moverId: params.participantId, avant: before, apres: params.position, callerIsGm });
    } catch (e) {
      console.error("Offres d'attaque d'opportunité impossibles après un déplacement", params.participantId, e);
    }
  }

  // V4-105 (D10) : à la table, un pas d'une créature Effrayée vers la source de sa peur est signalé au journal, jamais bloqué (le MJ arbitre).
  let peur: string[] = [];
  if (before && params.position && combat.status === "running") {
    try {
      // Une joueuse ne lit pas `combat_participants` : sa vue filtrée suffit (ses états, les places qu'elle voit).
      const lignes = callerIsGm ? await listCombatParticipants(supabase, combat.id) : ((await listPlayerCombatViewRows(supabase, combat.id)) ?? []);
      const porteur = lignes.find((l) => l.id === params.participantId);
      // V4-146 : l'Aura de courage d'un paladin proche ; les fiches ne se lisent que du côté du MJ (lignes entières).
      const immunites = async () => {
        if (!callerIsGm) return [];
        const pcs = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
        const pleines = lignes as CombatParticipantRow[];
        return (await immunitesDesLignesAvecEtats(supabase, { campaignId: params.campaignId, locale: "fr", participants: pleines, pcEntityIds: pcs, lignes: [pleines.find((l) => l.id === params.participantId)] }))[params.participantId] ?? [];
      };
      if (porteur) peur = await approcheDeSaPeur(supabase, { campaignId: params.campaignId, lignes, porteur, avant: before, apres: params.position, immunites });
    } catch (e) {
      console.error("Lecture de la peur impossible après un déplacement", params.participantId, e);
    }
  }

  // V4-143 : un mur qui bloque le passage (Mur de force, Mur de pierre) sur le trajet du MJ : signalé au journal, comme la peur ;
  // le MJ arbitre (V4-179 : le pas d'une joueuse est refusé plus haut). L'objet de sort qui porte le mur le déplace, lui.
  // V4-193 (Cercle magique) : une barrière par type lit le type de la créature déplacée, seulement quand une telle barrière est posée.
  const typeBouge =
    zones && ligneBougee && before && params.position && !objetDeSort && zones.scene.zones.some((z) => z.zone.barrier)
      ? await typeDeLaLigne(supabase, { ligne: ligneBougee, pcEntityIds: zones.pcIds, worldId: zones.worldId, locale: "fr" }).catch((e: unknown) => {
          console.error("Type de la créature déplacée illisible : barrière par type ignorée", params.participantId, e);
          return null;
        })
      : null;
  // V4-186 : en vol, la taille de la créature déplacée, seulement quand un mur n'arrête que les petits volants (Mur de vent).
  const tailleEnVol =
    autrement === "vol" && zones && ligneBougee && before && params.position && !objetDeSort && zones.scene.zones.some((z) => z.zone.wall?.bars?.flying_up_to)
      ? ficheLue
        ? ficheLue.sheet.size.value
        : await profilDeLaLigne(supabase, ligneBougee, { worldId: zones.worldId, locale: "fr", callerIsGm, campaignId: params.campaignId })
            .then((p) => p.taille)
            .catch((e: unknown) => {
              console.error("Taille de la créature déplacée illisible : Mur de vent ignoré", params.participantId, e);
              return null;
            })
      : null;
  const murQuiArrete =
    zones && before && params.position && !objetDeSort ? murQuiBloqueLePas(zones.scene.zones, before, params.position, { ...passantDe(etats, { vole: autrement === "vol", taille: tailleEnVol }), type: typeBouge }) : null;
  // V4-193 (Cercle magique) : à pied, une créature des types retenus ne franchit pas la barrière ; le MJ qui la fait passer
  // la téléporte : sauvegarde de Charisme contre le DD figé (dés du serveur, règle 8). Ratée, elle revient à sa place.
  let barriere: { phrase: string; repoussee: boolean } | null = null;
  if (murQuiArrete?.zone.barrier?.teleport_dc !== undefined && callerIsGm && ligneBougee && zones && before) {
    const dc = murQuiArrete.zone.barrier.teleport_dc;
    const save = await targetSaveBonus(supabase, { target: ligneBougee, isPc: false, ability: "cha", campaignId: params.campaignId, worldId: zones.worldId, locale: "fr" });
    let des = 0;
    for (const d of save.dice) des += lancerUnDeDeBonus(d, serverRng).total;
    const total = serverRng.nextInt(20) + 1 + save.bonus + des;
    const reussie = total >= dc;
    if (!reussie) written = { before: written.before, after: await updateCombatParticipant(supabase, params.participantId, { position: before }) };
    barriere = {
      repoussee: !reussie,
      phrase: reussie
        ? `Franchit ${murQuiArrete.label} par téléportation (sauvegarde de Charisme ${total} contre DD ${dc}, réussie)`
        : `Tente de franchir ${murQuiArrete.label} par téléportation (sauvegarde de Charisme ${total} contre DD ${dc}, ratée) : la magie le repousse, il reste à sa place`,
    };
  }
  const murFranchi = barriere ? null : murQuiArrete;
  // V4-247 (Duel forcé) : le MJ déplace librement une créature en laisse ; le journal signale le pas qui sort de la laisse.
  let horsLaisse: string | null = null;
  if (callerIsGm && zones && before && params.position && Array.isArray(etats) && etats.includes(MARQUE_EN_LAISSE) && ligneBougee) {
    const porteur = porteurDeLaLigne(ligneBougee, zones.pcIds);
    for (const e of zones.scene.effets) {
      if (e.laisse === undefined || e.bearer !== porteur) continue;
      const source = zones.lignes.find((l) => porteurDeLaLigne(l, zones!.pcIds) === e.source || `participant:${l.id}` === e.source);
      const ancre = source && source.pos_x !== null && source.pos_y !== null ? { x: Number(source.pos_x), y: Number(source.pos_y) } : null;
      if (source && ancre && horsDeLaLaisse(before, params.position, ancre, e.laisse)) horsLaisse = `${e.label} : s'éloigne à plus de ${e.laisse} m de ${source.label}, ce que la règle interdit (sauf déplacement forcé)`;
    }
  }

  // V4-247 (Portail arcanique) : un pas qui finit sur la case d'un portail sort par l'autre, dans l'espace libre le plus
  // proche (toute créature, pas seulement le lanceur). Lu sur les lignes et les effets déjà lus avec les zones : rien de plus.
  let parLePortail: string | null = null;
  let sortieDuPortail: Point | null = null;
  if (zones && params.position && before && !objetDeSort && combat.status === "running" && !barriere?.repoussee) {
    const lies = new Set(zones.scene.effets.filter((e) => e.objetsLies && e.ruleKey).map((e) => `${e.bearer}|${e.ruleKey}`));
    const lanceurDe = (l: CombatParticipantRow) => zones!.lignes.find((x) => x.id === l.summoned_by);
    const objets = zones.lignes.flatMap((l) => {
      const lanceur = estObjetDeSort(l) && l.rule_key && l.pos_x !== null && l.pos_y !== null ? lanceurDe(l) : undefined;
      const groupe = lanceur ? `${porteurDeLaLigne(lanceur, zones!.pcIds)}|${l.rule_key}` : null;
      return groupe && lies.has(groupe) ? [{ id: l.id, pos: { x: Number(l.pos_x), y: Number(l.pos_y) }, groupe }] : [];
    });
    const paire = objets.length > 0 ? portailsSousLePas(params.position, objets) : null;
    if (paire) {
      const autres = zones.lignes.flatMap((l) => (l.id !== params.participantId && !estObjetDeSort(l) && l.pos_x !== null && l.pos_y !== null ? [{ x: Number(l.pos_x), y: Number(l.pos_y) }] : []));
      const passage = passageDuPortail({ ici: params.position, portails: paire, autres });
      if (passage.ok) {
        const after = callerIsGm
          ? await updateCombatParticipant(supabase, params.participantId, { position: passage.vers })
          : await setOwnPosition(supabase, { participantId: params.participantId, x: passage.vers.x, y: passage.vers.y });
        if (after) {
          written = { before: written.before, after };
          sortieDuPortail = passage.vers;
          parLePortail = `Entre dans le portail et ressort par l'autre ${libellePosition(passage.vers)}`;
        }
      } else if (passage.raison === "pas_de_place") parLePortail = "Entre dans le portail, mais aucun espace libre n'attend de l'autre côté : il reste sur place";
    }
  }

  // V4-108 (D5) : entrer dans une zone qui agit (ou la traverser), ou l'emporter sur d'autres créatures.
  let frappes: string[] = [];
  if (zones && params.position && zones.scene.zones.length > 0 && !barriere?.repoussee) {
    try {
      frappes = await zonesAuPas(supabase, {
        campaignId: params.campaignId,
        worldId: zones.worldId,
        combat,
        lignes: zones.lignes,
        pcEntityIds: zones.pcIds,
        scene: zones.scene,
        moverId: params.participantId,
        avant: before,
        apres: params.position,
        callerId: params.userId,
        callerIsGm,
        ...(mine ? { ownEntityId: mine } : {}),
        ...(prudent ? { prudent: true } : {}),
      });
    } catch (e) {
      console.error("Zones au pas impossibles", params.participantId, e);
    }
  }

  // V4-187 : le vent qui suit son porteur (Bourrasque) disperse les gaz qu'il touche à sa nouvelle place.
  if (zones && before && params.position && ligneBougee) {
    const cle = porteurDeLaLigne(ligneBougee, zones.pcIds);
    for (const vent of zones.scene.zones.filter((z) => z.zone.aimed && z.zone.wind?.disperses_gas && z.bearer === cle)) {
      try {
        frappes.push(...(await disperserLesGaz(supabase, { campaignId: params.campaignId, combat, lignes: zones.lignes, scene: zones.scene, vent, callerIsGm })));
        frappes.push(...(await eteindreLesFlammesPortees(supabase, { campaignId: params.campaignId, lignes: zones.lignes, vent, callerIsGm })));
      } catch (e) {
        console.error("Dispersion des gaz impossible après un pas", params.participantId, e);
      }
    }
  }

  // V4-187 : une créature qui entre d'elle-même dans la ligne d'un vent (Bourrasque d'un autre) y voit sa flamme nue soufflée.
  if (zones && params.position && ligneBougee) {
    const cle = porteurDeLaLigne(ligneBougee, zones.pcIds);
    for (const vent of zones.scene.zones.filter((z) => z.zone.aimed && z.zone.wind && z.bearer !== cle)) {
      try {
        frappes.push(...(await eteindreLesFlammesPortees(supabase, { campaignId: params.campaignId, lignes: [ligneBougee], vent, callerIsGm })));
      } catch (e) {
        console.error("Flammes du pas dans le vent non soufflées", params.participantId, e);
      }
    }
  }

  // V4-181 : la première pose d'un objet de sort est l'apparition de sa zone (Brume mortelle : qui s'y trouve sauvegarde).
  if (zones && objetDeSort && before === null && params.position) {
    try {
      frappes.push(
        ...(await apparitionDesZonesDeLObjet(supabase, { campaignId: params.campaignId, worldId: zones.worldId, combat, lignes: zones.lignes, pcEntityIds: zones.pcIds, objetId: params.participantId, callerId: params.userId, callerIsGm, ...(mine ? { ownEntityId: mine } : {}) })),
      );
    } catch (e) {
      console.error("Apparition de la zone impossible à la pose de son objet", params.participantId, e);
    }
  }

  // V4-172 (Porté par le vent, Credo accru) : la créature emportée suit le moine.
  let emportee: string | null = null;
  if (before && params.position && entityId && zones && aptitudes.length > 0) {
    try {
      const vers = params.position;
      emportee = await emporterAvecLeMoine(supabase, {
        campaignId: params.campaignId,
        aptitudes,
        entityId,
        moverId: params.participantId,
        avant: before,
        apres: vers,
        lignes: zones.lignes,
        pcIds: zones.pcIds,
        placer: async (ligne, point) => {
          if (callerIsGm) return teleporterSurLePlan(supabase, { campaignId: params.campaignId, combat, ligne, vers: point, callerIsGm, userId: params.userId, locale: params.locale, verbe: "suit le moine (Porté par le vent)" });
          // Une joueuse ne pose que son propre jeton : la place de l'alliée emportée est signée par le serveur.
          await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: [{ kind: "position", id: ligne.id, position: point }] });
          await journalCombatEvent(supabase, combat, { target: "participant", targetId: ligne.id, before: ligne, after: { ...ligne, pos_x: point.x, pos_y: point.y }, note: `${ligne.label} suit le moine (Porté par le vent)`, actorUserId: params.userId, actor: "player" });
          return true;
        },
      });
    } catch (e) {
      console.error("Porté par le vent : la créature emportée n'a pas pu suivre", params.participantId, e);
    }
  }

  // V4-188 (esquisse 1A) : le cavalier et sa monture ne font qu'un jeton ; celui qui bouge emmène l'autre.
  let enSelle: string | null = null;
  if (params.position && before && combat.status === "running") {
    try {
      enSelle = await lePartenaireSuit(supabase, { combat, campaignId: params.campaignId, userId: params.userId, callerIsGm, ligne: { id: params.participantId, conditions: etats }, vers: params.position, ...(zones ? { lignes: zones.lignes } : {}) });
    } catch (e) {
      console.error("V4-188 : la monture ou le cavalier n'a pas suivi le pas", params.participantId, e);
    }
  }

  const sautReussi = sautCompte;
  // V4-182 (esquisse A) : un PJ qui retombe sur un sol difficile reçoit la fenêtre « Acrobaties DD 10 » (celle des
  // sauvegardes, effet `skill`) ; raté, À terre. Le MJ écrit la demande, une joueuse par un changement signé.
  // Un échec ici n'annule pas le saut : le journal garde la consigne, le MJ tranche à la main.
  // V4-182 (esquisse A) : par-dessus un obstacle bas peint, Athlétisme DD 10 ; raté, le jeton revient devant (`retour`).
  const tests: { label: string; ability: "dex" | "str"; dc: number; effect: SaveRequestEffect }[] = [];
  if (sautReussi && retourDevantLObstacle)
    tests.push({
      label: `${label} saute par-dessus un obstacle bas : Athlétisme DD ${DD_OBSTACLE_BAS}`,
      ability: "str",
      dc: DD_OBSTACLE_BAS,
      effect: { on_fail: { damage: 0, conditions: [] }, on_success: { damage: 0, conditions: [] }, skill: "athletics", retour: retourDevantLObstacle },
    });
  if (sautReussi && atterrissageDifficile)
    tests.push({
      label: `${label} retombe sur un sol difficile : Acrobaties DD ${DD_ATTERRISSAGE_DIFFICILE}`,
      ability: "dex",
      dc: DD_ATTERRISSAGE_DIFFICILE,
      effect: { on_fail: { damage: 0, conditions: ["prone"] }, on_success: { damage: 0, conditions: [] }, skill: "acrobatics" },
    });
  let testDemande = false;
  if (tests.length > 0 && entityId && params.position) {
    try {
      const persos = await listCampaignCharacters(supabase, params.campaignId);
      const joueuse = persos.find((c) => c.is_pc && c.entity_id === entityId)?.user_id ?? null;
      if (joueuse) {
        for (const demande of tests) {
          if (callerIsGm)
            await insertSaveRequest(supabase, { campaignId: params.campaignId, combatId: combat.id, originRollId: null, targetKind: "participant", targetId: params.participantId, targetEntityId: entityId, targetUserId: joueuse, ...demande, effect: demande.effect as unknown as Json });
          else
            await applySignedEngineChange(supabase, {
              campaignId: params.campaignId,
              changes: [{ kind: "save_request", id: randomUUID(), request: { combat_id: combat.id, target_id: params.participantId, ...demande, effect: demande.effect as unknown as Record<string, unknown>, origin_roll_id: null } }],
            });
        }
        testDemande = true;
      }
    } catch (e) {
      console.error("Test de saut non demandé", params.participantId, e);
    }
  }
  // V4-96 (esquisse C) : un jeton qui entre sur les cases d'un piège armé le déclenche, même écran du MJ fermé.
  const ligneApres = written.after as CombatParticipantRow | null;
  const pieges =
    params.position && ligneApres && ligneApres.pos_x !== null && ligneApres.pos_y !== null
      ? await piegesAuPas(supabase, { campaignId: params.campaignId, combat, ligne: ligneApres, avant: before, apres: { x: Number(ligneApres.pos_x), y: Number(ligneApres.pos_y) }, userId: params.userId })
      : [];
  const maniere = sautReussi
    ? ` (saute en ${params.saut?.genre ?? "longueur"}${sautReussi.elan ? ", avec élan" : ""})${retourDevantLObstacle ? `. Par-dessus un obstacle bas : Athlétisme DD ${DD_OBSTACLE_BAS}${testDemande ? " demandé" : ""}, revient devant si raté` : ""}${atterrissageDifficile ? `. Retombe sur un sol difficile : Acrobaties DD ${DD_ATTERRISSAGE_DIFFICILE}${testDemande ? " demandé" : ""}, à terre si raté` : ""}`
    : autrement
      ? ` (${NOMS_D_ALLURE[autrement]})`
      : "";
  const note = `${label} : ${libellePosition(before)} → ${libellePosition(params.position)}${maniere}${movement ? `, ${arrondi(movement.moved)} m sur ${movement.speed} m${movement.over ? " (dépassement)" : ""}` : ""}${opportunites.length > 0 ? `. ${opportunites.join(" ")}` : ""}${peur.length > 0 ? `. Effrayé : s'approche de ${peur.join(", ")}, ce que la règle interdit` : ""}${murFranchi ? `. Traverse ${murFranchi.label}, ce que le mur interdit` : ""}${barriere ? `. ${barriere.phrase}` : ""}${parLePortail ? `. ${parLePortail}` : ""}${horsLaisse ? `. ${horsLaisse}` : ""}${frappes.length > 0 ? `. ${frappes.join(" ; ")}` : ""}${emportee ? `. ${emportee}` : ""}${enSelle ? `. ${enSelle}` : ""}${pieges.length > 0 ? `. ${pieges.join(" ")}` : ""}`;
  await journalCombatEvent(supabase, combat, {
    target: "participant",
    targetId: params.participantId,
    before: written.before,
    after: written.after,
    note,
    actorUserId: params.userId,
    actor: callerIsGm ? "gm" : "player",
  });

  // V3.1-181 (ADR 0078) : un déplacement change qui voit qui (lumière, portée des sens).
  await recomputeMasking(supabase, { campaignId: params.campaignId, combat, callerIsGm, locale: params.locale });

  return { ok: true, participantId: params.participantId, position: sortieDuPortail ?? params.position, movement };
}

/**
 * V4-113 (brique C12) — la téléportation écrit la nouvelle place, sans passer
 * par le pas : ni mouvement dépensé, ni attaque d'opportunité, ni peur lue
 * (on ne s'approche pas, on apparaît). Le MJ écrit directement ; une joueuse,
 * son PJ par `public.set_own_position`, comme un déplacement. Journalisé
 * (annulable par le MJ), puis le masquage est recalculé (la vue a changé).
 * La destination est vérifiée AVANT, par l'activation (`verifierTeleportation`).
 *
 * Coût (QUOTAS) : une écriture, une ligne de journal, le masquage (rien en plein jour).
 */
export async function teleporterSurLePlan(
  supabase: TypedClient,
  params: {
    campaignId: string;
    combat: CombatRow;
    ligne: CombatParticipantRow;
    vers: Point;
    callerIsGm: boolean;
    userId: string;
    locale: Locale;
    /** V4-113 : le verbe du journal (« est repoussé·e ») ; défaut : se téléporte. */ verbe?: string;
    /** V4-197 (Foulée des fées) : la règle par laquelle la ligne se téléporte elle-même ; sa place de départ se note. */
    regle?: string;
  },
): Promise<boolean> {
  const before = params.ligne.pos_x !== null && params.ligne.pos_y !== null ? { x: Number(params.ligne.pos_x), y: Number(params.ligne.pos_y) } : null;
  // V4-197 : « l'espace que vous venez de quitter », sur le compte du tour de la ligne (`departDeTeleportation.ts`).
  if (params.regle && before) await noterLeDepart(supabase, { campaignId: params.campaignId, combat: params.combat, ligneId: params.ligne.id, depuis: before, regle: params.regle, callerIsGm: params.callerIsGm });
  let written: { before: unknown; after: unknown };
  if (params.callerIsGm) {
    const after = await updateCombatParticipant(supabase, params.ligne.id, { position: params.vers });
    written = { before: params.ligne, after };
  } else {
    const r = await setOwnPosition(supabase, { participantId: params.ligne.id, x: params.vers.x, y: params.vers.y });
    if (!r) return false;
    written = r;
  }
  await journalCombatEvent(supabase, params.combat, {
    target: "participant",
    targetId: params.ligne.id,
    before: written.before,
    after: written.after,
    note: `${params.ligne.label} ${params.verbe ?? "se téléporte"} : ${libellePosition(before)} → ${libellePosition(params.vers)}`,
    actorUserId: params.userId,
    actor: params.callerIsGm ? "gm" : "player",
  });
  await recomputeMasking(supabase, { campaignId: params.campaignId, combat: params.combat, callerIsGm: params.callerIsGm, locale: params.locale });
  return true;
}

/**
 * V4-197 (Foulée des fées) — la place de départ d'une téléportation par une règle, notée sur le compte du tour de la
 * ligne (`turn_usage.once`) : à l'écriture de la nouvelle place, ou dès l'annonce quand le jeton se posera à la main.
 * La ligne est relue (son compte a pu changer pendant l'activation) ; une joueuse écrit par une demande signée.
 *
 * Coût (QUOTAS) : une lecture de la ligne (signée pour une joueuse), une écriture.
 */
export async function noterLeDepart(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; ligneId: string; depuis: Point; regle: string; callerIsGm: boolean },
): Promise<void> {
  const ligne = p.callerIsGm ? await getCombatParticipantById(supabase, p.ligneId) : (await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: p.combat.id })).find((l) => l.id === p.ligneId);
  if (!ligne) return;
  const usage = turnUsageOf(ligne.turn_usage);
  const apres = { ...usage, once: poserDepart(usage.once, { round: p.combat.round, regle: p.regle, depuis: p.depuis }) };
  if (p.callerIsGm) await updateCombatParticipant(supabase, ligne.id, { turnUsage: apres as unknown as Json });
  else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "turn_usage", id: ligne.id, turn_usage: apres }] });
}

/**
 * V4-197 (Foulée des fées) — une téléportation par une règle sans place sur un plan (hors combat, ou jeton non posé) :
 * notée dans l'état de jeu de qui se téléporte, à la minute (`teleport:<règle>`), pour l'option qui la suit.
 *
 * Coût (QUOTAS) : la lecture et l'écriture de l'état de jeu.
 */
export async function noterLaTeleportSansPlan(supabase: TypedClient, p: { entityId: string; campaignId: string; regle: string; callerId: string; callerIsGm: boolean }): Promise<void> {
  const etat = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
  await applyRuntimeStateChange(supabase, {
    entityId: p.entityId,
    campaignId: p.campaignId,
    patch: { resources: { ...etat.resources, [cleTeleportHorsCombat(p.regle)]: Math.floor(Date.now() / 60000) } },
    note: "Téléportation notée (hors du plan)",
    actor: p.callerIsGm ? "gm" : "player",
    actorUserId: p.callerId,
  });
}

/**
 * V4-147 (esquisse A) — « Placer les jetons » : la place qu'une poussée ou une
 * traction a calculée, signée par le serveur à l'annonce (`signerPlacement`),
 * écrite sans passer par le pas (ni mouvement, ni attaque d'opportunité). Le
 * MJ place tout le monde ; une joueuse, son seul jeton (`set_own_position`
 * le revérifie). Seule une place signée s'écrit : une joueuse ne pose pas un
 * jeton où elle veut en se disant « poussée ».
 *
 * Coût (QUOTAS) : le combat, l'accès, la ligne du participant ; une écriture,
 * une ligne de journal, le masquage.
 */
export async function placerUnJetonSigne(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; userId: string; jeton: string; locale: Locale },
): Promise<{ ok: true; participantId: string; position: Point } | { ok: false; reason: "invalid_token" | "not_found" | "ended" | "not_yours" | "refused" }> {
  const lu = lirePlacement(params.jeton, cleDesJetons());
  if (!lu || lu.combat !== params.combatId) return { ok: false, reason: "invalid_token" };
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "ended" };
  const access = await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: lu.participant });
  const callerIsGm = access === "ok";
  let ligne: CombatParticipantRow | null;
  if (callerIsGm) {
    ligne = await getCombatParticipantById(supabase, lu.participant);
  } else {
    const mine = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    const rows = await listPlayerCombatViewRows(supabase, combat.id);
    const row = rows?.find((r) => r.id === lu.participant);
    if (!row) return { ok: false, reason: "not_found" };
    if (row.side !== "ally" || (row.entity_id !== mine && row.mine !== true)) return { ok: false, reason: "not_yours" };
    ligne = { id: row.id, combat_id: combat.id, label: row.label, pos_x: row.pos_x ?? null, pos_y: row.pos_y ?? null } as CombatParticipantRow;
  }
  if (!ligne || ligne.combat_id !== combat.id) return { ok: false, reason: "not_found" };
  const position = { x: lu.x, y: lu.y };
  const ecrit = await teleporterSurLePlan(supabase, { campaignId: params.campaignId, combat, ligne, vers: position, callerIsGm, userId: params.userId, locale: params.locale, verbe: "bouge (déplacement forcé)" });
  // V4-188 (esquisse 1A) : une monture poussée emmène son cavalier, qui doit tenir en selle (DD 10) ; un cavalier poussé quitte la selle.
  if (ecrit) {
    try {
      await selleApresUnePoussee(supabase, { combat, campaignId: params.campaignId, userId: params.userId, callerIsGm, ligne, vers: position, locale: params.locale });
    } catch (e) {
      console.error("V4-188 : selle non tranchée après la poussée", ligne.id, e);
    }
  }
  return ecrit ? { ok: true, participantId: ligne.id, position } : { ok: false, reason: "refused" };
}
