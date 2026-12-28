import type { WorldSimState } from "./etat";
import type { MondeSim } from "./monde";

/**
 * V4-215 (specs/histoire-du-monde.md §13.3) — Où vont les pèlerins, et par où :
 * le centre de chaque religion vivante, et les chemins qui y mènent depuis les
 * villes de cette foi. Rien n'est gardé : la couche des religions (tous les
 * vingt-cinq ans) et le calendrier des passages refont le même calcul.
 *
 * Pur, sans rien importer des couches, pour que les deux le lisent sans boucle.
 */

/** Un pèlerin fait trois étapes au plus : au-delà, on va à un sanctuaire plus proche. */
const ETAPES_MAX = 3;

/** Un bout de chemin, dans le sens où l'on y va, et les villes d'où viennent ceux qui y passent (indices). */
export interface Etape {
  de: number;
  vers: number;
  origines: number[];
}

/**
 * Le centre de chaque religion (indice de ville), −1 si elle n'a plus de ville
 * à elle : celui de la carte tant qu'il vit et garde cette foi, sinon la plus
 * grande ville de cette foi. `premieres` : la religion première de chaque ville.
 */
export function centresDesReligions(state: WorldSimState, premieres: ArrayLike<number>, centreDeLaCarte: ArrayLike<number>): number[] {
  const r = state.religions;
  if (r === undefined) return [];
  const centres = r.ids.map(() => -1);
  const { pop } = state.population;
  for (let i = 0; i < state.sites.length; i++) {
    const k = premieres[i];
    if (k < 0 || !state.sites[i].founded || r.mort[k] !== null) continue;
    if (centres[k] < 0 || pop[i] > pop[centres[k]]) centres[k] = i;
  }
  for (let k = 0; k < centres.length; k++) {
    const c = centreDeLaCarte[k] ?? -1;
    if (centres[k] >= 0 && c >= 0 && state.sites[c].founded && premieres[c] === k) centres[k] = c;
  }
  return centres;
}

/**
 * Les chemins les plus courts (en étapes) vers `centre` depuis les villes où
 * `fidele` est vrai, à trois liens au plus : un parcours en largeur depuis le
 * centre, puis chaque ville fidèle remonte à lui. `ouvert` : le lien se passe.
 */
export function cheminsVers(monde: MondeSim, centre: number, fidele: (i: number) => boolean, ouvert: (i: number, j: number) => boolean): Etape[] {
  const suivante = new Map<number, number>([[centre, -1]]);
  let front = [centre];
  const fideles: number[] = [];
  for (let pas = 0; pas < ETAPES_MAX && front.length > 0; pas++) {
    const apres: number[] = [];
    for (const i of front) {
      for (const j of monde.voisins[i]) {
        if (suivante.has(j) || !ouvert(j, i)) continue;
        suivante.set(j, i);
        apres.push(j);
        if (fidele(j)) fideles.push(j);
      }
    }
    front = apres;
  }
  const etapes = new Map<number, Etape>();
  for (const f of fideles) {
    for (let i = f; i !== centre; i = suivante.get(i)!) {
      const e = etapes.get(i);
      if (e) e.origines.push(f);
      else etapes.set(i, { de: i, vers: suivante.get(i)!, origines: [f] });
    }
  }
  return [...etapes.values()].sort((a, b) => a.de - b.de);
}
