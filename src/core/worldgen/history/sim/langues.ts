import type { MoresAxis } from "../../moeurs";
import { MORES_AXES, NB_AXES } from "../../moeurs";
import { CLES_DE_TRACES } from "../../reponses";
import type { PolitiqueDesLangues } from "../../parlers";
import { langueDeLEcrit } from "../../savoirs";
import { NB_NOUVELLES_VALEURS, NOUVELLES_VALEURS, type NouvelleValeur } from "../../valeurs";
import type { AbstractWorld } from "../../world";
import type { HistoryEvent } from "../simulate";
import { keeperDansLHistoire } from "./detenteurs";
import type { TravailEconomie } from "./economie";
import type { WorldSimState } from "./etat";
import type { Cause } from "./journal";
import type { MondeSim } from "./monde";
import { capitaleDe, religionPremiere } from "./religions";
import { COUR_SELON_LA_POLITIQUE, legiferer, noyauFidele, rayonnementDes, suivreLesInterdites, type Cachee } from "./politiqueDesLangues";
import { baptiser, enBref, mourir, naitre, type LangueSim } from "./naissancesDeLangues";
import { rejetDeLaPratique } from "./scandales";

/**
 * V4-380 (`specs/societes.md` §1.10 bis, ADR 0216) — la couche des langues. Un
 * peuple est une origine, une langue est ce qu'on parle à la maison : la
 * couche garde, ville par ville, la part de ses gens dont chaque langue est
 * celle du foyer.
 *
 * - **Qui arrive apporte sa langue** : la part d'un peuple qui a grandi depuis
 *   le pas d'avant parle la langue que ce peuple parle le plus dans le monde.
 * - **L'attrait** d'une langue dans une ville : sa part ici, puis la cour, le
 *   négoce, le rite et l'école (`POIDS_DE_L_ATTRAIT`), lus sur d'autres couches.
 * - **La bascule** : à chaque pas, une part des autres locuteurs passe à la
 *   langue de plus fort attrait, plus ou moins vite selon les valeurs.
 *
 * Elle ne tourne qu'au réglage `langues` « nées du monde », un an sur vingt,
 * sans aucun dé, et aucune autre couche ne la lit : le reste de l'histoire n'en
 * change pas. Une ville morte garde la langue qu'on y parlait en dernier.
 *
 * V4-425 (§1.10 septies) — ce que pèse la cour dépend de la politique de
 * l'État (`politiqueDesLangues.ts`) ; une langue interdite se transmet à la
 * maison ; une langue qui rayonne entre là où personne ne la parlait.
 *
 * V4-381 — à la fin de chaque pas, des langues meurent et naissent
 * (`naissancesDeLangues.ts`).
 */

export const PAS_DES_LANGUES = 20;
/** Ce que pèse chaque terme de l'attrait (choix maison, validés le 31 décembre). */
export const POIDS_DE_L_ATTRAIT = { speakers: 1, court: 0.3, trade: 0.2, cult: 0.15, school: 0.15, prestige: 0.3, revival: 0.3 } as const;
/** À chaque pas, cette part des locuteurs des autres langues passe à celle de plus fort attrait. */
export const BASCULE = 0.08;
/** V4-425 — à partir de tant d'attrait, une langue venue d'ailleurs gagne cette part des gens à chaque pas ; ce que la bascule leur reprend borne ces élites à un cinquième de la ville. */
const SEUIL_D_ENTREE = 0.4;
const ENTREE = 0.02;
/** Sous cette part de la ville, une langue s'y éteint. */
export const PART_QUI_S_ETEINT = 0.01;
/** Sous cette part de la ville, on attend le pas suivant pour compter qui est arrivé : les parts des peuples frémissent sans cesse. */
const ARRIVEE_QUI_COMPTE = 0.005;
/** Une langue avance ou recule quand sa part du monde a bougé d'au moins tant, rapportée à elle-même : en dessous, elle tient. */
const FREMISSEMENT = 0.01;

/** `[rang de la langue ou du peuple, sa part de la ville]`, la plus grande d'abord. */
export type Part = [number, number];

