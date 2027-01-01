import type { Rng } from "../dice/rng";
import { accoler, accorder, estAccordee, type Accordable } from "./accord";
import type { Lexique } from "@/src/i18n/plume/lexiqueFr";
import type { Condition } from "./conditions";
import type { Symbole } from "./symboles";

/**
 * La grammaire de tournures (V4-304, `specs/plume-du-moteur.md` §6, ADR 0198) :
 * un symbole entre, une tournure développée sort. La méthode est celle de
 * Tracery (des tournures qui s'emboîtent) et d'Improv (la plus précise
 * l'emporte), avec ce qui leur manque : une graine fixe et une mémoire.
 *
 * Une tournure est une DONNÉE (`src/i18n/plume/`), jamais du code. Deux cases :
 * - `{cle}` : un texte déjà fait que l'appelant fournit ;
 * - `{#symbole}` : un autre symbole, développé à son tour, avec les mêmes cases ;
 * - `{de:x}`, `{lui:x}`, `{v:entrer:x}`, `{adj:pris:x}`… : une forme accordée avec le nom `x`
 *   que l'appelant fournit (`accord.ts`, V4-305).
 *
 * Module PUR.
 */
export interface Tournure<S extends string = Symbole> {
  /** Court et stable : c'est ce que la mémoire retient. */
  id: string;
  symbole: S;
  /** Toutes doivent être vraies. Plus il y en a, plus la tournure est précise. */
  si: readonly Condition[];
  texte: string;
}

/**
 * Des tournures écrites ensemble : même symbole, mêmes conditions. L'identifiant
 * de chacune est celui du lot et son rang (« moment-nuit:2 ») : on ajoute à la
 * FIN d'un lot, pour ne pas changer l'identifiant des autres.
 */
export interface Lot<S extends string = Symbole> {
  lot: string;
  symbole: S;
  si?: readonly Condition[];
  textes: readonly string[];
}

export type Grammaire<S extends string = Symbole> = ReadonlyMap<string, readonly Tournure<S>[]>;

export function grammaireDe<S extends string>(lots: readonly Lot<S>[]): Grammaire<S> {
  const g = new Map<string, Tournure<S>[]>();
  for (const { lot, symbole, si = [], textes } of lots) {
    const liste = g.get(symbole) ?? [];
    textes.forEach((texte, i) => liste.push({ id: `${lot}:${i}`, symbole, si, texte }));
    g.set(symbole, liste);
  }
  return g;
}

