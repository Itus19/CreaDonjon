import { cranDuTrafic, type CranDuTrafic } from "./crans";
import { ouvertureDuLien, volumeDuLien, BONUS_D_UNE_ROUTE } from "./economie";
import { etatsEnGuerre, pairKey, type WorldSimState } from "./etat";
import { passagesDuDemiLien } from "./migrations";
import type { MondeSim } from "./monde";
import { bandeEntre, demiLien, ouvertureSousPression, pille } from "./territoires";

/**
 * V4-214 (spec §13.1, ADR 0182) — Les mesures communes des flux et des ombres :
 * une seule formule par mesure, relue de l'état à tout moment et jamais gardée
 * (règle 16). L'histoire ne connaît ni le crime ni l'emprise d'une ville :
 * `misere` et `garde` en tiennent lieu dans le pas annuel.
 */

const borner = (x: number) => Math.min(1, Math.max(0, x));

const POIDS_DE_LA_FAMINE = 0.5;
/** La garde d'une ville sans État, et ce qu'il en reste quand l'État ne paie plus ses soldats. */
const GARDE_VILLE_LIBRE = 0.3;
const GARDE_SANS_SOLDE = 0.6;

/** La misère d'une ville, de 0 à 1 : ce qui lui manque pour vivre, plus la famine. */
export function misere(state: WorldSimState, i: number): number {
  return borner(borner(1 - state.economie.richesse[i]) + (state.recoltes.famineDebut[i] !== null ? POIDS_DE_LA_FAMINE : 0));
}

/** La garde d'une ville, de 0 à 1 : la stabilité de son État maître, affaiblie par un trésor vide. */
export function garde(state: WorldSimState, i: number): number {
  const e = state.politique.maitre[i];
  if (e < 0) return GARDE_VILLE_LIBRE;
  return borner(state.states[e].stabilite) * (state.economie.tresor[e] < 0 ? GARDE_SANS_SOLDE : 1);
}

/** La garde d'un lien : la moyenne de ses deux bouts. */
export function gardeDuLien(state: WorldSimState, i: number, j: number): number {
  return (garde(state, i) + garde(state, j)) / 2;
}

/** Le trafic d'un lien en un an : le volume du commerce, et les gens qui y passent. */
export function trafic(volume: number, passages: number): number {
  return volume + passages;
}

/** V4-215 — la guerre ferme-t-elle ce lien cette année : les maîtres de ses deux bouts se battent l'un contre l'autre. */
export function lienFerme(state: WorldSimState, annee: number, i: number, j: number): boolean {
  const ea = state.politique.maitre[i];
  const eb = state.politique.maitre[j];
  if (ea < 0 || eb < 0 || ea === eb) return false;
  return (state.busy.get(pairKey(state.states[ea].id, state.states[eb].id)) ?? []).some(([de, a]) => annee >= de && annee <= a);
}

export interface TraficDUnLien {
  trafic: number;
  cran: CranDuTrafic;
  garde: number;
}

/** Le commerce d'un lien au présent, avant ce que les bandes en prennent. `v` : le rang de la voisine de `i`. */
function volumeAuPresent(state: WorldSimState, monde: MondeSim, annee: number, enGuerre: ReadonlySet<string>, i: number, v: number): number {
  const j = monde.voisins[i][v];
  if (j === undefined || !state.sites[i].founded || !state.sites[j].founded) return 0;
  const combat = (k: number) => state.politique.maitre[k] >= 0 && enGuerre.has(state.states[state.politique.maitre[k]].id);
  const abime = (k: number) => {
    const jusqua = state.catastrophes.portAbimeJusqua[k];
    return jusqua !== null && jusqua >= annee;
  };
  const ouverture = ouvertureDuLien(lienFerme(state, annee, i, j), combat(i) || combat(j), monde.voisinsMer[i][v] === 1 && (abime(i) || abime(j)), false);
  const l = monde.duDemi[monde.debutLiens[i] + v];
  return volumeDuLien(state.population.pop[i], state.population.pop[j], monde.voisinsKm[i][v], ouverture) * (l >= 0 && state.routes?.genre[l] === 2 ? BONUS_D_UNE_ROUTE : 1);
}

/**
 * Le trafic au présent d'un seul lien (de terre ou de mer), recalculé de
 * l'instantané avec les formules du pas annuel, sans refaire le commerce du
 * monde. `null` : ces deux villes ne sont pas voisines dans l'histoire.
 */
export function traficDuLien(state: WorldSimState, monde: MondeSim, a: string, b: string): TraficDUnLien | null {
  const i = monde.siteIds.indexOf(a);
  const j = monde.siteIds.indexOf(b);
  if (i < 0 || j < 0) return null;
  const v = monde.voisins[i].indexOf(j);
  const w = monde.voisins[j].indexOf(i);
  if (v < 0 || w < 0) return null;
  if (!state.sites[i].founded || !state.sites[j].founded) return { trafic: 0, cran: "desert", garde: gardeDuLien(state, i, j) };

  // La dernière année vécue : `state.year` est la prochaine à simuler.
  const annee = state.year - 1;
  const enGuerre = new Set<string>();
  etatsEnGuerre(state, annee, enGuerre);
  const mer = monde.voisinsMer[i][v] === 1;
  const libre = volumeAuPresent(state, monde, annee, enGuerre, i, v);
  // V4-216 : ce que la bande qui tient ce lien en détourne, d'après ce qui passe sur tout son territoire.
  const bande = bandeEntre(state, i, j, mer);
  const volume = bande && pille(bande) ? libre * ouvertureSousPression(bande.effectif, bande.liens.reduce((n, x) => n + volumeAuPresent(state, monde, annee, enGuerre, bande.origine, demiLien(monde, bande.origine, x, mer) - monde.debutLiens[bande.origine]), 0)) : libre;
  const passages = passagesDuDemiLien(state, annee, monde, i, v) + passagesDuDemiLien(state, annee, monde, j, w);
  const valeur = trafic(volume, passages);
  return { trafic: valeur, cran: cranDuTrafic(valeur), garde: gardeDuLien(state, i, j) };
}