export interface LanguesSim {
  /** Les langues du monde ; au départ une par peuple, dans l'ordre de `monde.peupleIds`, puis celles qui naissent. */
  liste: LangueSim[];
  /** Par ville, les langues du foyer ; une ville morte garde celles de sa fin. */
  parle: Part[][];
  /** Par ville, la part de chaque peuple au pas d'avant : ce qui a grandi depuis est arrivé. */
  peuples: Part[][];
  /** Les locuteurs de chaque langue juste avant le dernier pas : ce qui dit si elle avance ou recule. */
  locuteurs: number[];
  /** V4-381 — `[ville, sa première langue, depuis quelle année]` : les villes sans route vers le foyer de leur langue. Absentes d'un instantané d'avant. */
  coupees?: [number, number, number][];
  /** V4-381 — `[ville de marché, une langue, l'autre, depuis quelle année]` : celles où deux langues font jeu égal. */
  cotoient?: [number, number, number, number][];
  /** V4-425 — `[État, rang de sa politique, depuis quelle année]` ; un État absent laisse faire. */
  lois?: [number, number, number][];
  /** V4-425 — `[ville, langue, interdite depuis, année où l'on a pu la reparler au grand jour ou null]`. */
  cachees?: Cachee[];
}

export interface TravailLangues {
  indiceDe: Map<string, number>;
  /** La langue de rite de chaque religion de la carte : celle du peuple de la ville où elle est née. */
  rites: Map<string, number>;
  /** V4-381 — le nom d'une langue qui naît ; les sons des peuples ne se lisent qu'à la première naissance. */
  nommer: (cle: string, l: LanguesSim, mere: number, autre: number | null) => string;
}

const RANG_ECRITURE = CLES_DE_TRACES.indexOf("writing");
const axe = (a: MoresAxis) => MORES_AXES.indexOf(a);
const valeur = (v: NouvelleValeur) => NOUVELLES_VALEURS.indexOf(v);
const [OUVERTURE, ANCETRES, CONCORDE, PARENTE] = [axe("openness"), valeur("ancestors"), valeur("concord"), valeur("kinship")];

const parPart = (a: Part, b: Part): number => b[1] - a[1] || a[0] - b[0];

export function travailLangues(world: AbstractWorld, monde: MondeSim): TravailLangues {
  const rang = new Map(monde.peupleIds.map((id, k) => [id, k]));
  const peupleDuSite = new Map(world.sites.map((s) => [s.id, s.cultureId]));
  const rites = new Map<string, number>();
  for (const r of world.religions ?? []) {
    const k = r.centerSiteId ? rang.get(peupleDuSite.get(r.centerSiteId) ?? "") : undefined;
    if (k !== undefined) rites.set(r.id, k);
  }
  return { indiceDe: new Map(monde.siteIds.map((id, i) => [id, i])), rites, nommer: baptiser(world) };
}

/** La langue de rite de la religion `k` (−1 : la carte ne dit pas où elle est née) ; un courant garde celle de la religion dont il descend. */
export function riteDe(state: WorldSimState, t: TravailLangues, k: number): number {
  const f = state.religions;
  if (!f || k < 0) return -1;
  let mere = k;
  while (f.parent[mere]! >= 0) mere = f.parent[mere]!;
  return t.rites.get(f.ids[mere]!) ?? -1;
}

/** Les parts de chaque peuple qui compte dans la ville `i` : sous un centième, ses gens ne pèsent pas sur ce qu'on y parle. */
function peuplesDe(state: WorldSimState, monde: MondeSim, i: number): Part[] {
  const p = state.population;
  const out: Part[] = [];
  for (let k = 0; k < monde.peupleIds.length; k++) {
    const part = p.parts[i * p.nbParts + k]!;
    if (part >= PART_QUI_S_ETEINT) out.push([k, part]);
  }
  return out;
}

