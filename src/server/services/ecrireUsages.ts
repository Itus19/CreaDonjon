import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { patchCombatParticipant } from "@/src/server/services/combats";
import type { EcrireLesUsages } from "@/src/server/services/resistanceLegendaire";

/** V4-115 — écrire les usages d'une ligne de combat par `patchCombatParticipant` : journalisé, annulable (« ↶ Annuler »). */
export function ecrireUsages(supabase: SupabaseClient<Database>, actorUserId: string): EcrireLesUsages {
  return (participantId, resourcesUsed, note) => patchCombatParticipant(supabase, { participantId, patch: { resourcesUsed }, actorUserId, note });
}
