import "server-only";
import { epuisementDesEtats, etatsAvecEpuisement } from "@/src/core/rules/epuisement";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { decrireCorrection, rendreAuTour, type Correction } from "@/src/core/rules/correctionsALaMain";
import { EMPTY_TURN_USAGE, zTurnUsage } from "@/src/core/rules/rollWindow";
import { ownTurnStamp } from "@/src/core/rules/turnBudget";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { getCombatById, getCombatParticipantById, listCombatParticipants, updateCombatParticipant } from "@/src/server/repos/combats";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { journalCombatEvent, patchCombatParticipant } from "@/src/server/services/combats";
import { orderParticipants } from "@/src/server/services/combatOrder";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";

type TypedClient = SupabaseClient<Database>;

export type CorrectionResult = { ok: true; note: string } | { ok: false; reason: "not_found" | "not_a_character" | "not_running" };

/**
 * V4-160 — le MJ corrige un chiffre en combat, pour un monstre comme pour un
 * PJ, sans jouer aucune règle : pas de jet de concentration (une baisse de PV
 * n'est pas un coup), pas de réaction, pas de déclencheur. Tout passe par la
 * ligne de combat ou l'état de jeu, et va au journal marqué « à la main ».
 *
 * - PV, PV temporaires, initiative, CA : la ligne de combat (`patchCombatParticipant`),
 *   qui recopie PV et PV temporaires d'un PJ sur son état de jeu ; « Annuler » les rend.
 *   La CA d'un PJ n'est jamais stockée sur sa fiche (règle 16) : celle de la ligne ne vit
 *   que le temps du combat, et c'est celle que lit la résolution d'une attaque.
 * - Épuisement, inspiration : l'état de jeu d'un PJ seulement (une créature n'en a pas).
 * - Rendre l'action, l'action bonus, la réaction ou le mouvement : le compte du tour.
 *
 * MJ seulement (la route passe par `guardCombatRoute`). Une joueuse corrige sa fiche
 * par les routes de la fiche, que « Règles actives » ouvre ou ferme (`sheetActionAccess`).
 */
export async function corrigerALaMain(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; correction: Correction; actorUserId: string }
): Promise<CorrectionResult> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  const ligne = await getCombatParticipantById(supabase, params.participantId);
  if (!ligne || ligne.combat_id !== combat.id) return { ok: false, reason: "not_found" };
  const c = params.correction;

  switch (c.kind) {
    case "hp":
    case "temp_hp":
    case "initiative":
    case "ac": {
      const avant = c.kind === "hp" ? ligne.hp_current : c.kind === "temp_hp" ? ligne.temp_hp : c.kind === "initiative" ? ligne.initiative : ligne.ac;
      const note = decrireCorrection(ligne.label, c, avant);
      const patch = c.kind === "hp" ? { hpCurrent: c.value } : c.kind === "temp_hp" ? { tempHp: c.value } : c.kind === "initiative" ? { initiative: c.value } : { ac: c.value };
      await patchCombatParticipant(supabase, { participantId: ligne.id, patch, actorUserId: params.actorUserId, note, byHand: true });
      return { ok: true, note };
    }
    case "exhaustion":
    case "inspiration": {
      // Un personnage (bloc `character`) tient l'un et l'autre dans son état de jeu.
      const entityId = ligne.source_kind === "entity" ? ligne.entity_id : null;
      const personnage = entityId !== null && (await listBlocksByTypeForEntities(supabase, [entityId], "character")).length > 0;
      if (!personnage && c.kind === "exhaustion") {
        // V4-94 : une créature tient son Épuisement sur sa ligne (marque `epuisement:<n>`), que ses jets lisent.
        const etats = Array.isArray(ligne.conditions) ? ligne.conditions.filter((x): x is string => typeof x === "string") : [];
        const note = decrireCorrection(ligne.label, c, epuisementDesEtats(etats));
        await patchCombatParticipant(supabase, { participantId: ligne.id, patch: { conditions: etatsAvecEpuisement(etats, c.value) }, actorUserId: params.actorUserId, note, byHand: true });
        return { ok: true, note };
      }
      if (!entityId || !personnage) return { ok: false, reason: "not_a_character" };
      const etat = await getEntityRuntimeState(supabase, entityId, params.campaignId);
      const note = decrireCorrection(ligne.label, c, c.kind === "exhaustion" ? etat.exhaustion : etat.inspiration);
      await applyRuntimeStateChange(supabase, {
        entityId,
        campaignId: params.campaignId,
        patch: c.kind === "exhaustion" ? { exhaustion: c.value } : { inspiration: c.value },
        note,
        sessionId: combat.session_id ?? (await getOrOpenSessionForCampaign(supabase, params.campaignId)),
        actor: "gm",
        actorUserId: params.actorUserId,
      });
      return { ok: true, note };
    }
    case "restore": {
      if (combat.status !== "running") return { ok: false, reason: "not_running" };
      // Le tour de la ligne dans l'ordre (un objet de sort se compte au tour de celui qui l'a posé), comme `spendTurnBudgetFor`.
      const ordre = orderParticipants(await listCombatParticipants(supabase, combat.id));
      const tourDe = estObjetDeSort(ligne) ? (ligne.summoned_by ?? ligne.id) : ligne.id;
      const ownIndex = Math.max(0, ordre.findIndex((o) => o.id === tourDe));
      const lu = zTurnUsage.safeParse(ligne.turn_usage);
      const usage = rendreAuTour(lu.success ? lu.data : EMPTY_TURN_USAGE, c.what, ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, ownIndex));
      const apres = await updateCombatParticipant(supabase, ligne.id, { turnUsage: usage as unknown as Json });
      const note = decrireCorrection(ligne.label, c, null);
      await journalCombatEvent(supabase, combat, { target: "participant", targetId: ligne.id, before: ligne, after: apres, note, actorUserId: params.actorUserId, restoreTurnUsage: true, byHand: true });
      return { ok: true, note };
    }
  }
}
