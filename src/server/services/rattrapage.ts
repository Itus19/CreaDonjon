import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-197 (Revitalisation, choix de l'auteur du 21 décembre : proposée) — la réponse « rattraper » : la ressource de
 * l'activation se paie sur la fiche de qui rattrape (la Réaction, déjà comptée par l'appelant), puis la créature tombée
 * remonte aux PV de la règle par le cœur commun (un soin depuis 0 PV la relève). Rend les phrases du journal.
 *
 * Coût : les PJ de la partie, la fiche et l'état de jeu de qui rattrape, une écriture de son état, puis le soin.
 */
export async function rattraperLaTombee(
  supabase: TypedClient,
  p: {
    campaignId: string;
    callerId: string;
    entityId: string;
    regle: string;
    label: string;
    pv: number;
    tombee: CombatParticipantRow;
    combatId: string;
    lignes: CombatParticipantRow[];
    scene: SceneState | null;
    /** À la table, une joueuse : seul son personnage s'écrit directement (la créature rattrapée, par changement signé). */
    signedWrites?: { ownEntityIds: ReadonlySet<string> };
  }
): Promise<string[]> {
  const pcs = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, "fr");
  const activation = ctx?.sheet.features.find((f) => f.key === p.regle)?.activation?.activations.find((a) => a.trigger?.on === "event" && a.trigger.event === "drops_to_zero" && a.trigger.subject === "ally");
  const cout = activation?.cost.resources[0];
  if (cout) {
    const etat = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
    await applyRuntimeStateChange(supabase, {
      entityId: p.entityId,
      campaignId: p.campaignId,
      patch: { resources: { ...etat.resources, [cout.key]: (etat.resources[cout.key] ?? 0) + 1 } },
      note: `${p.label} : ${cout.key} −1`,
      actor: "player",
      actorUserId: p.callerId,
    });
  }
  const who = p.tombee.entity_id && pcs.has(p.tombee.entity_id) ? p.tombee.entity_id : `participant:${p.tombee.id}`;
  const { changes } = await applyResolvedEffects(supabase, {
    campaignId: p.campaignId,
    callerId: p.callerId,
    actor: null,
    scene: p.scene,
    spend: null,
    effects: [{ action: "heal", who, amount: p.pv }],
    note: p.label,
    fromEventId: null,
    combatId: p.combatId,
    participants: p.lignes,
    ...(p.signedWrites ? { signedWrites: p.signedWrites } : {}),
  });
  return [`${p.label} : ${p.tombee.label} se retrouve à ${p.pv} PV au lieu de tomber.`, ...changes];
}

