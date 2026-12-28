import type { SeededRng } from "../../dice/rng";
import { composeFragmentName } from "../../generators/nameFragments";
import { nommer, type Langue } from "../langue";

/** Les noms de personnes et de maisons de l'histoire ; à part de `lineages.ts`, que la couche des puissances (V4-42) n'a pas à charger. */

const GIVEN_START = ["Al", "Ber", "Cor", "Dar", "El", "Fal", "Gar", "Hal", "Is", "Jor", "Kel", "Lor", "Mar", "Nor", "Or", "Per", "Ros", "Sel", "Tor", "Ul", "Val", "Wen", "Yr", "Zan"];
const GIVEN_MID = ["a", "e", "i", "o", "an", "el", "is"];
const GIVEN_END = ["dric", "wen", "mund", "ric", "ane", "ys", "orn", "ith", "ald", "eth", "ance", "ion", "ra", "ine", "ard", "o"];
const HOUSE_START = ["Ors", "Var", "Bel", "Cal", "Dren", "Esc", "Fen", "Gal", "Hav", "Ir", "Lys", "Mor", "Nev", "Os", "Pell", "Quen", "Rav", "Sol", "Tar", "Vel"];
const HOUSE_END = ["el", "n", "ec", "ard", "mont", "ier", "ane", "ot", "in", "as", "eux", "ac"];

const pick = <T>(rng: SeededRng, items: readonly T[]): T => items[rng.nextInt(items.length)]!;

/** Un prénom de souverain, dans la langue de son peuple (V4-37) quand on la connaît ; exporté pour les règnes d'après le présent (`apres.ts`, V3.2-158). */
export function givenName(rng: SeededRng, langue?: Langue | null): string {
  if (langue) return nommer(langue, "people", rng);
  return composeFragmentName(pick(rng, GIVEN_START), rng.nextInt(4) === 0 ? pick(rng, GIVEN_MID) : null, pick(rng, GIVEN_END));
}

/** Un nom de maison ; mêmes tirages que la naissance d'une maison, exporté pour `apres.ts` (V3.2-158). */
export function houseName(rng: SeededRng, langue?: Langue | null): string {
  if (langue) return nommer(langue, "houses", rng);
  return composeFragmentName(pick(rng, HOUSE_START), null, pick(rng, HOUSE_END));
}
