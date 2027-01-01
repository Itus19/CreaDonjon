import "server-only";
import { recueillir } from "@/src/server/services/recueilDesFaits";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { getCampaignById, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { joueCeSolo } from "@/src/server/services/quiJoue";
import { listCombatParticipants } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { jouerTourDesPnj } from "@/src/server/services/soloNpcTurns";

type TypedClient = SupabaseClient<Database>;

export type RefusPret = "not_found" | "forbidden" | "plus_en_attente" | "cible_invalide";

/**
 * V4-67 (esquisse B, choix de l'auteur) — la réponse du personnage à l'action
 * prête que la ligne du fil lui propose : une des cibles offertes (ou
 * « Reculer » pour un recul préparé, `cibleId` = le PNJ qui a déclenché), ou
 * `null` pour « Pas encore ». Le tour des PNJ reprend (`reprise.pret`) : c'est
 * lui qui joue l'action, avec la réaction et les dés du serveur (règle 8).
 *
 * Seule la personne qui joue la partie solo répond (le MJ de sa campagne).
 * Coût : la partie, la scène, les lignes du combat et les personnages, puis ce que coûte la reprise du tour des PNJ.
 */
export const repondrePret: typeof repondre = (...p) => recueillir(() => repondre(...p));

async function repondre(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; pnjParticipantId: string; cibleId: string | null; locale: Locale }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusPret }> {
  const campagne = await getCampaignById(supabase, params.campaignId);
  if (!campagne) return { ok: false, reason: "not_found" };
  if (!(await joueCeSolo(supabase, campagne, params.callerId))) return { ok: false, reason: "forbidden" };
  const scene = await getSceneState(supabase, params.campaignId);
  const pause = scene?.npcEnPause;
  if (!scene?.activeCombatId || !pause?.pret || pause.pnjParticipantId !== params.pnjParticipantId) return { ok: false, reason: "plus_en_attente" };
  const recul = pause.pret.cibles.length === 0;
  if (params.cibleId !== null && (recul ? params.cibleId !== pause.pnjParticipantId : !pause.pret.cibles.includes(params.cibleId))) return { ok: false, reason: "cible_invalide" };
  const [lignes, persos] = await Promise.all([listCombatParticipants(supabase, pause.combatId), listCampaignCharacters(supabase, params.campaignId)]);
  const pcs = new Set(persos.filter((c) => c.is_pc).map((c) => c.entity_id));
  const pj = lignes.find((l) => l.entity_id !== null && pcs.has(l.entity_id));
  if (!pj?.entity_id) return { ok: false, reason: "plus_en_attente" };
  const faits = await jouerTourDesPnj(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    pcEntityId: pj.entity_id,
    locale: params.locale,
    reprise: { pnjParticipantId: pause.pnjParticipantId, touche: false, bonusCaPj: 0, pret: { cibleId: params.cibleId } },
  });
  return { ok: true, faits };
}
