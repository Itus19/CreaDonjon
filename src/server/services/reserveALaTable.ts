import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { partsPermises } from "@/src/core/rules/effectList";
import { damageAfterSave } from "@/src/core/rules/targeting";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import type { TurnActor } from "@/src/core/rules/turn";
import { getActiveCombatForCampaign, listCombatParticipants } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCampaign } from "@/src/server/services/campaigns";
import { engineSigningKeyFromEnv, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { lireReserve, RESERVE_JETON } from "@/src/server/services/jetonDeReserve";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { applyResolvedEffects, targetDamageDefenses } from "@/src/server/services/targetedRoll";
import { ouvrirDemandesDeZone } from "@/src/server/services/demandesDeZone";
import type { DemandeDeZone } from "@/src/server/services/sortDeZoneALaTable";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-118 (H4, esquisse table A) — répartir une réserve de dégâts après le jet.
 *
 * Au jet, le serveur lance la réserve et joue tout le reste de l'activation
 * (dépense, états, effets qui durent), mais retient les dégâts de la réserve.
 * Il rend un jeton signé (total, plafond, cibles) et les parts par défaut ;
 * la rangée montre des pas « − / + », puis « Infliger » renvoie le jeton et
 * les parts. Seul ce qui a été signé s'inflige, une seule fois : l'heure du
 * dernier jeton servi s'inscrit dans l'état de jeu du lanceur, comme celle
 * de la téléportation (`TELEPORT_JETON`). Les parts sont vérifiées par le
 * noyau (`partsPermises`), et la Résistance de chaque cible joue sur sa part.
 */

export type InfligerRefus = "token_invalid" | "token_used" | "parts_invalid" | "no_combat";

/** « Infliger » : le jeton signé et les parts choisies, par identifiant de ligne. */
export async function infligerLaReserve(
  supabase: TypedClient,
  p: { entityId: string; campaignId: string; jeton: string; parts: Readonly<Record<string, number>>; callerId: string; callerIsGm: boolean; locale: Locale; now?: Date },
): Promise<{ ok: true; changes: string[] } | { ok: false; reason: InfligerRefus }> {
  const now = p.now ?? new Date();
  const jeton = lireReserve(p.jeton, engineSigningKeyFromEnv(), now);
  if (!jeton || jeton.entity !== p.entityId) return { ok: false, reason: "token_invalid" };
  if (!partsPermises(jeton, jeton.cibles, p.parts)) return { ok: false, reason: "parts_invalid" };
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  if (!combat || combat.status !== "running" || combat.id !== jeton.combat) return { ok: false, reason: "no_combat" };
  const etat = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
  const emis = Date.parse(jeton.iat);
  if ((etat.resources[RESERVE_JETON] ?? 0) >= emis) return { ok: false, reason: "token_used" };
  // Le jeton est servi AVANT les dégâts : un second envoi est refusé même si l'écriture des dégâts échoue.
  await applyRuntimeStateChange(supabase, {
    entityId: p.entityId,
    campaignId: p.campaignId,
    patch: { resources: { ...etat.resources, [RESERVE_JETON]: emis } },
    note: `Réserve répartie — ${jeton.label}`,
    sessionId: null,
    actor: "player",
    actorUserId: p.callerId,
  });

  const participants = p.callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
  const campagne = await getCampaign(supabase, p.campaignId);
  const personnages = (await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc);
  const pcEntityIds = new Set(personnages.map((c) => c.entity_id));
  /** Les PJ pris dans la zone : leur part part dans leur demande de sauvegarde, pas en dégâts directs. */
  const enAttente = new Map((jeton.demandes ?? []).map((d) => [d.participantId, d]));
  const demandes: DemandeDeZone[] = [];
  const effects: ResolvedEffect[] = [];
  const defenses: Record<string, TurnActor["defenses"]> = {};
  const morceaux: string[] = [];
  for (const id of jeton.cibles) {
    const choisie = p.parts[id] ?? 0;
    // Un sort à sauvegarde : la part d'une cible qui a réussi suit la fiche (la moitié, ou rien).
    const reussie = jeton.sauvegardes?.[id];
    const part = reussie === undefined ? choisie : damageAfterSave(choisie, reussie, jeton.on_success);
    const ligne = participants.find((x) => x.id === id);
    const attendue = enAttente.get(id);
    if (ligne && attendue) {
      // La part d'un échec ; la réussite vaut ce que dit la fiche (la moitié, ou rien).
      demandes.push({
        cible: ligne,
        label: attendue.label,
        ability: attendue.ability,
        dc: attendue.dc,
        effect: { ...attendue.effect, on_fail: { ...attendue.effect.on_fail, damage: choisie }, on_success: { ...attendue.effect.on_success, damage: damageAfterSave(choisie, true, jeton.on_success) } },
      });
      morceaux.push(`${ligne.label} ${choisie} (sauvegarde demandée)`);
      continue;
    }
    if (!ligne || part <= 0) continue;
    const cle = `participant:${id}`;
    effects.push({ action: "deal_damage", who: cle, amount: part, ...(jeton.damage_type ? { damage_type: jeton.damage_type } : {}) });
    morceaux.push(part === choisie ? `${ligne.label} ${part}` : `${ligne.label} ${part} (${choisie}, sauvegarde réussie)`);
    if (jeton.damage_type && campagne) {
      defenses[cle] = await targetDamageDefenses(supabase, { target: ligne, isPc: ligne.entity_id !== null && pcEntityIds.has(ligne.entity_id), campaignId: p.campaignId, worldId: campagne.worldId, locale: p.locale, typesSubis: [jeton.damage_type] });
    }
  }
  const note = `${jeton.label} (${jeton.total}) : ${morceaux.length > 0 ? morceaux.join(", ") : "aucune part"}`;
  // V4-118 (H4) : les PJ pris dans la zone reçoivent leur demande de sauvegarde, avec leur part pour dégâts.
  await ouvrirDemandesDeZone(supabase, { campaignId: p.campaignId, combatId: combat.id, joueur: !p.callerIsGm, originRollId: null, demandes, personnages });
  if (effects.length === 0) return { ok: true, changes: [note] };
  const outcome = await applyResolvedEffects(supabase, {
    campaignId: p.campaignId,
    callerId: p.callerId,
    actor: null,
    scene: null,
    spend: null,
    effects,
    note,
    fromEventId: null,
    combatId: combat.id,
    participants,
    defenses,
    ...(p.callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set([p.entityId]) } }),
  });
  return { ok: true, changes: [note, ...outcome.changes] };
}
