import type { SeededRng } from "../../dice/rng";
import { composeFragmentName } from "../../generators/nameFragments";
import { givenName } from "./lineages";

/** Les lieux d'un monde, leur nom et leur peuple : de quoi tirer le nom d'une personne de ce peuple. */
export type LieuxNommes = ReadonlyArray<{ name: string; cultureId: string | null }>;

/** Les villes de la carte, puis les emplacements libres : toujours dans cet ordre, pour que le même tirage donne le même nom partout. */
export const lieuxNommes = (world: { sites: LieuxNommes; freeSites?: LieuxNommes }): LieuxNommes => [...world.sites, ...(world.freeSites ?? [])];

/**
 * Un nom tiré des noms de lieux de son peuple, comme une ville hors carte
 * sans nom libre (`freeSiteName`) : le début d'un nom et la fin d'un autre.
 * Sans peuple ni lieu, les syllabes des souverains.
 */
export function prenomDu(rng: SeededRng, lieux: LieuxNommes, cultureId: string | null): string {
  const noms = cultureId === null ? [] : lieux.filter((s) => s.cultureId === cultureId).map((s) => s.name.split(/[\s-]/)[0] ?? s.name).filter((n) => n.length >= 4);
  if (noms.length < 2) return givenName(rng);
  const a = noms[rng.nextInt(noms.length)]!;
  const b = noms[rng.nextInt(noms.length)]!;
  // Un nom de personne reste court : deux à quatre lettres du début de l'un, deux à quatre de la fin de l'autre.
  const debut = a.slice(0, 2 + rng.nextInt(3));
  const fin = b.slice(-(2 + rng.nextInt(3))).toLowerCase();
  return composeFragmentName(debut, null, fin);
}
