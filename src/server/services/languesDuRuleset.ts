import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { nomsDesLangues } from "@/src/core/rules/influence";
import { estUneLangueAjoutee, languesDuJeu, type LangueDuJeu } from "@/src/core/rules/languesDesRegles";
import { zLanguageBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { zAddEntryPayload } from "@/src/core/schemas/rule-blocks/homebrew";
import { listOverridesForRulesets } from "@/src/server/repos/rules";
import { LANGUAGE_LABELS_FR } from "@/src/i18n/fr";
import { retenir, rulesetDeLaCampagne, type EnMemoire } from "@/src/server/services/memoireDesRegles";
import { resolveEntryBlocksInRulesetBatch, walkRulesetChain } from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-420 — les langues d'un ruleset (`specs/societes.md` §1.10 ter) : les
 * dix-neuf du SRD, et les fiches de langue de la variante et de ses parents.
 * Une base officielle n'a pas de fiche de langue : sa liste est
 * `data/srd/langues-2024.json`.
 *
 * Coût (docs/QUOTAS.md) : deux lectures par ruleset, une de plus s'il ajoute
 * des langues, puis rien pendant cinq minutes.
 */
const parRuleset = new Map<string, EnMemoire<LangueDuJeu[]>>();

const gardees = (supabase: TypedClient, rulesetId: string): Promise<LangueDuJeu[]> => retenir(parRuleset, supabase, rulesetId, () => lireLesLangues(supabase, rulesetId));

/**
 * La chaîne se lit d'abord sous la RLS de l'appelant : qui ne peut pas lire ce
 * ruleset n'atteint pas la mémoire partagée, ni pour la lire, ni pour y laisser
 * sa réponse vide.
 */
export async function languesDuRuleset(supabase: TypedClient, rulesetId: string): Promise<LangueDuJeu[]> {
  return (await walkRulesetChain(supabase, rulesetId)).length === 0 ? languesDuJeu([], true) : gardees(supabase, rulesetId);
}

/** Les langues du ruleset d'une campagne ; celles du SRD si elle est introuvable. */
export async function languesDeLaCampagne(supabase: TypedClient, campaignId: string): Promise<LangueDuJeu[]> {
  const rulesetId = await rulesetDeLaCampagne(supabase, campaignId);
  // Lire la campagne suffit : son ruleset est celui de toute la table.
  if (rulesetId) return gardees(supabase, rulesetId);
  console.warn(`[V4-420] campagne ${campaignId} sans ruleset lisible : les langues suivent le SRD`);
  return languesDuJeu([], true);
}

const NOMS_DU_SRD = nomsDesLangues(LANGUAGE_LABELS_FR);
/** Les noms à chercher dans la ligne « Langues » d'une créature. Une lecture (gardée) seulement pour qui parle une langue ajoutée. */
export async function nomsDesLanguesPour(supabase: TypedClient, campaignId: string, siennes: readonly string[] | undefined): Promise<Readonly<Record<string, readonly string[]>>> {
  if (!siennes?.some(estUneLangueAjoutee)) return NOMS_DU_SRD;
  const ajoutees = (await languesDeLaCampagne(supabase, campaignId)).filter((l) => estUneLangueAjoutee(l.key));
  return { ...NOMS_DU_SRD, ...Object.fromEntries(ajoutees.map((l) => [l.key, [l.name]])) };
}

/** Pour les tests : tout oublier. */
export const oublierLesLangues = (): void => parRuleset.clear();

async function lireLesLangues(supabase: TypedClient, rulesetId: string): Promise<LangueDuJeu[]> {
  const chaine = await walkRulesetChain(supabase, rulesetId);
  const siens = chaine.filter((l) => !l.isOfficialBase).map((l) => l.rulesetId);
  const surcharges = siens.length > 0 ? await listOverridesForRulesets(supabase, siens) : [];
  const cles = [...new Set(surcharges.flatMap((o) => (o.action === "add_entry" && zAddEntryPayload.safeParse(o.payload).data?.entry_type === "language" ? [o.entry_key] : [])))];
  const resolues = cles.length > 0 ? await resolveEntryBlocksInRulesetBatch(supabase, rulesetId, cles) : new Map();
  // Une fiche retirée par la variante ne se résout plus : la langue n'y est pas.
  const fiches = cles.flatMap((key) => {
    const r = resolues.get(key);
    if (!r) return [];
    const bloc = zLanguageBlockData.safeParse(r.blocksByType.get("language"));
    return [{ key, name: r.name ?? key, ...(bloc.success ? { rare: bloc.data.rare, species: bloc.data.species } : {}) }];
  });
  return languesDuJeu(fiches.sort((a, b) => a.name.localeCompare(b.name, "fr")), chaine.length === 0 || chaine.some((l) => l.isOfficialBase));
}
