import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { validerFacadeProposee, type FacadeProposee } from "@/src/core/psyche/attitudeFacade";
import { axesDepuisJson, type Axes } from "@/src/core/psyche/perception";
import { insertAiProposal, type AiProposalRow } from "@/src/server/repos/aiProposals";
import { getAttitude } from "@/src/server/repos/psyche";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { setAttitudeFacade } from "@/src/server/services/psyche";

type TypedClient = SupabaseClient<Database>;

export type RefusFacade = "forbidden" | "absent" | "inchange" | "no_campaign";

/**
 * V3.2-15 (ADR 0111, règle 9) — Une façade proposée par la narration : un
 * présent se met à feindre envers le personnage, ou cesse de feindre.
 *
 * Le moteur juge (`validerFacadeProposee`) : un PNJ réel de la scène, une
 * bande qui change quelque chose ; il pose le chiffre lui-même. La
 * proposition est consignée dans `ai_proposals` (`set_attitude`), appliquée
 * ou refusée avec sa raison ; la façade d'avant reste dans sa charge utile,
 * pour qu'« Annuler ce tour » la remette.
 *
 * Coût : une lecture de l'attitude, deux ou trois écritures quand la façade
 * passe, une seule quand elle est refusée.
 */
export async function proposerFacade(
  supabase: TypedClient,
  params: {
    worldId: string;
    campaignId: string;
    sessionEventId: string;
    callerId: string;
    npcId: string;
    pcEntityId: string;
    proposee: FacadeProposee;
    /** Les présents RÉELS de la scène (pas les esquisses : elles n'ont pas d'attitude enregistrée). */
    presentIds: readonly string[];
  }
): Promise<{ ok: true; signale: boolean } | { ok: false; raison: RefusFacade }> {
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return { ok: false, raison: "forbidden" };
  const commun = { worldId: params.worldId, campaignId: params.campaignId, sessionEventId: params.sessionEventId, kind: "set_attitude" as const, targetEntityId: params.npcId };
  const rejeter = async (raison: RefusFacade) => {
    await insertAiProposal(supabase, { ...commun, payload: { facade: params.proposee } as unknown as Json, status: "rejected", validationErrors: { raison } as Json });
    return { ok: false as const, raison };
  };
  if (!params.presentIds.includes(params.npcId)) return rejeter("absent");

  const ligne = await getAttitude(supabase, { campaignId: params.campaignId, sourceEntityId: params.npcId, targetEntityId: params.pcEntityId });
  const avant = ligne ? axesDepuisJson(ligne.shown_axes) : null;
  const verdict = validerFacadeProposee(params.proposee, { axes: axesDepuisJson(ligne?.axes) ?? {}, shown: avant });
  if (!verdict.ok) return rejeter(verdict.raison);

  const proposal = await insertAiProposal(supabase, {
    ...commun,
    payload: { facade: params.proposee, pc: params.pcEntityId, avant, apres: verdict.facade, signale: verdict.signale } as unknown as Json,
    status: "applied",
    autoApplied: true,
    appliedAt: new Date().toISOString(),
  });
  const ecrit = await setAttitudeFacade(supabase, {
    sourceEntityId: params.npcId,
    targetEntityId: params.pcEntityId,
    facade: verdict.facade,
    summary: verdict.facade === null ? "Cesse de feindre" : verdict.signale ? "Se met à feindre (changement marqué)" : "Se met à feindre",
    origin: "ai",
    sessionEventId: params.sessionEventId,
  });
  if (!ecrit.ok) {
    console.error("Façade acceptée mais non écrite", proposal.id, ecrit.reason);
    return { ok: false, raison: "no_campaign" };
  }
  return { ok: true, signale: verdict.signale };
}

/**
 * « Annuler ce tour » : la façade d'avant revient, par un souvenir de plus
 * (le journal est en ajout seul), d'origine `system`. Le rejeu reste exact.
 */
export async function defaireFacade(supabase: TypedClient, proposal: AiProposalRow): Promise<boolean> {
  const payload = proposal.payload as { pc?: unknown; avant?: unknown } | null;
  if (!proposal.targetEntityId || typeof payload?.pc !== "string") return false;
  const avant: Axes | null = axesDepuisJson(payload.avant ?? null);
  const r = await setAttitudeFacade(supabase, {
    sourceEntityId: proposal.targetEntityId,
    targetEntityId: payload.pc,
    facade: avant && Object.keys(avant).length > 0 ? avant : null,
    summary: "Tour annulé : la façade d'avant revient",
    origin: "system",
  });
  return r.ok;
}
