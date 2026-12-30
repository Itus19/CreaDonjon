import type { VilleDeForme } from "../../groupes";
import { NB_INTIMES } from "../../intime";
import { MORES_AXES, NB_AXES } from "../../moeurs";
import { poigneDe } from "../../regimeAxes";
import { admetUneFormeDure } from "../../servitude";
import { CLES_D_INSTITUTIONS } from "../../societe";
import { NB_NOUVELLES_VALEURS } from "../../valeurs";
import type { WorldSimState } from "./etat";
import type { MondeSim } from "./monde";
import { classesDeLaVille } from "./societe";

const LIBERTE = MORES_AXES.indexOf("freedom");

/** Ce qui suffit à lire la forme de la société de la ville `i` : sans ses groupes, dix fois moins de travail (V4-328 le lit pour toutes les villes). */
export function formeLueDansLHistoire(state: WorldSimState, monde: MondeSim, i: number, enGuerre: boolean): VilleDeForme {
  const m = state.moeurs;
  const tranche = (v: readonly number[] | undefined, n: number): (number | null)[] => (v ? v.slice(i * n, (i + 1) * n) : new Array<null>(n).fill(null));
  const e = state.politique.maitre[i]!;
  const loiDeServitude = e < 0 ? undefined : state.servitude?.formes[e];
  return {
    population: state.population.pop[i]!,
    richesse: Math.min(1, Math.max(-1, state.economie.richesse[i]! - 1)),
    emprise: e < 0 ? 0 : 2 * poigneDe(m?.villes[i * NB_AXES + LIBERTE] ?? 0, state.states[e]!.stabilite) - 1,
    valeurs: [...tranche(m?.villes, NB_AXES), ...tranche(m?.intimes, NB_INTIMES), ...tranche(m?.valeurs, NB_NOUVELLES_VALEURS)],
    classes: state.societe ? classesDeLaVille(state, monde, i, enGuerre) : null,
    institutions: (state.societe?.villes[i] ?? []).map(([rang, force]) => ({ cle: CLES_D_INSTITUTIONS[rang]!, force })),
    asservis: state.servitude?.asservis[i] ?? 0,
    servitudeAdmise: loiDeServitude ? admetUneFormeDure(loiDeServitude) : false,
  };
}