/** Ramène les parts à un entier, sans les langues qui s'éteignent ; sur place, car la simulation le fait des dizaines de milliers de fois. */
function normaliser(parts: Part[]): Part[] {
  let total = 0;
  for (const x of parts) total += x[1];
  let garde = 0;
  let reste = 0;
  for (const x of parts) {
    if (x[1] < PART_QUI_S_ETEINT * total) continue;
    parts[garde++] = x;
    reste += x[1];
  }
  parts.length = reste > 0 ? garde : 0;
  for (const x of parts) x[1] /= reste;
  return parts.length > 1 ? parts.sort(parPart) : parts;
}

const ajouter = (parts: Part[], langue: number, part: number): void => {
  const deja = parts.find((x) => x[0] === langue);
  if (deja) deja[1] += part;
  else parts.push([langue, part]);
};

/** La langue que chaque peuple parle le plus dans le monde ; la sienne s'il ne vit encore nulle part, −1 si elle est morte. */
function languesDesPeuples(state: WorldSimState, monde: MondeSim, l: LanguesSim): number[] {
  const K = monde.peupleIds.length;
  const compte = new Float64Array(K * l.liste.length);
  const p = state.population;
  for (let i = 0; i < monde.siteIds.length; i++) {
    if (!state.sites[i]!.founded) continue;
    for (let k = 0; k < K; k++) {
      const siens = p.pop[i]! * p.parts[i * p.nbParts + k]!;
      if (siens > 0) for (const x of l.parle[i]!) compte[k * l.liste.length + x[0]]! += siens * x[1];
    }
  }
  return monde.peupleIds.map((_, k) => {
    let premiere = k;
    for (let x = 0; x < l.liste.length; x++) if (compte[k * l.liste.length + x]! > compte[k * l.liste.length + premiere]!) premiere = x;
    return l.liste[premiere]!.dead === undefined ? premiere : -1;
  });
}

/** Une ville sans peuple connu parle comme la plus grande de ses voisines, sinon comme le peuple le plus nombreux. */
function langueDEmprunt(state: WorldSimState, monde: MondeSim, l: LanguesSim, i: number): number {
  let source = -1;
  for (const j of monde.voisins[i]!) if (state.sites[j]!.founded && l.parle[j]!.length > 0 && (source < 0 || state.population.pop[j]! > state.population.pop[source]!)) source = j;
  if (source >= 0) return l.parle[source]![0]![0];
  let premiere = 0;
  for (let x = 1; x < l.locuteurs.length; x++) if (l.locuteurs[x]! > l.locuteurs[premiere]!) premiere = x;
  return premiere;
}

/** Les langues qu'une ville neuve tient de ses peuples. */
function languesDuBerceau(state: WorldSimState, monde: MondeSim, l: LanguesSim, i: number, duPeuple: readonly number[], peuples: readonly Part[]): Part[] {
  const out: Part[] = [];
  for (const [k, part] of peuples) if (duPeuple[k]! >= 0) ajouter(out, duPeuple[k]!, part);
  return out.length > 0 ? normaliser(out) : [[langueDEmprunt(state, monde, l, i), 1]];
}

function compterLesLocuteurs(state: WorldSimState, l: LanguesSim): number[] {
  const out: number[] = l.liste.map(() => 0);
  for (let i = 0; i < l.parle.length; i++) {
    if (state.sites[i]!.founded) for (const x of l.parle[i]!) out[x[0]]! += state.population.pop[i]! * x[1];
  }
  return out.map(Math.round);
}

