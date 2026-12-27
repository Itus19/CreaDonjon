import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { Point } from "@/src/core/rules/geometry";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import { verifierTeleportation } from "@/src/core/rules/teleportation";
import { getActiveCombatForCampaign, listCombatParticipants, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { voitLePoint } from "@/src/server/services/combatPerception";
import { noterLaTeleportSansPlan, noterLeDepart, teleporterSurLePlan } from "@/src/server/services/combatPositions";
import { engineSigningKeyFromEnv, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { lireTeleport, signerTeleport, TELEPORT_JETON } from "@/src/server/services/jetonsDeDeplacement";
import { getEntityRuntimeState, applyRuntimeStateChange } from "@/src/server/services/runtimeState";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

type TypedClient = SupabaseClient<Database>;

const posDe = (p: CombatParticipantRow | undefined) => (p && p.pos_x !== null && p.pos_y !== null ? { x: Number(p.pos_x), y: Number(p.pos_y) } : null);

/**
 * V4-147 (esquisse A) — un sort de téléportation lancé depuis la fiche à la
 * table (Foulée brumeuse, Porte dimensionnelle) : l'annonce de la fenêtre
 * « la cible bouge ». Quand le combat tourne et que le jeton du personnage
 * est sur le plan, la portée est signée (`pose`) : « Choisir sur le plan »
 * ouvre la pose de téléportation (esquisse A de V4-133) et le point revient
 * par `teleporterParLeJeton`. Sans plan, l'annonce seule. Rien en solo : la
 * phrase du tour y suffit (V4-113).
 *
 * Coût (QUOTAS) : seulement pour un sort de téléportation, la partie, le
 * combat actif et ses lignes (lecture signée pour une joueuse).
 */
export async function annonceDeTeleportation(
  supabase: TypedClient,
  p: { campaignId: string | null; entityId: string; entityName: string; cause: string; porteeM: number; decrit: boolean; compagnons: number; callerIsGm: boolean; /** V4-197 : la clé du sort, notée avec la place de départ ; qui la lance. */ regle?: string; userId?: string },
): Promise<AnnonceDeDeplacement | null> {
  if (!p.campaignId) return null;
  const campagne = await getCampaignById(supabase, p.campaignId);
  if (!campagne || campagne.mode === "solo") return null;
  const note = p.compagnons > 0 ? `avec ${p.compagnons} créature${p.compagnons > 1 ? "s" : ""} consentante${p.compagnons > 1 ? "s" : ""} à 1,50 m` : undefined;
  const annonce: AnnonceDeDeplacement = { cause: p.cause, cible: p.entityName, metres: p.porteeM, sens: "teleporter", ...(note ? { note } : {}) };
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  const lignes = combat && combat.status === "running" ? (p.callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id })) : [];
  const moi = lignes.find((l) => l.entity_id === p.entityId);
  if (!combat || combat.status !== "running" || !moi || !posDe(moi)) {
    // V4-197 (Foulée des fées) : sans place sur un plan, la téléportation se note dans l'état de jeu.
    if (p.regle && p.userId) await noterLaTeleportSansPlan(supabase, { entityId: p.entityId, campaignId: p.campaignId, regle: p.regle, callerId: p.userId, callerIsGm: p.callerIsGm });
    return annonce;
  }
  // V4-197 (Foulée des fées) : le départ se note dès l'annonce ; le jeton posé plus tard (même à la main) part d'ici.
  if (p.regle) await noterLeDepart(supabase, { campaignId: p.campaignId, combat, ligneId: moi.id, depuis: posDe(moi)!, regle: p.regle, callerIsGm: p.callerIsGm });
  const jeton = signerTeleport({ combatId: combat.id, participantId: moi.id, entityId: p.entityId, porteeM: p.porteeM, decrit: p.decrit, ...(p.regle ? { regle: p.regle } : {}) }, engineSigningKeyFromEnv());
  return { ...annonce, pose: { jeton, participantId: moi.id, porteeM: p.porteeM } };
}

