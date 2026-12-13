import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Point } from "@/src/core/rules/geometry";
import { effectToRow } from "@/src/core/rules/durableEffects";
import { angleVers, gazDisperses, zonesPosees, type ZonePosee } from "@/src/core/rules/zones";
import { getCampaign } from "@/src/server/services/campaigns";
import { apparitionDuMur } from "@/src/server/services/zonesALaTable";
import { getCombatById, listCombatParticipants, listCombatsForCampaign, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { deleteFeatureEffect, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { endFormsAndSummons } from "@/src/server/services/combatForms";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { applySignedEngineChange, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { effetsDuCombat } from "@/src/server/services/marquesEtTransferts";
import { ancreDeLaZone, lireLesZones, posOf, type ScèneDesZones } from "@/src/server/services/zonesLecture";
import { depenserGesteSolo, spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";
import { lireTournerLeVent } from "@/src/core/rules/actionsCommunes";
import { briquesDeLEffet } from "@/src/core/rules/durableEffects";
import { TOURNER_LE_VENT_FR } from "@/src/i18n/fr";
import type { SceneState } from "@/src/core/rules/scene";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";

type TypedClient = SupabaseClient<Database>;

export type DirigerLeVentRefus = "not_found" | "not_running" | "not_aimed" | "not_yours" | "no_direction" | "no_bonus";

/**
 * V4-187 (esquisse A de l'auteur) — une touche dirige une ligne de vent
 * (Bourrasque) depuis son porteur vers le point touché. La première fois,
 * c'est son apparition : qui est dans la ligne sauvegarde (repoussé sur un
 * échec), et les gaz qu'elle touche se dispersent. Ensuite, « Tourner le
 * vent » coûte l'action Bonus du porteur (le MJ le fait sans compter) et
 * disperse les gaz de la nouvelle direction.
 *
 * Le MJ écrit directement ; une joueuse, par écritures signées, seulement pour
 * le vent de son personnage. `solo` : les jetons repoussés bougent (à la
 * table, la poussée s'annonce et la table place le jeton, V4-147).
 *
 * Coût (QUOTAS) : au geste seulement ; les lignes, les effets du combat, une
 * écriture de l'effet, puis l'apparition et la dispersion.
 */
export async function dirigerLeVent(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; userId: string; zoneId: string; vers: Point; solo?: boolean },
): Promise<{ ok: true; phrases: string[] } | { ok: false; reason: DirigerLeVentRefus }> {
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat || combat.campaign_id !== p.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  const gm = p.solo === true || (await checkCombatAccess(supabase, { userId: p.userId, campaignId: p.campaignId, combatId: p.combatId })) === "ok";
  const pcIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const lignes = gm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
  const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIds, callerIsGm: gm });
  const effet = effets.find((e) => e.instanceId === p.zoneId);
  if (!effet) return { ok: false, reason: "not_found" };
  const zone = effet.zone;
  if (!zone?.aimed) return { ok: false, reason: "not_aimed" };
  const mine = gm ? null : await getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.userId });
  if (!gm && (!mine || effet.bearer !== mine)) return { ok: false, reason: "not_yours" };
  const porteurId = ancreDeLaZone({ ...effet, zone }, lignes, pcIds);
  const porteur = porteurId ? lignes.find((l) => l.id === porteurId) : undefined;
  const depuis = porteur ? posOf(porteur) : null;
  const angle = depuis ? angleVers(depuis, p.vers) : null;
  if (!porteur || !depuis || angle === null) return { ok: false, reason: "no_direction" };

  const premiere = zone.aim === undefined;
  // Tourner le vent : l'action Bonus du porteur (une joueuse ; le MJ arbitre et tourne sans compter).
  if (!premiere && !gm && mine) {
    const r = await spendTurnBudgetFor(supabase, { campaignId: p.campaignId, actor: { entityId: mine }, kind: "bonus", attacksPerAction: 1, callerIsGm: false, callerId: p.userId });
    if (!r || r.over) return { ok: false, reason: "no_bonus" };
  }
  const dirige = { ...effet, zone: { ...zone, aim: angle } };
  const row = effectToRow(dirige, effet.ruleKey ?? effet.effectId);
  // L'effet est sur la fiche du lanceur : la joueuse l'écrit elle-même, comme la pose d'un mur.
  await updateFeatureEffect(supabase, effet.instanceId, { payload: row.payload as unknown as Json });

  const phrases: string[] = [];
  const campagne = await getCampaign(supabase, p.campaignId);
  const vent = zonesPosees([dirige], () => depuis)[0];
  if (campagne && vent) {
    const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: combat.id, lignes, pcEntityIds: pcIds, callerIsGm: true });
    phrases.push(...(await disperserLesGaz(supabase, { campaignId: p.campaignId, combat, lignes, scene, vent, callerIsGm: gm })));
    if (premiere) {
      phrases.push(
        ...(await apparitionDuMur(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, combat, lignes, pcEntityIds: pcIds, zone: vent, campDe: scene.campDe, callerId: p.userId, callerIsGm: gm, deplacerLesPousses: p.solo === true, ...(mine ? { ownEntityId: mine } : {}) })),
      );
    }
  }
  const ce = premiere ? `${effet.label} souffle depuis ${porteur.label}` : `${porteur.label} tourne ${effet.label} (action Bonus)`;
  if (!p.solo) await journalCombatEvent(supabase, combat, { target: "participant", targetId: porteur.id, before: null, after: null, note: [ce, ...phrases].join(" ; "), actorUserId: p.userId, actor: gm ? "gm" : "player" });
  return { ok: true, phrases: [ce, ...phrases] };
}

