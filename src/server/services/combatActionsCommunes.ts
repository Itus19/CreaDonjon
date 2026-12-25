import "server-only";
import { compagnonALaTable, estUnFamilier } from "@/src/server/services/familierALaTable";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { DODGE_MARKER, aideMarker, type ActionCommune } from "@/src/core/rules/actionsCommunes";
import { feetToPlanMetres } from "@/src/core/rules/geometry";
import { getCombatById, getCombatParticipantById, listCombatParticipants, listPlayerCombatViewRows, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { checkCombatAccess, journalCombatEvent, patchCombatParticipant } from "@/src/server/services/combats";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { applySignedEngineChange, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { actionEnPlusDuMonstre, jouerActionCommunePour } from "@/src/server/services/turnBudgetWrite";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

export type CommonActionResult =
  | { ok: true; participantId: string; action: ActionCommune; enBonus: boolean; over: boolean; interdit: string | null }
  | { ok: false; reason: "not_found" | "not_running" | "no_character" | "not_yours" | "not_ally" };

const NOM_FR: Record<ActionCommune, string> = { dodge: "Esquiver", disengage: "Se désengager", dash: "Foncer", help: "Aider" };

const etatsDe = (r: CombatParticipantRow): string[] => (Array.isArray(r.conditions) ? r.conditions.filter((c): c is string => typeof c === "string") : []);

/**
 * V4-66 — Esquiver, Se désengager, Foncer ou Aider à la table (esquisses A + C,
 * choix de l'auteur). Le MJ joue pour n'importe quel participant (le menu de la
 * ligne d'un PNJ) ; une joueuse, pour son seul PJ (ses écritures passent par
 * changement signé, ADR 0041). Le compte du tour paie l'action, ou l'action
 * bonus quand la fiche le permet (Ruse) ; jamais bloquant (ADR 0029), sauf un
 * état qui interdit le geste : rien n'est payé, le journal le dit.
 *
 * - Esquiver : la marque `dodging` sur sa ligne (et l'état de jeu d'un PJ).
 * - Se désengager : `disengaged` sur le budget (V4-65 le lit).
 * - Foncer : la Vitesse en mouvement en plus (un PJ ; un PNJ n'a pas de
 *   mouvement compté à la table, le journal le dit seulement).
 * - Aider : la marque `aide:<aidant>` sur la ligne de l'allié, consommée par
 *   sa prochaine attaque, éteinte au début du prochain tour de l'aidant.
 *
 * Coût (docs/QUOTAS.md) : le combat, l'accès, les lignes (ou la vue de la
 * joueuse), la fiche d'un PJ, une écriture du compte de tour, une écriture des
 * états pour Esquiver et Aider, une ligne de journal.
 */
export async function playCommonAction(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; action: ActionCommune; allyParticipantId?: string; userId: string; locale: Locale },
): Promise<CommonActionResult> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.participantId })) === "ok";

  let lignes: CombatParticipantRow[];
  if (callerIsGm) {
    const row = await getCombatParticipantById(supabase, params.participantId);
    if (!row || row.combat_id !== combat.id) return { ok: false, reason: "not_found" };
    lignes = await listCombatParticipants(supabase, combat.id);
  } else {
    // Refusé avant introuvable : sans personnage dans la campagne, rien n'est lu.
    const mine = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    if (!mine) return { ok: false, reason: "no_character" };
    const vue = (await listPlayerCombatViewRows(supabase, combat.id))?.find((r) => r.id === params.participantId);
    if (!vue) return { ok: false, reason: "not_found" };
    if (vue.side !== "ally") return { ok: false, reason: "not_yours" };
    lignes = await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
    // V4-197 (Coordination facilitée) : la créature qu'elle pilote (la bête de son rôdeur) prend aussi une action commune.
    const pilotee = lignes.find((l) => l.id === params.participantId)?.controlled_by === params.userId;
    if (vue.entity_id !== mine && !pilotee) return { ok: false, reason: "not_yours" };
  }
  const row = lignes.find((l) => l.id === params.participantId);
  if (!row) return { ok: false, reason: "not_found" };
  const allie = params.action === "help" ? lignes.find((l) => l.id === params.allyParticipantId) : undefined;
  if (params.action === "help" && (!allie || allie.is_ally !== row.is_ally || allie.id === row.id)) return { ok: false, reason: "not_ally" };

  const ctx = row.entity_id ? await resolveCharacterActionContext(supabase, row.entity_id, params.campaignId, params.locale) : null;
  // V4-197 (Coordination facilitée) : la bête du Belluaire prend Esquiver, Se désengager, Foncer ou Aider par son action Bonus.
  const compagnon = !ctx && row.summoned_by && !estUnFamilier(row) ? await compagnonALaTable(supabase, { ligne: row, participants: lignes, campaignId: params.campaignId, locale: params.locale }) : null;
  const enBonusDuCompagnon: ActionCommune[] = compagnon?.commune ? ["dodge", "disengage", "dash", "help"] : [];
  const joue = await jouerActionCommunePour(supabase, {
    campaignId: params.campaignId,
    actor: { participantId: row.id },
    action: params.action,
    vitesseMetres: ctx ? feetToPlanMetres(ctx.sheet.speed.value) : 0,
    enBonusPermis: ctx?.sheet.bonusActionOptions ?? enBonusDuCompagnon,
    attacksPerAction: ctx?.sheet.attacksPerAction ?? 1,
    callerIsGm,
    callerId: params.userId,
    // V4-195 (Hâte) : Foncer et Se désengager entrent dans l'action en plus (la fiche d'un PJ, les effets d'un monstre).
    ...((ctx ? ctx.sheet.actionEnPlusLimitee === true : (params.action === "dash" || params.action === "disengage") && (await actionEnPlusDuMonstre(supabase, { campaignId: params.campaignId, participantId: row.id, callerIsGm }))) ? { actionLimitee: true } : {}),
  });
  const interdit = joue?.interdit ?? null;

  // Les marques : sur sa ligne (Esquiver), sur celle de l'allié (Aider).
  const marque = interdit ? null : params.action === "dodge" ? { cible: row, key: DODGE_MARKER } : params.action === "help" && allie ? { cible: allie, key: aideMarker(row.id) } : null;
  const enBonus = joue?.enBonus === true;
  const note = `${row.label} prend l'action ${NOM_FR[params.action]}${enBonus ? " en action bonus" : ""}${allie ? ` (aide ${allie.label})` : ""}${interdit ? ` : impossible (${interdit})` : joue?.over ? " (hors budget)" : joue?.actionLimitee ? " avec l'action en plus de Hâte" : ""}${params.action === "dash" && !ctx ? " : déplacement doublé ce tour-ci" : ""}`;
  if (marque && !etatsDe(marque.cible).includes(marque.key)) {
    const avec = [...etatsDe(marque.cible), marque.key];
    if (callerIsGm) {
      await patchCombatParticipant(supabase, { participantId: marque.cible.id, patch: { conditions: avec }, actorUserId: params.userId, note });
    } else {
      // Un PJ : son état de jeu suit, sinon le déclencheur qui le recopie sur la ligne effacerait la marque.
      const estPj = marque.cible.entity_id !== null && marque.cible.source_kind === "entity" && marque.cible.entity_id === ctx?.entityId;
      await applySignedEngineChange(supabase, {
        campaignId: params.campaignId,
        changes: [{ kind: "participant", id: marque.cible.id, conditions: avec }, ...(estPj ? [{ kind: "runtime" as const, id: marque.cible.entity_id!, conditions: avec }] : [])],
      });
      await journalCombatEvent(supabase, combat, { target: "participant", targetId: marque.cible.id, before: marque.cible, after: { ...marque.cible, conditions: avec }, note, actorUserId: params.userId, actor: "player" });
    }
  } else {
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: row.id, before: row, after: row, note, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
  }
  return { ok: true, participantId: row.id, action: params.action, enBonus, over: joue?.over === true, interdit };
}
