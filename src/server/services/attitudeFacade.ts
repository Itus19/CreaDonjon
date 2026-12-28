import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { axesDepuisJson, type Axes } from "@/src/core/psyche/perception";
import type { AiProposalRow } from "@/src/server/repos/aiProposals";
import { setAttitudeFacade } from "@/src/server/services/psyche";

type TypedClient = SupabaseClient<Database>;

/**
 * « Annuler ce tour » sur une façade que l'ancien récit avait proposée (avant V4-21) :
 * la façade d'avant revient, par un souvenir de plus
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
