import type { MoresAxis } from "../../moeurs";
import { MORES_AXES, NB_AXES } from "../../moeurs";
import { POLITIQUES_DES_LANGUES, type PolitiqueDesLangues } from "../../parlers";
import { poigneDe } from "../../regimeAxes";
import { CLES_DE_TRACES } from "../../reponses";
import { NB_NOUVELLES_VALEURS, NOUVELLES_VALEURS, type NouvelleValeur } from "../../valeurs";
import type { HistoryEvent } from "../simulate";
import type { TravailEconomie } from "./economie";
import type { WorldSimState } from "./etat";
import type { Cause } from "./journal";
import type { LanguesSim } from "./langues";
import type { MondeSim } from "./monde";
import { enBref } from "./naissancesDeLangues";

/**
 * V4-425 (`specs/societes.md` §1.10 septies) — ce qu'un État fait des langues
 * de ses gens, ce que des gens font d'un interdit, et l'éclat d'une langue
 * au-delà de ses frontières. Lu par la couche des langues, tous les vingt ans ;
 * aucun dé. Les nombres sont des choix maison. Module PUR.
 */

const LAISSER_FAIRE = POLITIQUES_DES_LANGUES.indexOf("tolerated");

/** Ce que pèse la langue de la cour, rapporté au poids de la cour : presque rien là où chacune a cours devant la loi. */
export const COUR_SELON_LA_POLITIQUE: Readonly<Record<PolitiqueDesLangues, number>> = { recognized: 0.3, tolerated: 1, official: 2, forbidden: 2.7 };

const axe = (a: MoresAxis) => MORES_AXES.indexOf(a);
const valeur = (v: NouvelleValeur) => NOUVELLES_VALEURS.indexOf(v);
const [LIBERTE, OUVERTURE] = [axe("freedom"), axe("openness")];
const [LOI, CONCORDE] = [valeur("law"), valeur("concord")];
const [PAIX, TRIBUNAL, EXCEPTION] = (["religious_peace", "inquisition", "persecution"] as const).map((c) => CLES_DE_TRACES.indexOf(c)) as [number, number, number];

/** À partir de tant de gens qui parlent autre chose que la cour, un État a une politique à tenir. */
const AUTRES_QUI_COMPTENT = 0.05;
/** Une politique ne change que si l'envie a passé le seuil d'autant : elle ne suit pas chaque frémissement. */
const TENUE = 0.08;

/**
 * L'envie d'une seule langue, d'environ −1 (chacun la sienne) à 1,5. La poigne
 * et le goût de la loi écrite la montent, l'ouverture et la concorde la
 * baissent ; ses lois envers les autres fois disent comment il traite qui est
 * différent. Le nombre compte : on n'impose pas sa langue à plus de gens que
 * les siens, à moins de les tenir d'une main de fer.
 */
export function envieDUneLangue(p: { poigne: number; openness: number; law: number; concord: number; exception: -1 | 0 | 1; autres: number }): number {
  return p.poigne + 0.4 * p.law - 0.7 * p.openness - 0.3 * p.concord + 0.25 * p.exception - 0.8 * Math.max(0, p.autres - 0.5) * (1 - p.poigne);
}

const SEUILS = [0.2, 0.6, 0.95] as const;

/** La politique que cette envie appelle, depuis celle qu'il tenait. */
export function politiqueSelon(envie: number, avant: number): number {
  const rang = (x: number) => SEUILS.filter((s) => x >= s).length;
  const [bas, haut] = [rang(envie - TENUE), rang(envie + TENUE)];
  return avant < bas ? bas : avant > haut ? haut : avant;
}

type Emettre = (event: HistoryEvent, cause?: Cause) => void;

/** Relit la politique de chaque État vivant qui gouverne des gens d'une autre langue ; le journal dit celles qui changent. */
export function legiferer(state: WorldSimState, year: number, monde: MondeSim, l: LanguesSim, t: { cours: readonly number[]; capitale: (e: number) => number }, emit: Emettre): Map<number, PolitiqueDesLangues> {
  const E = state.states.length;
  const [gens, autres] = [new Float64Array(E), new Float64Array(E)];
  l.parle.forEach((parle, i) => {
    const e = state.politique.maitre[i]!;
    if (e < 0 || !state.sites[i]!.founded) return;
    const pop = state.population.pop[i]!;
    gens[e]! += pop;
    for (const [k, part] of parle) if (k !== t.cours[e]) autres[e]! += pop * part;
  });

  const tenues = new Map((l.lois ?? []).map((x) => [x[0], x]));
  const m = state.moeurs;
  const lois: [number, number, number][] = [];
  const out = new Map<number, PolitiqueDesLangues>();
  for (let e = 0; e < E; e++) {
    const etat = state.states[e]!;
    const c = t.capitale(e);
    if (!m || !etat.founded || etat.mort !== null || c < 0 || t.cours[e]! < 0 || !(gens[e]! > 0)) continue;
    const tenue = tenues.get(e);
    const part = autres[e]! / gens[e]!;
    const avant = tenue?.[1] ?? LAISSER_FAIRE;
    let rang = avant;
    if (part >= AUTRES_QUI_COMPTENT) {
      const lue = (v: number) => m.valeurs?.[c * NB_NOUVELLES_VALEURS + v] ?? 0;
      const traces = state.reponses?.traces[c] ?? [];
      const a = (...cles: number[]) => traces.some((x) => cles.includes(x[0]));
      const envie = envieDUneLangue({
        poigne: poigneDe(m.villes[c * NB_AXES + LIBERTE]!, etat.stabilite),
        openness: m.villes[c * NB_AXES + OUVERTURE]!,
        law: lue(LOI),
        concord: lue(CONCORDE),
        exception: a(TRIBUNAL, EXCEPTION) ? 1 : a(PAIX) ? -1 : 0,
        autres: part,
      });
      rang = politiqueSelon(envie, avant);
    }
    if (rang !== avant) emit({ kind: "language_law", year, stateId: etat.id, policy: POLITIQUES_DES_LANGUES[rang]!, language: enBref(l.liste[t.cours[e]!]!) }, { kind: "langue", because: [] });
    if (rang === LAISSER_FAIRE) continue;
    lois.push([e, rang, rang === avant && tenue ? tenue[2] : year]);
    out.set(e, POLITIQUES_DES_LANGUES[rang]!);
  }
  l.lois = lois;
  return out;
}

