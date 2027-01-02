import { cranDuTrafic, type CranDuTrafic } from "./crans";
import { ouvertureDuLien, savoirDuLien, sousEmbargo, volumeDuLien, routeDelaissee, BONUS_D_UN_TRAITE, BONUS_D_UNE_ROUTE } from "./economie";
import { routesOuvertes } from "./pactes";
import { etatsEnGuerre, pairKey, type BandeSim, type WorldSimState } from "./etat";
import { passagesDuDemiLien } from "./migrations";
import type { MondeSim } from "./monde";
import { gardeDuLien } from "./garde";
import { blocusDesLigues } from "./maisons";
import { bandeEntre, demiLien, enMer, ouvertureSousPression, pille } from "./territoires";

export { garde, gardeDeLEtat, gardeDuLien, misere } from "./garde";

/**
 * V4-214 (spec §13.1, ADR 0182) — Les mesures communes des flux et des ombres :
 * une seule formule par mesure, relue de l'état à tout moment et jamais gardée
 * (règle 16). L'histoire ne connaît ni le crime ni l'emprise d'une ville :
 * `misere` et `garde` en tiennent lieu dans le pas annuel.
 */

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
  const l = monde.duDemi[monde.debutLiens[i] + v];
  // V5-18 : sans chemin, pas de commerce.
  if (monde.routesLibres && l >= 0 && state.routes?.genre[l] === 0) return 0;
  const combat = (k: number) => state.politique.maitre[k] >= 0 && enGuerre.has(state.states[state.politique.maitre[k]].id);
  const abime = (k: number) => {
    const jusqua = state.catastrophes.portAbimeJusqua[k];
    return jusqua !== null && jusqua >= annee;
  };
  const [ea, eb] = [state.politique.maitre[i], state.politique.maitre[j]];
  const traite = ea >= 0 && eb >= 0 && ea !== eb ? (routesOuvertes(state)?.[ea * state.states.length + eb] ?? 0) : 0;
  const blocus = blocusDesLigues(state);
  const bloque = blocus !== null && ((eb >= 0 && blocus[i * state.states.length + eb] === 1) || (ea >= 0 && blocus[j * state.states.length + ea] === 1));
  const ouverture = ouvertureDuLien(bloque || lienFerme(state, annee, i, j), traite === 0 && (combat(i) || combat(j)), monde.voisinsMer[i][v] === 1 && (abime(i) || abime(j)), sousEmbargo(state, state.politique.maitre[i], state.politique.maitre[j]));
  const volume = volumeDuLien(state.population.pop[i], state.population.pop[j], monde.voisinsEffort[i][v], ouverture) * (l >= 0 && state.routes?.genre[l] === 2 && !routeDelaissee(state, monde, i, j) ? BONUS_D_UNE_ROUTE : 1) * (traite === 2 ? BONUS_D_UN_TRAITE : 1);
  return monde.savoirs === "alive" ? volume * savoirDuLien(state, i, j, monde.voisinsMer[i][v] === 1) : volume;
}

/** V4-289 — ce qu'une bande laisse passer, au présent, de chaque lien qu'elle tient : de 0,7 à 1 (V4-216). `enCours` : l'année qu'on est en train de simuler et ses États en guerre, déjà lus. */
export function resteDeLaBande(state: WorldSimState, monde: MondeSim, bande: BandeSim, enCours?: { annee: number; enGuerre: Set<string> }): number {
  if (!pille(bande)) return 1;
  const annee = enCours?.annee ?? state.year - 1;
  const enGuerre = enCours?.enGuerre ?? new Set<string>();
  if (!enCours) etatsEnGuerre(state, annee, enGuerre);
  const debut = monde.debutLiens[bande.origine];
  return ouvertureSousPression(bande.effectif, bande.liens.reduce((n, x) => n + volumeAuPresent(state, monde, annee, enGuerre, bande.origine, demiLien(monde, bande.origine, x, enMer(bande)) - debut), 0));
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
  const volume = bande ? libre * resteDeLaBande(state, monde, bande) : libre;
  const passages = passagesDuDemiLien(state, annee, monde, i, v) + passagesDuDemiLien(state, annee, monde, j, w);
  const valeur = trafic(volume, passages);
  return { trafic: valeur, cran: cranDuTrafic(valeur), garde: gardeDuLien(state, i, j) };
}
