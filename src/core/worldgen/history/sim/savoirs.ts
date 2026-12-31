import { RESSOURCES, type Ressource } from "../../milieu";
import { CLES_DE_TRACES } from "../../reponses";
import { CHAMPS_MINIMUM, COMMERCE_MINIMUM, exigencesDe, type Savoir, type VilleDuSavoir } from "../../savoirs";
import type { WorldSimState } from "./etat";
import type { MondeSim } from "./monde";
import { forceDe } from "./societe";

/**
 * V4-343 (`specs/societes.md` §8.2) — ce qu'une ville de l'histoire réunit, tel
 * que les exigences des savoirs le lisent. Rien n'est gardé : tout se relit de
 * l'état et du monde, et seulement quand un savoir doit naître ou arriver.
 * Choix maison : des champs là où la terre nourrit au moins le cinquième d'une
 * bonne terre à blé ; une eau à retenir, une rivière ; un commerce, deux mille
 * âmes ou un port.
 */

const BANNIE = CLES_DE_TRACES.indexOf("magic_ban");

export function villeDuSavoirDe(state: WorldSimState, monde: MondeSim, i: number, s: Savoir): VilleDuSavoir {
  const traces = state.reponses?.traces[i] ?? [];
  const bits = monde.ressources[i] ?? 0;
  const ressources = new Set<Ressource>(RESSOURCES.filter((_, r) => (bits & (1 << r)) !== 0));
  const pop = state.population.pop[i]!;
  const port = monde.port[i] === 1;
  const e = state.politique.maitre[i] ?? -1;
  let villesDeLEtat = 1;
  // Compter les villes d'un État coûte : seulement pour le savoir qui le demande.
  if (exigencesDe(s).deuxVilles && e >= 0) {
    villesDeLEtat = 0;
    for (let j = 0; j < state.politique.maitre.length; j++) if (state.politique.maitre[j] === e && state.sites[j]!.founded) villesDeLEtat++;
  }
  return {
    population: pop,
    ressources,
    champs: (monde.fertilite[i] ?? 0) >= CHAMPS_MINIMUM,
    eau: monde.riviere[i] === 1,
    port,
    temple: forceDe(state, i, "temple_order") > 0,
    magie: state.puissances?.magie[i] ?? 0,
    magieInterdite: traces.some((x) => x[0] === BANNIE),
    commerce: pop >= COMMERCE_MINIMUM || port,
    villesDeLEtat,
    savoirs: new Set(traces.map((x) => CLES_DE_TRACES[x[0]]!)),
  };
}
