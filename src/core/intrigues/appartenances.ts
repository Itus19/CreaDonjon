import { graineDeLaCondition, personneDeSociete } from "../worldgen/condition";
import { institutionDeLaPersonne } from "../worldgen/societeEnVille";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { CastPerson } from "./casting";

/**
 * V4-39 (specs/histoire-du-monde.md §27) — qui, dans le vivier d'une ville, est
 * d'une de ses institutions (condition `institution` d'un rôle). Module PUR.
 *
 * `materialized` : notable → page. Un notable devenu une page garde la graine de
 * son identifiant de notable, donc son institution. Le personnage, ses alliés
 * d'ailleurs et une ville sans institution n'en ont pas.
 */
export function avecLesInstitutions(gens: readonly CastPerson[], ville: SettlementBlockData, villeId: string, materialized: ReadonlyMap<string, string>): CastPerson[] {
  if ((ville.history_present?.society?.institutions.length ?? 0) === 0) return [...gens];
  const notableDe = new Map([...materialized].map(([notable, page]) => [page, notable]));
  return gens.map((p) => {
    if (p.isPlayer || p.siteId !== villeId) return p;
    const seed = graineDeLaCondition(ville, notableDe.get(p.id) ?? p.id);
    const x = institutionDeLaPersonne(personneDeSociete({ seed, archetype: p.archetype, ...(p.age === undefined ? {} : { age: p.age }) }, ville), ville);
    return x === null ? p : { ...p, institution: x.key };
  });
}
