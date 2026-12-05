import type { PersonalityBlockData } from "../schemas/blocks/personality";
import { RELATION_TYPES, type RelationType } from "../relations/inverses";
import type { RegimeValues } from "../worldgen/regime";
import type { CastPerson, CastPool, CastRelation } from "./casting";

/**
 * V3.2-109, étape 2 — Le vivier d'une ville, lu dans le wiki : les PNJ qui
 * travaillent ou se trouvent dans un lieu de la ville (`works_at`,
 * `located_in`), leur motif et leurs pôles (bloc `personality`), les
 * relations entre eux, et le personnage joué, qui est dans la ville.
 *
 * Module PUR : le serveur lit les lignes, ce module les assemble.
 */

/** Les relations qui placent une personne dans un lieu. */
const PLACING: readonly string[] = ["works_at", "located_in"];

export interface WikiRelation {
  source: string;
  type: string;
  target: string;
}

export interface WikiPoolInput {
  siteId: string;
  /** La ville et tous les lieux qui en font partie. */
  placeIds: ReadonlySet<string>;
  relations: readonly WikiRelation[];
  personalities: ReadonlyMap<string, PersonalityBlockData>;
  /** Le personnage joué, présent dans la ville ; `null` hors du solo. */
  playerId: string | null;
  regime: RegimeValues | null;
  /** L'archétype de vie connu de certaines personnes (V3.2-29) ; à défaut, celui choisi à la main sur la fiche (`routine`, V3.2-37). */
  archetypes?: ReadonlyMap<string, string>;
}

const isRelationType = (t: string): t is RelationType => (RELATION_TYPES as readonly string[]).includes(t);

export function poolFromWiki(input: WikiPoolInput): CastPool {
  const ids = new Set<string>();
  for (const r of input.relations) {
    if (PLACING.includes(r.type) && input.placeIds.has(r.target) && !input.placeIds.has(r.source)) ids.add(r.source);
  }
  if (input.playerId) ids.add(input.playerId);
  // Ordre stable : le casting parcourt le vivier, sa graine doit donner le même résultat d'une lecture à l'autre.
  const people: CastPerson[] = [...ids].sort().map((id) => {
    const p = input.personalities.get(id);
    return {
      id,
      siteId: input.siteId,
      motive: p?.motive ?? null,
      archetype: input.archetypes?.get(id) ?? p?.routine ?? null,
      poles: Object.fromEntries((p?.poles ?? []).map((pole) => [pole.key, pole.value])),
      isPlayer: id === input.playerId,
    };
  });
  const relations: CastRelation[] = input.relations
    .filter((r) => ids.has(r.source) && ids.has(r.target) && !PLACING.includes(r.type) && isRelationType(r.type))
    .map((r) => ({ from: r.source, type: r.type as RelationType, to: r.target }));
  return { siteId: input.siteId, regime: input.regime ?? {}, people, relations };
}

/** La ville et tous les lieux qui en font partie, en suivant `part_of` vers le bas. */
export function placesOfCity(cityId: string, edges: readonly { source_entity_id: string; target_entity_id: string }[]): Set<string> {
  const out = new Set([cityId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const e of edges) {
      if (out.has(e.target_entity_id) && !out.has(e.source_entity_id)) {
        out.add(e.source_entity_id);
        grew = true;
      }
    }
  }
  return out;
}
