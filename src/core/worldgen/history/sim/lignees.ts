import type { PopulationSim } from "./etat";
import type { MondeSim } from "./monde";

/**
 * V4-32 (spec §30) — De quels peuples descendent les gens d'une ville : un
 * tableau de parts à plat, de la même forme que les parts de peuples, qui
 * suit les mêmes voyages (colons, migrants, réfugiés). Une seule différence,
 * et c'est tout le ticket : une lignée ne s'assimile pas. En trois siècles,
 * une ville peut ne plus se dire que d'un peuple ; elle garde le visage de
 * tous ceux qui l'ont peuplée. Ni la carte ni la convergence n'y touchent.
 *
 * Les traits physiques eux-mêmes ne sont pas simulés : la répartition d'une
 * ville est la somme de celles de ses peuples, au prorata de ces parts
 * (`worldgen/traits.ts`).
 */

/** Les lignées au départ, ou celles d'un instantané écrit avant V4-32 : les peuples du jour. */
export const ligneesInitiales = (p: PopulationSim): number[] => [...p.parts];

/** `partis` personnes de `depuis` rejoignent les `poidsVers` de `vers`. */
export function melangerLignees(p: PopulationSim, vers: number, depuis: number, poidsVers: number, partis: number): void {
  const l = p.lignees;
  const total = poidsVers + partis;
  if (l === undefined || total <= 0) return;
  const K = p.nbParts;
  for (let k = 0; k < K; k++) l[vers * K + k] = (l[vers * K + k] * poidsVers + l[depuis * K + k] * partis) / total;
}

/** Une ville naît : ses colons, et parmi eux `partDuPays` de gens du pays (tous, sans ville mère). */
export function fonderLignees(p: PopulationSim, monde: MondeSim, i: number, mere: number, partDuPays: number): void {
  const l = p.lignees;
  if (l === undefined) return;
  const K = p.nbParts;
  const part = mere < 0 ? 1 : partDuPays;
  for (let k = 0; k < K; k++) l[i * K + k] = (mere < 0 ? 0 : (1 - part) * l[mere * K + k]) + (k === monde.peuple[i] ? part : 0);
}

/** Sous 3 %, une lignée ne se voit plus dans une foule : le résumé la tait. */
const LIGNEE_MIN = 0.03;

/** Les lignées de la ville `i`, `[indice du peuple, pour cent]`, la plus grande d'abord ; sans les gens d'aucun peuple connu. */
export function ligneesDeLaVille(p: PopulationSim, i: number): [number, number][] {
  const l = p.lignees;
  if (l === undefined) return [];
  const K = p.nbParts;
  const out: [number, number][] = [];
  for (let k = 0; k < K - 1; k++) if (l[i * K + k] >= LIGNEE_MIN) out.push([k, Math.round(100 * l[i * K + k])]);
  return out.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
}

/** Le climat du pays de chaque peuple, en °C : la moyenne de ses villes sur la carte ; `null` pour un peuple sans ville. */
export function climatsDesPeuples(monde: MondeSim): (number | null)[] {
  const K = monde.peupleIds.length;
  const somme = new Float64Array(K);
  const nombre = new Float64Array(K);
  for (let i = 0; i < monde.siteIds.length; i++) {
    const k = monde.peuple[i];
    if (monde.horsCarte[i] || k >= K) continue;
    somme[k] += monde.T[i];
    nombre[k] += 1;
  }
  return Array.from(somme, (s, k) => (nombre[k] > 0 ? Math.round(s / nombre[k]) : null));
}
