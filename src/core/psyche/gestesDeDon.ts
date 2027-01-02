import { A_PLUS_PAUVRE_FR, GESTES_DE_DON_FR } from "@/src/i18n/aumoneFr";
import { sommeDite } from "../rules/credit";
import { aPlat, lecteurDeGestes } from "./gestesDuTour";

/** « Je fais l'aumône » sans dire combien : une pièce d'argent (chiffre maison). */
export const AUMONE_SANS_SOMME_CP = 10;

const lire = lecteurDeGestes(GESTES_DE_DON_FR);

/**
 * La somme, en cuivre, que la phrase donne aux pauvres, à un temple ou à un
 * autel ; `null` : aucune. Lue avec la prudence des autres gestes, et jamais
 * sans destinataire : « je donne 5 pièces d'or à Bram » n'en est pas une. Module PUR.
 */
export function aumoneDansLaPhrase(phrase: string): number | null {
  for (const g of lire(phrase)) {
    const suite = phrase.slice(g.debut, g.fin);
    const somme = sommeDite(suite);
    if (g.geste === "aumone") return sommeDite(phrase) ?? AUMONE_SANS_SOMME_CP;
    if (somme !== null && A_PLUS_PAUVRE_FR.test(aPlat(suite))) return somme;
  }
  return null;
}
