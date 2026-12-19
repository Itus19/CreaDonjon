import "server-only";
import { suiteDeLOpportunite } from "@/src/core/rules/vengeurImplacable";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { SceneState } from "@/src/core/rules/scene";
import { getCampaignById, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { depenserReaction } from "@/src/server/services/opportunite";
import { jouerTourDesPnj } from "@/src/server/services/soloNpcTurns";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { jetAuPassageDuPj } from "@/src/server/services/jetDuPjEnReaction";

type TypedClient = SupabaseClient<Database>;

export type RefusOpportunite = "not_found" | "forbidden" | "plus_en_attente";

/**
 * V4-65 (esquisse B, choix de l'auteur) — la réponse du personnage à
 * l'attaque d'opportunité que la carte du fil lui offre : un PNJ fuit son
 * allonge, le tour des PNJ attend. « Frapper au passage » : le serveur lance
 * l'attaque avec l'arme de corps à corps qu'il tient (sinon une autre arme de
 * corps à corps équipée, sinon les mains nues), et ses dégâts (règle 8) ; la
 * réaction du personnage est datée sur sa ligne. « Le laisser partir » : rien.
 * Puis le tour des PNJ reprend (`jouerTourDesPnj`, `reprise.opportunite`).
 *
 * Seule la joueuse de la partie solo répond (le MJ de sa campagne).
 *
 * Coût : la partie, la scène, puis à la frappe la fiche du personnage, le jet
 * et ses dégâts (deux jets enregistrés), une écriture de sa ligne, les
 * écritures des PV ; ensuite ce que coûte la reprise du tour des PNJ.
 */
export async function repondreOpportunite(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; pnjParticipantId: string; frapper: boolean; locale: Locale }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusOpportunite }> {
  const campagne = await getCampaignById(supabase, params.campaignId);
  if (!campagne) return { ok: false, reason: "not_found" };
  if (campagne.mode !== "solo" || campagne.gm_user_id !== params.callerId) return { ok: false, reason: "forbidden" };
  const scene = await getSceneState(supabase, params.campaignId);
  const pause = scene?.npcEnPause;
  if (!scene?.activeCombatId || !pause?.opportunite || pause.pnjParticipantId !== params.pnjParticipantId) return { ok: false, reason: "plus_en_attente" };
  const [combat, lignes, persos] = await Promise.all([getCombatById(supabase, pause.combatId), listCombatParticipants(supabase, pause.combatId), listCampaignCharacters(supabase, params.campaignId)]);
  const pcs = new Set(persos.filter((c) => c.is_pc).map((c) => c.entity_id));
  const pj = lignes.find((l) => l.entity_id !== null && pcs.has(l.entity_id));
  const pnj = lignes.find((l) => l.id === params.pnjParticipantId);
  if (!combat || !pj?.entity_id || !pnj) return { ok: false, reason: "plus_en_attente" };

  const faits = params.frapper ? await frapperAuPassage(supabase, { ...params, combat, pj: { ...pj, entity_id: pj.entity_id }, pnj, lignes, scene }) : [`${pj.label} laisse partir ${pnj.label}.`];
  const suite = await jouerTourDesPnj(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    pcEntityId: pj.entity_id,
    locale: params.locale,
    reprise: { pnjParticipantId: pnj.id, touche: false, bonusCaPj: 0, opportunite: { frappe: params.frapper, faits } },
  });
  return { ok: true, faits: suite };
}

async function frapperAuPassage(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; locale: Locale; combat: CombatRow; pj: CombatParticipantRow & { entity_id: string }; pnj: CombatParticipantRow; lignes: CombatParticipantRow[]; scene: SceneState }
): Promise<string[]> {
  await depenserReaction(supabase, p.pj, p.combat, p.callerId);
  const coup = await jetAuPassageDuPj(supabase, { campaignId: p.campaignId, locale: p.locale, entityId: p.pj.entity_id, label: p.pj.label, cible: { label: p.pnj.label, ac: p.pnj.ac } });
  const faits = [coup.phrase];
  // V4-197 (Vengeur implacable) : le PNJ touché s'arrête là (marque Vitesse 0, lue par son déplacement), au contact du PJ.
  // Le demi-déplacement n'est pas dit : le tour des PNJ reprend aussitôt, sans moment où la phrase du PJ le jouerait,
  // et la cible arrêtée reste à sa portée.
  const surLaTouche = coup.surLaTouche ? { ...coup.surLaTouche, moveHalf: false } : undefined;
  const suite = suiteDeLOpportunite({ surLaTouche, assaillant: p.pj.label, cible: p.pnj.label });
  if (suite.phrase) faits.push(suite.phrase);
  if (suite.marque) {
    const etats = [...new Set([...(Array.isArray(p.pnj.conditions) ? p.pnj.conditions.filter((c): c is string => typeof c === "string") : []), suite.marque])];
    await updateCombatParticipant(supabase, p.pnj.id, { conditions: etats });
  }
  if (coup.degats > 0) {
    const { changes } = await applyResolvedEffects(supabase, {
      campaignId: p.campaignId,
      callerId: p.callerId,
      actor: null,
      scene: p.scene,
      spend: null,
      effects: [{ action: "deal_damage", who: `participant:${p.pnj.id}`, amount: coup.degats }],
      note: "Attaque d'opportunité",
      fromEventId: null,
      combatId: p.combat.id,
      participants: p.lignes,
    });
    faits.push(...changes);
  }
  return faits;
}
