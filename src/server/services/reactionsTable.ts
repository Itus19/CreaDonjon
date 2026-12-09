import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { offresDeReaction, retirerOffreDeReaction } from "@/src/core/rules/reactionsAuxEvenements";
import { turnStamp } from "@/src/core/rules/rollWindow";
import { getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { getCombatById, listCombatParticipants, listPlayerCombatViewRows } from "@/src/server/repos/combats";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { jetAuPassageDuPj } from "@/src/server/services/jetDuPjEnReaction";
import { usageDe } from "@/src/server/services/opportunite";
import { ecrireComptes } from "@/src/server/services/opportunitesTable";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";

type TypedClient = SupabaseClient<Database>;

export type RefusReactionTable = "not_found" | "forbidden" | "plus_en_attente";

/**
 * La réponse à l'offre : le MJ pour toute ligne, une joueuse pour son personnage. « Frapper » : sa
 * réaction datée, une attaque avec l'arme en main contre le monstre (dés du serveur, règle 8), ses
 * dégâts par le cœur commun ; « Pas cette fois » : l'offre tombe. Une ligne au journal (annulable).
 *
 * Coût : le combat, l'accès, les lignes (lecture signée pour une joueuse) ; à la frappe, la fiche du
 * personnage et ses jets, les écritures des PV ; une écriture de sa ligne ; une ligne de journal.
 */
export async function repondreReactionALaTable(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; userId: string; reactorId: string; sourceId: string; regle: string; reagir: boolean; locale: Locale }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusReactionTable }> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "plus_en_attente" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.reactorId })) === "ok";
  if (!callerIsGm) {
    const mien = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    const ligne = (await listPlayerCombatViewRows(supabase, combat.id))?.find((r) => r.id === params.reactorId);
    if (!ligne) return { ok: false, reason: "not_found" };
    if (ligne.side !== "ally" || mien === null || ligne.entity_id !== mien) return { ok: false, reason: "forbidden" };
  }
  const lignes = callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const reacteur = lignes.find((l) => l.id === params.reactorId);
  const source = lignes.find((l) => l.id === params.sourceId);
  if (!reacteur || !source || !reacteur.entity_id) return { ok: false, reason: "not_found" };
  const usage = usageDe(reacteur);
  const stamp = turnStamp(combat.round, combat.turn_index);
  const offre = { regle: params.regle, sourceId: source.id };
  const ouverte = offresDeReaction(usage.once, stamp).some((o) => o.regle === offre.regle && o.sourceId === offre.sourceId);
  if (!ouverte || !reactionLibreCeRound(usage, combat.round)) return { ok: false, reason: "plus_en_attente" };

  let faits: string[];
  let apres = retirerOffreDeReaction(usage, offre);
  let degats = 0;
  if (!params.reagir) {
    faits = [`${reacteur.label} ne rend pas le coup à ${source.label}.`];
  } else {
    const coup = await jetAuPassageDuPj(supabase, { campaignId: params.campaignId, locale: params.locale, entityId: reacteur.entity_id, label: reacteur.label, cible: { label: source.label, ac: source.ac } });
    faits = [`Représailles : ${coup.phrase}`];
    degats = coup.degats;
    apres = retirerOffreDeReaction(usage, offre, stamp);
  }
  await ecrireComptes(supabase, { campaignId: params.campaignId, callerIsGm, lignes: [{ id: reacteur.id, usage: apres }] });
  if (degats > 0) {
    const { changes } = await applyResolvedEffects(supabase, {
      campaignId: params.campaignId,
      callerId: params.userId,
      actor: null,
      scene: null,
      spend: null,
      effects: [{ action: "deal_damage", who: `participant:${source.id}`, amount: degats }],
      note: "Représailles",
      fromEventId: null,
      combatId: combat.id,
      participants: lignes,
      ...(callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set<string>() } }),
    });
    faits.push(...changes);
  }
  await journalCombatEvent(supabase, combat, {
    target: "participant",
    targetId: reacteur.id,
    before: reacteur,
    after: { ...reacteur, turn_usage: apres },
    note: faits.join(" "),
    actorUserId: params.userId,
    actor: callerIsGm ? "gm" : "player",
    restoreTurnUsage: true,
  });
  return { ok: true, faits };
}
