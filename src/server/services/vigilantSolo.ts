import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { turnUsageOf } from "@/src/core/rules/rollWindow";
import { CLE_OFFRE_VIGILANT, echangeVigilant, fenetreVigilantOuverte, partenairesVigilant, phraseVigilant, sansVigilant, type PartenaireVigilant, type RefusVigilant } from "@/src/core/rules/vigilant";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { journalCombatEvent } from "@/src/server/services/combats";
import { ligneVigilant } from "@/src/server/services/vigilantTable";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-191 — la question de Vigilant en solo (esquisse S-B, choix de l'auteur du
 * 17 décembre 2026) : l'Initiative lancée, le personnage qui a le don peut
 * échanger son rang avec n'importe quel allié du combat, avant que les plus
 * rapides jouent. L'offre est la clé `vigilant:offre` posée sur sa ligne à
 * l'entrée au combat (`addEntityParticipant`), la même qu'à la table.
 *
 * Coût (docs/QUOTAS.md) : la scène, le combat et ses lignes (trois lectures) ;
 * à la réponse, une ou deux écritures de ligne et une ligne de journal.
 */

export interface QuestionVigilant {
  monInitiative: number | null;
  partenaires: PartenaireVigilant[];
}

interface Lu {
  combat: NonNullable<Awaited<ReturnType<typeof getCombatById>>>;
  lignes: CombatParticipantRow[];
  moi: CombatParticipantRow;
}

/** Le combat en cours, dans la fenêtre, avec la ligne du personnage qui porte encore l'offre ; `null` sinon. */
async function lireOffre(supabase: TypedClient, p: { campaignId: string; entityId: string }): Promise<Lu | null> {
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene?.activeCombatId) return null;
  const [combat, lignes] = await Promise.all([getCombatById(supabase, scene.activeCombatId), listCombatParticipants(supabase, scene.activeCombatId)]);
  if (!combat || !fenetreVigilantOuverte(combat)) return null;
  const moi = lignes.find((l) => l.entity_id === p.entityId);
  if (!moi || !turnUsageOf(moi.turn_usage).once[CLE_OFFRE_VIGILANT]) return null;
  return { combat, lignes, moi };
}

/**
 * Après le jet d'Initiative : la question, seulement s'il y a au moins un allié
 * avec qui échanger ; elle se note sur la scène (`vigilant`), les plus rapides
 * attendent la réponse. Sans allié, l'offre tombe aussitôt.
 */
export async function ouvrirQuestionVigilantSolo(supabase: TypedClient, p: { campaignId: string; entityId: string; callerId: string }): Promise<QuestionVigilant | null> {
  const lu = await lireOffre(supabase, p);
  if (!lu || lu.moi.initiative === null) return null;
  const partenaires = partenairesVigilant(lu.lignes.map(ligneVigilant), lu.moi.id);
  if (partenaires.length === 0) {
    const usage = turnUsageOf(lu.moi.turn_usage);
    await updateCombatParticipant(supabase, lu.moi.id, { turnUsage: { ...usage, once: sansVigilant(usage.once) } as unknown as Json });
    return null;
  }
  const scene = await getSceneState(supabase, p.campaignId);
  if (scene) await putSceneState(supabase, { campaignId: p.campaignId, state: { ...scene, vigilant: { combatId: lu.combat.id } }, updatedBy: p.callerId });
  return { monInitiative: lu.moi.initiative, partenaires };
}

/** La question est-elle encore posée ? (une lecture : la scène) */
export async function vigilantEnAttenteSolo(supabase: TypedClient, campaignId: string): Promise<boolean> {
  const scene = await getSceneState(supabase, campaignId);
  return Boolean(scene?.vigilant && scene.vigilant.combatId === scene.activeCombatId);
}

async function leverLaQuestion(supabase: TypedClient, p: { campaignId: string; callerId: string }): Promise<void> {
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene?.vigilant) return;
  const reste = { ...scene };
  delete reste.vigilant;
  await putSceneState(supabase, { campaignId: p.campaignId, state: reste, updatedBy: p.callerId });
}

/**
 * La réponse : `allieId` échange les deux rangs, `null` garde le sien. L'offre
 * tombe dans les deux cas. Rend la phrase à dire dans le fil.
 */
export async function trancherVigilantSolo(
  supabase: TypedClient,
  p: { campaignId: string; entityId: string; callerId: string; allieId: string | null }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: "plus_en_attente" | RefusVigilant }> {
  const lu = await lireOffre(supabase, p);
  if (!lu) {
    await leverLaQuestion(supabase, p);
    return { ok: false, reason: "plus_en_attente" };
  }
  const { combat, lignes, moi } = lu;
  const usage = turnUsageOf(moi.turn_usage);
  const sansOffre = { ...usage, once: sansVigilant(usage.once) } as unknown as Json;
  if (p.allieId === null) {
    await Promise.all([updateCombatParticipant(supabase, moi.id, { turnUsage: sansOffre }), leverLaQuestion(supabase, p)]);
    return { ok: true, faits: [`Vigilant : ${moi.label} garde son rang d'Initiative.`] };
  }
  const r = echangeVigilant(lignes.map(ligneVigilant), moi.id, p.allieId);
  if (!r.ok) return r;
  const allie = lignes.find((l) => l.id === p.allieId)!;
  await Promise.all([
    updateCombatParticipant(supabase, moi.id, { turnUsage: sansOffre, initiative: r.rangs[moi.id]! }),
    updateCombatParticipant(supabase, allie.id, { initiative: r.rangs[allie.id]! }),
    leverLaQuestion(supabase, p),
  ]);
  const phrase = phraseVigilant(moi.label, allie.label, { qui: r.rangs[moi.id]!, allie: r.rangs[allie.id]! });
  await journalCombatEvent(supabase, combat, { target: "participant", targetId: moi.id, before: moi, after: moi, note: phrase, actorUserId: p.callerId, actor: "gm" });
  return { ok: true, faits: [phrase] };
}
