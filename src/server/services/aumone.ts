import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { aumoneDansLaPhrase } from "@/src/core/psyche/gestesDeDon";
import { AUMONE_FR } from "@/src/i18n/aumoneFr";
import { bouger, lireLaBourse, type QuiJoue } from "@/src/server/services/maisonDuPersonnage";

/**
 * L'argent que la phrase donne aux pauvres ou à un temple quitte la bourse ;
 * `faite` dit à la foi du personnage que l'aumône a bien eu lieu.
 * Coût (docs/QUOTAS.md) : rien sans ce geste ; sinon la bourse, lue puis écrite.
 */
export async function faireLAumone(supabase: SupabaseClient<Database>, p: QuiJoue & { texte: string }): Promise<{ faits: string[]; faite: boolean }> {
  const cp = aumoneDansLaPhrase(p.texte);
  if (cp === null) return { faits: [], faite: false };
  if ((await lireLaBourse(supabase, p)) < cp) return { faits: [AUMONE_FR.bourse(p.pcName, cp)], faite: false };
  return (await bouger(supabase, p, -cp)) ? { faits: [AUMONE_FR.faite(p.pcName, cp)], faite: true } : { faits: [], faite: false };
}
