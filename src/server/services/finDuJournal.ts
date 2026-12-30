import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { JournalEvent } from "@/src/core/rules/turnUndo";
import { debutDesDerniersTours, listSessionEvents, listSessionEventsDepuis, type SessionEventRow } from "@/src/server/repos/sessions";

type TypedClient = SupabaseClient<Database>;

/** Un événement tel que le noyau le lit. */
export const versJournal = (e: SessionEventRow): JournalEvent => ({ id: e.id, seq: e.seq, kind: e.kind, actor: e.actor, payload: (e.payload as Record<string, unknown> | null) ?? {} });

/** Les derniers tours lus d'abord : assez pour trouver le dernier tour vivant, même après quelques annulations. */
const TOURS_LUS = 5;

/**
 * V4-374 — La fin du journal qui suffit à répondre : les derniers tours, puis quatre fois plus tant que `suffit` dit
 * non, et tout le journal en dernier recours. Une annulation s'écrit toujours après ce qu'elle défait : la fin sait
 * donc tout ce qui a été défait en elle.
 *
 * Coût (docs/QUOTAS.md) : deux requêtes, quelle que soit la longueur de la partie ; deux de plus par agrandissement.
 */
export async function finDuJournal(supabase: TypedClient, sessionId: string, suffit: (journal: JournalEvent[]) => boolean): Promise<SessionEventRow[]> {
  for (let tours = TOURS_LUS; ; tours *= 4) {
    const debut = await debutDesDerniersTours(supabase, sessionId, tours);
    if (debut === null) return listSessionEvents(supabase, sessionId);
    const lignes = await listSessionEventsDepuis(supabase, sessionId, debut);
    if (suffit(lignes.map(versJournal))) return lignes;
  }
}
