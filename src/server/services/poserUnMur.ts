import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Point } from "@/src/core/rules/geometry";
import { effectToRow } from "@/src/core/rules/durableEffects";
import { coteOppose, dansLeMur, murPoseParCoudes, murPoseParDeuxPoints, retournesParLeLanceur, zonesPosees } from "@/src/core/rules/zones";
import { getCampaign } from "@/src/server/services/campaigns";
import { apparitionDuMur } from "@/src/server/services/zonesALaTable";
import type { ZoneWall } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { getCombatById, listCombatParticipants, updateCombatParticipant } from "@/src/server/repos/combats";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { deleteFeatureEffect, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { endFormsAndSummons } from "@/src/server/services/combatForms";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { applySignedEngineChange, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { effetsDuCombat } from "@/src/server/services/marquesEtTransferts";
import { ancreDeLaZone, lireLesZones, posOf } from "@/src/server/services/zonesLecture";
import { estObjetDeSort } from "@/src/core/rules/targeting";

type TypedClient = SupabaseClient<Database>;

export type PoserUnMurRefus = "not_found" | "not_running" | "not_a_wall" | "not_yours" | "no_side" | "not_free";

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
  p: { campaignId: string; combatId: string; userId: string; zoneId: string; geste:
    | {
        a: Point;
        b: Point;
        cote?: NonNullable<ZoneWall["active_side"]>;
        /**
         * V4-181 — le côté où le mur repousse qui est pris dedans : les lignes à pousser de l'autre côté que le leur
         * (choisies à l'écran), ou `"lanceur"` (le solo) : ses adversaires loin de lui, ses alliés de son côté.
         */
        retournes?: readonly string[] | "lanceur";
      }
    | { retourner: true }
    /** V4-181 (esquisse A) : un mur à forme libre (Mur de vent), posé par coudes dans l'ordre des touches. */
    | { points: readonly Point[] };
  },
): Promise<{ ok: true; /** V4-179 : ce que l'apparition du mur a fait. */ phrases: string[] } | { ok: false; reason: PoserUnMurRefus }> {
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
  } else if ("points" in p.geste) {
    const pose = wall.free_shape && zone.area.shape === "line" ? murPoseParCoudes(wall, zone.area, p.geste.points) : null;
    if (!pose) return { ok: false, reason: "not_free" };
    wall = pose.wall;
    centre = pose.centre;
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
  // V4-179 : la première pose est l'apparition du mur (sa taille posée n'existait pas) : qui est dedans en est repoussé
  // (Mur de force, de pierre), ou sauvegarde (Mur de feu). Une panne n'annule pas la pose ; le MJ résout à la main.
  let apparition: string[] = [];
  if (centre && zone.wall.size === undefined) {
    try {
      const campagne = await getCampaign(supabase, p.campaignId);
      const scene = campagne ? await lireLesZones(supabase, { campaignId: p.campaignId, combatId: combat.id, lignes, pcEntityIds: pcIds, callerIsGm: gm }) : null;
      const posee = zonesPosees([{ ...effet, zone: { ...zone, wall } }], () => centre)[0];
      if (campagne && scene && posee) {
        const mine = gm ? null : await getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.userId });
        // V4-181 : posé là où se tient une créature, le sort prend fin sans effet (Mur prismatique).
        const occupe = zone.wall.fails_if_occupied === true && lignes.some((l) => !estObjetDeSort(l) && (l.hp_current ?? 1) > 0 && posOf(l) !== null && dansLeMur(posee, posOf(l)!));
        if (occupe) {
          const porteur = lignes.find((l) => l.entity_id === effet.bearer || `participant:${l.id}` === effet.bearer);
          if (gm) await deleteFeatureEffect(supabase, effet.instanceId);
          else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "effect_remove", id: effet.instanceId }] });
          if (porteur && effet.ruleKey) await endFormsAndSummons(supabase, { campaignId: p.campaignId, combatId: combat.id, bearerParticipantId: porteur.id, sourceRuleKey: effet.ruleKey, callerIsGm: gm });
          apparition = [`${effet.label} est posé là où se tient une créature : le sort prend fin sans effet`];
        } else {
          const choix = "retournes" in p.geste ? p.geste.retournes : undefined;
          const lanceur = lignes.find((l) => l.entity_id === effet.bearer && !l.summoned_by);
          const lanceurEn = lanceur ? posOf(lanceur) : null;
          const retournes =
            choix === "lanceur"
              ? lanceur && lanceurEn
                ? retournesParLeLanceur(posee, lanceurEn, lignes.filter((l) => !estObjetDeSort(l)).map((l) => ({ id: l.id, pos: posOf(l), allie: l.is_ally === lanceur.is_ally })))
                : []
              : (choix ?? []);
          apparition = await apparitionDuMur(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, combat, lignes, pcEntityIds: pcIds, zone: posee, campDe: scene.campDe, callerId: p.userId, callerIsGm: gm, retournes, ...(mine ? { ownEntityId: mine } : {}) });
        }
      }
    } catch (err) {
      console.error("V4-179 : l'apparition du mur n'a pas été jouée", effet.instanceId, err);
    }
  }
  const cible = objet ?? lignes.find((l) => l.entity_id === effet.bearer);
  if (cible) {
    const ce = "retourner" in p.geste ? `${effet.label} : le côté actif est retourné` : `${effet.label} posé sur le plan (${Math.round((wall.size ?? zone.area.size) * 10) / 10} m${zone.area.shape === "line" ? "" : " de rayon"})`;
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: cible.id, before: null, after: null, note: [ce, ...apparition].join(" ; "), actorUserId: p.userId, actor: gm ? "gm" : "player" });
  }
  return { ok: true, phrases: apparition };
}
