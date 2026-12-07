import { COIN_VALUE_CP } from "../rules/currency";
import type { Itineraire } from "./itineraire";
import { KM_PAR_MILLE } from "./vitesse";

/**
 * V3.2-232 (ADR 0139) — Le prix d'une traversée. SRD 5.2.1, services :
 * passage sur un navire, 1 pa par mille. Le passage se paie au départ, pour
 * toutes les traversées de l'itinéraire. Fonctions pures.
 */
export const PASSAGE_PA_PAR_MILLE = 1;

type Chemin = Extract<Itineraire, { ok: true }>;

/** Les kilomètres en mer d'un itinéraire. */
export function kmEnMer(it: Chemin): number {
  return it.troncons.reduce((s, t) => s + (t.kind === "sea" ? t.km : 0), 0);
}

/** Le prix du passage, en pièces d'argent, arrondi au mille entamé ; 0 sans mer. */
export function prixDuPassage(it: Chemin): number {
  const km = kmEnMer(it);
  return km > 0 ? Math.ceil(km / KM_PAR_MILLE) * PASSAGE_PA_PAR_MILLE : 0;
}

/** Le même prix en pièces de cuivre, pour le comparer à une bourse. */
export const prixEnCuivre = (pa: number): number => pa * COIN_VALUE_CP.sp;

/** Une somme en pièces d'argent dite en mots : « 3 po 4 pa ». */
export function sommeEnMots(pa: number): string {
  const po = Math.floor(pa / 10);
  const reste = pa % 10;
  return [po ? `${po} po` : "", reste || !po ? `${reste} pa` : ""].filter(Boolean).join(" ");
}