export type TeleportParJetonRefus = "invalid_token" | "used" | "not_running" | "not_found" | "too_far" | "occupied" | "unseen" | "refused";

/**
 * V4-147 — le point choisi sur le plan pour une téléportation annoncée (le
 * personnage, ou une autre créature que son aptitude déplace ; une joueuse
 * n'écrit que son propre jeton, `set_own_position` le refuse sinon) :
 * le jeton signé (qui, combien, lieu vu ou décrit), puis les mêmes
 * vérifications que l'activation (distance, espace libre, vue au point), et
 * l'écriture sans passer par le pas. Le jeton ne sert qu'une fois : son heure
 * s'inscrit dans l'état de jeu de qui se téléporte.
 *
 * Coût (QUOTAS) : l'état de jeu, le combat, ses lignes, la lumière au point
 * (rien en plein jour) ; deux écritures (l'état de jeu, la place) et une
 * ligne de journal.
 */
export async function teleporterParLeJeton(
  supabase: TypedClient,
  p: { campaignId: string; entityId: string; jeton: string; destination: Point; fiche: CharacterActionContext; callerIsGm: boolean; userId: string; locale: Locale },
): Promise<{ ok: true } | { ok: false; reason: TeleportParJetonRefus }> {
  const lu = lireTeleport(p.jeton, engineSigningKeyFromEnv());
  if (!lu || lu.entity !== p.entityId) return { ok: false, reason: "invalid_token" };
  const emis = Date.parse(lu.iat);
  const etat = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
  if ((etat.resources[TELEPORT_JETON] ?? 0) >= emis) return { ok: false, reason: "used" };
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  if (!combat || combat.id !== lu.combat || combat.status !== "running") return { ok: false, reason: "not_running" };
  const lignes = p.callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
  // Qui se téléporte : le personnage, ou (V4-147) une autre créature qu'une de ses aptitudes déplace ; c'est lui qui doit voir le point.
  const moi = lignes.find((l) => l.id === lu.participant);
  const depuis = posDe(moi);
  if (!moi || !depuis) return { ok: false, reason: "not_found" };
  const regard = moi.entity_id === p.entityId ? moi : (lignes.find((l) => l.entity_id === p.entityId) ?? moi);
  const voit = lu.described || (await voitLePoint(supabase, { combat, rows: lignes, who: regard, point: p.destination, fiche: p.fiche, campaignId: p.campaignId, locale: p.locale }));
  const autres = lignes.flatMap((l) => {
    const q = l.id === moi.id ? null : posDe(l);
    return q ? [q] : [];
  });
  const refus = verifierTeleportation({ depuis, vers: p.destination, porteeM: lu.range_m, autres, voit, decrit: lu.described });
  if (refus) return { ok: false, reason: refus === "too_far" ? "too_far" : refus === "occupied" ? "occupied" : "unseen" };
  // Le jeton servi d'abord : rejoué, il est refusé même si l'écriture de la place échoue ensuite.
  await applyRuntimeStateChange(supabase, {
    entityId: p.entityId,
    campaignId: p.campaignId,
    patch: { resources: { ...etat.resources, [TELEPORT_JETON]: emis } },
    note: "Téléportation posée sur le plan",
    actor: p.callerIsGm ? "gm" : "player",
    actorUserId: p.userId,
  });
  // V4-197 (Foulée des fées) : la place de départ se note pour qui se téléporte lui-même par une règle connue.
  const regle = lu.rule && moi.entity_id === p.entityId ? lu.rule : undefined;
  const ecrit = await teleporterSurLePlan(supabase, { campaignId: p.campaignId, combat, ligne: moi, vers: p.destination, callerIsGm: p.callerIsGm, userId: p.userId, locale: p.locale, ...(regle ? { regle } : {}) });
  return ecrit ? { ok: true } : { ok: false, reason: "refused" };
}
