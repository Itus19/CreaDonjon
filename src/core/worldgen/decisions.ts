import { DE_L_AMBITION } from "./mobiles";
import { AMBITIONS, poidsDesAmbitions, type Ambition, type GenreDeSiege, type Raison } from "./sieges";

/**
 * V4-268 (`specs/histoire-du-monde.md` §33.5) — ce qu'une personne en place
 * fait d'un taux de l'histoire. Le facteur va de 0,5 à 2, et il est neutre :
 * sur toutes les personnes tirées autour d'une même ville, sa moyenne
 * géométrique vaut 1. Les personnes ne rendent pas le monde plus guerrier ;
 * elles disent quand, et par qui. Rien n'est tiré ici. Module PUR.
 */

export const CHOIX = ["war", "usurp", "reform", "persecute", "preach", "found", "betray", "marry"] as const;
export type Choix = (typeof CHOIX)[number];

export interface PersonneEnPlace {
  genre: GenreDeSiege;
  /** Ce qui l'écarte des mœurs de sa ville, par pôle, de −1 à 1 (`ecartsDe`). */
  ecarts: readonly number[];
  /** Ses pôles, en dixièmes (`polesDe`). */
  poles: readonly number[];
  ambition: Ambition;
  defaite: boolean;
}

export interface Contexte {
  /** Une rancune contre la cible, et la part de ses cibles possibles contre qui elle en a une. */
  rancune?: { contre: boolean; part: number };
  /** Pour un prêche : les écarts de qui règne. */
  regnant?: readonly number[];
}

interface Pente {
  /** Le poids de chaque pôle (paix-force, ordre-liberté, richesse-honneur, soi-les siens), signé. */
  poles?: Partial<Record<0 | 1 | 2 | 3, number>>;
  /** Le poids de l'ambition, et de 0 à 1 ce que chacune y pousse. */
  ambition?: [number, Partial<Record<Ambition, number>>];
  rancune?: number;
  /** Le poids de ce qui sépare qui prêche de qui règne. */
  distance?: number;
}

/** Les poids d'une décision font 1 au plus : le facteur reste alors entre 0,5 et 2 sans l'écrêter, ce qui fausserait la moyenne. */
export const PENTES: Readonly<Record<Choix, Pente>> = {
  war: { poles: { 0: 0.4 }, ambition: [0.3, { expand: 1, avenge: 1, enrich: 0.4, convert: 0.3 }], rancune: 0.3 },
  usurp: { poles: { 1: 0.5 }, ambition: [0.5, { expand: 1, enrich: 0.6, avenge: 0.6, convert: 0.3 }] },
  reform: { poles: { 1: -0.5, 3: 0.5 } },
  persecute: { poles: { 1: -0.4 }, ambition: [0.3, { convert: 1 }], rancune: 0.3 },
  preach: { distance: 0.6, ambition: [0.4, { convert: 1, expand: 0.5 }] },
  found: { poles: { 3: 0.5 }, ambition: [0.5, { convert: 1, enrich: 0.6, expand: 0.5 }] },
  betray: { poles: { 2: -0.6 }, rancune: 0.4 },
  marry: { poles: { 3: 0.4 }, ambition: [0.6, { expand: 1, enrich: 1, keep: 0.2 }] },
};

const RAISON_DU_POLE: readonly (readonly [Raison, Raison])[] = [["quiet", "arms"], ["order", "liberty"], ["gain", "honour"], ["self", "kin"]];
/** Deux tirages uniformes de −1 à 1 s'écartent en moyenne de deux tiers. */
const DISTANCE_MOYENNE = 2 / 3;
/** Les pôles qui opposent une foi au pouvoir : l'ordre, et la place des siens. */
const POLES_DU_PRECHE = [1, 3] as const;

/** Ce que cette personne fait du taux, et ses raisons, trois au plus, la plus lourde d'abord. */
export function pencher(choix: Choix, p: PersonneEnPlace, ctx: Contexte = {}): { facteur: number; raisons: Raison[] } {
  const pente = PENTES[choix];
  const poussees: [Raison, number][] = [];
  let somme = 0;
  const duPole = (k: number, sens: number): Raison => RAISON_DU_POLE[k]![sens > 0 ? 1 : 0];
  for (const k of [0, 1, 2, 3] as const) {
    const poids = pente.poles?.[k];
    if (poids === undefined) continue;
    const x = poids * p.ecarts[k]!;
    somme += x;
    // Moins paisible que sa ville n'est pas encore aimer les armes : la raison ne se dit que si le pôle est de ce côté.
    if (p.poles[k]! * poids > 0) poussees.push([duPole(k, poids), x]);
  }
  if (pente.ambition) {
    const [poids, pousse] = pente.ambition;
    const chances = poidsDesAmbitions(p.genre, p.poles, p.defaite);
    let total = 0;
    let attendu = 0;
    for (const a of AMBITIONS) {
      total += chances[a];
      attendu += chances[a] * (pousse[a] ?? 0);
    }
    const x = poids * ((pousse[p.ambition] ?? 0) - attendu / total);
    somme += x;
    poussees.push([DE_L_AMBITION[p.ambition], x]);
  }
  if (pente.rancune && ctx.rancune) {
    // Une rancune ne rend pas plus violent : elle détourne vers sa cible ce que les autres auraient eu.
    const x = pente.rancune * ((ctx.rancune.contre ? 1 : 0) - ctx.rancune.part);
    somme += x;
    if (ctx.rancune.contre) poussees.push(["avenge", x]);
  }
  if (pente.distance && ctx.regnant) {
    for (const k of POLES_DU_PRECHE) {
      const x = (pente.distance / POLES_DU_PRECHE.length) * 0.75 * (Math.abs(p.ecarts[k]! - ctx.regnant[k]!) - DISTANCE_MOYENNE);
      somme += x;
      if (p.poles[k] !== 0) poussees.push([duPole(k, p.poles[k]!), x]);
    }
  }
  const raisons = poussees.filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).map(([r]) => r);
  return { facteur: 2 ** somme, raisons: raisons.length > 0 ? [...new Set(raisons)].slice(0, 3) : ["hold"] };
}
