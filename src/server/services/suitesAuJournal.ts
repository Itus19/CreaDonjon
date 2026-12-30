import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { rangerLesFaits, type FaitNarrable } from "@/src/core/plume/fait";
import type { Database, Json } from "@/src/types/database";
import { findEventSuitesDuTour, insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";

type TypedClient = SupabaseClient<Database>;

export const SUITES_SOURCE = "suites";

/**
 * V4-242 — Les faits que les suites d'un tour ajoutent (un indice trouvé, une
 * quête, un piège, une nouvelle au marché), gardés au journal. L'événement du
 * tour est déjà écrit quand elles se jouent ; sans cette ligne, le récit
 * demandé après coup (la pastille d'un jet) et « raconter autrement » les
 * ignoreraient. Avec un récit, `changes_text` reste vide : c'est lui qui les dit.
 * Sans récit (V4-225), l'écran les montre, privés de leurs consignes au récit.
 *
 * Coût (docs/QUOTAS.md) : rien quand il n'y a pas de fait, le cas ordinaire.
 */
export async function noterLesSuites(supabase: TypedClient, p: { sessionId: string; eventId: string; faits: readonly string[]; types?: readonly FaitNarrable[]; sansRecit: boolean }): Promise<void> {
  if (p.faits.length === 0) return;
  const types = rangerLesFaits(p.types ?? [], p.faits);
  await insertSessionEvent(supabase, {
    sessionId: p.sessionId,
    seq: await nextEventSeq(supabase, p.sessionId),
    kind: "rule_application",
    actor: "system",
    actorUserId: null,
    // `suites_de`, pas `from_event` ni `du_tour` : chacun de ces noms désigne un seul événement par tour.
    payload: { __v: 1, source: SUITES_SOURCE, suites_de: p.eventId, faits: [...p.faits], ...(types ? { types } : {}), changes_text: p.sansRecit ? p.faits.map(sansConsigne).filter((f) => f !== "") : [], hints_text: [], ignored_text: [] } as unknown as Json,
  });
}

/** Un fait tel que la personne qui joue peut le lire : sans ce qui ne s'adresse qu'au récit (« ne dis pas… », « Ne le nomme pas. »). */
export function sansConsigne(fait: string): string {
  return fait
    .replace(/ : n(?:e |')[^]*$/, ".")
    .replace(/(^|[.!?] )Ne [^.]*\./g, "$1")
    .trim();
}

/** Les faits des suites d'un tour déjà joué, relus du journal. */
export async function faitsDesSuites(supabase: TypedClient, sessionId: string, eventId: string): Promise<string[]> {
  const faits = ((await findEventSuitesDuTour(supabase, sessionId, eventId))?.payload as { faits?: unknown } | null)?.faits;
  return Array.isArray(faits) ? faits.filter((f): f is string => typeof f === "string" && f !== "") : [];
}
