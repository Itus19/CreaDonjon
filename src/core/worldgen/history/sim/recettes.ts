import { pratiquantsPourMille, type CranDeCanalisation } from "../../canalisation";
import { placeDeLaMagie } from "../../puissances";
import { CLES_DE_TRACES } from "../../reponses";
import { deriveSeed } from "../../seed";
import { tirage } from "./couches";
import type { RecettesSim, WorldSimState } from "./etat";
import type { MondeSim } from "./monde";

/**
 * V5-38 (`specs/regles-sans-classes.md` §8.1) — les recettes de sorts naissent
 * de l'histoire. Tous les dix ans, une ville qui a des praticiens peut trouver
 * un sort du jeu de règles, les simples d'abord ; elle en apprend de ses
 * voisines et de sa ruine ; elle oublie ce qu'elle n'a plus assez de têtes pour
 * retenir. Une ville morte emporte les siens, et sa ruine en garde trois.
 *
 * À part des traces de `reponses.ts` : une ville en garde huit, et un jeu de
 * règles compte des centaines de sorts. Rien ici n'est lu par une autre couche
 * ni écrit au journal : sans catalogue (`world.sorts`), l'histoire est la même
 * à l'octet près. Tous les chiffres sont des choix maison. Module PUR.
 */

/** On compte par dizaines d'années : c'est le temps d'une génération de mages, et cela tient le budget de l'histoire. */
export const ANS_ENTRE_DEUX_PAS = 10;
/** La chance, par praticien et par pas, qu'une ville sans aucun sort en trouve un d'un point. */
const TROUVAILLE = 0.0001;
/** Ce que chaque sort déjà su ajoute à cette chance : une école en trouve bien plus qu'un mage seul, et un monde jeune en a peu. */
const ECOLE = 15;
/** Ce qu'un point de plus retire à cette chance : un sort de sept points est deux fois et demie plus rare qu'un sort d'un point. */
const PENTE = 0.85;
/** On ne trouve qu'à peine plus fort que ce qu'on sait déjà faire. */
const MARCHE = 2;
/** Parmi combien des plus simples des sorts qui restent on cherche ; les premiers le plus souvent. */
const EVENTAIL = 60;
/** La chance, par pas, d'apprendre un sort d'une ville voisine. */
const ECHANGE = 0.5;
/** Ce que garde la ruine d'une ville qui savait. */
export const SORTS_D_UNE_RUINE = 3;
/** La part des recherches qui suivent un sort perdu plutôt qu'un sort neuf : une ruine le rend plus sûrement. */
const SUR_LES_TRACES = 0.03;
const RETENUS_PAR_VILLE = 60;

/** Le coût qu'atteint la meilleure tête parmi tant de praticiens : un mage de village fait un sort de 3 points, cent mages un sort de 13. */
export const porteeDesPraticiens = (praticiens: number): number => (praticiens < 0.5 ? 0 : Math.round(3 + 1.5 * Math.log2(Math.max(1, praticiens))));
/** Combien de sorts tant de praticiens tiennent en vie. */
export const memoireDesPraticiens = (praticiens: number): number => Math.min(RETENUS_PAR_VILLE, Math.round(3 * Math.sqrt(praticiens)));

const MAGIE_BANNIE = CLES_DE_TRACES.indexOf("magic_ban");

/** Les gens qui pratiquent dans cette ville aujourd'hui ; aucun là où la magie est au ban. */
export function praticiensDe(state: WorldSimState, i: number, cran: CranDeCanalisation | undefined): number {
  const magie = state.puissances?.magie[i] ?? 0;
  if (!state.sites[i]!.founded || magie <= 0) return 0;
  if ((state.reponses?.traces[i] ?? []).some((t) => t[0] === MAGIE_BANNIE)) return 0;
  return (state.population.pop[i]! * pratiquantsPourMille(placeDeLaMagie(magie), cran)) / 1000;
}

export const recettesInitiales = (villes: number): RecettesSim => ({ trouvees: [], villes: Array.from({ length: villes }, () => []), ruines: {} });

/** Les rangs du catalogue, du plus simple au plus coûteux ; à coût égal, dans l'ordre de leur clé. */
const ordres = new WeakMap<object, number[]>();
function duPlusSimple(sorts: NonNullable<MondeSim["sorts"]>): number[] {
  let o = ordres.get(sorts);
  if (!o) ordres.set(sorts, (o = sorts.map((_, k) => k).sort((a, b) => sorts[a]![2] - sorts[b]![2] || (sorts[a]![0] < sorts[b]![0] ? -1 : 1))));
  return o;
}

