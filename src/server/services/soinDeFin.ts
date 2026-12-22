import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { CIBLE_RAYON_DU_SOIN, CIBLE_SOIN_DE_FIN, soigneALaFin, type CandidatAuSoin } from "@/src/core/rules/soinDeFin";
import { metresDeLEffet } from "@/src/core/rules/fauvesDuCoup";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { applySignedEngineChange, type EngineChangeLine } from "@/src/server/services/engineSigning";

type TypedClient = SupabaseClient<Database>;
const posDe = (l: CombatParticipantRow) => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);

/**
 * V4-197 (Illusion guérisseuse) — à la fin d'effets (`expireFeatureEffects`), AVANT que leur objet de sort ne soit
 * renvoyé : un effet qui porte `on_end.heal_near_own_object` soigne d'office le plus blessé (`soigneALaFin`). Le MJ et
 * le personnage de l'appelant s'écrivent directement, le reste par un changement signé. Coût : rien sans un tel effet ;
 * sinon l'état de jeu d'un PJ soigné, et une écriture. Rend les phrases du journal.
 */
export async function soignerALaFin(
  supabase: TypedClient,
  p: { campaignId: string; finis: readonly ActiveDurableEffect[]; participants: readonly CombatParticipantRow[]; pcIds: ReadonlySet<string>; gm: boolean; ownEntityId?: string; callerId: string },
): Promise<string[]> {
  const phrases: string[] = [];
  for (const effet of p.finis) {
    const montant = metresDeLEffet(effet.modifiers, CIBLE_SOIN_DE_FIN);
    if (montant === undefined || !effet.ruleKey) continue;
    const ligne = effet.bearer.startsWith("participant:") ? p.participants.find((l) => `participant:${l.id}` === effet.bearer) : p.participants.find((l) => l.entity_id === effet.bearer);
    if (!ligne) continue;
    const objet = p.participants.find((o) => estObjetDeSort(o) && o.summoned_by === ligne.id && o.rule_key === effet.ruleKey);
    const estPj = (l: CombatParticipantRow) => l.entity_id !== null && p.pcIds.has(l.entity_id);
    const candidat = async (l: CombatParticipantRow): Promise<CandidatAuSoin> => {
      if (!estPj(l)) return { cle: l.id, pv: l.hp_current, pvMax: l.hp_max, pos: posDe(l) };
      const etat = await getEntityRuntimeState(supabase, l.entity_id!, p.campaignId);
      return { cle: l.id, pv: etat.hp.current, pvMax: l.hp_max, pos: posDe(l) };
    };
    const allies = p.participants.filter((l) => l.id !== ligne.id && l.is_ally === ligne.is_ally && !estObjetDeSort(l) && objet !== undefined && posDe(l) !== null);
    const choisi = soigneALaFin({
      porteur: await candidat(ligne),
      allies: await Promise.all(allies.map(candidat)),
      objet: objet ? posDe(objet) : null,
      rayonM: metresDeLEffet(effet.modifiers, CIBLE_RAYON_DU_SOIN) ?? 1.5,
    });
    const soigne = choisi ? p.participants.find((l) => l.id === choisi) : undefined;
    if (!soigne) continue;
    const soin = Math.round(montant);
    const direct = p.gm || (soigne.entity_id !== null && soigne.entity_id === p.ownEntityId);
    const signes: EngineChangeLine[] = [];
    if (estPj(soigne)) {
      const etat = await getEntityRuntimeState(supabase, soigne.entity_id!, p.campaignId);
      const apres = Math.min(soigne.hp_max ?? Number.MAX_SAFE_INTEGER, etat.hp.current + soin);
      if (direct) {
        await applyRuntimeStateChange(supabase, { entityId: soigne.entity_id!, campaignId: p.campaignId, patch: { hp: { current: apres } }, note: `${effet.label} prend fin : ${soin} PV rendus`, actor: "system", actorUserId: p.callerId });
        await updateCombatParticipant(supabase, soigne.id, { hpCurrent: apres });
      } else signes.push({ kind: "runtime", id: soigne.entity_id!, hp: apres });
    } else {
      const apres = Math.min(soigne.hp_max ?? Number.MAX_SAFE_INTEGER, (soigne.hp_current ?? 0) + soin);
      if (direct) await updateCombatParticipant(supabase, soigne.id, { hpCurrent: apres });
      else signes.push({ kind: "participant", id: soigne.id, hp: apres });
    }
    if (signes.length > 0) await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: signes });
    phrases.push(`${effet.label} prend fin : ${soigne.label} récupère ${soin} PV.`);
  }
  return phrases;
}
