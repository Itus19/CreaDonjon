import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { COUT_DU_NIVEAU } from "@/src/core/rules/pouvoirsMagiques";
import { zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/spellBlocks";
import type { SortDuMonde } from "@/src/core/worldgen/sortsDeLaVille";
import { listEntryBlocksOfType, listEntryLevelOverridesForRuleset } from "@/src/server/repos/rules";
import { retenir, type EnMemoire } from "@/src/server/services/memoireDesRegles";
import { profilDuRuleset } from "@/src/server/services/profilDuRuleset";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { walkRulesetChain } from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-38 (`specs/regles-sans-classes.md` §8.1) — les sorts d'un jeu de règles et
 * leur coût en points, pour que l'histoire d'un monde neuf les trouve un à un.
 * Vide quand la magie ne se compose pas : ce monde-là a tous les sorts de ses
 * règles, comme avant.
 *
 * Coût (docs/QUOTAS.md) : le bloc d'incantation des sorts (environ 350 lignes
 * d'un ko avec le SRD) et leurs noms, une fois par ruleset sans classes regardé
 * à l'écran « Nouvelle partie », puis gardés cinq minutes.
 */
const parRuleset = new Map<string, EnMemoire<SortDuMonde[]>>();
/** Pour les tests : tout oublier. */
export const oublierLesSorts = (): void => parRuleset.clear();

export async function sortsDuRuleset(supabase: TypedClient, rulesetId: string): Promise<SortDuMonde[]> {
  // La chaîne se lit d'abord sous la RLS de l'appelant : qui ne peut pas lire ce ruleset n'atteint pas la mémoire partagée.
  const chaine = await walkRulesetChain(supabase, rulesetId);
  if (!chaine[0] || !(await profilDuRuleset(supabase, rulesetId)).contenu.magieComposee) return [];
  return retenir(parRuleset, supabase, rulesetId, async () => {
    const [blocs, surcharges] = await Promise.all([
      Promise.all(chaine.map((l) => listEntryBlocksOfType(supabase, l.rulesetId, "spell_casting"))),
      Promise.all(chaine.map((l) => listEntryLevelOverridesForRuleset(supabase, l.rulesetId))),
    ]);
    const retirees = new Set(surcharges.flat().filter((o) => o.action === "disable_entry").map((o) => o.entry_key));
    const couts = new Map<string, number>();
    // De la variante à sa base : la fiche la plus proche l'emporte.
    for (const { entry_key: cle, data } of blocs.flat()) {
      if (couts.has(cle) || retirees.has(cle)) continue;
      const lu = zSpellCastingBlockData.safeParse(data);
      if (lu.success) couts.set(cle, lu.data.recipe?.cost ?? COUT_DU_NIVEAU[lu.data.level] ?? COUT_DU_NIVEAU.at(-1)!);
    }
    const noms = await resolveRuleNames(supabase, rulesetId, "fr", [...couts.keys()]);
    return [...couts].map(([cle, cout]): SortDuMonde => [cle, noms.get(cle) ?? cle, cout]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  });
}
