import { LEVIES, type Levy } from "../../armes";
import { ANS_SANS_LE_POSTE, forceDeLaLevee, POSTES, type ImpotRessenti, type Poste } from "../../depense";
import { SUPPLIQUE } from "../../contestation";
import { COLLECTORS, PERCEPTEURS } from "../../finances";
import type { WorldSimState } from "./etat";

/**
 * V4-341 (`specs/societes.md` §7.3 à §7.6) — ce que les autres couches lisent
 * des finances d'un État : sa levée, les postes qu'il paie, ce que son impôt
 * pèse ; et les suites de la guerre qui s'y rattachent. À part de `finances.ts`,
 * qui lit les contestations, pour que la garde, les guerres et les classes
 * puissent le lire sans tourner en rond. Tout est neutre au réglage « simple ».
 */

/**
 * Ce qu'un État a décidé de son impôt, de son armée et de ses postes. Le calcul
 * se déduit de sa capitale (`finances.ts`, `armes.ts`), mais une armée et un
 * budget ne se refont pas chaque année : il les relit tous les dix ans, et
 * l'histoire garde entre-temps ce qui a été décidé.
 */
export interface BudgetSim {
  /** Rangs dans `ASSIETTES`, `COLLECTORS`, `LEVIES`. */
  assiette: number;
  percepteur: number;
  levee: number;
  /** Plus de la moitié de ce qu'il touche ne se négocie avec personne (§7.4). */
  rente: boolean;
  /** Les postes voulus, le premier d'abord (rangs dans `POSTES`), et combien il en paie cette année. */
  ordre: number[];
  payes: number;
  coupes: number;
  /** Par poste, les années de suite sans lui ; −1 : jamais payé. */
  sans: number[];
  sansSolde: number;
  /** L'impôt est allégé jusqu'à cette année. */
  remise: number | null;
}
export interface FinancesSim {
  /** Par État ; `null` tant qu'il n'est pas né. */
  budgets: (BudgetSim | null)[];
  /** Des gens chassés de chez eux : la ville qui les a reçus, leur part de ses gens, l'année. */
  refugies: [ville: number, part: number, annee: number][];
}
export const financesInitiales = (): FinancesSim => ({ budgets: [], refugies: [] });

export const budgetDe = (state: WorldSimState, e: number): BudgetSim | null => state.finances?.budgets[e] ?? null;
const RANG_DE = Object.fromEntries(POSTES.map((p, k) => [p, k])) as Record<Poste, number>;

/** L'État paie-t-il ce poste ? `null` : au réglage simple, personne ne compte ainsi. */
export function paieLePoste(state: WorldSimState, e: number, poste: Poste): boolean | null {
  const b = budgetDe(state, e);
  if (b === null) return null;
  const rang = b.ordre.indexOf(RANG_DE[poste]);
  return rang >= 0 && rang < b.payes;
}
/** Depuis dix ans, plus d'argent pour ce poste. */
export const posteEteint = (state: WorldSimState, e: number, poste: Poste): boolean => (budgetDe(state, e)?.sans[RANG_DE[poste]] ?? 0) >= ANS_SANS_LE_POSTE;

export const leveeDe = (state: WorldSimState, e: number): Levy | null => {
  const b = budgetDe(state, e);
  return b === null ? null : LEVIES[b.levee]!;
};

/** Un impôt allégé après une contestation le reste tant d'années. */
export const ANS_DE_REMISE = 15;
/** Ce qu'une contestation lit de l'impôt d'un État. */
export function impotRessenti(b: BudgetSim, year: number): ImpotRessenti {
  return {
    percepteur: PERCEPTEURS[COLLECTORS[b.percepteur]!].tort,
    paye: new Set(b.ordre.slice(0, b.payes).map((p) => POSTES[p]!)),
    coupe: new Set(b.ordre.slice(b.payes).filter((p) => b.sans[p]! >= 1 && b.sans[p]! <= ANS_SANS_LE_POSTE).map((p) => POSTES[p]!)),
    remise: b.remise !== null && b.remise >= year,
  };
}

/** Dans une armée de maisons, celles que le pouvoir a lésées ne viennent pas : la part des gens des villes où elles contestent au grand jour. */
function maisonsAbsentes(state: WorldSimState, e: number, pop: number): number {
  let absents = 0;
  for (const [i, groupe, , degre] of state.regimes?.contestations[e] ?? []) if (degre >= SUPPLIQUE && (groupe.startsWith("house:") || groupe === "class:owners")) absents += state.population.pop[i]!;
  return pop > 0 ? Math.min(1, absents / pop) : 0;
}

/** Le facteur de l'armée d'un État dans sa force : 1 au réglage simple. */
export function facteurDeLaLevee(state: WorldSimState, e: number, pop: number): number {
  const levy = leveeDe(state, e);
  if (levy === null) return 1;
  let debut = state.year;
  for (const w of state.guerres.enCours) if (w.debut < debut && (w.chefs.includes(e) || w.allies[0].includes(e) || w.allies[1].includes(e))) debut = w.debut;
  return forceDeLaLevee(levy, { ansDeGuerre: state.year - debut, tresor: state.economie.tresor[e]!, venus: levy === "sworn" ? 1 - maisonsAbsentes(state, e, pop) : 1 });
}

/** Les vaincus se souviennent une génération : le vainqueur y laisse une garnison d'autant. */
const GARNISON = 30;
/** Une ville prise est tenue par une garnison ; la durée se lit sur l'année de la prise, rien n'est gardé (§7.6). */
export function garnison(state: WorldSimState, i: number): boolean {
  if (state.finances === undefined) return false;
  const maitres = state.politique.maitres[i]!;
  const dernier = maitres[maitres.length - 1];
  const avant = maitres[maitres.length - 2];
  if (!dernier || !avant || dernier[1] < 0 || avant[1] < 0 || state.year - dernier[0] >= GARNISON) return false;
  // Une ville qui a rompu avec ses maîtres n'est pas une ville prise.
  return state.states[dernier[1]]!.naissance !== dernier[0];
}

/** On les compte à l'écart pendant dix ans. */
export const ANS_DES_REFUGIES = 10;
const REFUGIES_MAX = 0.3;
/** La part des gens de la ville `i` qui y sont arrivés chassés de chez eux. */
export function partDesRefugies(state: WorldSimState, i: number): number {
  let part = 0;
  for (const r of state.finances?.refugies ?? []) if (r[0] === i) part += r[1];
  return Math.min(REFUGIES_MAX, part);
}