export function stepRecettes(state: WorldSimState, year: number, graineDuMonde: number, monde: MondeSim): void {
  const { sorts } = monde;
  if (!sorts || sorts.length === 0 || monde.canalisation === "none" || year % ANS_ENTRE_DEUX_PAS !== 0) return;
  const n = state.sites.length;
  const r = (state.recettes ??= recettesInitiales(n));
  // Un emplacement né depuis l'instantané n'a encore rien appris.
  while (r.villes.length < n) r.villes.push([]);
  const graine = deriveSeed(graineDuMonde, "sim:recettes", year);

  const praticiens = new Float64Array(n);
  /** Combien de villes en vie tiennent chaque sort. */
  const tenu = new Uint16Array(sorts.length);
  for (let i = 0; i < n; i++) {
    if (!state.sites[i]!.founded) {
      if (r.villes[i]!.length > 0) {
        // Les livres qui restent : au hasard de ce qu'elle savait.
        r.ruines[i] = [...r.villes[i]!].sort((a, b) => tirage(graine, i, a) - tirage(graine, i, b)).slice(0, SORTS_D_UNE_RUINE);
        r.villes[i] = [];
      }
      continue;
    }
    praticiens[i] = praticiensDe(state, i, monde.canalisation);
    for (const k of r.villes[i]!) tenu[k]!++;
  }

  const trouvees = new Set(r.trouvees.map(([k]) => k));
  // Ce que chacune savait au début de la décennie : un sort ne fait qu'une étape par pas, quel que soit l'ordre des villes.
  const avant = r.villes.map((v) => [...v]);
  const inconnus: number[] = [];
  const perdus: number[] = [];
  for (const k of duPlusSimple(sorts)) if (!trouvees.has(k)) inconnus.push(k);
  else if (tenu[k] === 0) perdus.push(k);
  for (let i = 0; i < n; i++) {
    const p = praticiens[i]!;
    const siens = r.villes[i]!;
    if (p === 0 && siens.length === 0) continue;
    const portee = porteeDesPraticiens(p);
    const apprendre = (k: number) => {
      if (siens.includes(k)) return;
      siens.push(k);
      tenu[k]!++;
    };
    // Rebâtie, la ville fouille ses décombres.
    if (p > 0 && r.ruines[i]) {
      for (const k of r.ruines[i]!) apprendre(k);
      delete r.ruines[i];
    }
    if (portee > 0) {
      const voisines = monde.voisins[i]!.filter((j) => avant[j]!.length > 0 && praticiens[j]! > 0);
      if (voisines.length > 0 && tirage(graine, 100_000 + i, 0) < ECHANGE) {
        const j = voisines[Math.floor(tirage(graine, 100_000 + i, 1) * voisines.length)]!;
        const neufs = avant[j]!.filter((k) => sorts[k]![2] <= portee && !siens.includes(k));
        if (neufs.length > 0) apprendre(neufs[Math.floor(tirage(graine, 100_000 + i, 2) * neufs.length)]!);
      }
      const plafond = Math.min(portee, siens.reduce((c, k) => Math.max(c, sorts[k]![2]), 0) + MARCHE);
      // Les plus simples des sorts que personne n'a trouvés ; plus rarement, un sort perdu dont le nom court encore.
      const liste = tirage(graine, 200_000 + i, 2) < SUR_LES_TRACES ? perdus : inconnus;
      let possibles = 0;
      while (possibles < Math.min(EVENTAIL, liste.length) && sorts[liste[possibles]!]![2] <= plafond) possibles++;
      if (possibles > 0) {
        const rang = Math.floor(tirage(graine, 200_000 + i, 0) ** 2 * possibles);
        const k = liste[rang]!;
        if (tirage(graine, 200_000 + i, 1) < 1 - Math.exp(-TROUVAILLE * p * (1 + ECOLE * siens.length) * Math.pow(PENTE, sorts[k]![2] - 1))) {
          apprendre(k);
          liste.splice(rang, 1);
          if (liste === inconnus) r.trouvees.push([k, year, i]);
        }
      }
    }
    // Plus assez de têtes : la moitié de ce qui dépasse s'oublie, au hasard.
    const trop = Math.ceil((siens.length - memoireDesPraticiens(p)) / 2);
    if (trop > 0) {
      siens.sort((a, b) => tirage(graine, 300_000 + i, a) - tirage(graine, 300_000 + i, b));
      for (const k of siens.splice(0, trop)) tenu[k]!--;
    }
    siens.sort((a, b) => a - b);
  }
}

/** Les sorts trouvés un jour que plus aucune ville en vie ne tient. */
export function sortsPerdus(r: RecettesSim): number[] {
  const tenus = new Set(r.villes.flat());
  return r.trouvees.map(([k]) => k).filter((k) => !tenus.has(k));
}
