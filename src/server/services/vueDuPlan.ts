import "server-only";
import { sourcesDesMarques, sourcesPortees } from "@/src/core/rules/lumieres";
import { rueDuPlanCourant } from "@/src/core/worldgen/ville/marcheEnVille";
import { sortieTouchee } from "@/src/core/worldgen/ville/flanerie";
import { flanerDansLaScene } from "@/src/server/services/ruesDeLaScene";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { pieceCourante, type SceneState } from "@/src/core/rules/scene";
import { solDifficileDuLieu } from "@/src/server/services/deplacementSolo";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { goTo } from "@/src/core/rules/scenePositions";
import { planLight, planSight } from "@/src/core/rules/planSight";
import { planViewOf, type PlanView } from "@/src/core/rules/planView";
import { ARMES_DU_PNJ, auSolDeLaPiece } from "@/src/core/rules/auSol";
import { deNom } from "@/src/core/plume/accord";
import { ambientIn } from "@/src/core/rules/searchReach";
import type { VueDuDonjon } from "@/src/i18n/vueDuDonjonFr";
import { lireLeDonjon } from "@/src/server/services/vueDuDonjon";
import type { Point } from "@/src/core/rules/geometry";
import { getCampaignById, getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { joueCeSolo } from "@/src/server/services/quiJoue";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { listCombatParticipants } from "@/src/server/repos/combats";
import { feetToPlanMetres } from "@/src/core/rules/geometry";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import {
  pasDuPjEnCombat,
  planDeLaPiece,
  poserLePj,
  positionDuPj,
  positionsAJour,
  positionsDuCombat,
  zonesDepuis,
  type PlanDuLieu,
} from "@/src/server/services/scenePlan";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-140 (ADR 0133) — le plan de la pièce tel que le personnage le voit, et
 * le déplacement qu'on y propose au toucher.
 *
 * Tout le filtrage se fait ici, avant l'envoi (règle absolue 5) : seules les
 * cases vues maintenant partent (`planViewOf`). La personne qui joue est la MJ
 * de sa partie solo, la RLS lui rend donc tout le lieu ; c'est ce filtre, et
 * lui seul, qui retient ce que le personnage ne voit pas.
 *
 * Le client ne décide d'aucune place : il propose un point, le moteur le
 * change en place libre (`goTo`) et écrit la scène.
 *
 * V3.2-127 — En combat, le même plan montre les participants à leur place de
 * combat (leur étiquette pour nom), et un toucher déplace la ligne du
 * personnage, au plus du mouvement qui lui reste ce round (`pasDuPjEnCombat`).
 *
 * Coût (`docs/QUOTAS.md`) : à l'ouverture du palier de la pièce (onglet Carte, V5-12) et après chaque
 * tour, la campagne, le personnage, la scène, les blocs du lieu, la fiche
 * (vision dans le noir, lumière portée : quelques lectures groupées) et les
 * noms des présents vus ; un déplacement y ajoute une écriture de la scène.
 * En combat : les lignes du combat au lieu des noms ; un déplacement lit le
 * combat et écrit la ligne du personnage, puis la scène (les zones).
 */

export type VueDuPlan = PlanView & {
  /** Le lieu et l'espace : la clé sous laquelle le client garde son souvenir des cases vues. */
  cle: string;
  /** V5-12 : le nom de la pièce où l'on est, pour le fil de la carte ; `null` hors de toute pièce nommée. */
  piece: string | null;
  /** V4-359 : dans un lieu à plusieurs niveaux seulement. */
  donjon?: VueDuDonjon;
};

export type VueDuPlanResult =
  | { ok: true; view: VueDuPlan }
  | { ok: false; reason: "not_found" | "not_solo" | "forbidden" | "no_scene" };

type LignesDuCombat = Awaited<ReturnType<typeof listCombatParticipants>>;

interface Contexte {
  worldId: string;
  scene: SceneState;
  pcId: string;
  lu: PlanDuLieu;
  entry: string;
  /** En combat : les lignes du combat, d'où viennent les places. */
  combat: { id: string; rows: LignesDuCombat } | null;
}

async function lireLeContexte(
  supabase: TypedClient,
  params: { campaignId: string; userId: string },
): Promise<{ ok: true; ctx: Contexte } | { ok: false; reason: "not_found" | "not_solo" | "forbidden" | "no_scene" }> {
  const campaign = await getCampaignById(supabase, params.campaignId);
  if (!campaign) return { ok: false, reason: "not_found" };
  if (campaign.mode !== "solo") return { ok: false, reason: "not_solo" };
  if (!(await joueCeSolo(supabase, campaign, params.userId))) return { ok: false, reason: "forbidden" };
  const [pcId, sceneLue] = await Promise.all([
    getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId }),
    getSceneState(supabase, params.campaignId),
  ]);
  if (!pcId) return { ok: false, reason: "forbidden" };
  if (!sceneLue) return { ok: false, reason: "no_scene" };
  const lu = await planDeLaPiece(supabase, sceneLue);
  if (!lu) return { ok: false, reason: "no_scene" };
  // V3.2-127 : en combat, les places sont celles des lignes du combat, figées dans la scène depuis l'ouverture.
  if (sceneLue.activeCombatId) {
    const rows = await listCombatParticipants(supabase, sceneLue.activeCombatId);
    return { ok: true, ctx: { worldId: campaign.world_id, scene: sceneLue, pcId, lu, entry: "", combat: { id: sceneLue.activeCombatId, rows } } };
  }
  // Avant le premier tour dans cette pièce, personne n'est encore posé : on pose sans écrire.
  const tenu = positionsAJour(sceneLue, lu, pcId);
  return { ok: true, ctx: { worldId: campaign.world_id, scene: tenu.scene, pcId, lu, entry: tenu.entry, combat: null } };
}

