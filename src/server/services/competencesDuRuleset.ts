import "server-only";
import type { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CatalogueDeCompetences } from "@/src/core/rules/competences";
import type { JeuDeNaissance } from "@/src/core/rules/naitre";
import { zGiftBlockData, zOriginBlockData } from "@/src/core/schemas/rule-blocks/birthBlocks";
import { zSkillBlockData, zSpeciesTraitsBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { zRuleResourcesBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { fichesSansClasses } from "@/src/server/services/jeuSansClasses";
import { retenir, type EnMemoire } from "@/src/server/services/memoireDesRegles";
import { resolveEntryBlocksInRulesetBatch, walkRulesetChain } from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;

/** Le jeu de naissance, avec les dons que chaque espèce retouchée donne sans rien payer, par clé d'espèce. */
export type JeuDuRuleset = JeuDeNaissance & { donsDesEspeces: Readonly<Record<string, readonly string[]>> };

/**
 * V5-20 et V5-25 (`specs/regles-sans-classes.md` §2 et §5, ADR 0221) — ce qui
 * fait une personne dans un ruleset au profil `sans_classes` : ses
 * compétences, ses dons et ses origines, lus sur ses fiches ; `null` pour tout
 * ruleset à classes, dont rien ne change.
 *
 * Coût (docs/QUOTAS.md) : la chaîne du ruleset ; pour une variante, ses
 * surcharges, ses classes et ses fiches (trois à cinq lectures), puis rien pendant cinq minutes.
 */
const parRuleset = new Map<string, EnMemoire<JeuDuRuleset | null>>();

/** La chaîne se lit d'abord sous la RLS de l'appelant : qui ne peut pas lire ce ruleset n'atteint pas la mémoire partagée. */
export async function jeuDeNaissance(supabase: TypedClient, rulesetId: string): Promise<JeuDuRuleset | null> {
  const chaine = await walkRulesetChain(supabase, rulesetId);
  if (!chaine[0] || chaine[0].isOfficialBase) return null;
  return retenir(parRuleset, supabase, rulesetId, () => lire(supabase, rulesetId, chaine));
}
export const competencesDuRuleset = async (supabase: TypedClient, rulesetId: string): Promise<CatalogueDeCompetences | null> => (await jeuDeNaissance(supabase, rulesetId))?.competences ?? null;

/** Pour les tests : tout oublier. */
export const oublierLesCompetences = (): void => parRuleset.clear();

async function lire(supabase: TypedClient, rulesetId: string, chaine: Awaited<ReturnType<typeof walkRulesetChain>>): Promise<JeuDuRuleset | null> {
  const cles = await fichesSansClasses(supabase, chaine);
  if (!cles) return null;
  const resolues = await resolveEntryBlocksInRulesetBatch(supabase, rulesetId, Object.values(cles).flat());
  // Une fiche retirée par la variante ne se résout plus.
  const fiches = <S extends z.ZodTypeAny>(type: keyof typeof cles, schema: S): (z.infer<S> & { key: string; name: string })[] =>
    cles[type]
      .flatMap((key) => {
        const r = resolues.get(key);
        if (!r) return [];
        const bloc = schema.safeParse(r.blocksByType.get(type));
        if (!bloc.success) console.error("Fiche mal formée, ignorée", type, key, bloc.error.issues[0]?.message);
        return bloc.success ? [{ ...(bloc.data as z.infer<S> & object), key, name: r.name ?? key }] : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  // V5-30 : la réserve de magie est une ressource ordinaire, déclarée sur la fiche de la compétence qui canalise.
  const competences = fiches("skill", zSkillBlockData).map((c) => {
    const bloc = c.roles?.includes("channeling") ? zRuleResourcesBlockData.safeParse(resolues.get(c.key)?.blocksByType.get("resources")) : null;
    return bloc?.success ? { ...c, resources: bloc.data.resources } : c;
  });
  // V5-52 : une espèce retouchée se lit résolue ; la fiche officielle ne porte pas les dons que ce ruleset lui donne.
  const donsDesEspeces: Record<string, string[]> = {};
  for (const key of cles.species) {
    const traits = zSpeciesTraitsBlockData.safeParse(resolues.get(key)?.blocksByType.get("species_traits"));
    if (traits.success && traits.data.gifts?.length) donsDesEspeces[key] = traits.data.gifts;
  }
  if (competences.length === 0) return null;
  return { competences, dons: fiches("gift", zGiftBlockData), origines: fiches("origin", zOriginBlockData), donsDesEspeces };
}
