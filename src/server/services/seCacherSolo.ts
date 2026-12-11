import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { peutSeCacherEnCombat, DD_SE_CACHER } from "@/src/core/rules/cache";
import { aLaCapacite, type WorldCapabilities } from "@/src/core/rules/capacitesDeMonde";
import { TAILLES, tailleDe, type Taille } from "@/src/core/rules/tailles";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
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
 *
 * V4-110 (Discrétion naturelle, `hide.behind_larger`) : un ennemi au contact
 * n'empêche plus de se cacher si une alliée debout, plus grande d'une taille
 * au moins, est aussi à son contact. Coût : les blocs de stats de ces alliées,
 * lus seulement dans ce cas.
 */
export async function seCacherEnCombatSolo(
  supabase: TypedClient,
  p: { campaignId: string; entityId: string; callerId: string; total: number; capacites?: WorldCapabilities; taille?: Taille }
): Promise<string | null> {
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene?.activeCombatId) return null;
  const lignes = await listCombatParticipants(supabase, scene.activeCombatId);
  const pj = lignes.find((l) => l.entity_id === p.entityId);
  if (!pj) return null;
  const zoneDe = (l: CombatParticipantRow) => (l.entity_id ? scene.present.find((x) => x.entityId === l.entity_id)?.zone : undefined);
  const auContact = (l: CombatParticipantRow) =>
    pj.pos_x !== null && pj.pos_y !== null && l.pos_x !== null && l.pos_y !== null ? Math.hypot(pj.pos_x - l.pos_x, pj.pos_y - l.pos_y) <= 1.5 + 1e-9 : zoneDe(l) === "engaged";
  const ennemisAuContact = lignes.filter((l) => l.is_ally !== pj.is_ally && (l.hp_current ?? 1) > 0 && !estNeutralise(etatsDe(l)) && auContact(l)).length;
  const voisines: { taille: Taille; label: string }[] = [];
  if (ennemisAuContact > 0 && aLaCapacite(p.capacites, "hide.behind_larger")) {
    const alliees = lignes.filter((l) => l.id !== pj.id && l.is_ally === pj.is_ally && l.entity_id && (l.hp_current ?? 1) > 0 && !estNeutralise(etatsDe(l)) && auContact(l));
    const blocs = alliees.length > 0 ? await listBlocksByTypeForEntities(supabase, alliees.map((l) => l.entity_id!), "statblock") : [];
    for (const l of alliees) {
      const bloc = blocs.find((b) => b.entity_id === l.entity_id);
      const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
      const taille = tailleDe(lu?.success ? lu.data.size : null);
      if (taille) voisines.push({ taille, label: l.label });
    }
  }
  const issue = peutSeCacherEnCombat({ total: p.total, ennemisAuContact, capacites: p.capacites, taille: p.taille, voisins: voisines.map((v) => v.taille) });
  if (!issue.cache) {
    return issue.raison === "au_contact"
      ? `${pj.label} ne peut pas se cacher : un ennemi est à son contact et le voit.`
      : `${pj.label} ne parvient pas à se cacher (il fallait ${DD_SE_CACHER}).`;
  }
  const etats = etatsDe(pj);
  const avec = perceptionConditions(etats).includes("hidden") ? etats : [...etats, "hidden"];
  await patchCombatParticipant(supabase, { participantId: pj.id, patch: { conditions: avec }, actorUserId: p.callerId, note: `${pj.label} se cache (Discrétion ${p.total})` });
  await updateCombatParticipant(supabase, pj.id, { stealthTotal: p.total });
  if (issue.derriere) {
    const rang = TAILLES.indexOf(p.taille ?? "medium");
    const abri = voisines.find((v) => TAILLES.indexOf(v.taille) > rang)?.label ?? "plus grand que lui";
    return `${pj.label} se glisse derrière ${abri} (Discrétion naturelle) et se cache : les adversaires devront le chercher (attaquer le révélera).`;
  }
  return `${pj.label} est caché : les adversaires devront le chercher (attaquer le révélera).`;
}
