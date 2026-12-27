import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { charmeeParLaSource, lignesCharmeesPar } from "@/src/core/rules/influence";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { getActiveCombatForCampaign, getCombatParticipantById, listCombatParticipants } from "@/src/server/repos/combats";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { listCharmesHorsCombatDeLaSource, listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { checkCombatAccess } from "@/src/server/services/combats";
import { readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { effetsDuCombat, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-195 (Charmé à la table, esquisse A) — les créatures du combat en cours que le personnage `entityId` a
 * charmées : les pastilles « Charmé par toi » de l'outil de dés, pour un test social. Le MJ lit pour tout
 * personnage ; une joueuse seulement pour le sien (lecture signée des lignes et des effets).
 * Hors combat (limite comblée), les créatures qui portent encore son charme dans la campagne, sans liste des
 * présents : le charme lui-même dit qui elles sont.
 * Coût (docs/QUOTAS.md) : le combat actif, puis ses lignes et ses effets ; hors combat, une requête sur les
 * effets charmés de la source et les noms de leurs porteurs. Lu au toucher d'un test social seulement.
 */
export async function creaturesCharmeesALaTable(supabase: TypedClient, p: { campaignId: string; userId: string; entityId: string }): Promise<{ id: string; label: string }[]> {
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  const gm = (await checkCombatAccess(supabase, { userId: p.userId, campaignId: p.campaignId })) === "ok";
  if (!gm && (await getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.userId })) !== p.entityId) return [];
  if (!combat || combat.status !== "running") return charmeesHorsCombat(supabase, { campaignId: p.campaignId, sourceId: p.entityId });
  const lignes = gm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
  const pcIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIds, callerIsGm: gm });
  const candidates = lignes.filter((l) => l.entity_id !== p.entityId).map((l) => ({ id: l.id, label: l.label, porteur: porteurDeLaLigne(l, pcIds) }));
  return lignesCharmeesPar(effets, candidates, p.entityId);
}

/**
 * V4-195 (Charmé à la table, hors combat) — les entités charmées par `sourceId`, nommées. Une entité que la RLS
 * cache à l'appelant n'est pas nommée, donc pas listée (règle 5).
 */
async function charmeesHorsCombat(supabase: TypedClient, p: { campaignId: string; sourceId: string }): Promise<{ id: string; label: string }[]> {
  const rows = await listCharmesHorsCombatDeLaSource(supabase, p);
  const ids = [...new Set(rows.flatMap((r) => (r.entity_id && r.entity_id !== p.sourceId ? [r.entity_id] : [])))];
  const noms = new Map((await listEntitiesByIds(supabase, ids)).map((e) => [e.id, e.name]));
  return ids.flatMap((id) => {
    const nom = noms.get(id);
    return nom ? [{ id: `entity:${id}`, label: nom }] : [];
  });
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
  const entite = p.cible.startsWith("entity:") ? p.cible.slice("entity:".length) : p.cible;
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [entite], participantIds: [] });
  const charmee = charmeeParLaSource(rows.flatMap((r) => effectFromRow(r, entite) ?? []), p.sourceId);
  const nom = charmee ? (await listEntitiesByIds(supabase, [entite]))[0]?.name ?? null : null;
  return { charmee, label: nom };
}