/**
 * V4-187 — un vent qui disperse les gaz (Bourrasque) : chaque gaz qu'il touche
 * prend fin (« la bourrasque disperse les gaz et vapeurs »), son objet de sort
 * quitte le plan. Rend les phrases du journal.
 */
export async function disperserLesGaz(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; lignes: readonly CombatParticipantRow[]; scene: ScèneDesZones; vent: ZonePosee; callerIsGm: boolean },
): Promise<string[]> {
  const phrases: string[] = [];
  for (const gaz of gazDisperses(p.scene.zones, p.vent)) {
    if (p.callerIsGm) await deleteFeatureEffect(supabase, gaz.instanceId);
    else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "effect_remove", id: gaz.instanceId }] });
    const lanceur = p.scene.ligneDe(gaz.source) ?? p.scene.ligneDe(gaz.bearer);
    if (lanceur && gaz.ruleKey) await endFormsAndSummons(supabase, { campaignId: p.campaignId, combatId: p.combat.id, bearerParticipantId: lanceur.id, sourceRuleKey: gaz.ruleKey, callerIsGm: p.callerIsGm });
    phrases.push(`${p.vent.label} disperse ${gaz.label}`);
  }
  return phrases;
}

/**
 * V4-187 — en solo, le moteur dirige le vent que le personnage vient de
 * lancer : vers la cible nommée (`entity:…` ou `participant:…`), sinon vers
 * l'adversaire le plus proche. Sans combat ou sans place sur le plan, le vent
 * reste au récit. Rend les phrases du tour.
 */
