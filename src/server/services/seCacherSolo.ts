import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { peutSeCacherEnCombat, DD_SE_CACHER } from "@/src/core/rules/cache";
import { estNeutralise } from "@/src/core/rules/roublard";
import { perceptionConditions } from "@/src/core/rules/perception";
import { listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { patchCombatParticipant } from "@/src/server/services/combats";

type TypedClient = SupabaseClient<Database>;

const etatsDe = (row: CombatParticipantRow): string[] => (Array.isArray(row.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : []);

/**
 * V4-125 — un test de Discrétion du personnage solo pendant un combat est
 * l'action Se cacher (règles 2024) : 15 ou plus, et aucun ennemi debout à son
 * contact, il devient Caché ; son total est ce contre quoi les PNJ
 * chercheront (`stealth_total`, comme à la table, `combatHide.ts`). Hors
 * combat : `null`, le test reste un test. Coût : la scène, les lignes du
 * combat ; deux écritures quand il se cache.
 */
export async function seCacherEnCombatSolo(supabase: TypedClient, p: { campaignId: string; entityId: string; callerId: string; total: number }): Promise<string | null> {
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene?.activeCombatId) return null;
  const lignes = await listCombatParticipants(supabase, scene.activeCombatId);
  const pj = lignes.find((l) => l.entity_id === p.entityId);
  if (!pj) return null;
  const zoneDe = (l: CombatParticipantRow) => (l.entity_id ? scene.present.find((x) => x.entityId === l.entity_id)?.zone : undefined);
  const auContact = (l: CombatParticipantRow) =>
    pj.pos_x !== null && pj.pos_y !== null && l.pos_x !== null && l.pos_y !== null ? Math.hypot(pj.pos_x - l.pos_x, pj.pos_y - l.pos_y) <= 1.5 + 1e-9 : zoneDe(l) === "engaged";
  const ennemisAuContact = lignes.filter((l) => l.is_ally !== pj.is_ally && (l.hp_current ?? 1) > 0 && !estNeutralise(etatsDe(l)) && auContact(l)).length;
  const issue = peutSeCacherEnCombat({ total: p.total, ennemisAuContact });
  if (!issue.cache) {
    return issue.raison === "au_contact"
      ? `${pj.label} ne peut pas se cacher : un ennemi est à son contact et le voit.`
      : `${pj.label} ne parvient pas à se cacher (il fallait ${DD_SE_CACHER}).`;
  }
  const etats = etatsDe(pj);
  const avec = perceptionConditions(etats).includes("hidden") ? etats : [...etats, "hidden"];
  await patchCombatParticipant(supabase, { participantId: pj.id, patch: { conditions: avec }, actorUserId: p.callerId, note: `${pj.label} se cache (Discrétion ${p.total})` });
  await updateCombatParticipant(supabase, pj.id, { stealthTotal: p.total });
  return `${pj.label} est caché : les adversaires devront le chercher (attaquer le révélera).`;
}
