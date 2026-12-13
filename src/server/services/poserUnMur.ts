import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Point } from "@/src/core/rules/geometry";
import { effectToRow } from "@/src/core/rules/durableEffects";
import { coteOppose, murPoseParDeuxPoints } from "@/src/core/rules/zones";
import type { ZoneWall } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { getCombatById, listCombatParticipants, updateCombatParticipant } from "@/src/server/repos/combats";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { applySignedEngineChange, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { effetsDuCombat } from "@/src/server/services/marquesEtTransferts";
import { ancreDeLaZone } from "@/src/server/services/zonesLecture";

type TypedClient = SupabaseClient<Database>;

export type PoserUnMurRefus = "not_found" | "not_running" | "not_a_wall" | "not_yours" | "no_side";

/**
 * V4-143 (esquisse A) — poser un mur sur le plan par deux touches (une ligne
 * du premier point au second, ou un anneau centré sur le premier), ou
 * retourner son côté actif (la flèche du Mur de feu). Le MJ pose tous les
 * murs ; une joueuse, ceux que son personnage a lancés.
 *
 * Écrit : l'effet qui porte le mur (son orientation, sa taille, son côté ;
 * par la RLS, `can_edit_entity` de son porteur), et la place de l'objet du
 * sort, qui est le centre du mur (le MJ directement, une joueuse par une
 * écriture signée). Coût (QUOTAS) : le combat, ses lignes, les personnages,
 * les effets du combat (quatre lectures), deux écritures et une ligne de
 * journal, seulement au geste.
 */
export async function poserUnMur(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; userId: string; zoneId: string; geste: { a: Point; b: Point; cote?: NonNullable<ZoneWall["active_side"]> } | { retourner: true } },
): Promise<{ ok: true } | { ok: false; reason: PoserUnMurRefus }> {
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat || combat.campaign_id !== p.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  const gm = (await checkCombatAccess(supabase, { userId: p.userId, campaignId: p.campaignId, combatId: p.combatId })) === "ok";
  const pcIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const lignes = gm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
  const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIds, callerIsGm: gm });
  const effet = effets.find((e) => e.instanceId === p.zoneId);
  if (!effet) return { ok: false, reason: "not_found" };
  const zone = effet.zone;
  if (!zone?.wall) return { ok: false, reason: "not_a_wall" };
  if (!gm) {
    // Une joueuse ne pose que le mur de son personnage (l'effet est sur sa fiche).
    const mine = await getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.userId });
    if (!mine || effet.bearer !== mine) return { ok: false, reason: "not_yours" };
  }
  const ancreId = ancreDeLaZone({ ...effet, zone }, lignes, pcIds);
  const objet = ancreId ? lignes.find((l) => l.id === ancreId) : undefined;

  let wall = zone.wall;
  let centre: Point | null = null;
  if ("retourner" in p.geste) {
    if (!wall.active_side) return { ok: false, reason: "no_side" };
    wall = { ...wall, active_side: coteOppose(wall.active_side) };
  } else {
    const pose = murPoseParDeuxPoints(wall, zone.area, p.geste.a, p.geste.b, p.geste.cote);
    wall = pose.wall;
    centre = pose.centre;
  }

  const row = effectToRow({ ...effet, zone: { ...zone, wall } }, effet.ruleKey ?? effet.effectId);
  await updateFeatureEffect(supabase, effet.instanceId, { payload: row.payload as unknown as Json });
  // Le mur est centré sur son objet de sort : posé, le jeton y va (un mur sans jeton n'est nulle part).
  if (centre && objet && objet.summoned_by) {
    if (gm) await updateCombatParticipant(supabase, objet.id, { position: centre });
    else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "position", id: objet.id, position: centre }] });
  }
  const cible = objet ?? lignes.find((l) => l.entity_id === effet.bearer);
  if (cible) {
    const ce = "retourner" in p.geste ? `${effet.label} : le côté actif est retourné` : `${effet.label} posé sur le plan (${Math.round((wall.size ?? zone.area.size) * 10) / 10} m${zone.area.shape === "line" ? "" : " de rayon"})`;
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: cible.id, before: null, after: null, note: ce, actorUserId: p.userId, actor: gm ? "gm" : "player" });
  }
  return { ok: true };
}
