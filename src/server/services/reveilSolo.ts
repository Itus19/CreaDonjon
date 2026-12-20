import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { premiereTournure } from "@/src/core/rules/actionsCommunes";
import { effectFromRow, reveilleParUneAction } from "@/src/core/rules/durableEffects";
import { CONTACT_METRES, distance } from "@/src/core/rules/geometry";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { depenserGesteSolo, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { REVEILLER_FR } from "@/src/i18n/fr";

type TypedClient = SupabaseClient<Database>;

const LEXIQUE = { reveil: REVEILLER_FR } as const;

/**
 * V4-184 — « je secoue Brann » : le personnage réveille un allié endormi par un sommeil qu'une action secoue (Souffle de
 * sommeil, `reveilleParUneAction`), à son contact (sans plan, toujours). L'action se paie ; l'effet prend fin, Inconscient
 * avec lui. Nommé dans la phrase, ou le seul endormi. `null` : pas cette phrase, ou personne à réveiller.
 * Coût : le combat et ses lignes, une lecture des effets des alliés ; au geste, une écriture de la ligne et la fin de l'effet.
 */
export async function reveilSolo(supabase: TypedClient, params: { campaignId: string; entityId: string; callerId: string; text: string }): Promise<ActionCommuneJouee | null> {
  const tournure = premiereTournure(params.text, LEXIQUE, ["reveil"]);
  if (!tournure) return null;
  const lu = await lireTourDuPj(supabase, params);
  if (!lu) return null;
  const allies = lu.lignes.filter((l) => l.id !== lu.ligne.id && l.is_ally && (l.hp_current ?? 0) > 0);
  if (allies.length === 0) return null;
  const rows = await listFeatureEffectsForBearers(supabase, {
    campaignId: params.campaignId,
    entityIds: allies.flatMap((l) => (l.entity_id ? [l.entity_id] : [])),
    participantIds: allies.map((l) => l.id),
  });
  const endormis = allies.flatMap((l) => {
    const ids = rows.flatMap((r) => {
      if (r.combat_participant_id !== l.id && (l.entity_id === null || r.entity_id !== l.entity_id)) return [];
      const e = effectFromRow(r, r.combat_participant_id ? `participant:${r.combat_participant_id}` : (r.entity_id ?? ""));
      return e && reveilleParUneAction(e) ? [{ id: e.instanceId, dort: e.conditions.includes("unconscious") }] : [];
    });
    return ids.length > 0 ? [{ ligne: l, ids: ids.map((x) => x.id), dort: ids.some((x) => x.dort) }] : [];
  });
  const reste = normalizeForMatching(tournure.reste);
  const nomme = endormis.filter((x) => reste.includes(normalizeForMatching(x.ligne.label)));
  const vise = nomme.length === 1 ? nomme[0] : endormis.length === 1 ? endormis[0] : undefined;
  if (!vise) return null;
  const a = lu.ligne.pos_x !== null && lu.ligne.pos_y !== null ? { x: Number(lu.ligne.pos_x), y: Number(lu.ligne.pos_y) } : null;
  const b = vise.ligne.pos_x !== null && vise.ligne.pos_y !== null ? { x: Number(vise.ligne.pos_x), y: Number(vise.ligne.pos_y) } : null;
  if (a && b && distance(a, b) > CONTACT_METRES + 0.01) {
    return { geste: { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu }, fait: `${vise.ligne.label} dort trop loin de ${lu.ligne.label} pour être secoué : il faut d'abord aller à son contact.`, aide: null };
  }
  const geste = await depenserGesteSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, cout: { kind: "action" }, attacksPerAction: 1, callerId: params.callerId });
  if (!geste) return null;
  if (geste.interdit) return { geste, fait: `${lu.ligne.label} ne peut pas secouer ${vise.ligne.label} : ${geste.interdit}.`, aide: null };
  await expireFeatureEffects(supabase, { campaignId: params.campaignId, events: [{ kind: "ended", effectInstanceIds: vise.ids }], callerId: params.callerId, callerIsGm: true, combatId: lu.combatId });
  // V4-195 : un Motif hypnotique n'endort pas : on tire la créature de son hébétude.
  return { geste, fait: vise.dort ? `${lu.ligne.label} secoue ${vise.ligne.label}, qui se réveille (action).` : `${lu.ligne.label} secoue ${vise.ligne.label}, qui sort de son hébétude (action).`, aide: null };
}
