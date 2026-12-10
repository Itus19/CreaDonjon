import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { formesAuChoix } from "@/src/core/rules/convocation";
import { getRuleEntryForWorld, listSummonForms } from "@/src/server/services/rules";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/** V4-122 — ce que la rangée de formes du lancer affiche : des noms, sans les blocs. */
export interface FormesAuLancer {
  forms: { key: string; name: string }[];
  others: { key: string; name: string }[];
}

/**
 * V4-122 — les formes au choix de la règle `ruleKey` (la première convocation
 * qui en porte), nommées. Vide si la règle n'en a pas.
 */
export async function formesAuLancer(supabase: TypedClient, params: { worldId: string; ruleKey: string; locale: Locale }): Promise<FormesAuLancer> {
  const fiche = await getRuleEntryForWorld(supabase, params.worldId, params.ruleKey, params.locale);
  const choix = fiche ? formesAuChoix(fiche.blocks)[0] : undefined;
  if (!choix) return { forms: [], others: [] };
  const vue = await listSummonForms(supabase, params.worldId, choix, params.locale, false);
  return { forms: vue.forms.map((f) => ({ key: f.entryKey, name: f.name })), others: vue.other?.choices ?? [] };
}