/** Chaque peuple part de sa langue : au début de l'histoire, et l'année où le réglage s'allume en cours de partie. */
export function languesInitiales(world: Pick<AbstractWorld, "cultures">, monde: MondeSim, state: WorldSimState): LanguesSim {
  const peuple = new Map(world.cultures.map((c) => [c.id, c]));
  const liste = monde.peupleIds.map((id): LangueSim => {
    const c = peuple.get(id)!;
    return { key: id, name: c.name, ...(c.parentId ? { from: c.parentId } : {}) };
  });
  const l: LanguesSim = { liste, parle: monde.siteIds.map(() => []), peuples: monde.siteIds.map(() => []), locuteurs: liste.map(() => 0) };
  if (liste.length === 0) return l;
  const siennes = liste.map((_, k) => k);
  // Deux passes : une ville sans peuple connu emprunte la langue d'une voisine, qui doit déjà avoir la sienne.
  for (const connues of [true, false]) {
    for (let i = 0; i < monde.siteIds.length; i++) {
      if (!state.sites[i]!.founded) continue;
      const peuples = peuplesDe(state, monde, i);
      if (peuples.length > 0 !== connues) continue;
      l.peuples[i] = peuples;
      l.parle[i] = languesDuBerceau(state, monde, l, i, siennes, peuples);
    }
    l.locuteurs = compterLesLocuteurs(state, l);
  }
  return l;
}

/** La langue de cour d'un État : la première de sa capitale ; −1 si elle ne vit pas. */
export function langueDeCour(state: WorldSimState, t: TravailLangues, l: LanguesSim, e: number): number {
  const c = e < 0 ? -1 : capitaleDe(state, t, e);
  return c >= 0 && state.sites[c]!.founded ? (l.parle[c]![0]?.[0] ?? -1) : -1;
}

/** La langue où s'enseigne l'écriture ; −1 : la ville n'écrit pas. */
export function langueDeLEcole(state: WorldSimState, monde: MondeSim, i: number, siennes: { gens: number; cour: number; rite: () => number }): number {
  const trace = (state.reponses?.traces[i] ?? []).find((x) => x[0] === RANG_ECRITURE);
  if (trace === undefined) return -1;
  const qui = langueDeLEcrit({ ecrit: keeperDansLHistoire(state, monde, i, "writing"), venuDAilleurs: trace[4] === 1, distinctes: true });
  const voulue = qui === "faith" ? siennes.rite() : qui === "state" ? siennes.cour : siennes.gens;
  return voulue < 0 ? siennes.gens : voulue;
}

/** Ce que les valeurs de la ville font à la bascule, de 0,5 (elles la freinent) à 2 (elles la pressent). */
export function pressionDesValeurs(v: { openness: number; ancestors: number; concord: number; rejet: number }, versLesGensDIci: boolean): number {
  const x = 0.5 * v.openness - 0.25 * v.ancestors - 0.25 * v.concord + (versLesGensDIci ? 0.5 * v.rejet : 0);
  return Math.pow(2, Math.min(1, Math.max(-1, x)));
}

const TERMES = ["speakers", "court", "trade", "cult", "school", "prestige", "revival"] as const;
/** Ce qui a fait passer une ville d'une langue à une autre : les gens qui la parlent, la cour, le négoce, le rite, l'école, V4-425 son rayonnement, et le retour d'une langue interdite. */
export type RaisonDeLangue = (typeof TERMES)[number];
const NB_TERMES = TERMES.length;
const [LOCUTEURS, COUR, NEGOCE, RITE, ECOLE, RAYONNEMENT, RETOUR] = [0, 1, 2, 3, 4, 5, 6];
const POIDS = TERMES.map((x) => POIDS_DE_L_ATTRAIT[x]);

interface CeQuiPese {
  state: WorldSimState;
  monde: MondeSim;
  eco: Pick<TravailEconomie, "debut" | "volume">;
  l: LanguesSim;
  premieres: Int32Array;
  rites: readonly number[];
  /** La langue où chaque ville enseigne l'écriture ; −1 : elle n'écrit pas. */
  ecoles: Int32Array;
  /** Le rayonnement de chaque langue dans le monde, de 0 à 1. */
  rayonnement: Float64Array;
}

/** L'attrait de chaque langue dans une ville : terme par terme, déjà pesé (`NB_TERMES` nombres par langue), et en tout. */
interface Attraits {
  termes: Float64Array;
  total: Float64Array;
}

