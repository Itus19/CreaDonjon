import type { FormeDeSociete, VilleDeForme } from "../../groupes";
import { negoceDeLaVille, partDesPossedants, SECTEURS, type Secteur, type VilleDuTravail } from "../../travail";
import type { MondeSim } from "./monde";
import type { WorldSimState } from "./etat";

/**
 * V4-332 (`specs/societes.md` §5.3 et §5.4) — la ville `i` de l'histoire lue
 * comme une ville qui travaille : les mêmes tables que sa page, sur ce que
 * l'état garde déjà (la forme, les édits de son État, sa loi de servitude). Rien
 * n'est gardé : un monde où le travail est resté simple n'appelle jamais ceci.
 */
export function villeDuTravailDeLHistoire(state: WorldSimState, monde: MondeSim, i: number, v: VilleDeForme, forme: FormeDeSociete): VilleDuTravail | null {
  const secteurs = monde.secteurs;
  if (secteurs === undefined) return null;
  const e = state.politique.maitre[i]!;
  const poids = Object.fromEntries(SECTEURS.map((s, k) => [s, secteurs[i * SECTEURS.length + k]!])) as Record<Secteur, number>;
  poids.trade += negoceDeLaVille(v.population);
  return {
    forme,
    valeurs: v.valeurs,
    population: v.population,
    emprise: v.emprise,
    institutions: v.institutions,
    politiques: e < 0 ? [] : (state.edits?.enVigueur[e] ?? []).map((x) => ({ policy: x.politique, family: x.famille })),
    servitude: e < 0 ? null : (state.servitude?.formes[e] ?? null),
    asservis: v.asservis,
    poids,
  };
}

/**
 * La part des possédants de la ville, au centième : la page la garde ainsi, et
 * l'histoire lit la même valeur qu'elle. `undefined` là où le travail ne se lit pas.
 */
export function possedantsDeLHistoire(state: WorldSimState, monde: MondeSim, i: number, v: VilleDeForme, forme: FormeDeSociete): number | undefined {
  const t = villeDuTravailDeLHistoire(state, monde, i, v, forme);
  return t === null ? undefined : Math.round(100 * partDesPossedants(t)) / 100;
}

