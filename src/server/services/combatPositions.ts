import "server-only";
import { coutDuPas, murQuiBloqueLePas, type Passant } from "@/src/core/rules/zones";
import { lireObstacles, terrainDifficilePeint } from "@/src/server/services/obstaclesDuCombat";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { distance, feetToPlanMetres, type Point } from "@/src/core/rules/geometry";
import { getCombatById, getCombatParticipantById, listCombatParticipants, listPlayerCombatViewRows, setOwnPosition, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { approcheDeSaPeur } from "@/src/server/services/peurEtApproche";
import { getClaimedCharacterEntityId, getCampaignById } from "@/src/server/repos/campaigns";
import { parseTableSettings, planVisibleAuxJoueuses } from "@/src/core/campaigns/tableSettings";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { immunitesDesLignesAvecEtats } from "@/src/server/services/combatAuras";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { spendMovementFor, spendSpellObjectMovement } from "@/src/server/services/turnBudgetWrite";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { recomputeMasking } from "@/src/server/services/combatPerception";
import { proposerOpportunitesALaTable } from "@/src/server/services/opportunitesTable";
import type { Locale } from "@/src/i18n/request";
import { vitesseRalentie } from "@/src/core/rules/weaponMastery";
import { getCampaign } from "@/src/server/services/campaigns";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { applySignedEngineChange, engineSigningKeyFromEnv, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { lirePlacement } from "@/src/server/services/jetonsDeDeplacement";
import { apparitionDesZonesDeLObjet, zonesAuPas } from "@/src/server/services/zonesALaTable";
import { disperserLesGaz, eteindreLesFlammesPortees } from "@/src/server/services/souffleDuVent";
import { porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { emporterAvecLeMoine } from "@/src/server/services/porteParLeVent";
import { campDeLaLigne, coutDuPasPour, lireLesZones, type ScèneDesZones } from "@/src/server/services/zonesLecture";
import { espaceDifficilePour, rayonDeLEspace, surcoutDeLAllure } from "@/src/core/rules/deplacement";
import { cleDEtat } from "@/src/core/rules/etats";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-181 — ce qu'un mur qui n'arrête que certains (Mur de vent) sait du pas posé à la main : ses états
 * (Forme gazeuse). Le vol ne se lit pas encore sur un pas posé à la table (l'allure en vol arrive avec V4-182).
 */
function passantDe(etats: unknown): Passant {
  return { etats: (Array.isArray(etats) ? etats.filter((c): c is string => typeof c === "string") : []).map(cleDEtat) };
}

export type MoveResult =
  | {
      ok: true;
      participantId: string;
      position: Point | null;
      /** Le mouvement du tour, quand le déplacement a eu lieu pendant le tour d'un PJ ; jamais bloquant. */
      movement: { moved: number; speed: number; over: boolean } | null;
    }
  | { ok: false; reason: "not_found" | "ended" | "no_character" | "not_yours" | "refused" | /** V4-107 : l'objet de sort irait plus loin que son pas. */ "too_far" | /** V4-179 : le pas d'une joueuse traverse un mur qui bloque le passage. */ "wall" };

const arrondi = (n: number) => Math.round(n * 2) / 2;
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
 * compte de tour en plus.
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
  params: { campaignId: string; combatId: string; userId: string; participantId: string; position: Point | null; locale: Locale },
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

  if (callerIsGm) {
    const row = await getCombatParticipantById(supabase, params.participantId);
    if (!row || row.combat_id !== combat.id) return { ok: false, reason: "not_found" };
    before = row.pos_x !== null && row.pos_y !== null ? { x: Number(row.pos_x), y: Number(row.pos_y) } : null;
    entityId = row.entity_id;
    label = row.label;
    etats = row.conditions;
    objetDeSort = estObjetDeSort(row);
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
    objetDeSort = row.spell_object === true;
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
      if (murQuiBloqueLePas(scene.zones, before, params.position, passantDe(etats))) return { ok: false, reason: "wall" };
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

  // Le mouvement : seulement pour un PJ (fiche de personnage), seulement si le jeton était déjà posé.
  let movement: { moved: number; speed: number; over: boolean } | null = null;
  /** V4-172 : les aptitudes du PJ qui bouge (Porté par le vent, Credo accru). */
  let aptitudes: string[] = [];
  if (before && params.position && entityId && combat.status === "running") {
    // V4-108 (D6) : un mètre en terrain difficile en coûte deux.
    // V4-161 : et un mètre sur une case de terrain difficile peinte par le MJ.
    const terrainPeint = terrainDifficilePeint(await lireObstacles(supabase, combat.id));
    // V4-91 : l'espace d'une autre créature (non alliée) qu'on traverse est un terrain difficile ;
    // la taille n'est pas lue à la table, chacun compte comme Moyen (un demi-mètre, comme au plan).
    const espaces = zones && ligneBougee ? espacesTraverses(zones.lignes, ligneBougee, zones.pcIds) : undefined;
    const terrain = terrainPeint && espaces ? (pt: Point) => terrainPeint(pt) || espaces(pt) : (terrainPeint ?? espaces);
    const etatsBouge = (Array.isArray(etats) ? etats.filter((c): c is string => typeof c === "string") : []).map(cleDEtat);
    // V4-91 : à terre, il rampe : chaque mètre en coûte un de plus (le terrain difficile s'y ajoute).
    const rampe = surcoutDeLAllure({ mode: "marche", aTerre: etatsBouge.includes("prone"), traine: false, vitesses: {} }) * distance(before, params.position);
    const metres = Math.round(((zones && ligneBougee ? coutDuPasPour(zones.scene, ligneBougee, zones.pcIds, before, params.position, terrain) : coutDuPas([], before, params.position, terrain)) + rampe) * 100) / 100;
    const ctx = metres > 0 ? await resolveCharacterActionContext(supabase, entityId, params.campaignId, params.locale) : null;
    if (ctx) {
      aptitudes = ctx.sheet.features.map((f) => f.key);
      // V4-119 : Ralenti par une botte, 3 m de moins jusqu'au début du prochain tour de son auteur.
      const speed = vitesseRalentie(feetToPlanMetres(ctx.sheet.speed.value), Array.isArray(etats) ? etats.filter((c): c is string => typeof c === "string") : []);
      const spent = await spendMovementFor(supabase, { campaignId: params.campaignId, actor: { participantId: params.participantId }, metres, speedMetres: speed, callerIsGm });
      if (spent) movement = { moved: spent.moved, speed: spent.interdit ? 0 : speed, over: spent.over };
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
  if (before && params.position && combat.status === "running") {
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
  const murFranchi = zones && before && params.position && !objetDeSort ? murQuiBloqueLePas(zones.scene.zones, before, params.position, passantDe(etats)) : null;

  // V4-108 (D5) : entrer dans une zone qui agit (ou la traverser), ou l'emporter sur d'autres créatures.
  let frappes: string[] = [];
  if (zones && params.position && zones.scene.zones.length > 0) {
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

  const note = `${label} : ${libellePosition(before)} → ${libellePosition(params.position)}${movement ? `, ${arrondi(movement.moved)} m sur ${movement.speed} m${movement.over ? " (dépassement)" : ""}` : ""}${opportunites.length > 0 ? `. ${opportunites.join(" ")}` : ""}${peur.length > 0 ? `. Effrayé : s'approche de ${peur.join(", ")}, ce que la règle interdit` : ""}${murFranchi ? `. Traverse ${murFranchi.label}, ce que le mur interdit` : ""}${frappes.length > 0 ? `. ${frappes.join(" ; ")}` : ""}${emportee ? `. ${emportee}` : ""}`;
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

  return { ok: true, participantId: params.participantId, position: params.position, movement };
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
  params: { campaignId: string; combat: CombatRow; ligne: CombatParticipantRow; vers: Point; callerIsGm: boolean; userId: string; locale: Locale; /** V4-113 : le verbe du journal (« est repoussé·e ») ; défaut : se téléporte. */ verbe?: string },
): Promise<boolean> {
  const before = params.ligne.pos_x !== null && params.ligne.pos_y !== null ? { x: Number(params.ligne.pos_x), y: Number(params.ligne.pos_y) } : null;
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
  const lu = lirePlacement(params.jeton, engineSigningKeyFromEnv());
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
  return ecrit ? { ok: true, participantId: ligne.id, position } : { ok: false, reason: "refused" };
}
