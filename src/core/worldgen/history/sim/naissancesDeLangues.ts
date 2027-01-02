import { SeededRng } from "../../../dice/rng";
import { langueFille, langueMelee, languesDuMonde, nomLibre, type Langue } from "../../langue";
import { cleDeLangueNee, type Parler } from "../../parlers";
import { COMMERCE_MINIMUM } from "../../savoirs";
import { deriveSeed } from "../../seed";
import type { AbstractWorld } from "../../world";
import type { HistoryEvent } from "../simulate";
import type { WorldSimState } from "./etat";
import type { Cause } from "./journal";
import type { LanguesSim, Part } from "./langues";
import type { MondeSim } from "./monde";
import { EFFACE } from "./chemins";

/**
 * V4-381 (`specs/societes.md` §1.10 bis) — naître et mourir. Deux portes pour
 * naître, et pas de dé : des villes coupées depuis trois siècles du foyer de
 * leur langue parlent une langue **fille** ; un marché où deux langues font jeu
 * égal depuis deux siècles parle une langue **mêlée**. Une langue meurt quand
 * plus aucune ville ne la parle ; elle reste dans la liste, avec son année.
 */

/** Tant d'années sans route vers le foyer de sa langue, et l'on parle une langue fille (choix maison, comme les suivants ; validés le 31 décembre). */
export const ANS_COUPEE = 300;
/** Tant d'années de jeu égal sur un marché, et une langue naît des deux. */
export const ANS_COTE_A_COTE = 200;
/** Le jeu égal : chacune des deux passe cette part de la ville. */
const JEU_EGAL = 1 / 3;
export const NAISSANCES_PAR_SIECLE = 2;
const LANGUES_MAX = 64;

/** Une langue dans l'état : ce qu'en dit `Parler`, l'année où elle est née, et la ville qui la parle le plus (son foyer, gardé après sa mort). */
export interface LangueSim extends Parler {
  born?: number;
  foyer?: number;
}

/** Ce qu'un fait du journal en garde. */
export const enBref = (l: LangueSim): Parler => ({ key: l.key, name: l.name, ...(l.from ? { from: l.from } : {}), ...(l.mix ? { mix: l.mix } : {}) });

type Emettre = (event: HistoryEvent, cause?: Cause) => void;

/** Le nom d'une langue qui naît, tiré dans ses propres sons : ceux de sa mère, glissés, ou ceux de ses deux mères, mêlés. */
export function baptiser(world: AbstractWorld): (cle: string, l: LanguesSim, mere: number, autre: number | null) => string {
  let peuples: ReadonlyMap<string, Langue> | null = null;
  const rngDe = (cle: string) => new SeededRng(deriveSeed(world.seed, "langues", cle));
  const sonsDe = (x: Parler, l: LanguesSim): Langue => {
    const duPeuple = (peuples ??= languesDuMonde(world)).get(x.key);
    if (duPeuple) return duPeuple;
    const mereDe = (cle: string | undefined) => l.liste.find((y) => y.key === cle);
    const [mere, autre] = [mereDe(x.from), mereDe(x.mix)];
    if (!mere) throw new Error(`Langue sans peuple ni mère : ${x.key}`);
    return autre ? langueMelee(sonsDe(mere, l), sonsDe(autre, l), rngDe(x.key)) : langueFille(sonsDe(mere, l), rngDe(x.key));
  };
  return (cle, l, mere, autre) => {
    const sons = sonsDe({ key: cle, name: "", from: l.liste[mere]!.key, ...(autre === null ? {} : { mix: l.liste[autre]!.key }) }, l);
    const pris = new Set([...l.liste, ...world.cultures, ...world.sites].map((x) => x.name.toLowerCase()));
    return nomLibre(sons, "people", new SeededRng(deriveSeed(world.seed, "langues", cle, "nom")), pris);
  };
}

