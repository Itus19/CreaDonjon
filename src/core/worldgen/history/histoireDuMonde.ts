import { deriveSeed } from "../seed";
import { ESSAIS_DU_PRESENT } from "../azgaar/bornes";
import type { AbstractWorld } from "../world";
import { chroniqueDe, simulerLHistoire, type Chronicle, type HistoireSimulee, type HistoryOptions } from "./simulate";
import { ecartsDuPresent } from "./sim/coherence/present";
import type { AvancementDuCalcul } from "./sim/pas";

/**
 * V4-266 (specs/histoire-du-monde.md §34.5) — l'histoire d'un monde qu'on crée,
 * avec le garde-fou du pire monde. Au présent libre, un monde qui sort des
 * invariants n'est pas livré : l'histoire est rejouée avec la graine
 * suivante, trois essais au plus, toujours les mêmes pour une même carte. Au
 * troisième échec, le présent est celui de la carte, comme avant.
 */
/** Ce que l'écran dit du présent d'un monde généré : d'où il vient, et au bout de combien d'essais. */
export interface PresentDuMonde {
  source: "histoire" | "carte";
  essais: number;
}

/** La simulation d'un essai ; dès le deuxième, chaque avancement le dit, pour que l'écran reprenne sa frise. */
function* simulerUnEssai(monde: AbstractWorld, options: HistoryOptions, essai: number): Generator<AvancementDuCalcul, HistoireSimulee> {
  const calcul = simulerLHistoire(monde, options);
  for (;;) {
    const pas = calcul.next();
    if (pas.done) return pas.value;
    yield essai === 1 ? pas.value : { ...pas.value, essai };
  }
}

/** `repli` : la carte telle qu'elle a été dessinée, avec ses villes et sa société (V5-68, V5-81), et la durée que ses guerres demandent ; à défaut, le même monde sans ses drapeaux. */
export function* histoireDuMonde(carte: AbstractWorld, options: HistoryOptions, repli: { world: AbstractWorld; years?: number } = { world: { ...carte, presentLibre: undefined, terreLibre: undefined } }): Generator<AvancementDuCalcul, { world: AbstractWorld; chronicle: Chronicle; present?: PresentDuMonde }> {
  if (!carte.presentLibre) return { world: carte, chronicle: chroniqueDe(carte, yield* simulerLHistoire(carte, options), options) };
  for (let essai = 1; essai <= ESSAIS_DU_PRESENT; essai++) {
    // Le premier essai garde la graine de la carte ; la graine retenue devient celle du monde : la suite de l'histoire en découle.
    const monde = essai === 1 ? carte : { ...carte, seed: deriveSeed(carte.seed, "present-libre", essai) };
    const histoire = yield* simulerUnEssai(monde, options, essai);
    if (ecartsDuPresent({ world: monde, sim: histoire.sim }).length > 0) continue;
    const chronicle = chroniqueDe(monde, histoire, options);
    return { world: chronicle.world ?? monde, chronicle, present: { source: "histoire", essais: essai } };
  }
  const deLaCarte = { ...options, years: repli.years ?? options.years };
  return { world: repli.world, chronicle: chroniqueDe(repli.world, yield* simulerUnEssai(repli.world, deLaCarte, ESSAIS_DU_PRESENT + 1), deLaCarte), present: { source: "carte", essais: ESSAIS_DU_PRESENT } };
}