export async function dirigerLeVentEnSolo(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; pjEntityId: string; zoneId: string; cibleId: string | null; label: string },
): Promise<string[]> {
  try {
    const combat = (await listCombatsForCampaign(supabase, p.campaignId)).find((c) => c.status === "running") ?? null;
    if (!combat) return [`${p.label} souffle ; sans combat sur un plan, son effet reste au récit.`];
    const lignes = await listCombatParticipants(supabase, combat.id);
    const pj = lignes.find((l) => l.entity_id === p.pjEntityId);
    const ici = pj ? posOf(pj) : null;
    if (!pj || !ici) return [`${p.label} souffle ; sans place sur le plan, son effet reste au récit.`];
    const nommee = p.cibleId
      ? lignes.find((l) => (p.cibleId!.startsWith("participant:") ? l.id === p.cibleId!.slice("participant:".length) : l.entity_id === p.cibleId!.replace(/^entity:/, "")))
      : undefined;
    const proche = lignes
      .flatMap((l) => {
        const pos = l.is_ally !== pj.is_ally && (l.hp_current ?? 1) > 0 && !l.summoned_by ? posOf(l) : null;
        return pos ? [{ pos, d: Math.hypot(pos.x - ici.x, pos.y - ici.y) }] : [];
      })
      .sort((a, b) => a.d - b.d)[0];
    const vers = (nommee && nommee.id !== pj.id ? posOf(nommee) : null) ?? proche?.pos ?? null;
    if (!vers) return [`${p.label} souffle, mais sans cible ni adversaire en vue le moteur ne sait vers où : il reste au récit.`];
    const r = await dirigerLeVent(supabase, { campaignId: p.campaignId, combatId: combat.id, userId: p.callerId, zoneId: p.zoneId, vers, solo: true });
    return r.ok ? r.phrases.map((x) => `${x}.`) : [`${p.label} ne se dirige pas sur le plan (${r.reason}).`];
  } catch (e) {
    console.error("V4-187 : le vent n'a pas pu être dirigé en solo", p.zoneId, e);
    return [`${p.label} souffle ; le moteur n'a pas pu le diriger, son effet reste au récit.`];
  }
}

const sansAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * V4-187 (esquisse A, en solo) — « je tourne le vent vers l'ogre » : le
 * personnage qui porte une Bourrasque la tourne, pour son action Bonus, vers
 * la créature nommée (sinon l'adversaire le plus proche). Lexique fermé, aucun
 * modèle (ADR 0145). `null` : la phrase ne le demande pas, ou le personnage ne
 * porte aucun vent à diriger.
 *
 * Coût (QUOTAS) : rien sans la tournure ; sinon le compte du tour (une
 * écriture), puis le geste de `dirigerLeVent`.
 */
export async function tournerLeVentSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; text: string; scene: SceneState | null },
): Promise<{ geste: ActionCommuneJouee["geste"] | null; fait: string } | null> {
  const lue = lireTournerLeVent(p.text, TOURNER_LE_VENT_FR);
  if (!lue) return null;
  const vent = p.ctx.activeEffects.find((e) => e.zone?.aimed === true);
  if (!vent) return null;
  const nom = p.ctx.entityName;
  if (!p.scene?.activeCombatId) return { geste: null, fait: `${nom} tourne ${vent.label} ; hors combat, sa direction reste au récit.` };
  const geste = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, cout: { kind: "bonus" }, attacksPerAction: p.ctx.sheet.attacksPerAction, effets: p.ctx.activeEffects.map(briquesDeLEffet), callerId: p.callerId });
  if (!geste) return null;
  if (geste.interdit) return { geste, fait: `${nom} ne peut pas tourner ${vent.label} : ${geste.interdit}.` };
  if (geste.over) return { geste, fait: `${nom} a déjà pris son action Bonus ce tour : ${vent.label} garde sa direction.` };
  const reste = sansAccents(lue.reste);
  const nommee = geste.lu.lignes.find(
    (l) => l.id !== geste.lu.ligne.id && (l.hp_current ?? 1) > 0 && l.label.split(/[\s'’\-,]+/).some((m) => m.length >= 3 && reste.includes(sansAccents(m))),
  );
  const phrases = await dirigerLeVentEnSolo(supabase, { campaignId: p.campaignId, callerId: p.callerId, pjEntityId: p.ctx.entityId, zoneId: vent.instanceId, cibleId: nommee ? `participant:${nommee.id}` : null, label: vent.label });
  return { geste, fait: phrases.join(" ") };
}
