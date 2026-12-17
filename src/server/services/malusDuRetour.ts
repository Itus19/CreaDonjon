import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Json } from "@/src/types/database";
import { effectFromRow, effectToRow } from "@/src/core/rules/durableEffects";
import { libelleDuRetour, malusApresReposLong, malusDuRetourDUnPnj } from "@/src/core/rules/relever";
import { deleteFeatureEffect, listFeatureEffectsForBearers, listReturnPenaltyEffects, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { isCampaignGm, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getSceneState } from "@/src/server/repos/sceneStates";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-175 (limite comblée) — le malus du retour d'entre les morts que porte un PNJ (sa fiche ou sa ligne de
 * combat), au moment de son jet : un nombre négatif à ajouter, 0 sans effet. Un personnage le lit sur sa fiche
 * (`activeEffectsForSheet`) et le baisse par ses repos longs ; un PNJ, qui ne prend pas de repos joué, perd un
 * point par jour de jeu entier (`malusDuRetourDUnPnj`).
 *
 * Coût (docs/QUOTAS.md) : une lecture des effets du porteur ; l'heure de la scène n'est lue que si un tel effet
 * existe (rare : Rappel à la vie, Résurrection).
 */
export async function malusDuRetourDuPnj(supabase: TypedClient, p: { campaignId: string; entityId?: string | null; participantId?: string | null }): Promise<number> {
  const rows = await listFeatureEffectsForBearers(supabase, {
    campaignId: p.campaignId,
    entityIds: p.entityId ? [p.entityId] : [],
    participantIds: p.participantId ? [p.participantId] : [],
  });
  const retours = rows.flatMap((r) => {
    const e = effectFromRow(r, r.combat_participant_id ? `participant:${r.combat_participant_id}` : (r.entity_id ?? ""));
    return e?.malusDuRetour !== undefined ? [e] : [];
  });
  if (retours.length === 0) return 0;
  const maintenant = (await getSceneState(supabase, p.campaignId))?.time ?? null;
  return -retours.reduce((n, e) => n + malusDuRetourDUnPnj(e.malusDuRetour!, e.revenuA, maintenant), 0);
}

/**
 * V4-175 (limite comblée) — la nuit passe aussi pour les PNJ, à la table sans horloge de scène : le « Repos long »
 * de toute la table (outil Table du MJ) appelle ceci une fois, après les PJ. Chaque malus du retour porté par un
 * PNJ (fiche hors des PJ de la campagne, ou ligne de combat) baisse d'un point, et tombe à 0. Un malus qui compte
 * déjà ses jours (heure du retour posée ET horloge de scène) n'est pas touché : rien ne compte deux fois.
 *
 * MJ seul. Coût : une lecture des effets du retour de la campagne, les PJ, l'heure de la scène ; une écriture par malus.
 */
export async function reposLongDesPnj(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<{ baisses: number } | "forbidden"> {
  if (!(await isCampaignGm(supabase, { campaignId: p.campaignId, userId: p.userId }))) return "forbidden";
  const rows = await listReturnPenaltyEffects(supabase, p.campaignId);
  if (rows.length === 0) return { baisses: 0 };
  const [pcs, scene] = await Promise.all([listCampaignCharacters(supabase, p.campaignId), getSceneState(supabase, p.campaignId)]);
  const pcIds = new Set(pcs.filter((c) => c.is_pc).map((c) => c.entity_id));
  const horloge = scene?.time ?? null;
  let baisses = 0;
  for (const r of rows) {
    if (r.combat_participant_id === null && r.entity_id !== null && pcIds.has(r.entity_id)) continue;
    const e = effectFromRow(r, r.combat_participant_id ? `participant:${r.combat_participant_id}` : (r.entity_id ?? ""));
    if (!e || e.malusDuRetour === undefined) continue;
    if (e.revenuA && horloge) continue;
    const reste = malusApresReposLong(e.malusDuRetour);
    if (reste === 0) await deleteFeatureEffect(supabase, r.id);
    else {
      const suivant = { ...e, malusDuRetour: reste, label: libelleDuRetour(reste) };
      await updateFeatureEffect(supabase, r.id, { label: suivant.label, payload: effectToRow(suivant, r.source_key ?? e.ruleKey ?? "").payload as unknown as Json });
    }
    baisses += 1;
  }
  return { baisses };
}