type Fiche = Awaited<ReturnType<typeof resolveCharacterActionContext>>;

async function vueDepuis(supabase: TypedClient, campaignId: string, ctx: Contexte, ficheLue?: Fiche): Promise<VueDuPlan> {
  const { scene, pcId, lu } = ctx;
  const fiche = ficheLue ?? (await resolveCharacterActionContext(supabase, pcId, campaignId, "fr"));
  if (ctx.combat) return vueDuCombat(ctx, ctx.combat.rows, fiche);
  const from = positionDuPj(scene, pcId);
  const carried = fiche && from ? sourcesPortees(from, fiche.sheet.light, fiche.activeEffects) : [];
  const light = planLight(lu.plan, { ambient: ambientIn(scene.lighting, lu.exposure), daylight: scene.lighting, carried });
  const sight = from ? planSight(lu.plan, from) : new Set<number>();
  const at = scene.positions?.at ?? {};

  // D'abord sans noms : seuls ceux qui restent dans la vue en reçoivent un, lu en une requête.
  const gens = [
    ...presentsIci(scene).map((p) => ({ id: p.entityId, name: "", kind: "present" as const })),
    ...esquissesIci(scene).map((s) => ({ id: s.id, name: s.name, kind: "sketch" as const })),
  ].flatMap((g) => (at[g.id] ? [{ ...g, at: at[g.id]! }] : []));
  const people = [...(from ? [{ id: pcId, name: fiche?.entityName ?? "", kind: "pc" as const, at: from }] : []), ...gens];
  // V4-180 : ce que le personnage a lâché ici (hors combat, il ne reste que ses objets à lui).
  const ground = auSolDeLaPiece(scene).filter((o) => o.itemId !== ARMES_DU_PNJ).map((o) => ({ id: `${o.entityId}:${o.itemId}`, label: o.label, at: o.point }));
  const vue = planViewOf({ plan: lu.plan, from, light, sight, darkvision: fiche?.sheet.senses.darkvision?.value ?? 0, people, exposure: lu.exposure, ground });

  const aNommer = vue.people.filter((p) => p.kind === "present").map((p) => p.id);
  if (aNommer.length > 0) {
    const noms = new Map((await listEntitiesByIds(supabase, aNommer)).map((e) => [e.id, e.name]));
    vue.people = vue.people.map((p) => (p.kind === "present" ? { ...p, name: noms.get(p.id) ?? "" } : p));
  }
  return { ...vue, cle: `${scene.locationId}/${lu.spaceKey}`, piece: pieceCourante(scene) };
}

