import { SeededRng } from "../../../dice/rng";
import { deriveSeed } from "../../seed";
import { prenomDu, type LieuxNommes } from "../nomsDePersonnes";
import { graineDeLAnnee } from "./couches";
import type { BandeSim } from "./etat";

/** V4-216 (specs/histoire-du-monde.md §13.4) — Qui mène une bande : la même graine donne le même nom, dans la frise comme sur la route. */

/** Une génération de chefs : une vieille bande n'a plus celui de ses débuts. */
const REGNE_D_UN_CHEF_ANS = 25;

export const graineDeBande = (worldSeed: number, naissance: number, id: string): number => deriveSeed(graineDeLAnnee(worldSeed, "bandes", naissance), id);

/** Le combientième chef mène la bande : un par génération, plus ceux que le personnage a tués. */
export const rangDuChef = (b: Pick<BandeSim, "naissance" | "chefs">, annee: number): number => Math.floor(Math.max(0, annee - b.naissance) / REGNE_D_UN_CHEF_ANS) + b.chefs;

export function nomDuChef(graine: number, rang: number, lieux: LieuxNommes, cultureId: string | null): string {
  const rng = new SeededRng(deriveSeed(graine, "chef", rang));
  return `${prenomDu(rng, lieux, cultureId)} ${prenomDu(rng, lieux, cultureId)}`;
}
