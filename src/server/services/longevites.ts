import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { zSpeciesTraitsBlockData, type SpeciesTraitsBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { ageAdulte, anneesDeVie, facteurDeVie, type EspeceDePeuple } from "@/src/core/worldgen/longevite";
import { getOfficialBaseRulesetId, listEntryBlocksOfType, listEntryTranslationsWithBlocks, listRulesetEntriesByKeys } from "@/src/server/repos/rules";
import { listRuleEntryBlocksByKeys } from "./rules";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-41 — la longévité des espèces, lue sur leurs fiches (bloc
 * `species_traits`, règle 18). Le SRD n'en dit rien : la valeur est dans la
 * version française des fiches, donnée par l'auteur.
 */

/** Une carte importée joue avec cette base (`worldToExport`). */
const BASE_DES_CARTES = "dnd_srd_52";

function traitsDe(data: unknown): SpeciesTraitsBlockData | null {
  const lu = zSpeciesTraitsBlockData.safeParse(data);
  return lu.success ? lu.data : null;
}

/** Les espèces de la base officielle dont la fiche dit la longévité, par nom. Quatre lectures, à la demande de l'écran qui lit une carte (docs/QUOTAS.md). */
export async function especesDeLaBase(supabase: TypedClient): Promise<EspeceDePeuple[]> {
  const rulesetId = await getOfficialBaseRulesetId(supabase, BASE_DES_CARTES);
  if (!rulesetId) return [];
  const blocs = await listEntryBlocksOfType(supabase, rulesetId, "species_traits");
  const especes = new Map(blocs.flatMap((b) => {
    const traits = traitsDe(b.data);
    // Un lignage n'est pas un peuple de plus : son espèce suffit.
    return traits && traits.lineage_of === undefined ? [[b.entry_key, traits] as const] : [];
  }));
  const fiches = await listRulesetEntriesByKeys(supabase, rulesetId, [...especes.keys()]);
  const traductions = new Map((await listEntryTranslationsWithBlocks(supabase, fiches.map((f) => f.id), "fr")).map((t) => [t.entry_id, t]));
  return fiches
    .flatMap((f) => {
      const t = traductions.get(f.id);
      const traits = traitsDe((t?.blocks as Record<string, unknown> | undefined)?.species_traits) ?? especes.get(f.entry_key);
      const vie = anneesDeVie(traits?.lifespan);
      return vie === null ? [] : [{ key: f.entry_key, name: t?.name ?? f.entry_key, lifespan: vie, adult: ageAdulte(vie, traits?.adult_age), ...(traits?.births ? { births: traits.births } : {}) }];
    })
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

/**
 * Combien de fois plus longtemps qu'une vie de référence vit chaque espèce,
 * d'après les règles du monde : sa fiche, sinon celle de l'espèce dont elle
 * est un lignage, sinon la fiche de même clé de la base officielle (un monde
 * en règles de 2014, dont les fiches n'en disent rien). Une espèce introuvable
 * ou muette n'est pas dans la réponse.
 */
export async function viesDesEspeces(supabase: TypedClient, worldId: string, cles: readonly string[]): Promise<Map<string, number>> {
  const voulues = [...new Set(cles)];
  const out = new Map<string, number>();
  if (voulues.length === 0) return out;
  const lire = async (demande: readonly string[]) => {
    const blocs = await listRuleEntryBlocksByKeys(supabase, worldId, [...demande], "fr");
    return new Map(demande.map((k) => [k, traitsDe(blocs[k]?.find((b) => b.blockType === "species_traits")?.data)] as const));
  };
  const traits = await lire(voulues);
  const parentDe = new Map(voulues.flatMap((k) => {
    const t = traits.get(k);
    return t?.lineage_of && anneesDeVie(t.lifespan) === null ? [[k, t.lineage_of.key] as const] : [];
  }));
  const parents = [...new Set(parentDe.values())].filter((k) => !traits.has(k));
  const tous = parents.length > 0 ? new Map([...traits, ...(await lire(parents))]) : traits;
  const manquantes: string[] = [];
  for (const k of voulues) {
    const vie = anneesDeVie(tous.get(parentDe.get(k) ?? k)?.lifespan);
    if (vie === null) manquantes.push(k);
    else out.set(k, facteurDeVie({ lifespan: vie }));
  }
  if (manquantes.length > 0) {
    const base = new Map((await especesDeLaBase(supabase)).map((e) => [e.key, e]));
    for (const k of manquantes) {
      const e = base.get(parentDe.get(k) ?? k);
      if (e) out.set(k, facteurDeVie(e));
    }
  }
  return out;
}
