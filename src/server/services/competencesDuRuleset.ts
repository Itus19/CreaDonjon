import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CatalogueDeCompetences } from "@/src/core/rules/competences";
import { zSkillBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { competencesAjoutees } from "@/src/server/services/jeuSansClasses";
import { retenir, type EnMemoire } from "@/src/server/services/memoireDesRegles";
import { resolveEntryBlocksInRulesetBatch, walkRulesetChain } from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-20 (`specs/regles-sans-classes.md` §2, ADR 0221) — les compétences d'un
 * ruleset au profil `sans_classes`, lues sur ses fiches ; `null` pour tout
 * ruleset à classes, dont rien ne change.
 *
 * Coût (docs/QUOTAS.md) : la chaîne du ruleset ; pour une variante, ses
 * surcharges, ses classes et ses fiches (trois à cinq lectures), puis rien pendant cinq minutes.
 */
const parRuleset = new Map<string, EnMemoire<CatalogueDeCompetences | null>>();

/** La chaîne se lit d'abord sous la RLS de l'appelant : qui ne peut pas lire ce ruleset n'atteint pas la mémoire partagée. */
export async function competencesDuRuleset(supabase: TypedClient, rulesetId: string): Promise<CatalogueDeCompetences | null> {
  const chaine = await walkRulesetChain(supabase, rulesetId);
  if (!chaine[0] || chaine[0].isOfficialBase) return null;
  return retenir(parRuleset, rulesetId, () => lireLesCompetences(supabase, rulesetId, chaine));
}

/** Pour les tests : tout oublier. */
export const oublierLesCompetences = (): void => parRuleset.clear();

async function lireLesCompetences(supabase: TypedClient, rulesetId: string, chaine: Awaited<ReturnType<typeof walkRulesetChain>>): Promise<CatalogueDeCompetences | null> {
  const cles = await competencesAjoutees(supabase, chaine);
  if (!cles) return null;
  const resolues = await resolveEntryBlocksInRulesetBatch(supabase, rulesetId, cles);
  // Une fiche retirée par la variante ne se résout plus.
  const fiches = cles.flatMap((key) => {
    const r = resolues.get(key);
    if (!r) return [];
    const bloc = zSkillBlockData.safeParse(r.blocksByType.get("skill"));
    if (!bloc.success) console.error("Compétence mal formée, ignorée", key, bloc.error.issues[0]?.message);
    return bloc.success ? [{ ...bloc.data, key, name: r.name ?? key }] : [];
  });
  return fiches.length > 0 ? fiches.sort((a, b) => a.name.localeCompare(b.name, "fr")) : null;
}