/** Note le foyer de chaque langue ; celle qui en avait un et qu'aucune ville ne parle plus est morte. */
export function mourir(state: WorldSimState, year: number, monde: MondeSim, l: LanguesSim, emit: Emettre): void {
  const plus = l.liste.map(() => 0);
  const foyers = l.liste.map(() => -1);
  l.parle.forEach((parts, i) => {
    if (!state.sites[i]!.founded) return;
    for (const [x, part] of parts) {
      const gens = state.population.pop[i]! * part;
      if (foyers[x]! >= 0 && gens <= plus[x]!) continue;
      plus[x] = gens;
      foyers[x] = i;
    }
  });
  l.liste.forEach((x, k) => {
    if (foyers[k]! >= 0) x.foyer = foyers[k]!;
    else if (x.foyer !== undefined && x.dead === undefined) {
      x.dead = year;
      // Le dernier foyer vit encore : on y parle autre chose. Sinon, elle est morte avec lui.
      const debout = state.sites[x.foyer]!.founded;
      const apres = debout ? l.parle[x.foyer]![0]?.[0] : undefined;
      emit({ kind: "language_died", year, siteId: monde.siteIds[x.foyer]!, language: enBref(x), to: apres === undefined ? null : enBref(l.liste[apres]!) }, { kind: "langue", because: [] });
    }
  });
}

/** Les villes que la terre relie : `[le numéro de son pays]` pour chacune. Un sentier effacé, une guerre, un blocus coupent ; la mer ne relie pas. */
function paysRelies(state: WorldSimState, monde: MondeSim, ouverture: Float64Array): Int32Array {
  const n = monde.siteIds.length;
  const chef = Int32Array.from({ length: n }, (_, i) => i);
  const tete = (i: number): number => {
    while (chef[i] !== i) i = chef[i] = chef[chef[i]!]!;
    return i;
  };
  const { a, b, demi } = monde.liens;
  const genre = state.routes?.genre;
  for (let k = 0; k < a.length; k++) {
    if (genre?.[k] === EFFACE || !(ouverture[demi[0][k]!]! > 0)) continue;
    const [x, y] = [tete(a[k]!), tete(b[k]!)];
    chef[Math.max(x, y)] = Math.min(x, y);
  }
  return Int32Array.from({ length: n }, (_, i) => tete(i));
}