/** En combat : les participants posés, le personnage compris ; leur étiquette de combat sert de nom (aucune lecture de plus). */
function vueDuCombat(ctx: Contexte, rows: LignesDuCombat, fiche: Fiche): VueDuPlan {
  const { scene, pcId, lu } = ctx;
  const at = positionsDuCombat(rows);
  const pj = rows.find((r) => r.entity_id === pcId);
  const from = pj ? (at[pj.id] ?? null) : null;
  // V4-187 : la torche d'un PNJ (marque `lumiere:` sur sa ligne) éclaire autour de lui.
  const desPnj = rows.flatMap((r) => (r.id !== pj?.id && at[r.id] ? sourcesDesMarques(at[r.id]!, r.conditions) : []));
  const carried = [...(fiche && from ? sourcesPortees(from, fiche.sheet.light, fiche.activeEffects) : []), ...desPnj];
  const light = planLight(lu.plan, { ambient: ambientIn(scene.lighting, lu.exposure), daylight: scene.lighting, carried });
  const sight = from ? planSight(lu.plan, from) : new Set<number>();
  const people = rows.flatMap((r) => {
    const p = at[r.id];
    if (!p) return [];
    const estPj = r.id === pj?.id;
    return [{ id: estPj ? pcId : r.id, name: estPj ? (fiche?.entityName ?? r.label) : r.label, kind: estPj ? ("pc" as const) : ("present" as const), at: p }];
  });
  // V4-180 : ce qui est tombé au sol ; les armes d'un PNJ prennent son étiquette de combat.
  const ground = auSolDeLaPiece(scene).map((o) => {
    const ligne = o.itemId === ARMES_DU_PNJ ? rows.find((r) => r.entity_id === o.entityId) : undefined;
    return { id: `${o.entityId}:${o.itemId}`, label: o.itemId === ARMES_DU_PNJ ? (ligne ? `Armes ${deNom(ligne.label)}` : "Des armes") : o.label, at: o.point };
  });
  const vue = planViewOf({ plan: lu.plan, from, light, sight, darkvision: fiche?.sheet.senses.darkvision?.value ?? 0, people, exposure: lu.exposure, ground });
  return { ...vue, cle: `${scene.locationId}/${lu.spaceKey}`, piece: pieceCourante(scene) };
}

export async function loadVueDuPlan(supabase: TypedClient, params: { campaignId: string; userId: string }): Promise<VueDuPlanResult> {
  const r = await lireLeContexte(supabase, params);
  if (!r.ok) return r;
  const { scene, pcId } = r.ctx;
  const fiche = await resolveCharacterActionContext(supabase, pcId, params.campaignId, "fr");
  const [vue, donjon] = await Promise.all([vueDepuis(supabase, params.campaignId, r.ctx, fiche), fiche ? leDonjon(supabase, { ...params, scene, pcId, fiche }) : null]);
  return { ok: true, view: { ...vue, ...(donjon ? { donjon } : {}) } };
}

/** Une réglette illisible n'enlève pas le plan. */
async function leDonjon(supabase: TypedClient, p: Parameters<typeof lireLeDonjon>[1]): Promise<VueDuDonjon | null> {
  try {
    return await lireLeDonjon(supabase, p);
  } catch (e) {
    console.error("Niveaux du lieu illisibles pour le plan", p.scene.locationId, e);
    return null;
  }
}

/**
 * Le personnage va vers `target` (en mètres). Refusé sans place libre ou hors
 * du plan (`no_place`). Le déplacement dans une pièce ne fait pas passer de
 * temps : quelques pas, comme « je m'approche du comptoir » (V3.2-125).
 */
