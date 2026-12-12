import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { patchCombatParticipant } from "@/src/server/services/combats";
import type { EcrireLesUsages } from "@/src/server/services/resistanceLegendaire";
import { setParticipantUsageForEngine } from "@/src/server/services/engineSigning";

/** V4-115 — écrire les usages d'une ligne de combat par `patchCombatParticipant` : journalisé, annulable (« ↶ Annuler »). */
export function ecrireUsages(supabase: SupabaseClient<Database>, actorUserId: string): EcrireLesUsages {
  return (participantId, resourcesUsed, note) => patchCombatParticipant(supabase, { participantId, patch: { resourcesUsed }, actorUserId, note });
}

/**
 * V4-115 — la même écriture au nom d'une joueuse, par la demande signée du moteur (V4-127) : la ligne d'un
 * monstre n'est pas à elle, mais la Résistance légendaire que son sort lui fait employer se décompte.
 */
export function ecrireUsagesSignes(supabase: SupabaseClient<Database>, campaignId: string): EcrireLesUsages {
  return (participantId, resourcesUsed) => setParticipantUsageForEngine(supabase, { campaignId, participantId, resourcesUsed });
}
