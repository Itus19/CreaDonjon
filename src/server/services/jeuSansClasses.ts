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
 * besoin pour lire un bloc de créature. Rend les clés des fiches ajoutées
 * (compétences, et depuis V5-25 dons et origines) et celles des espèces dont il
 * retouche les traits, ou `null`.
 *
 * `chaine` : celle du ruleset, déjà lue sous la RLS de l'appelant ; vide pour
 * qui ne peut pas le lire, qui n'atteint alors pas la mémoire partagée.
 * Coût (docs/QUOTAS.md) : rien pour une base officielle ; pour une variante,
 * ses surcharges et ses classes, une fois toutes les cinq minutes.
 */
export type FichesSansClasses = Record<"skill" | "gift" | "origin" | "species", string[]>;
const parRuleset = new Map<string, EnMemoire<FichesSansClasses | null>>();
export async function fichesSansClasses(supabase: TypedClient, chaine: readonly Maillon[]): Promise<FichesSansClasses | null> {
  const [feuille] = chaine;
  if (!feuille || feuille.isOfficialBase) return null;
  return retenir(parRuleset, supabase, feuille.rulesetId, () => lire(supabase, chaine));
}

/** Pour les tests : tout oublier. */
export const oublierLesJeuxSansClasses = (): void => parRuleset.clear();

/** V5-46 — les clés des gabarits et des traits d'élite qu'un ruleset ajoute. Coût : ses surcharges ; l'appelant garde la réponse. */
export async function piecesDeCreature(supabase: TypedClient, chaine: readonly Maillon[]): Promise<string[]> {
  const surcharges = await listOverridesForRulesets(supabase, chaine.filter((l) => !l.isOfficialBase).map((l) => l.rulesetId));
  const retirees = new Set(surcharges.filter((o) => o.action === "disable_entry").map((o) => o.entry_key));
  return [...new Set(surcharges.flatMap((o) => (o.action === "add_entry" && zAddEntryPayload.safeParse(o.payload).data?.entry_type === "creature_template" && !retirees.has(o.entry_key) ? [o.entry_key] : [])))];
}

async function lire(supabase: TypedClient, chaine: readonly Maillon[]): Promise<FichesSansClasses | null> {
  const surcharges = await listOverridesForRulesets(supabase, chaine.filter((l) => !l.isOfficialBase).map((l) => l.rulesetId));
  const ajoutees = (type: string) => surcharges.flatMap((o) => (o.action === "add_entry" && zAddEntryPayload.safeParse(o.payload).data?.entry_type === type ? [o.entry_key] : []));
  const fiches: FichesSansClasses = {
    skill: [...new Set(ajoutees("skill"))],
    gift: [...new Set(ajoutees("gift"))],
    origin: [...new Set(ajoutees("origin"))],
    // Les espèces dont ce ruleset écrit les traits : une espèce du SRD ne cite aucun don.
    species: [...new Set(surcharges.filter((o) => o.block_type === "species_traits").map((o) => o.entry_key))],
  };
  if (fiches.skill.length === 0) return null;
  const retirees = new Set(surcharges.filter((o) => o.action === "disable_entry").map((o) => o.entry_key));
  const heritees = (await Promise.all(chaine.map((l) => listRulesetEntries(supabase, l.rulesetId, { entryTypes: ["class"] })))).flat();
  return [...ajoutees("class"), ...heritees.map((e) => e.entry_key)].some((cle) => !retirees.has(cle)) ? null : fiches;
}