export async function deplacerSurLePlan(
  supabase: TypedClient,
  params: { campaignId: string; userId: string; target: Point },
): Promise<VueDuPlanResult | { ok: false; reason: "no_place" | "no_movement" }> {
  const r = await lireLeContexte(supabase, params);
  if (!r.ok) return r;
  const { scene, pcId, lu, entry } = r.ctx;
  if (r.ctx.combat) return deplacerEnCombatAuToucher(supabase, { ...params, ctx: r.ctx, combat: r.ctx.combat });
  // V3.2-171 — dans la rue, toucher la sortie vers une rue voisine y fait flâner, comme la phrase du joueur.
  const rue = rueDuPlanCourant(scene);
  const versRue = rue ? sortieTouchee(lu.plan, params.target, rue.neighbours.map((n) => n.id)) : null;
  if (versRue) {
    const pas = await flanerDansLaScene(supabase, {
      scene,
      cible: { kind: "troncon", id: versRue },
      worldId: r.ctx.worldId,
      campaignId: params.campaignId,
      userId: params.userId,
      suivent: [pcId, ...presentsIci(scene).filter((p) => p.zone === "engaged").map((p) => p.entityId)],
    });
    if (!pas.bouge) return { ok: false, reason: "no_place" };
    await putSceneState(supabase, { campaignId: params.campaignId, state: pas.scene, updatedBy: params.userId });
    const relu = await lireLeContexte(supabase, params);
    if (!relu.ok) return relu;
    return { ok: true, view: await vueDepuis(supabase, params.campaignId, relu.ctx) };
  }
  const moved = scene.positions ? goTo(lu.plan, scene.positions.at, pcId, params.target) : null;
  if (!moved) return { ok: false, reason: "no_place" };
  const next = poserLePj(scene, lu, { pcId, entry, point: moved.point });
  await putSceneState(supabase, { campaignId: params.campaignId, state: next, updatedBy: params.userId });
  return { ok: true, view: await vueDepuis(supabase, params.campaignId, { ...r.ctx, scene: next }) };
}

/**
 * V3.2-127 — En combat, toucher le plan déplace la ligne du personnage vers
 * la place libre la plus proche du point, par un chemin qui contourne les
 * meubles, au plus du mouvement qui lui reste ce round. Tout parcouru :
 * `no_movement`. Les zones des présents sont relues depuis sa place.
 */
async function deplacerEnCombatAuToucher(
  supabase: TypedClient,
  params: { campaignId: string; userId: string; target: Point; ctx: Contexte; combat: { id: string; rows: LignesDuCombat } },
): Promise<VueDuPlanResult | { ok: false; reason: "no_place" | "no_movement" }> {
  const { ctx, combat } = params;
  const at = positionsDuCombat(combat.rows);
  const pj = combat.rows.find((r) => r.entity_id === ctx.pcId);
  if (!pj || !at[pj.id]) return { ok: false, reason: "no_place" };
  const visee = goTo(ctx.lu.plan, at, pj.id, params.target);
  if (!visee) return { ok: false, reason: "no_place" };
  const fiche = await resolveCharacterActionContext(supabase, ctx.pcId, params.campaignId, "fr");
  const vitesse = fiche ? feetToPlanMetres(fiche.sheet.speed.value) : 9;
  // V4-91 : le sol du lieu (marais, éboulis, neige dehors) compte comme par une phrase ; une panne le laisse ordinaire.
  let lieuDifficile = false;
  try {
    lieuDifficile = await solDifficileDuLieu(supabase, { scene: ctx.scene, exposure: ctx.lu.exposure, worldId: ctx.worldId, campaignId: params.campaignId });
  } catch (e) {
    console.error("Sol du lieu illisible pour le coût du pas", ctx.scene.locationId, e);
  }
  const pas = await pasDuPjEnCombat(supabase, { combatId: combat.id, rows: combat.rows, plan: ctx.lu.plan, dest: visee.point, vitesse, taille: fiche?.sheet.size.value, pcId: ctx.pcId, campaignId: params.campaignId, lieuDifficile });
  if (!pas) return { ok: false, reason: "no_place" };
  if (pas.metres === 0) return pas.reste <= 0 ? { ok: false, reason: "no_movement" } : { ok: false, reason: "no_place" };
  // V4-68 : ceux qu'il traîne ont bougé avec lui.
  const ici = { ...at, ...pas.suivent, [pj.id]: pas.point };
  const scene = zonesDepuis(ctx.scene, combat.rows, ici, pas.point);
  await putSceneState(supabase, { campaignId: params.campaignId, state: scene, updatedBy: params.userId });
  const rows = combat.rows.map((r) => (r.id === pj.id ? { ...r, pos_x: pas.point.x, pos_y: pas.point.y } : pas.suivent?.[r.id] ? { ...r, pos_x: pas.suivent[r.id]!.x, pos_y: pas.suivent[r.id]!.y } : r));
  return { ok: true, view: await vueDepuis(supabase, params.campaignId, { ...ctx, scene, combat: { id: combat.id, rows } }, fiche) };
}
