import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { goTo } from "@/src/core/rules/scenePositions";
import { planLight, planSight } from "@/src/core/rules/planSight";
import { planViewOf, type PlanView } from "@/src/core/rules/planView";
import { ambientIn } from "@/src/core/rules/searchReach";
import type { Point } from "@/src/core/rules/geometry";
import { getCampaignById, getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { planDeLaPiece, poserLePj, positionDuPj, positionsAJour, type PlanDuLieu } from "@/src/server/services/scenePlan";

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
 * Coût (`docs/QUOTAS.md`) : à l'ouverture de l'onglet Plan et après chaque
 * tour, la campagne, le personnage, la scène, les blocs du lieu, la fiche
 * (vision dans le noir, lumière portée : quelques lectures groupées) et les
 * noms des présents vus ; un déplacement y ajoute une écriture de la scène.
 */

export type VueDuPlan = PlanView & {
  /** Le lieu et l'espace : la clé sous laquelle le client garde son souvenir des cases vues. */
  cle: string;
};

export type VueDuPlanResult =
  | { ok: true; view: VueDuPlan }
  | { ok: false; reason: "not_found" | "not_solo" | "forbidden" | "no_scene" | "in_combat" };

interface Contexte {
  scene: SceneState;
  pcId: string;
  lu: PlanDuLieu;
  entry: string;
}

async function lireLeContexte(
  supabase: TypedClient,
  params: { campaignId: string; userId: string },
): Promise<{ ok: true; ctx: Contexte } | { ok: false; reason: "not_found" | "not_solo" | "forbidden" | "no_scene" | "in_combat" }> {
  const campaign = await getCampaignById(supabase, params.campaignId);
  if (!campaign) return { ok: false, reason: "not_found" };
  if (campaign.mode !== "solo") return { ok: false, reason: "not_solo" };
  if (campaign.gm_user_id !== params.userId) return { ok: false, reason: "forbidden" };
  const [pcId, sceneLue] = await Promise.all([
    getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId }),
    getSceneState(supabase, params.campaignId),
  ]);
  if (!pcId) return { ok: false, reason: "forbidden" };
  if (!sceneLue) return { ok: false, reason: "no_scene" };
  // En combat, c'est le plan du combat qui se montre (V3.2-127 l'amènera ici).
  if (sceneLue.activeCombatId) return { ok: false, reason: "in_combat" };
  const lu = await planDeLaPiece(supabase, sceneLue);
  if (!lu) return { ok: false, reason: "no_scene" };
  // Avant le premier tour dans cette pièce, personne n'est encore posé : on pose sans écrire.
  const tenu = positionsAJour(sceneLue, lu, pcId);
  return { ok: true, ctx: { scene: tenu.scene, pcId, lu, entry: tenu.entry } };
}

async function vueDepuis(supabase: TypedClient, campaignId: string, ctx: Contexte): Promise<VueDuPlan> {
  const { scene, pcId, lu } = ctx;
  const from = positionDuPj(scene, pcId);
  const fiche = await resolveCharacterActionContext(supabase, pcId, campaignId, "fr");
  const carried = fiche?.sheet.light && from ? [{ pos: from, ...fiche.sheet.light }] : [];
  const light = planLight(lu.plan, { ambient: ambientIn(scene.lighting, lu.exposure), daylight: scene.lighting, carried });
  const sight = from ? planSight(lu.plan, from) : new Set<number>();
  const at = scene.positions?.at ?? {};

  // D'abord sans noms : seuls ceux qui restent dans la vue en reçoivent un, lu en une requête.
  const gens = [
    ...presentsIci(scene).map((p) => ({ id: p.entityId, name: "", kind: "present" as const })),
    ...esquissesIci(scene).map((s) => ({ id: s.id, name: s.name, kind: "sketch" as const })),
  ].flatMap((g) => (at[g.id] ? [{ ...g, at: at[g.id]! }] : []));
  const people = [...(from ? [{ id: pcId, name: fiche?.entityName ?? "", kind: "pc" as const, at: from }] : []), ...gens];
  const vue = planViewOf({ plan: lu.plan, from, light, sight, darkvision: fiche?.sheet.senses.darkvision?.value ?? 0, people, exposure: lu.exposure });

  const aNommer = vue.people.filter((p) => p.kind === "present").map((p) => p.id);
  if (aNommer.length > 0) {
    const noms = new Map((await listEntitiesByIds(supabase, aNommer)).map((e) => [e.id, e.name]));
    vue.people = vue.people.map((p) => (p.kind === "present" ? { ...p, name: noms.get(p.id) ?? "" } : p));
  }
  return { ...vue, cle: `${scene.locationId}/${lu.spaceKey}` };
}

export async function loadVueDuPlan(supabase: TypedClient, params: { campaignId: string; userId: string }): Promise<VueDuPlanResult> {
  const r = await lireLeContexte(supabase, params);
  if (!r.ok) return r;
  return { ok: true, view: await vueDepuis(supabase, params.campaignId, r.ctx) };
}

/**
 * Le personnage va vers `target` (en mètres). Refusé sans place libre ou hors
 * du plan (`no_place`). Le déplacement dans une pièce ne fait pas passer de
 * temps : quelques pas, comme « je m'approche du comptoir » (V3.2-125).
 */
export async function deplacerSurLePlan(
  supabase: TypedClient,
  params: { campaignId: string; userId: string; target: Point },
): Promise<VueDuPlanResult | { ok: false; reason: "no_place" }> {
  const r = await lireLeContexte(supabase, params);
  if (!r.ok) return r;
  const { scene, pcId, lu, entry } = r.ctx;
  const moved = scene.positions ? goTo(lu.plan, scene.positions.at, pcId, params.target) : null;
  if (!moved) return { ok: false, reason: "no_place" };
  const next = poserLePj(scene, lu, { pcId, entry, point: moved.point });
  await putSceneState(supabase, { campaignId: params.campaignId, state: next, updatedBy: params.userId });
  return { ok: true, view: await vueDepuis(supabase, params.campaignId, { ...r.ctx, scene: next }) };
}
