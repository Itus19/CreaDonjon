import { accordable, avecLe, pronom, type Accordable } from "./accord";
import type { RegistreDuRecit, RichesseDeLaPlume } from "../campaigns/recit";
import type { Genre } from "./fait";

/**
 * Le plan du récit (V4-306, `specs/plume-du-moteur.md` §4) : ce qui se raconte,
 * dans quel ordre, avec quoi. Il pèse, borne, ordonne, fond, lie et choisit
 * comment nommer chacun ; il n'écrit aucun mot. Ce qu'il écarte reste au journal.
 *
 * Il ne devine rien : une liaison n'existe que si l'élément porte un `lien`, une
 * reprise que si l'appelant la donne (règle 5). Module PUR.
 */
export type Liaison = "cause" | "opposition" | "suite" | "simultane";

export interface ElementDuRecit {
  id: string;
  sorte: string;
  /** Ce qu'il pèse : le plus léger cède sa place d'abord. */
  poids: number;
  /** Son rang de lecture ; à rang égal, l'ordre donné. */
  ordre: number;
  /** Qui agit, sous le nom que le personnage connaît. */
  acteur?: string;
  /** Un lien que le moteur porte, vers un autre élément. */
  lien?: { vers: string; sorte: Liaison };
  /** Des éléments écartés de la même espèce se comptent ensemble : « trois autres coups ne portent pas ». */
  espece?: string;
}

export interface PhrasePrevue<E extends ElementDuRecit = ElementDuRecit> {
  elements: readonly [E] | readonly [E, E];
  /** Entre les deux éléments, ou avec la phrase d'avant ; `null` : un point, rien d'autre. */
  liaison: Liaison | null;
}

export interface Plan<E extends ElementDuRecit = ElementDuRecit> {
  phrases: PhrasePrevue<E>[];
  /** Ce qui n'a pas trouvé place, compté par espèce à partir de `RESUME_DES`. */
  resumes: { espece: string; nombre: number }[];
}

/** Au-dessus, un élément se dit toujours, même au-delà de la longueur : une parole, une mort. */
export const INDISPENSABLE = 9;
/** En dessous, un fait écarté se tait tout à fait. */
export const RESUME_DES = 3;

/** Ce qu'un tour raconte surtout. */
export type SituationDuRecit = "arrivee" | "temps_passe" | "calme" | "jet" | "combat" | "voyage" | "repos";
/**
 * Les longueurs visées, en phrases (V4-308, spec §8). Le geste du personnage s'y ajoute ; `jet` : ce geste et son issue.
 * Un élément `INDISPENSABLE` passe outre : la longueur borne le texte, elle ne cache pas une mort.
 */
const LONGUEURS: Readonly<Record<RegistreDuRecit, Readonly<Record<SituationDuRecit, number>>>> = {
  sobre: { arrivee: 3, temps_passe: 3, calme: 1, jet: 1, combat: 2, voyage: 2, repos: 1 },
  apre: { arrivee: 4, temps_passe: 4, calme: 2, jet: 2, combat: 3, voyage: 3, repos: 2 },
  soutenu: { arrivee: 5, temps_passe: 5, calme: 2, jet: 2, combat: 4, voyage: 4, repos: 3 },
};
/** Sans réglage donné : la longueur de ceux par défaut. `breve` (V4-316) : une phrase de moins, jamais aucune. */
export const longueurVisee = (situation: SituationDuRecit, registre: RegistreDuRecit = "apre", richesse: RichesseDeLaPlume = "detaillee"): number =>
  Math.max(1, LONGUEURS[registre][situation] - (richesse === "breve" ? 1 : 0));