/** Une tournure qui en appelle une autre, qui en appelle une autre… : pas plus bas. */
export const PROFONDEUR_MAX = 4;
export const CASE = /\{(#?)([^{}]*)\}/g;

export interface Demande<S extends string = Symbole> {
  symbole: S;
  /** Ce qui est vrai dans la situation (`conditionsVraies`). */
  vraies: ReadonlySet<string>;
  cases?: Readonly<Record<string, string>>;
  /** Les noms que la tournure accorde (V4-305). */
  noms?: Readonly<Record<string, Accordable>>;
  /** Un autre lexique que celui du jeu, pour les tests. */
  lexique?: Lexique;
  /** Les tournures lues récemment, la plus ancienne d'abord (`enMemoire`) : elles ne reviennent que s'il n'en reste pas d'autre, et par la plus ancienne. */
  dejaDites?: ReadonlySet<string>;
  /** Le tirage, à graine fixe : l'appelant la dérive de la partie, du tour et du fait. */
  rng: Rng;
  /** Un tri de plus, propre à l'appelant (un salut qui n'est pas une question). */
  garder?: (t: Tournure<S>) => boolean;
  /** Le rythme (V4-306) : une phrase écrite qui s'enchaîne mal ne sort que s'il n'en reste pas d'autre jamais lue. */
  convient?: (texte: string) => boolean;
  /** Ce qui gêne sans interdire, compté (un mot redit, V4-386) : une phrase sans gêne passe devant, à défaut la moins gênée. */
  gene?: (texte: string) => number;
}

export interface Developpee {
  texte: string;
  /** Les tournures employées, l'emboîtante d'abord. */
  tournures: string[];
}

/** Le ton choisi doit s'entendre (V4-308) : une tournure de son registre passe devant une dizaine d'ordinaires. */
const POIDS_DU_REGISTRE = 10;
/** Le poids d'une tournure : la précise l'emporte souvent, la générale revient aussi. */
const poidsDe = (t: Tournure<string>) => 1 + 2 * t.si.length + (t.si.some((c) => c.startsWith("registre:")) ? POIDS_DU_REGISTRE : 0);

function tirer<T extends Tournure<string>>(liste: readonly T[], rng: Rng): T {
  let reste = rng.nextInt(liste.reduce((s, t) => s + poidsDe(t), 0));
  return liste.find((t) => (reste -= poidsDe(t)) < 0)!;
}

/** Ce qui a été lu, dans l'ordre : une tournure relue repasse en dernier. */
export function enMemoire(ids: Iterable<string>): Set<string> {
  const lues = new Set<string>();
  for (const id of ids) retenir(lues, id);
  return lues;
}
export function retenir(lues: Set<string>, id: string): void {
  lues.delete(id);
  lues.add(id);
}

/** Tout a déjà servi : ce qui a été lu il y a le plus longtemps. */
export function laPlusAncienne<T>(liste: readonly T[], idDe: (t: T) => string, lues: ReadonlySet<string>): T {
  const parId = new Map(liste.map((t) => [idDe(t), t]));
  for (const id of lues) if (parId.has(id)) return parId.get(id)!;
  return liste[0]!;
}

/** `null` : aucune tournure ne convient, l'appelant dit sa phrase par défaut. */
export function developper<S extends string>(g: Grammaire<S>, d: Demande<S>): Developpee | null {
  return descendre(g, d, d.symbole, 1);
}

function descendre<S extends string>(g: Grammaire<S>, d: Demande<S>, symbole: string, profondeur: number): Developpee | null {
  if (profondeur > PROFONDEUR_MAX) return null;
  let candidates = (g.get(symbole) ?? []).filter((t) => t.si.every((c) => d.vraies.has(c)) && (profondeur > 1 || !d.garder || d.garder(t)));
  let repli: Developpee | null = null;
  let geneDuRepli = Infinity;
  let retirages = 0;
  while (candidates.length > 0) {
    const neuves = candidates.filter((t) => !d.dejaDites?.has(t.id));
    // Mieux vaut un rythme un peu lourd qu'une tournure déjà lue.
    if (repli && neuves.length === 0) return repli;
    const choisie = neuves.length > 0 ? tirer(neuves, d.rng) : laPlusAncienne(candidates, (t) => t.id, d.dejaDites!);
    const texte = remplir(g, d, choisie, profondeur);
    if (texte) {
      if (profondeur > 1) return texte;
      const gene = (d.gene?.(texte.texte) ?? 0) + (d.convient && !d.convient(texte.texte) ? 1 : 0);
      if (gene === 0) return texte;
      if (gene < geneDuRepli) [repli, geneDuRepli] = [texte, gene];
      // La gêne vient souvent d'un symbole emboîté : on retire au sort, un peu, avant de renoncer à la tournure.
      if (d.gene && texte.tournures.length > 1 && retirages++ < 12) continue;
    }
    // Une case manque, ou un symbole emboîté n'a rien à dire ici : une autre tournure.
    candidates = candidates.filter((t) => t !== choisie);
  }
  return repli;
}

/** Ce qui se lira après une case : une case simple y est déjà remplie, « {lui:x} {atteinte} » s'élide sur « ouvre ». */
const suiteDe = (reste: string, cases: NonNullable<Demande<string>["cases"]>) => reste.replace(/^(\s*)\{([a-z_]+)\}/, (tel, blanc: string, cle: string) => (cases[cle] === undefined ? tel : `${blanc}${cases[cle]}`));

function remplir<S extends string>(g: Grammaire<S>, d: Demande<S>, t: Tournure<S>, profondeur: number): Developpee | null {
  const tournures = [t.id];
  // Un seul passage : une accolade venue d'un nom écrit à la main n'est jamais développée.
  let texte = "";
  let lu = 0;
  // Un nom qui ouvre une phrase au milieu de la tournure : « Raté. {nom:cible} n'a rien. », ou après une parole finie.
  const ouvrir = (valeur: string) => (/[.!?](?:\s»)? $/.test(texte) ? valeur.charAt(0).toLocaleUpperCase("fr") + valeur.slice(1) : valeur);
  for (const m of t.texte.matchAll(CASE)) {
    texte += t.texte.slice(lu, m.index);
    lu = m.index + m[0].length;
    const [diese, cle] = [m[1]!, m[2]!];
    if (diese) {
      const dedans = descendre(g, d, cle, profondeur + 1);
      if (!dedans) return null;
      tournures.push(...dedans.tournures);
      texte += ouvrir(dedans.texte);
    } else if (estAccordee(cle)) {
      const valeur = accorder(cle, d, d.lexique, suiteDe(t.texte.slice(lu), d.cases ?? {}));
      if (valeur === null) return null;
      // « {cod:x} entaille » : un pronom élidé se colle à son verbe.
      if (valeur.endsWith("'") && t.texte[lu] === " ") lu++;
      texte = accoler(texte, ouvrir(valeur));
    } else {
      if (!d.cases || !Object.hasOwn(d.cases, cle)) return null;
      texte += ouvrir(d.cases[cle]!);
    }
  }
  return { texte: texte + t.texte.slice(lu), tournures };
}
