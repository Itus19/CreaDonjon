import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { CLE_PV_LIES, lierDesPv, pvLiesDuPayload, pvTemporairesApresLaFin, type PvLie } from "@/src/core/rules/pvTemporairesLies";
import { listFeatureEffectsForEntity, type ActiveEffectRow } from "@/src/server/repos/activeEffects";
import { updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { applySignedEngineChange, type EngineChangeLine } from "@/src/server/services/engineSigning";

type TypedClient = SupabaseClient<Database>;

/** La clé d'un porteur : l'entité d'un PJ (même vu par sa ligne de combat), sinon `participant:<id>`. */
function porteurDe(who: string, participants: readonly CombatParticipantRow[], pcIds: ReadonlySet<string>): string {
  if (!who.startsWith("participant:")) return who;
  const l = participants.find((p) => `participant:${p.id}` === who);
  return l?.entity_id && pcIds.has(l.entity_id) ? l.entity_id : who;
}

/**
 * V4-197 (Vitalité de l'arbre) — après une activation dont les PV temporaires portent `ends_with`, le lien se pose sur
 * l'effet durable de ce nom que porte qui les donne (la Rage, posée par la même activation ou plus tôt). Sans cet effet,
 * rien : les PV restent ordinaires. Coût : une lecture des effets du donneur, une écriture.
 */
export async function lierLesPvTemporaires(
  supabase: TypedClient,
  p: { campaignId: string; entityId: string; effetId: string; dons: readonly { who: string; amount: number }[]; participants: readonly CombatParticipantRow[]; pcIds: ReadonlySet<string> }
): Promise<void> {
  const nouveaux: PvLie[] = p.dons.filter((d) => d.amount > 0).map((d) => ({ porteur: porteurDe(d.who, p.participants, p.pcIds), montant: Math.round(d.amount) }));
  if (nouveaux.length === 0) return;
  const rows = await listFeatureEffectsForEntity(supabase, p.entityId, p.campaignId);
  const effet = rows.filter((r) => (r.payload as { effectId?: unknown } | null)?.effectId === p.effetId).at(-1);
  if (!effet) return;
  const payload = (effet.payload && typeof effet.payload === "object" && !Array.isArray(effet.payload) ? effet.payload : {}) as Record<string, unknown>;
  await updateFeatureEffect(supabase, effet.id, { payload: { ...payload, [CLE_PV_LIES]: lierDesPv(pvLiesDuPayload(payload), nouveaux) } as unknown as Json });
}

/**
 * À la fin d'effets (`expireFeatureEffects`) : chaque porteur lié perd ce qui lui reste de ce don. Le MJ et le
 * personnage de l'appelant s'écrivent directement, le reste par un changement signé (PV temporaires seuls). Un PJ du
 * combat : son état de jeu et sa ligne. Coût : rien sans lien ; sinon l'état de jeu de chaque PJ lié, et une écriture
 * par porteur qui perd quelque chose. Rend les phrases du journal.
 */
export async function faireTomberLesPvLies(
  supabase: TypedClient,
  p: {
    campaignId: string;
    finis: readonly ActiveEffectRow[];
    participants: readonly CombatParticipantRow[];
    pcIds: ReadonlySet<string>;
    gm: boolean;
    ownEntityId?: string;
    callerId: string;
  }
): Promise<string[]> {
  const liens = p.finis.flatMap((r) => pvLiesDuPayload(r.payload).map((l) => ({ ...l, effet: r.label })));
  if (liens.length === 0) return [];
  const signes: EngineChangeLine[] = [];
  const phrases: string[] = [];
  for (const lien of liens) {
    const direct = p.gm || lien.porteur === p.ownEntityId;
    if (lien.porteur.startsWith("participant:")) {
      const ligne = p.participants.find((l) => `participant:${l.id}` === lien.porteur);
      if (!ligne) continue;
      const apres = pvTemporairesApresLaFin(ligne.temp_hp, lien.montant);
      if (apres === ligne.temp_hp) continue;
      if (direct) await updateCombatParticipant(supabase, ligne.id, { tempHp: apres });
      else signes.push({ kind: "participant", id: ligne.id, temp_hp: apres });
      phrases.push(`${ligne.label} perd ses PV temporaires (${lien.effet} prend fin).`);
      continue;
    }
    const etat = await getEntityRuntimeState(supabase, lien.porteur, p.campaignId);
    const apres = pvTemporairesApresLaFin(etat.hp.temp, lien.montant);
    if (apres === etat.hp.temp) continue;
    const ligne = p.participants.find((l) => l.entity_id === lien.porteur);
    if (direct) {
      await applyRuntimeStateChange(supabase, { entityId: lien.porteur, campaignId: p.campaignId, patch: { hp: { temp: apres } }, note: `${lien.effet} prend fin : PV temporaires perdus`, actor: "system", actorUserId: p.callerId });
      if (ligne) await updateCombatParticipant(supabase, ligne.id, { tempHp: apres });
    } else {
      signes.push({ kind: "runtime", id: lien.porteur, temp_hp: apres });
      if (ligne) signes.push({ kind: "participant", id: ligne.id, temp_hp: apres });
    }
    phrases.push(`${ligne?.label ?? "Le personnage"} perd ses PV temporaires (${lien.effet} prend fin).`);
  }
  if (signes.length > 0) await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: signes });
  return phrases;
}
