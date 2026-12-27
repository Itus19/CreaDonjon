import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { charmeeParLaSource, lignesCharmeesPar } from "@/src/core/rules/influence";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { getActiveCombatForCampaign, getCombatParticipantById, listCombatParticipants } from "@/src/server/repos/combats";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { checkCombatAccess } from "@/src/server/services/combats";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { effetsDuCombat, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-195 (Charmé à la table, esquisse A) — les créatures du combat en cours que le personnage `entityId` a
 * charmées : les pastilles « Charmé par toi » de l'outil de dés, pour un test social. Le MJ lit pour tout
 * personnage ; une joueuse seulement pour le sien (lecture signée des lignes et des effets).
 * Coût (docs/QUOTAS.md) : le combat actif, puis ses lignes et ses effets ; lu au toucher d'un test social
 * seulement, et rien sans combat en cours.
 */
export async function creaturesCharmeesALaTable(supabase: TypedClient, p: { campaignId: string; userId: string; entityId: string }): Promise<{ id: string; label: string }[]> {
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  if (!combat || combat.status !== "running") return [];
  const gm = (await checkCombatAccess(supabase, { userId: p.userId, campaignId: p.campaignId, combatId: combat.id })) === "ok";
  if (!gm && (await getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.userId })) !== p.entityId) return [];
  const lignes = gm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
  const pcIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIds, callerIsGm: gm });
  const candidates = lignes.filter((l) => l.entity_id !== p.entityId).map((l) => ({ id: l.id, label: l.label, porteur: porteurDeLaLigne(l, pcIds) }));
  return lignesCharmeesPar(effets, candidates, p.entityId);
}

/**
 * V4-195 (Charmé à la table) — la créature visée par un test social (`participant:<id>`, ou l'id d'une entité
 * hors combat) porte-t-elle un charme de `sourceId` ? Le serveur le vérifie : la pastille cochée ne suffit pas.
 * Coût (QUOTAS) : la ligne, puis les effets du combat (lecture signée pour une joueuse) ; hors combat, les
 * effets de l'entité.
 */
export async function charmeeParLePersonnage(supabase: TypedClient, p: { campaignId: string; sourceId: string; cible: string; callerIsGm: boolean }): Promise<{ charmee: boolean; label: string | null }> {
  if (p.cible.startsWith("participant:")) {
    const ligne = await getCombatParticipantById(supabase, p.cible.slice("participant:".length));
    if (!ligne) return { charmee: false, label: null };
    const lignes = await listCombatParticipants(supabase, ligne.combat_id);
    const pcIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
    const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: ligne.combat_id, participants: lignes, pcEntityIds: pcIds, callerIsGm: p.callerIsGm });
    const porteur = porteurDeLaLigne(ligne, pcIds);
    return { charmee: charmeeParLaSource(effets.filter((e) => e.bearer === porteur), p.sourceId), label: ligne.label };
  }
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [p.cible], participantIds: [] });
  return { charmee: charmeeParLaSource(rows.flatMap((r) => effectFromRow(r, p.cible) ?? []), p.sourceId), label: null };
}
