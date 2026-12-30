import type { VilleDeParente } from "./parente";
import { VALEURS, type Valeur } from "./valeurs";

/** Les quatre sociétés de `specs/societes.md` §4.10, pour les tests de la parenté et des foyers. */

/** Une ville ordinaire, à ses valeurs près. */
export function ville(p: Omit<Partial<VilleDeParente>, "valeurs"> & { valeurs?: Partial<Record<Valeur, number>> } = {}): VilleDeParente {
  return {
    couple: "one",
    forme: "orders",
    population: 3_000,
    pauvre: false,
    classes: null,
    terre: "enough",
    hommesAuLoin: false,
    affamee: false,
    armeeDeMetier: false,
    ecole: false,
    guildes: false,
    temple: false,
    ...p,
    valeurs: VALEURS.map((v) => p.valeurs?.[v] ?? 0),
  };
}

export const SARRANQUE = ville({ couple: "several", classes: [0.17, 0.72, 0.03, 0.03, 0.05], valeurs: { rank: 0.6, couple: 0.4 } });
export const VAL_D_ESTENE = ville({ couple: "several", forme: "lineages", terre: "short", valeurs: { kinship: 0.5 } });
export const HAUTS_PRES = ville({ forme: "lineages", pauvre: true, hommesAuLoin: true, valeurs: { kinship: 0.2 } });
export const CORVELUNE = ville({ forme: "lineages", valeurs: { kinship: 0.6, ancestors: 0.6 } });