/** Ce que chaque langue a pour elle dans la ville `i`, dans `out`. */
function lireLesAttraits({ termes: out, total: tout }: Attraits, p: CeQuiPese, i: number, cour: { langue: number; politique: PolitiqueDesLangues }, cachees: readonly Cachee[]): void {
  const { state, monde, eco, l, premieres, rites, ecoles, rayonnement } = p;
  out.fill(0);
  tout.fill(0);
  const poser = (langue: number, terme: number, force: number) => {
    if (langue < 0) return;
    out[langue * NB_TERMES + terme]! += POIDS[terme]! * force;
    tout[langue]! += POIDS[terme]! * force;
  };
  for (const [langue, part] of l.parle[i]!) poser(langue, LOCUTEURS, part);
  poser(cour.langue, COUR, COUR_SELON_LA_POLITIQUE[cour.politique]);
  const voisins = monde.voisins[i]!;
  const debut = eco.debut[i]!;
  let total = 0;
  for (let v = 0; v < voisins.length; v++) total += eco.volume[debut + v]!;
  if (total > 0) for (let v = 0; v < voisins.length; v++) poser(premieres[voisins[v]!]!, NEGOCE, eco.volume[debut + v]! / total);
  const f = state.religions;
  if (f) for (let k = 0; k < rites.length; k++) if (f.parts[i * f.capacite + k]! > 0) poser(rites[k]!, RITE, f.parts[i * f.capacite + k]!);
  poser(ecoles[i]!, ECOLE, 1);
  // Elle ne rayonne que là où quelqu'un l'apporte : des gens, la cour, le négoce, le rite ou l'école.
  for (let k = 0; k < rayonnement.length; k++) if (rayonnement[k]! > 0 && tout[k]! > 0) poser(k, RAYONNEMENT, rayonnement[k]!);
  for (const c of cachees) if (c[3] !== null) poser(c[1], RETOUR, 1);
  // Interdite, une langue n'a plus ni comptoir, ni école, ni éclat : il lui reste la maison et le temple.
  if (cour.politique === "forbidden") for (let k = 0; k < rayonnement.length; k++) if (k !== cour.langue) for (const q of [NEGOCE, ECOLE, RAYONNEMENT]) {
    tout[k]! -= out[k * NB_TERMES + q]!;
    out[k * NB_TERMES + q] = 0;
  }
}

/** Le terme qui a donné l'avantage à `vers` sur `de`. */
function raisonDe(a: Float64Array, vers: number, de: number): RaisonDeLangue {
  const ecart = (q: number) => a[vers * NB_TERMES + q]! - a[de * NB_TERMES + q]!;
  let raison = LOCUTEURS;
  for (let q = 1; q < NB_TERMES; q++) if (ecart(q) > ecart(raison)) raison = q;
  return TERMES[raison]!;
}

