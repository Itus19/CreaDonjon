import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { zAddEntryPayload } from "@/src/core/schemas/rule-blocks/homebrew";
import { listOverridesForRulesets, listRulesetEntries } from "@/src/server/repos/rules";
import { retenir, type EnMemoire } from "@/src/server/services/memoireDesRegles";

type TypedClient = SupabaseClient<Database>;
type Maillon = { rulesetId: string; isOfficialBase: boolean };

/**
 * V5-20 et V5-43 (ADR 0221) — un ruleset ajoute des compétences et ne garde
 * aucune classe : il progresse par la pratique. Le critère du profil
 * `sans_classes` (`rules/profil.ts`), lu sans passer par `rules.ts`, qui en a
 * besoin pour lire un bloc de créature. Rend les clés des compétences ajoutées,
 * ou `null`.
 *
 * `chaine` : celle du ruleset, déjà lue sous la RLS de l'appelant ; vide pour
 * qui ne peut pas le lire, qui n'atteint alors pas la mémoire partagée.
 * Coût (docs/QUOTAS.md) : rien pour une base officielle ; pour une variante,
 * ses surcharges et ses classes, une fois toutes les cinq minutes.
 */
const parRuleset = new Map<string, EnMemoire<string[] | null>>();
export async function competencesAjoutees(supabase: TypedClient, chaine: readonly Maillon[]): Promise<string[] | null> {
  const [feuille] = chaine;
  if (!feuille || feuille.isOfficialBase) return null;
  return retenir(parRuleset, feuille.rulesetId, () => lire(supabase, chaine));
}

/** Pour les tests : tout oublier. */
export const oublierLesJeuxSansClasses = (): void => parRuleset.clear();

async function lire(supabase: TypedClient, chaine: readonly Maillon[]): Promise<string[] | null> {
  const surcharges = await listOverridesForRulesets(supabase, chaine.filter((l) => !l.isOfficialBase).map((l) => l.rulesetId));
  const ajoutees = (type: string) => surcharges.flatMap((o) => (o.action === "add_entry" && zAddEntryPayload.safeParse(o.payload).data?.entry_type === type ? [o.entry_key] : []));
  const competences = [...new Set(ajoutees("skill"))];
  if (competences.length === 0) return null;
  const retirees = new Set(surcharges.filter((o) => o.action === "disable_entry").map((o) => o.entry_key));
  const heritees = (await Promise.all(chaine.map((l) => listRulesetEntries(supabase, l.rulesetId, { entryTypes: ["class"] })))).flat();
  return [...ajoutees("class"), ...heritees.map((e) => e.entry_key)].some((cle) => !retirees.has(cle)) ? null : competences;
}
