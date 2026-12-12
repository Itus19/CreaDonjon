import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { activateFeature } from "@/src/server/services/featureActivation";
import { ARME_SACREE, ARME_SACREE_ACTIVATION, armeSacreeDansLaPhrase } from "@/src/core/rules/armeSacree";
import { aptitudesDe } from "@/src/server/services/barbareAuJet";
import { isWorldAdmin } from "@/src/server/services/permissions";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

type TypedClient = SupabaseClient<Database>;

/** L'activation de l'Arme sacrée sur une arme tenue, passée aux services du jet (qui ne peuvent importer les activations : cycle). */
export type ActiverArmeSacree = (itemId: string) => Promise<{ ok: true } | { ok: false; reason: string }>;

/**
 * V4-146 (esquisse A) — l'Arme sacrée prise avec l'attaque : la pastille de
 * l'outil de dés (table, fiche) ou la phrase du solo. Dépense un Conduit divin
 * et lie l'effet à l'arme de l'attaque (`armeLiee`) : son bonus ne vaut que
 * pour elle, et il tombe quand elle quitte la main. Le compte du tour n'est
 * pas touché : elle accompagne l'action Attaque. Une fermeture : rien n'est lu
 * tant qu'elle n'est pas appelée.
 */
export function armeSacreeParLaFiche(
  supabase: TypedClient,
  p: { entityId: string; campaignId: string; callerId: string; callerIsGm: boolean; locale: Locale }
): ActiverArmeSacree {
  return async (itemId) => {
    const r = await activateFeature(supabase, {
      entityId: p.entityId,
      campaignId: p.campaignId,
      ruleKey: ARME_SACREE,
      activationId: ARME_SACREE_ACTIVATION,
      variantId: null,
      targetParticipantIds: [],
      callerId: p.callerId,
      callerIsGm: p.callerIsGm,
      locale: p.locale,
      skipBudget: true,
      armeLiee: itemId,
    });
    return r.ok ? { ok: true } : { ok: false, reason: r.reason };
  };
}

/**
 * Le solo (esquisse A, même geste que la pastille) : la phrase prend l'Arme
 * sacrée avec une attaque d'arme (« j'imprègne mon épée et je frappe »).
 * Rien n'est lu sans l'aptitude sur la fiche ni sans la phrase. Rend une note
 * pour la ligne de l'attaque, et `relire` quand l'effet vient d'être posé :
 * la fiche est alors relue pour que le bonus compte dès ce jet.
 */
export async function armeSacreeALaPose(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; itemId: string }
): Promise<{ note: string; relire: boolean } | null> {
  if (!aptitudesDe(p.ctx).includes(ARME_SACREE) || !armeSacreeDansLaPhrase(p.text)) return null;
  if (p.ctx.activeEffects.some((e) => e.item === `item:${p.itemId}` && e.ruleKey === ARME_SACREE)) {
    return { note: "Arme sacrée : l'arme est déjà imprégnée", relire: false };
  }
  const callerIsGm = await isWorldAdmin(supabase, { worldId: p.ctx.worldId, userId: p.callerId });
  const r = await armeSacreeParLaFiche(supabase, { entityId: p.ctx.entityId, campaignId: p.campaignId, callerId: p.callerId, callerIsGm, locale: p.locale })(p.itemId);
  return r.ok
    ? { note: "Arme sacrée : l'arme est imprégnée pour 10 minutes", relire: true }
    : { note: `Arme sacrée impossible (${r.reason})`, relire: false };
}
