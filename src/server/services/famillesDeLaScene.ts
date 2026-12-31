import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { notablesOfCity } from "@/src/core/intrigues/notables";
import type { Foyer } from "@/src/core/family/family";
import { famillesDesPresents, type PersonneCalculee } from "@/src/core/family/links";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { listAllRelationsForWorld, listNotablePagesForCity } from "@/src/server/repos/relations";
import { readGameSeed } from "@/src/server/services/tableSettings";
import { weekOfDay } from "@/src/server/services/intrigues";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-238 (choix de Gab, 25 décembre) — Les proches calculés des personnes
 * présentes, dont elles peuvent parler quand le personnage les interroge :
 * le même calcul que le vivier des intrigues (`prochesDesPresents`), à la
 * même graine. Rien n'est écrit ici.
 *
 * Coût (docs/QUOTAS.md) : trois lectures en parallèle (les pages de notables
 * de la ville, les relations du monde, la graine de la partie), seulement
 * quand la personne qui joue pose une question à un présent, ou qu'un
 * témoignage nomme un proche.
 */
export async function prochesDontParler(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; cityId: string; settlement: SettlementBlockData; day: number; presents: readonly { id: string; nom: string }[]; pages?: ReadonlyMap<string, string> }
): Promise<{ proches: Map<string, PersonneCalculee[]>; foyers: Map<string, Foyer>; pages: ReadonlyMap<string, string> }> {
  if (p.presents.length === 0) return { proches: new Map(), foyers: new Map(), pages: p.pages ?? new Map() };
  const [pages, relations, graine] = await Promise.all([
    p.pages ? Promise.resolve(p.pages) : listNotablePagesForCity(supabase, p.worldId, p.cityId),
    listAllRelationsForWorld(supabase, p.worldId),
    readGameSeed(supabase, p.campaignId),
  ]);
  const notables = notablesOfCity(p.settlement, p.cityId);
  const { proches, foyers } = famillesDesPresents({
    graine,
    cityId: p.cityId,
    population: p.settlement.population,
    semaine: weekOfDay(p.day),
    notables: notables.people,
    pages,
    // `listAllRelationsForWorld` rend tous les types : on relit le type comme une chaîne.
    relations: relations.map((r) => ({ from: r.source_entity_id, type: String(r.relation_type), to: r.target_entity_id })),
    relationsDesNotables: notables.relations,
    presents: p.presents,
    ville: p.settlement,
  });
  return { proches, foyers, pages };
}
