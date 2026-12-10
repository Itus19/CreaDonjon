import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { ONCE_PREMIERE_ATTAQUE, ONCE_RAGE_ENTREE, ONCE_RAGE_PROLONGEE, RAGE, RAGE_EFFECT, RAGE_PERSISTANTE, rageInterrompue, rageTientApresLeTour } from "@/src/core/rules/barbare";
import { EMPTY_TURN_USAGE, zTurnUsage } from "@/src/core/rules/rollWindow";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-130 — la Rage à la fin du tour du barbare. Elle tient jusqu'à la fin de
 * son tour suivant, et se prolonge par une attaque contre un ennemi, une
 * sauvegarde imposée ou une action Bonus (dates posées sur le compte du tour,
 * `turnBudgetWrite`) ; sans rien de cela, elle finit. Elle finit aussi sous
 * Neutralisé, ou en armure lourde (`rageInterrompue`) ; Rage persistante la
 * tient sans prolongation, et seule l'inconscience la rompt.
 *
 * Coût : les effets du personnage (une lecture) ; s'il est en Rage, sa fiche et
 * son état de jeu, puis l'expiration (une écriture) quand elle finit. Rend la
 * phrase du journal, ou `null`.
 */
export async function rageEnFinDeTour(
  supabase: TypedClient,
  p: { campaignId: string; ligne: CombatParticipantRow; stampDeSonTour: string; callerId: string; callerIsGm: boolean; locale: Locale },
): Promise<string | null> {
  const entityId = p.ligne.entity_id;
  if (!entityId) return null;
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [entityId], participantIds: [] });
  const rage = rows.find((r) => r.entity_id === entityId && r.source_key === RAGE && (r.payload as { effectId?: unknown } | null)?.effectId === RAGE_EFFECT);
  if (!rage) return null;

  const lu = zTurnUsage.safeParse(p.ligne.turn_usage);
  const once = (lu.success ? lu.data : EMPTY_TURN_USAGE).once;
  const ceTour = (cle: string) => once[cle] === p.stampDeSonTour;
  const [ctx, etat] = await Promise.all([
    resolveCharacterActionContext(supabase, entityId, p.campaignId, p.locale),
    getEntityRuntimeState(supabase, entityId, p.campaignId),
  ]);
  if (!ctx) return null;
  const persistante = ctx.sheet.features.some((f) => f.key === RAGE_PERSISTANTE);
  const interrompue = rageInterrompue({ conditions: etat.conditions, persistante, armureLourde: ctx.sheet.armorWorn === "heavy" });
  const tient = rageTientApresLeTour({ entreeCeTour: ceTour(ONCE_RAGE_ENTREE), prolongeeCeTour: ceTour(ONCE_RAGE_PROLONGEE) || ceTour(ONCE_PREMIERE_ATTAQUE), persistante });
  if (tient && !interrompue) return null;

  await expireFeatureEffects(supabase, {
    campaignId: p.campaignId,
    events: [{ kind: "dismissed", by: entityId, effectInstanceId: rage.id }],
    callerId: p.callerId,
    callerIsGm: p.callerIsGm,
    onlyBearer: entityId,
    ownEntityId: entityId,
  });
  return interrompue
    ? `La Rage de ${ctx.entityName} prend fin (${ctx.sheet.armorWorn === "heavy" ? "armure lourde" : "neutralisation"}).`
    : `La Rage de ${ctx.entityName} retombe : ni attaque, ni sauvegarde imposée, ni action Bonus pour la prolonger ce tour-ci.`;
}