export function planifier<E extends ElementDuRecit>(elements: readonly E[], p: { longueur: number; seFondent: (a: E, b: E) => boolean }): Plan<E> {
  const parId = new Map(elements.map((e) => [e.id, e]));
  // Un fait lié à un autre hérite du plus fort : la chute qu'un coup provoque ne part pas sans lui.
  const poids = new Map(elements.map((e) => [e.id, e.poids]));
  for (let bouge = true; bouge; ) {
    bouge = false;
    for (const { id, lien } of elements) {
      if (!lien || lien.sorte === "simultane" || !parId.has(lien.vers)) continue;
      const fort = Math.max(poids.get(id)!, poids.get(lien.vers)!);
      for (const x of [id, lien.vers]) if (poids.get(x)! < fort) {
        poids.set(x, fort);
        bouge = true;
      }
    }
  }

  const rang = new Map(elements.map((e, i) => [e.id, i]));
  const ordonnes = [...elements].sort((a, b) => a.ordre - b.ordre || rang.get(a.id)! - rang.get(b.id)!);
  const phrases = fondre(ordonnes, p.seFondent);

  const poidsDe = (x: PhrasePrevue<E>) => Math.max(...x.elements.map((e) => poids.get(e.id)!));
  const gardees = new Set(
    [...phrases]
      .sort((a, b) => poidsDe(b) - poidsDe(a) || phrases.indexOf(a) - phrases.indexOf(b))
      .filter((x, i) => i < p.longueur || poidsDe(x) >= INDISPENSABLE)
  );
  const ecartes = new Map<string, number>();
  for (const x of phrases) if (!gardees.has(x)) for (const { espece } of x.elements) if (espece) ecartes.set(espece, (ecartes.get(espece) ?? 0) + 1);

  const dites = phrases.filter((x) => gardees.has(x));
  return {
    phrases: dites.map((x, i) => (x.elements.length === 2 || i === 0 ? x : { ...x, liaison: lienEntre(dites[i - 1]!.elements.at(-1)!, x.elements[0]) })),
    resumes: [...ecartes].filter(([, nombre]) => nombre >= RESUME_DES).map(([espece, nombre]) => ({ espece, nombre })),
  };
}

const lienEntre = (a: ElementDuRecit, b: ElementDuRecit): Liaison | null => (b.lien?.vers === a.id ? b.lien.sorte : a.lien?.vers === b.id && a.lien.sorte === "simultane" ? "simultane" : null);

/** Deux par deux au plus : le même acteur, ou un lien. La seconde moitié vient rejoindre la première. */
function fondre<E extends ElementDuRecit>(elements: readonly E[], seFondent: (a: E, b: E) => boolean): PhrasePrevue<E>[] {
  const reste = [...elements];
  const phrases: PhrasePrevue<E>[] = [];
  while (reste.length > 0) {
    const a = reste.shift()!;
    const memeActeur = (b: E) => a.acteur !== undefined && a.acteur === b.acteur;
    const permis = (b: E) => seFondent(a, b);
    // Le même acteur d'abord : un nom de moins vaut mieux qu'une liaison de plus.
    let i = reste.findIndex((b) => memeActeur(b) && permis(b));
    if (i < 0) i = reste.findIndex((b) => lienEntre(a, b) !== null && permis(b));
    if (i < 0) phrases.push({ elements: [a], liaison: null });
    else {
      const [b] = reste.splice(i, 1) as [E];
      phrases.push({ elements: [a, b], liaison: lienEntre(a, b) });
    }
  }
  return phrases;
}

// --- les reprises -------------------------------------------------------------------

/** Une personne du récit : son nom connu, et ce que le personnage sait d'elle. */
export interface Personne {
  nom: string;
  accord: Accordable;
  /** « l'aubergiste » : seulement ce que le personnage sait, et qui ne désigne qu'elle ici. */
  reprises: readonly string[];
}

/**
 * Comment nommer quelqu'un, phrase après phrase. La première fois, son nom. Dans la phrase qui suit, un pronom, si son
 * genre est connu et que personne d'autre dans la phrase d'avant ne peut le prendre. Sinon une reprise, sinon son nom.
 */
export function suivreLesMentions(personnes: readonly Personne[]) {
  const connues = new Map(personnes.map((p) => [p.nom, p]));
  const dites = new Set<string>();
  const reprises = new Set<string>();
  let avant: ReadonlySet<string> = new Set();
  return {
    nommer(nom: string): string {
      const p = connues.get(nom);
      if (!p || !dites.has(nom)) return nom;
      const il = pronom(p.accord);
      const sansDoute = [...avant].every((autre) => autre === nom || ![null, il].includes(pronomDe(connues.get(autre))));
      if (il && avant.has(nom) && sansDoute) return il;
      const reprise = p.reprises.find((r) => !reprises.has(r));
      if (!reprise) return nom;
      reprises.add(reprise);
      return reprise;
    },
    /** La phrase écrite nomme ces personnes ; `null` pour qui n'est pas suivi et sème le doute. */
    phraseDite(noms: readonly string[]) {
      for (const n of noms) dites.add(n);
      avant = new Set(noms);
    },
  };
}
/** Ce que la page d'un présent montre déjà à la personne qui joue. */
export interface Su {
  id: string;
  nom: string;
  genre?: Genre;
  metier?: string | null;
}
/** « l'aubergiste », « le forgeron » : un métier d'un seul mot, qui ne désigne qu'une personne d'ici. */
export function reprisesConnues(presents: readonly Su[]): Map<string, string[]> {
  const mots = presents.map((p) => ({ p, mot: (p.metier ?? "").trim().toLocaleLowerCase("fr") }));
  return new Map(
    mots.map(({ p, mot }) => {
      const seul = /^\p{L}+$/u.test(mot) && mots.filter((x) => x.mot === mot).length === 1;
      const dit = seul ? avecLe({ texte: mot, genre: accordable(p.nom, { genre: p.genre ?? "inconnu" }).genre, nombre: "s", article: "defini" }) : null;
      return [p.id, dit && !p.nom.toLocaleLowerCase("fr").includes(mot) ? [dit] : []];
    })
  );
}

