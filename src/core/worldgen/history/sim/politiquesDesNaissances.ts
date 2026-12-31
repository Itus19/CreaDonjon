import { EFFET_DE_LA_GARDE, effetDeLaLimite, effetDeLaPrime } from "../../politiquesDesNaissances";
import { CLES_DE_TRACES, TRACES } from "../../reponses";
import { paieLePoste } from "./coffres";
import type { WorldSimState } from "./etat";
import { empriseIci } from "./silence";

/**
 * V4-387 — les politiques de naissance d'une ville de l'histoire, là où la
 * parenté vit. `effetDe(…, "croissance")` porte déjà l'effet d'avant des deux
 * lois ; ce facteur le remplace par le leur, et y ajoute la garde des enfants.
 */
const PRIME = CLES_DE_TRACES.indexOf("birth_reward");
const LIMITE = CLES_DE_TRACES.indexOf("birth_law");
const AVANT = { [PRIME]: TRACES.birth_reward.effets.croissance!, [LIMITE]: TRACES.birth_law.effets.croissance! };

export function facteurDesPolitiques(state: WorldSimState, i: number, year: number): number {
  if (state.foyers === undefined) return 1;
  const e = state.politique.maitre[i]!;
  let f = 1;
  for (const [trace, force, depuis] of state.reponses?.traces[i] ?? []) {
    if (trace !== PRIME && trace !== LIMITE) continue;
    const effet = trace === PRIME ? effetDeLaPrime(year - depuis) : effetDeLaLimite(empriseIci(state, i, e));
    f *= (1 + (effet - 1) * force) / (1 + (AVANT[trace]! - 1) * force);
  }
  return e >= 0 && paieLePoste(state, e, "childcare") ? f * EFFET_DE_LA_GARDE : f;
}