export function stepLangues(state: WorldSimState, year: number, monde: MondeSim, eco: Pick<TravailEconomie, "debut" | "volume" | "ouvertureLien">, t: TravailLangues, emit: (event: HistoryEvent, cause?: Cause) => void): void {
  const l = state.langues;
  if (l === undefined || l.liste.length === 0 || year % PAS_DES_LANGUES !== 0) return;
  const n = monde.siteIds.length;
  l.locuteurs = compterLesLocuteurs(state, l);

  // 1. Qui est arrivé depuis le pas d'avant apporte sa langue ; une ville née ou refondée depuis prend celle de ses peuples.
  const duPeuple = languesDesPeuples(state, monde, l);
  const avant = new Int32Array(n).fill(-1);
  const premieres = new Int32Array(n).fill(-1);
  const arrivees = (i: number, peuples: Part[]) => {
    const neuve = l.parle[i]!.length === 0 || (state.population.fondeeEn[i] ?? year) > year - PAS_DES_LANGUES;
    if (neuve) {
      l.parle[i] = languesDuBerceau(state, monde, l, i, duPeuple, peuples);
      l.peuples[i] = peuples;
    } else {
      avant[i] = l.parle[i]![0]![0];
      const venus: Part[] = [];
      let part = 0;
      // Les deux listes vont dans l'ordre des peuples : on les suit ensemble.
      const alors = l.peuples[i]!;
      let q = 0;
      for (const x of peuples) {
        const k = x[0];
        while (q < alors.length && alors[q]![0] < k) q++;
        const venue = x[1] - (alors[q]?.[0] === k ? alors[q]![1] : 0);
        if (venue <= 0 || duPeuple[k]! < 0) continue;
        part += venue;
        ajouter(venus, duPeuple[k]!, venue);
      }
      if (part === 0 || part >= ARRIVEE_QUI_COMPTE) l.peuples[i] = peuples;
      if (part >= ARRIVEE_QUI_COMPTE) {
        const parle = l.parle[i]!.map(([x, q]): Part => [x, q * Math.max(0, 1 - part)]);
        for (const [x, q] of venus) ajouter(parle, x, q);
        l.parle[i] = normaliser(parle);
      }
    }
    premieres[i] = l.parle[i]![0]![0];
  };
  // Les villes sans peuple connu en second : elles peuvent emprunter la langue d'une voisine.
  const inconnues: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!state.sites[i]!.founded) continue;
    const peuples = peuplesDe(state, monde, i);
    if (peuples.length > 0) arrivees(i, peuples);
    else inconnues.push(i);
  }
  for (const i of inconnues) arrivees(i, []);

  // 2. Ce que chaque État fait des langues de ses gens, et ce que chaque langue a d'éclat dans le monde (V4-425).
  const cours = state.states.map((_, e) => langueDeCour(state, t, l, e));
  const rites = (state.religions?.ids ?? []).map((_, k) => riteDe(state, t, k));
  const politiques = legiferer(state, year, monde, l, { cours, capitale: (e) => capitaleDe(state, t, e) }, emit);
  const politiqueDe = (i: number): PolitiqueDesLangues => politiques.get(state.politique.maitre[i]!) ?? "tolerated";
  const f = state.religions;
  const ecoles = Int32Array.from({ length: n }, (_, i) => {
    if (premieres[i]! < 0) return -1;
    const maitre = state.politique.maitre[i]!;
    return langueDeLEcole(state, monde, i, { gens: premieres[i]!, cour: maitre < 0 ? -1 : cours[maitre]!, rite: () => (f ? (rites[religionPremiere(f, i)] ?? -1) : -1) });
  });
  const rayonnement = rayonnementDes(l.liste.length, premieres, ecoles, eco, state, rites);
  const cachees = suivreLesInterdites(state, year, monde, l, { cours, politiqueDe }, emit);

  // 3. La bascule, sur les premières langues du début du pas : l'ordre des villes n'y change rien.
  const pese: CeQuiPese = { state, monde, eco, l, premieres, rites, ecoles, rayonnement };
  const a: Attraits = { termes: new Float64Array(l.liste.length * NB_TERMES), total: new Float64Array(l.liste.length) };
  const m = state.moeurs;
  for (let i = 0; i < n; i++) {
    if (premieres[i]! < 0) continue;
    const parle = l.parle[i]!;
    const maitre = state.politique.maitre[i]!;
    const siennes = cachees.get(i) ?? [];
    lireLesAttraits(a, pese, i, { langue: maitre < 0 ? -1 : cours[maitre]!, politique: politiqueDe(i) }, siennes);
    let cible = parle[0]![0];
    let force = a.total[cible]!;
    for (const [langue] of parle) {
      const x = a.total[langue]!;
      if (x > force) [cible, force] = [langue, x];
    }
    // Une langue qui a la cour, le négoce ou l'éclat pour elle, sans que les gens d'ici la parlent : quelques-uns l'apprennent, à chaque pas.
    let venue = -1;
    let elanDeLaVenue = SEUIL_D_ENTREE;
    for (let k = 0; k < l.liste.length; k++) {
      const x = a.total[k]! - a.termes[k * NB_TERMES + LOCUTEURS]!;
      if (k !== cible && x >= elanDeLaVenue && l.liste[k]!.dead === undefined) [venue, elanDeLaVenue] = [k, x];
    }
    // Une ville d'une seule langue où nulle autre n'entre n'a personne à faire changer.
    if (parle.length > 1 || venue >= 0) {
      const lue = (tableau: readonly number[] | undefined, nb: number, k: number) => tableau?.[i * nb + k] ?? 0;
      const versLesGensDIci = cible === premieres[i];
      const valeurs = { openness: lue(m?.villes, NB_AXES, OUVERTURE), ancestors: lue(m?.valeurs, NB_NOUVELLES_VALEURS, ANCETRES), concord: lue(m?.valeurs, NB_NOUVELLES_VALEURS, CONCORDE) };
      const presse = pressionDesValeurs({ ...valeurs, rejet: versLesGensDIci && m ? rejetDeLaPratique(state, monde, i, "foreign_tongue") : 0 }, versLesGensDIci);
      const part = BASCULE * presse;
      const parente = lue(m?.valeurs, NB_NOUVELLES_VALEURS, PARENTE);
      let gagnes = 0;
      for (const x of parle) {
        if (x[0] === cible) continue;
        // Ce qu'une langue interdite garde de fidèles ne change pas de langue.
        const cachee = siennes.find((c) => c[1] === x[0] && c[3] === null);
        const noyau = cachee ? noyauFidele({ ...valeurs, kinship: parente }, year - cachee[2]) : 0;
        const perdus = Math.max(0, x[1] - noyau) * part;
        gagnes += perdus;
        x[1] -= perdus;
      }
      parle.find((x) => x[0] === cible)![1] += gagnes;
      if (venue >= 0) {
        const entree = ENTREE * pressionDesValeurs({ ...valeurs, rejet: 0 }, false);
        for (const x of parle) x[1] *= 1 - entree;
        ajouter(parle, venue, entree);
      }
      l.parle[i] = normaliser(parle);
    }
    const premiere = l.parle[i]![0]![0];
    if (avant[i]! < 0 || premiere === avant[i]) continue;
    // Déjà première avant la bascule : ce sont les arrivées qui l'y ont mise.
    const reason = premiere === premieres[i] ? "speakers" : raisonDe(a.termes, premiere, avant[i]!);
    emit({ kind: "language_shift", year, siteId: monde.siteIds[i]!, from: enBref(l.liste[avant[i]!]!), to: enBref(l.liste[premiere]!), reason }, { kind: "langue", because: [] });
  }

  // 4. V4-381 : celles que plus personne ne parle meurent, et d'autres naissent.
  mourir(state, year, monde, l, emit);
  naitre(state, year, monde, eco.ouvertureLien, t, l, emit);
}