/** Note les villes coupées du foyer de leur langue et les marchés à deux langues, puis fait naître celles dont l'heure est venue. */
export function naitre(state: WorldSimState, year: number, monde: MondeSim, ouverture: Float64Array, t: { nommer: ReturnType<typeof baptiser> }, l: LanguesSim, emit: Emettre): void {
  const n = monde.siteIds.length;
  const pop = state.population.pop;
  const pays = paysRelies(state, monde, ouverture);

  // Les deux listes d'avant vont dans l'ordre des villes : on les relit en avançant, sans index.
  const [coupees, cotoient] = [l.coupees ?? [], l.cotoient ?? []];
  let [c, m] = [0, 0];
  l.coupees = [];
  l.cotoient = [];
  for (let i = 0; i < n; i++) {
    const parle = l.parle[i]!;
    if (!state.sites[i]!.founded || parle.length === 0) continue;
    const x = parle[0]![0];
    if (pays[i] !== pays[l.liste[x]!.foyer!]) {
      while (c < coupees.length && coupees[c]![0] < i) c++;
      const avant = coupees[c];
      l.coupees.push([i, x, avant?.[0] === i && avant[1] === x ? avant[2] : year]);
    }
    if (parle.length > 1 && parle[1]![1] > JEU_EGAL && (monde.port[i] === 1 || pop[i]! >= COMMERCE_MINIMUM)) {
      const [p, q] = x < parle[1]![0] ? [x, parle[1]![0]] : [parle[1]![0], x];
      while (m < cotoient.length && cotoient[m]![0] < i) m++;
      const avant = cotoient[m];
      l.cotoient.push([i, p, q, avant?.[0] === i && avant[1] === p && avant[2] === q ? avant[3] : year]);
    }
  }

  let places = Math.min(NAISSANCES_PAR_SIECLE - l.liste.filter((x) => x.born !== undefined && x.born > year - 100).length, Math.min(2 * monde.peupleIds.length, LANGUES_MAX) - l.liste.length);
  if (places <= 0) return;

  // Les pays mûrs pour une langue fille et les marchés mûrs pour une langue mêlée : les marchés d'abord, si rares qu'un pays coupé leur prendrait toujours la place, puis le plus peuplé.
  const mures = new Map<number, { ville: number; gens: number; x: number; y: number | null }>();
  for (const [i, x, an] of l.coupees) {
    if (year - an < ANS_COUPEE) continue;
    const cle = pays[i]! * LANGUES_MAX + x;
    const f = mures.get(cle);
    if (!f) mures.set(cle, { ville: i, gens: pop[i]!, x, y: null });
    else {
      f.gens += pop[i]!;
      if (pop[i]! > pop[f.ville]!) f.ville = i;
    }
  }
  for (const [i, x, y, an] of l.cotoient) if (year - an >= ANS_COTE_A_COTE) mures.set(-1 - i, { ville: i, gens: pop[i]!, x, y });

  for (const { ville, x, y } of [...mures.values()].sort((p, q) => Number(p.y === null) - Number(q.y === null) || q.gens - p.gens || p.ville - q.ville)) {
    if (places <= 0) return;
    if (y === null) {
      const nee = ajouterLaLangue(l, year, t, ville, x, null);
      // Tout le pays coupé la parle, à la place de sa mère.
      for (let i = 0; i < n; i++) if (pays[i] === pays[ville] && state.sites[i]!.founded) l.parle[i] = l.parle[i]!.map(([z, part]): Part => [z === x ? nee : z, part]);
      annoncer(l, year, monde, emit, nee, ville, "apart");
    } else {
      const parts = l.parle[ville]!;
      // Une langue fille vient peut-être d'y prendre la place de l'une des deux.
      const [p, q] = [parts.find(([z]) => z === x), parts.find(([z]) => z === y)];
      if (!p || !q) continue;
      const [mere, autre] = q[1] > p[1] ? [y, x] : [x, y];
      const nee = ajouterLaLangue(l, year, t, ville, mere, autre);
      // La moitié de chacun des deux camps parle désormais la même.
      const nouvelle: Part = [nee, (p[1] + q[1]) / 2];
      l.parle[ville] = [...parts.map(([z, part]): Part => [z, z === x || z === y ? part / 2 : part]), nouvelle].sort((c, d) => d[1] - c[1] || c[0] - d[0]);
      annoncer(l, year, monde, emit, nee, ville, "market");
    }
    places--;
  }
}

function ajouterLaLangue(l: LanguesSim, year: number, t: { nommer: ReturnType<typeof baptiser> }, ville: number, mere: number, autre: number | null): number {
  const key = cleDeLangueNee(l.liste.length);
  l.liste.push({ key, name: t.nommer(key, l, mere, autre), from: l.liste[mere]!.key, ...(autre === null ? {} : { mix: l.liste[autre]!.key }), born: year, foyer: ville });
  l.locuteurs.push(0);
  return l.liste.length - 1;
}

function annoncer(l: LanguesSim, year: number, monde: MondeSim, emit: Emettre, nee: number, ville: number, reason: "apart" | "market"): void {
  const x = l.liste[nee]!;
  const mere = (cle: string | undefined) => l.liste.find((y) => y.key === cle);
  const mothers = [mere(x.from), mere(x.mix)].flatMap((y) => (y ? [enBref(y)] : []));
  emit({ kind: "language_born", year, siteId: monde.siteIds[ville]!, language: enBref(x), mothers, reason }, { kind: "langue", because: [] });
}
