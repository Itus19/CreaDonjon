import { GENRES_DE_PUISSANCE } from "../../puissances";
import { creuse } from "../grandDonjon";
import type { WorldSimState } from "./etat";
import type { MondeSim } from "./monde";

/**
 * V4-360 (spec §32.9) — quelles puissances creusent un grand donjon, et quelles
 * villes en vivent. Appelé par la couche des puissances (`puissances.ts`), lu
 * par celles de l'économie et de la société. Module PUR, sans aucun tirage.
 */

/** Ce que rapporte à sa ville ce qui sort d'un grand donjon : cinq fois ce que rapporte une foire (choix maison). */
export const REVENU_D_UN_GRAND_DONJON = 1.1;
/** Au réglage « plusieurs » : un par grande terre, trois au plus. */
const GRANDS_AU_PLUS = 3;

/** La ville qui vit du donjon creusé depuis ce siège : elle-même, ou, d'une ville morte, la plus proche par la terre ; −1 : aucune. */
export function villeQuiEnVit(state: WorldSimState, monde: MondeSim, siege: number): number {
  if (state.sites[siege].founded) return siege;
  let ici = -1;
  let km = Infinity;
  monde.voisins[siege].forEach((j, v) => {
    if (monde.voisinsMer[siege][v] === 1 || !state.sites[j].founded || monde.voisinsKm[siege][v] >= km) return;
    [ici, km] = [j, monde.voisinsKm[siege][v]];
  });
  return ici;
}

/** Les terres du monde : les villes que des routes relient, la terre qui en compte le plus d'abord. */
function terresDuMonde(monde: MondeSim): Int32Array {
  const n = monde.siteIds.length;
  const lot = new Int32Array(n).fill(-1);
  const tailles: number[] = [];
  for (let depart = 0; depart < n; depart++) {
    if (lot[depart] >= 0) continue;
    const file = [depart];
    lot[depart] = tailles.length;
    for (const i of file) monde.voisins[i].forEach((j, v) => {
      if (monde.voisinsMer[i][v] === 1 || lot[j] >= 0) return;
      lot[j] = tailles.length;
      file.push(j);
    });
    tailles.push(file.length);
  }
  const rang = tailles.map((_, k) => k).sort((a, b) => tailles[b] - tailles[a] || a - b);
  const place = new Int32Array(tailles.length);
  rang.forEach((k, r) => (place[k] = r));
  return lot.map((k) => place[k]);
}

/** Chaque année, là où il reste une place, la plus ancienne des puissances qui creusent s'y met ; puis on relit quelles villes en vivent. Aucun tirage. */
export function creuserLesGrands(state: WorldSimState, monde: MondeSim, t: { terreDe?: Int32Array }): void {
  const s = state.puissances!;
  // Le réglage baissé ne comble rien : ceux qui sont là durent autant que leur puissance.
  if (monde.grandDonjon === undefined && s.vivent === undefined) return;
  if (monde.grandDonjon !== undefined) {
    const terre = monde.grandDonjon === "plusieurs" ? (t.terreDe ??= terresDuMonde(monde)) : null;
    const pris = new Set(s.enPlace.filter((x) => x.grand).map((x) => terre?.[x.siege] ?? 0));
    for (const x of s.enPlace) {
      const ici = terre?.[x.siege] ?? 0;
      if (x.grand || ici >= GRANDS_AU_PLUS || pris.has(ici) || !creuse(GENRES_DE_PUISSANCE[x.genre]) || villeQuiEnVit(state, monde, x.siege) < 0) continue;
      x.grand = true;
      pris.add(ici);
    }
  }
  const vivent = s.enPlace.flatMap((x) => (x.grand ? [villeQuiEnVit(state, monde, x.siege)] : [])).filter((i) => i >= 0);
  if (vivent.length > 0) s.vivent = vivent;
  else delete s.vivent;
}

/** Cette ville vit-elle d'un grand donjon ? */
export const vitDUnGrandDonjon = (state: WorldSimState, i: number): boolean => state.puissances?.vivent?.includes(i) ?? false;
/** Les villes qui en vivent, depuis quand, et la venue de la puissance qui le creuse. */
export const grandsDonjonsDe = (state: WorldSimState, monde: MondeSim): { ville: number; depuis: number; source: string }[] =>
  state.puissances?.vivent === undefined ? [] : state.puissances.enPlace.flatMap((x) => (x.grand ? [{ ville: villeQuiEnVit(state, monde, x.siege), depuis: x.debut, source: x.source }] : [])).filter((g) => g.ville >= 0);
