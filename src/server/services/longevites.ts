import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { zSpeciesTraitsBlockData, type SpeciesTraitsBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { langueAjoutee } from "@/src/core/rules/languesDesRegles";
import { zAddEntryPayload } from "@/src/core/schemas/rule-blocks/homebrew";
import { ageAdulte, anneesDeVie, facteurDeVie, VIE_DE_REFERENCE, zEspeceDePeuple, type EspeceDePeuple } from "@/src/core/worldgen/longevite";
import { getCulturesForWorld } from "@/src/server/repos/blocks";
import { getOfficialBaseRulesetId, listEntryLevelOverridesForRuleset, listEntryTranslationsWithBlocks } from "@/src/server/repos/rules";
import { languesDuRuleset } from "./languesDuRuleset";
import { entryNameFrom, listChainEntries, listRuleEntryBlocksByKeys, resolveEntryBlocksInRulesetBatch, speciesParentKey, walkRulesetChain } from "./rules";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-41 — la longévité des espèces, lue sur leurs fiches (bloc
 * `species_traits`, règle 18). Le SRD n'en dit rien : la valeur est dans la
 * version française des fiches, donnée par l'auteur.
 */

/** La base des longévités : la seule dont les fiches officielles les disent. */
const BASE_DES_CARTES = "dnd_srd_52";

function traitsDe(data: unknown): SpeciesTraitsBlockData | null {
  const lu = zSpeciesTraitsBlockData.safeParse(data);
  return lu.success ? lu.data : null;
}

/**
 * V4-419 — toutes les espèces d'un ruleset, et ce qu'elles vivent : ses fiches
 * à lui (espèces ajoutées, versions maison, fiches retirées), puis celles dont
 * il hérite. Sans ruleset, le SRD 5.2. Un lignage n'est pas un peuple de plus.
 * La vie vient de la fiche ; une fiche muette (les règles de 2014, une espèce
 * maison) prend celle de même clé du SRD 5.2, sinon une vie de référence.
 *
 * Coût (docs/QUOTAS.md) : une dizaine de lectures, une fois par ruleset
 * regardé à l'écran « Nouvelle partie ». Un ruleset que l'appelant ne peut pas
 * lire donne une liste vide (RLS).
 */
export async function especesDuRuleset(supabase: TypedClient, ruleset?: string): Promise<EspeceDePeuple[]> {
  const base = await getOfficialBaseRulesetId(supabase, BASE_DES_CARTES);
  const rulesetId = ruleset ?? base;
  if (!rulesetId) return [];
  const chaine = await walkRulesetChain(supabase, rulesetId);
  // Un ruleset illisible s'arrête ici : ses langues sont gardées en mémoire pour qui a le droit de le lire.
  if (chaine.length === 0) return [];
  const [fiches, parNiveau] = await Promise.all([listChainEntries(supabase, rulesetId, ["species"]), Promise.all(chaine.map((l) => listEntryLevelOverridesForRuleset(supabase, l.rulesetId)))]);
  const surcharges = parNiveau.flat();
  const retirees = new Set(surcharges.filter((o) => o.action === "disable_entry").map((o) => o.entry_key));
  const ajoutees = surcharges.filter((o) => o.action === "add_entry" && zAddEntryPayload.safeParse(o.payload).data?.entry_type === "species").map((o) => o.entry_key);
  const parCle = new Map(fiches.map((f) => [f.entry_key, f]));
  const cles = [...new Set([...parCle.keys(), ...ajoutees])].filter((k) => !retirees.has(k) && speciesParentKey(parCle.get(k)?.source_raw) === undefined);
  const [resolues, traductions, langues] = await Promise.all([
    resolveEntryBlocksInRulesetBatch(supabase, rulesetId, cles),
    listEntryTranslationsWithBlocks(supabase, cles.flatMap((k) => parCle.get(k)?.id ?? []), "fr"),
    // V4-420 : la langue que ce jeu de règles ajoute à une espèce entre dans le monde avec elle.
    languesDuRuleset(supabase, rulesetId),
  ]);
  const traductionDe = new Map(traductions.map((t) => [t.entry_id, t]));
  const lues = cles.flatMap((key) => {
    const fiche = parCle.get(key);
    const t = fiche ? traductionDe.get(fiche.id) : undefined;
    const resolue = resolues.get(key);
    const traits = traitsDe(resolue?.blocksByType.get("species_traits"));
    if (traits?.lineage_of) return [];
    // Le SRD dit la vie dans sa version française ; une version maison la dit dans ses propres blocs, et l'emporte.
    const traduits = traitsDe((t?.blocks as Record<string, unknown> | undefined)?.species_traits);
    const dits = anneesDeVie(traits?.lifespan) !== null ? traits : (traduits ?? traits);
    const propre = resolue?.name ?? null;
    const name = (fiche && (propre === null || propre === entryNameFrom(fiche)) ? t?.name : propre) ?? propre ?? key;
    return [{ key, name, vie: anneesDeVie(dits?.lifespan), adulte: dits?.adult_age, births: dits?.births }];
  });
  // Les fiches muettes : relues au SRD 5.2, sauf quand c'est lui que l'on vient de lire.
  const ailleurs = rulesetId !== base && lues.some((e) => e.vie === null) ? new Map((await especesDuRuleset(supabase)).map((e) => [e.key, e])) : new Map<string, EspeceDePeuple>();
  return lues
    .map(({ key, name, vie, adulte, births }) => {
      const repli = vie === null ? ailleurs.get(key) : undefined;
      const lifespan = vie ?? repli?.lifespan ?? VIE_DE_REFERENCE;
      const language = langueAjoutee(langues, key);
      return { key, name, lifespan, adult: repli ? repli.adult : ageAdulte(lifespan, adulte), ...(births ? { births } : {}), ...(language ? { language } : {}) };
    })
    .sort((x, y) => x.name.localeCompare(y.name, "fr"));
}

/** V4-419 — la longévité réglée au départ de ce monde, par clé d'espèce : ce que portent ses peuples. Une lecture légère. */
async function viesDuMonde(supabase: TypedClient, worldId: string): Promise<Map<string, number>> {
  const lu = z.array(z.object({ species: zEspeceDePeuple.optional() })).safeParse(await getCulturesForWorld(supabase, worldId));
  return new Map(lu.success ? lu.data.flatMap((c) => (c.species ? [[c.species.key, facteurDeVie(c.species)] as const] : [])) : []);
}

/**
 * Combien de fois plus longtemps qu'une vie de référence vit chaque espèce,
 * d'après ce que ses peuples vivent dans ce monde (V4-419), puis d'après les
 * règles du monde : sa fiche, sinon celle de l'espèce dont elle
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
  const reglees = await viesDuMonde(supabase, worldId);
  const manquantes: string[] = [];
  for (const k of voulues) {
    const reglee = reglees.get(k) ?? reglees.get(tous.get(k)?.lineage_of?.key ?? k);
    if (reglee !== undefined) {
      out.set(k, reglee);
      continue;
    }
    const vie = anneesDeVie(tous.get(parentDe.get(k) ?? k)?.lifespan);
    if (vie === null) manquantes.push(k);
    else out.set(k, facteurDeVie({ lifespan: vie }));
  }
  if (manquantes.length > 0) {
    const base = new Map((await especesDuRuleset(supabase)).map((e) => [e.key, e]));
    for (const k of manquantes) {
      const e = base.get(parentDe.get(k) ?? k);
      if (e) out.set(k, facteurDeVie(e));
    }
  }
  return out;
}
