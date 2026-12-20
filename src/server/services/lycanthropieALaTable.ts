import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { lycanthropeDevenu } from "@/src/core/rules/maledictionDuLycanthrope";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { addStatblockParticipant } from "@/src/server/services/combats";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-224 — à la table, un PJ maudit par un lycanthrope qui tombe à 0 PV ne tombe pas : il devient ce lycanthrope,
 * à 10 PV, sous la coupe du MJ (choix de l'auteur, 20 décembre 2026, le même qu'en solo). Le PJ reste sur sa fiche,
 * stabilisé (trois succès : rien d'irréversible, Délivrance des malédictions et des soins le rendront à sa joueuse),
 * et son jeton quitte le plan ; une ligne du lycanthrope (la fiche du ruleset, de l'autre camp) prend sa place et son
 * rang d'initiative. Le MJ seul écrit ces lignes : une joueuse qui fait tomber le PJ lit l'indication, rien de plus.
 *
 * Coût : rien sans PJ tombé ; sinon une lecture des effets de ces PJ, et par PJ maudit une lecture de son état de
 * jeu, de la partie, de la fiche du lycanthrope, une insertion et trois écritures.
 */
export async function lycanthropesALaTable(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; tombes: readonly CombatParticipantRow[]; callerIsGm: boolean }
): Promise<string[]> {
  const pjs = p.tombes.filter((l) => l.entity_id !== null);
  if (pjs.length === 0) return [];
  const effets = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: pjs.map((l) => l.entity_id!), participantIds: [] });
  const faits: string[] = [];
  let partie: Awaited<ReturnType<typeof getCampaignById>> | undefined;
  for (const ligne of pjs) {
    const malediction = effets.flatMap((r) => (r.entity_id === ligne.entity_id ? (effectFromRow(r, r.entity_id!) ?? []) : [])).find((e) => e.effectId.startsWith("lycanthropie:"));
    if (!malediction) continue;
    const devenu = lycanthropeDevenu(malediction.effectId);
    // En solo, le tour des PNJ l'a déjà joué (sa partie s'arrête, ADR 0123) : rien ici.
    partie ??= await getCampaignById(supabase, p.campaignId);
    if (partie?.mode === "solo") return [];
    const etat = await getEntityRuntimeState(supabase, ligne.entity_id!, p.campaignId);
    if (etat.death_saves.fail >= 3) continue;
    if (!p.callerIsGm) {
      faits.push(`${ligne.label} est maudit : au lieu de tomber, il devient lycanthrope (${devenu}) à 10 PV, sous la coupe du MJ ; au MJ de l'appliquer.`);
      continue;
    }
    await applyRuntimeStateChange(supabase, {
      entityId: ligne.entity_id!,
      campaignId: p.campaignId,
      patch: { death_saves: { success: 3, fail: 0 } },
      note: `Devenu lycanthrope (${malediction.label})`,
      sessionId: await getOrOpenSessionForCampaign(supabase, p.campaignId),
      actor: "system",
      actorUserId: null,
    });
    const bete = await addStatblockParticipant(supabase, { combatId: p.combatId, campaignId: p.campaignId, entryKey: devenu, label: `${ligne.label} (lycanthrope)`.slice(0, 80), isAlly: !ligne.is_ally });
    if (!bete) continue;
    const place = ligne.pos_x !== null && ligne.pos_y !== null ? { x: Number(ligne.pos_x), y: Number(ligne.pos_y) } : null;
    await updateCombatParticipant(supabase, bete.id, { hpCurrent: 10, initiative: ligne.initiative, ...(place ? { position: place } : {}) });
    if (place) await updateCombatParticipant(supabase, ligne.id, { position: null });
    faits.push(`${ligne.label} ne tombe pas : la malédiction l'emporte, et ${ligne.label} se relève lycanthrope, à 10 PV, sous la coupe du MJ (sa ligne « ${bete.label} »). Sa fiche reste stabilisée, en attendant Délivrance des malédictions.`);
  }
  return faits;
}