// ——— La résistance ——————————————————————————————————————————————————————————

/** `[ville, langue, interdite depuis, année où l'on a pu la reparler au grand jour ou null]`. */
export type Cachee = [number, number, number, number | null];

/** Interdite moins longtemps, une langue reprend sa place sans qu'on parle de retour. */
const ANS_DE_SECRET = 60;
/** Une langue revenue au grand jour garde son élan tant d'années. */
const ANS_DU_RETOUR = 100;
/** Au bout de tant d'années sans école ni écrit, il n'en reste plus de quoi tenir. */
const ANS_DE_MEMOIRE = 400;
const PART_QUI_SE_CACHE = 0.05;

/** La part de la ville qui garde chez soi une langue interdite : d'autant plus qu'on y tient aux ancêtres et à la famille, de moins en moins avec les générations. */
export function noyauFidele(v: { ancestors: number; kinship: number; openness: number }, ans: number): number {
  const fideles = Math.min(0.5, Math.max(0.05, 0.2 + 0.25 * v.ancestors + 0.15 * v.kinship - 0.1 * v.openness));
  return fideles * Math.max(0, 1 - ans / ANS_DE_MEMOIRE);
}

/** Note les langues qu'on ne parle plus qu'à la maison, et celles qui reviennent quand le pouvoir change. Par ville. */
export function suivreLesInterdites(state: WorldSimState, year: number, monde: MondeSim, l: LanguesSim, t: { cours: readonly number[]; politiqueDe: (i: number) => PolitiqueDesLangues }, emit: Emettre): Map<number, Cachee[]> {
  const avant = new Map<number, Cachee[]>();
  for (const c of l.cachees ?? []) avant.set(c[0], [...(avant.get(c[0]) ?? []), c]);
  const out = new Map<number, Cachee[]>();
  l.cachees = [];
  l.parle.forEach((parle, i) => {
    if (!state.sites[i]!.founded) return;
    const interdit = t.politiqueDe(i) === "forbidden";
    const alors = avant.get(i);
    if (!interdit && !alors) return;
    const cour = t.cours[state.politique.maitre[i]!] ?? -1;
    for (const [k, part] of parle) {
      const c = alors?.find((x) => x[1] === k);
      let suite: Cachee | null = null;
      if (interdit && k !== cour) suite = c || part >= PART_QUI_SE_CACHE ? [i, k, c?.[2] ?? year, null] : null;
      else if (c?.[3] === null && year - c[2] >= ANS_DE_SECRET) {
        suite = [i, k, c[2], year];
        emit({ kind: "language_revived", year, siteId: monde.siteIds[i]!, language: enBref(l.liste[k]!), since: c[2] }, { kind: "langue", because: [] });
      } else if (c && c[3] !== null && year - c[3] < ANS_DU_RETOUR) suite = c;
      if (!suite) continue;
      l.cachees!.push(suite);
      out.set(i, [...(out.get(i) ?? []), suite]);
    }
  });
  return out;
}

// ——— Le rayonnement —————————————————————————————————————————————————————————

/** L'éclat de chaque langue dans le monde, de 0 à 1 : sa part du négoce, des écoles et des fidèles, rapportée à celle qui en a le plus. */
export function rayonnementDes(nb: number, premieres: Int32Array, ecoles: Int32Array, eco: Pick<TravailEconomie, "debut" | "volume">, state: WorldSimState, rites: readonly number[]): Float64Array {
  const [negoce, ecole, foi] = [new Float64Array(nb), new Float64Array(nb), new Float64Array(nb)];
  const f = state.religions;
  for (let i = 0; i < premieres.length; i++) {
    if (premieres[i]! < 0) continue;
    const fin = eco.debut[i + 1] ?? eco.volume.length;
    for (let v = eco.debut[i]!; v < fin; v++) negoce[premieres[i]!]! += eco.volume[v]!;
    const pop = state.population.pop[i]!;
    if (ecoles[i]! >= 0) ecole[ecoles[i]!]! += pop;
    if (f) for (let k = 0; k < rites.length; k++) if (rites[k]! >= 0) foi[rites[k]!]! += pop * f.parts[i * f.capacite + k]!;
  }
  const out = new Float64Array(nb);
  for (const part of [negoce, ecole, foi]) {
    let max = 0;
    for (const x of part) max = Math.max(max, x);
    if (max > 0) for (let k = 0; k < nb; k++) out[k]! += part[k]! / max / 3;
  }
  return out;
}
