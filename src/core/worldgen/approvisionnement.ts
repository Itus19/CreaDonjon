import type { FamilleDeDenree } from "../economie/familles";
import { FACTEUR_MER, CRAN_KM } from "../economie/production";

/**
 * V4-279 (`specs/societes.md` §3.7) — l'approvisionnement se négocie : ce
 * qu'un État qui manque offre, à quel prix, si l'autre accepte, et ce qui
 * coupe l'accord. Les règles seules, en « crans » d'abondance ; l'histoire les
 * joue dans `history/sim/approvisionnement.ts`, l'étal les lit dans
 * `economie/abondance.ts`. Tous les nombres sont des choix maison.
 *
 * Module PUR.
 */

/** Ce dont un pays ne se passe pas ; les autres familles voyagent avec les marchands. */
export const FAMILLES_NEGOCIEES = ["grain", "salt", "iron", "timber"] as const satisfies readonly FamilleDeDenree[];
export type FamilleNegociee = (typeof FAMILLES_NEGOCIEES)[number];

/** Sous ce solde, la denrée est rare au marché ; au-dessus de l'autre, une ville en a de reste. */
export const MANQUE = -0.5;
export const DE_RESTE = 1;
/** Au-delà de trente jours de marche, plus aucun convoi n'est promis. */
export const PORTEE_D_UN_ACCORD = 6;
/** Ce que la capitale servie trouve sur ses étals : de quoi vivre, sans en regorger. */
export const APPORT = 0.4;
/** Une bande qui prend cette part de ce qui passe arrête un convoi d'État. */
export const PART_QUI_COUPE = 0.15;

export const cransDuLien = (km: number, mer: boolean): number => (km * (mer ? FACTEUR_MER : 1)) / CRAN_KM;

/** Ce que l'acheteur donne : une denrée qui manque à l'autre, des pièces, une dette, ou sa liberté. */
export const PAIEMENTS = ["barter", "coin", "credit", "submission"] as const;
export type Paiement = (typeof PAIEMENTS)[number];

/** En années de recette de l'acheteur, par an. */
const PRIX = 0.08;
const PRIX_DE_LA_FAIM = 1.5;
const VALEUR_DU_TROC = 0.15;
/** Jusqu'où un trésor vide emprunte encore. */
export const CREDIT_MIN = -1;
/** Qui offre un quart de plus prend la place d'un autre. */
export const SURENCHERE = 1.25;
/** Au-delà, une capitale aime assez la force pour laisser son voisin mourir de faim. */
const GOUT_QUI_REFUSE = 0.3;

/** Un ami vend au prix, un hostile au double ; un affamé paie plus. */
export const prixDeLAccord = (t: { relation: number; affame: boolean }): number => PRIX * (1.5 - 0.5 * Math.max(-1, Math.min(1, t.relation))) * (t.affame ? PRIX_DE_LA_FAIM : 1);

/** La première chose que l'acheteur a et qui couvre le prix ; `null` : qui n'a rien n'obtient rien. */
export function offreDe(t: { prix: number; troc: boolean; tresor: number; credit: boolean; seSoumettrait: boolean }): Paiement | null {
  if (t.troc && t.prix <= VALEUR_DU_TROC) return "barter";
  if (t.tresor >= t.prix) return "coin";
  if (t.credit && t.tresor > CREDIT_MIN) return "credit";
  return t.seSoumettrait ? "submission" : null;
}

/** Un vendeur qui aime la force laisse un voisin affamé et plus faible s'affaiblir encore : c'est déjà une cause de guerre. */
export const refuseDeVendre = (t: { affame: boolean; gout: number; forceVendeur: number; forceAcheteur: number }): boolean => t.affame && t.gout > GOUT_QUI_REFUSE && t.forceVendeur > t.forceAcheteur;