const pronomDe = (p: Personne | undefined): string | null => (p ? pronom(p.accord) : null);

// --- le rythme ------------------------------------------------------------------------

const OUVRE_PAR_LE_TEMPS = /^(?:pendant|au même|à cet|dans le même|de son côté|à cette|à ce moment)(?!\p{L})/iu;
const MEME_ATTAQUE: Readonly<Record<string, string>> = { la: "le", les: "le", l: "le", une: "un", des: "un", elle: "nom", iel: "nom", tu: "nom", vous: "nom" };

/** Par quoi une phrase commence : « nom », « temps », ou son premier mot. */
export function attaqueDe(phrase: string, noms: readonly string[] = []): string {
  const texte = phrase.toLocaleLowerCase("fr");
  if (noms.some((n) => n !== "" && texte.startsWith(n.toLocaleLowerCase("fr")))) return "nom";
  if (OUVRE_PAR_LE_TEMPS.test(phrase)) return "temps";
  const mot = /\p{L}+/u.exec(texte)?.[0] ?? "";
  return MEME_ATTAQUE[mot] ?? mot;
}

/** Les mots qui s'entendent : cinq lettres ou plus, ramenés à leur racine, et « coup ». Un nom repris n'en est pas un. */
const PETITS_MOTS = new Set(["contre", "encore", "presque", "quand", "comme", "cette", "autre", "avant", "après", "juste", "toute", "aussi", "alors"]);
function motsForts(texte: string, noms: readonly string[]): string[] {
  const sans = noms.reduce((t, n) => (n === "" ? t : t.replaceAll(n.toLocaleLowerCase("fr"), " ")), texte.toLocaleLowerCase("fr"));
  return (sans.match(/\p{L}+/gu) ?? []).filter((m) => m === "coup" || (m.length >= 5 && !PETITS_MOTS.has(m))).map((m) => m.slice(0, 6));
}
/** V4-386 : ce que la phrase redit du tour ; se redire elle-même (« le coup… le coup… », deux deux-points) pèse double. */
export function redites(dejaEcrites: readonly string[], phrase: string, noms: readonly string[]): number {
  const forts = motsForts(phrase, noms);
  const lus = new Set(dejaEcrites.flatMap((p) => motsForts(p, noms)));
  const deuxPoints = phrase.split(/[.!?]/).some((p) => p.split(" : ").length > 2);
  return forts.reduce((n, m, i) => n + (forts.indexOf(m) < i ? 2 : lus.has(m) ? 1 : 0), deuxPoints ? 2 : 0);
}

const mots = (s: string) => s.match(/[\p{L}\p{N}]+(?:[-·][\p{L}\p{N}]+)*/gu)?.length ?? 0;
const LONGUE = 20;
const COURTE = 12;
/** La phrase s'enchaîne bien à celle d'avant : une autre attaque, et courte après une longue. */
export function sEnchaine(avant: { texte: string; attaque: string } | null, phrase: string, noms: readonly string[]): boolean {
  // Un nom repris par « il » ne suit pas « C'est » : « C'est il, là » n'est pas du français.
  if (/(?<!\p{L})c'est ils?(?!\p{L})/iu.test(phrase)) return false;
  // « Pendant ce temps », en tête d'un texte, ne renvoie à rien.
  if (!avant) return attaqueDe(phrase, noms) !== "temps";
  return attaqueDe(phrase, noms) !== avant.attaque && (mots(avant.texte) <= LONGUE || mots(phrase) <= COURTE);
}
