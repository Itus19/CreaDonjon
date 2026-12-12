import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { zAddEntryPayload } from "@/src/core/schemas/rule-blocks/homebrew";
import { zConditionEffectsBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import type { DurableEffect } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { definitionsDesFiches, nomsDesEtatsASource, SRD_CONDITION_EFFECTS, type DefinitionsDEtats } from "@/src/core/rules/etats";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { epoqueDesRegles } from "@/src/server/repos/epoqueDesRegles";
import { listOverridesForRulesets } from "@/src/server/repos/rules";
import { listChainEntries, resolveEntryBlocksInRulesetBatch, walkRulesetChain } from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-124 — les effets des états d'un ruleset, lus sur leurs FICHES
 * (`condition_effects.effect`) : la base, la variante (surcharges, versions
 * maison) et les fiches maison (`add_entry` d'un `condition`). Le moteur ne
 * lit plus une table écrite dans le code ; `SRD_CONDITION_EFFECTS` n'est que
 * le repli d'une fiche sans briques, signalé dans les journaux du serveur.
 *
 * Coût (`docs/QUOTAS.md`) : le premier chargement d'un ruleset fait quelques
 * lectures (la chaîne, les fiches d'états de chaque maillon, les surcharges,
 * les blocs) ; il est ensuite gardé en mémoire du processus 5 minutes, si bien
 * qu'un tour de jeu n'ajoute aucune lecture tant que l'instance est chaude.
 * Une écriture des règles par l'app (`epoqueDesRegles`) la rend périmée : une
 * fiche d'état modifiée joue dès le tour suivant. Seule une autre instance du
 * serveur, ou un import par script, attend jusqu'à 5 minutes.
 *
 * Partager ce cache entre personnes est sans risque : les définitions d'un
 * ruleset sont la même donnée pour toute la table, et seul un appelant qui a
 * déjà pu lire la campagne (RLS) arrive jusqu'ici.
 */

const DUREE_MS = 5 * 60 * 1000;

interface EnMemoire<T> {
  expire: number;
  /** L'époque des règles à la lecture : une écriture de l'app depuis la rend périmée. */
  epoque: number;
  valeur: Promise<T>;
}

const parRuleset = new Map<string, EnMemoire<DefinitionsDEtats>>();
const rulesetDeLaCampagne = new Map<string, EnMemoire<string | null>>();

function retenir<T>(memoire: Map<string, EnMemoire<T>>, cle: string, lire: () => Promise<T>): Promise<T> {
  const connu = memoire.get(cle);
  if (connu && connu.expire > Date.now() && connu.epoque === epoqueDesRegles()) return connu.valeur;
  const valeur = lire();
  memoire.set(cle, { expire: Date.now() + DUREE_MS, epoque: epoqueDesRegles(), valeur });
  // Une lecture en échec n'est pas gardée ; l'erreur atteint toujours l'appelant.
  valeur.then(undefined, () => memoire.delete(cle));
  return valeur;
}

/** Les définitions des états d'un ruleset (sa chaîne d'héritage comprise). */
export function definitionsDEtatsDuRuleset(supabase: TypedClient, rulesetId: string): Promise<DefinitionsDEtats> {
  return retenir(parRuleset, rulesetId, () => lireLesFiches(supabase, rulesetId));
}

/** Les définitions des états du ruleset d'une campagne ; le SRD si la campagne est absente ou introuvable. */
export async function definitionsDEtatsDeLaCampagne(supabase: TypedClient, campaignId: string | null | undefined): Promise<DefinitionsDEtats> {
  if (!campaignId) return SRD_CONDITION_EFFECTS;
  const rulesetId = await retenir(rulesetDeLaCampagne, campaignId, async () => (await getCampaignById(supabase, campaignId))?.ruleset_id ?? null);
  if (!rulesetId) {
    console.warn(`[V4-124] campagne ${campaignId} sans ruleset lisible : les états suivent le SRD`);
    return SRD_CONDITION_EFFECTS;
  }
  return definitionsDEtatsDuRuleset(supabase, rulesetId);
}

/** Les noms des états du ruleset qui demandent leur source quand on les pose à la main (menu « par qui ? »). */
export async function listEtatsASource(supabase: TypedClient, rulesetId: string): Promise<string[]> {
  return nomsDesEtatsASource(await definitionsDEtatsDuRuleset(supabase, rulesetId));
}

/** Pour les tests : tout oublier. */
export function oublierLesEtats(): void {
  parRuleset.clear();
  rulesetDeLaCampagne.clear();
}

async function lireLesFiches(supabase: TypedClient, rulesetId: string): Promise<DefinitionsDEtats> {
  const chain = await walkRulesetChain(supabase, rulesetId);
  const [entrees, surcharges] = await Promise.all([
    listChainEntries(supabase, rulesetId, ["condition"]),
    listOverridesForRulesets(
      supabase,
      chain.filter((l) => !l.isOfficialBase).map((l) => l.rulesetId)
    ),
  ]);
  // Les fiches maison : un `add_entry` d'un état, dans la variante ou un de ses parents.
  const maison = surcharges.flatMap((o) => {
    if (o.action !== "add_entry") return [];
    const p = zAddEntryPayload.safeParse(o.payload);
    return p.success && p.data.entry_type === "condition" ? [o.entry_key] : [];
  });
  const cles = [...new Set([...entrees.map((e) => e.entry_key), ...maison])];
  const resolues = await resolveEntryBlocksInRulesetBatch(supabase, rulesetId, cles);
  const fiches: { key: string; name?: string; effect?: DurableEffect }[] = [];
  const desactivees: string[] = [];
  for (const key of cles) {
    const r = resolues.get(key);
    if (!r) {
      // Désactivée par la variante : l'état n'est plus joué, pas même d'après le SRD.
      desactivees.push(key);
      continue;
    }
    const bloc = zConditionEffectsBlockData.safeParse(r.blocksByType.get("condition_effects"));
    fiches.push({ key, ...(r.name ? { name: r.name } : {}), ...(bloc.success && bloc.data.effect ? { effect: bloc.data.effect } : {}) });
  }
  const { definitions, replis } = definitionsDesFiches(fiches, desactivees);
  if (replis.length > 0) console.warn(`[V4-124] ruleset ${rulesetId} : ${replis.length} état(s) sans briques sur leur fiche, joués d'après le SRD : ${replis.join(", ")}`);
  return definitions;
}