/** Les langues au présent : une ville née ou refondée depuis le dernier pas y a déjà celles de ses peuples. */
export function languesDuJour(state: WorldSimState, monde: MondeSim, l: LanguesSim): LanguesSim {
  if (l.liste.length === 0) return l;
  const dernierPas = Math.floor((state.year - 1) / PAS_DES_LANGUES) * PAS_DES_LANGUES;
  const neuves = monde.siteIds.flatMap((_, i) => (state.sites[i]!.founded && (l.parle[i]!.length === 0 || (state.population.fondeeEn[i] ?? dernierPas) > dernierPas) ? [i] : []));
  if (neuves.length === 0) return l;
  const duPeuple = languesDesPeuples(state, monde, l);
  const parle = [...l.parle];
  for (const i of neuves) parle[i] = languesDuBerceau(state, monde, l, i, duPeuple, peuplesDe(state, monde, i));
  return { ...l, parle };
}

/** Ce que fait une langue de sa part du monde depuis le pas d'avant. */
export function elan(state: WorldSimState, l: LanguesSim): ("rising" | "steady" | "falling" | "silent")[] {
  const ici = compterLesLocuteurs(state, l);
  const total = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) || 1;
  const [maintenant, alors] = [total(ici), total(l.locuteurs)];
  return ici.map((x, k) => {
    if (x === 0) return "silent";
    const [p, q] = [x / maintenant, l.locuteurs[k]! / alors];
    return p > q * (1 + FREMISSEMENT) ? "rising" : p < q * (1 - FREMISSEMENT) ? "falling" : "steady";
  });
}
