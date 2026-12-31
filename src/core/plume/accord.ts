import { LEXIQUE, SANS_ELISION, type FicheDeVerbe, type Lexique } from "@/src/i18n/plume/lexiqueFr";
import type { Genre, Ref } from "./fait";

/**
 * L'accord du français (V4-305, `specs/plume-du-moteur.md` §7) : article,
 * élision, contraction, pluriel, adjectif, participe et conjugaison. Une
 * tournure s'écrit une fois, « {de:lieu} », et se décline.
 *
 * Ce qu'on ignore ne se devine pas : un genre inconnu rend `null` là où il
 * faudrait l'accorder, et la grammaire prend une autre tournure. Le genre neutre,
 * lui, est connu : il a ses formes (« iel », « blessé·e »).
 *
 * Module PUR ; le lexique est une donnée (`src/i18n/plume/lexiqueFr.ts`).
 */
type Nombre = "s" | "p";
export interface Accordable {
  /** Sans son article : « Fanal » pour « Le Fanal ». */
  texte: string;
  genre: Genre;
  nombre: Nombre;
  /** Celui qu'il porte dans une phrase. `aucun` : un nom propre nu. */
  article: "aucun" | "defini" | "indefini";
  /** Le récit s'adresse à lui : « tu », « vous ». Absent : la troisième personne. */
  personne?: "tu" | "vous";
}

// --- l'élision ------------------------------------------------------------------

const premierMot = (texte: string) => /^\p{L}+/u.exec(texte)?.[0].toLocaleLowerCase("fr") ?? "";
const singulierDe = (mot: string) => mot.replace(/(?<=.{3})[sx]$/, "");

/** Une voyelle ou un h muet. « y » n'en est une que devant une consonne : Ysé, mais Yann. */
export function sElide(texte: string): boolean {
  const mot = premierMot(texte);
  if (SANS_ELISION.has(mot) || SANS_ELISION.has(singulierDe(mot))) return false;
  return /^(?:[aeiouàâäéèêëîïôöùûüœæh]|y(?![aeiouyàâäéèêëîïôöùûüœæ]))/.test(mot);
}

const MOT_ELIDABLE = /(?<![\p{L}-])(?:(que|ne|se|me|te|je|de|jusque|lorsque|puisque) |(si) )$/iu;
/** Un mot de la tournure devant une case accordée : « que {nom:x} » donne « qu'Anna », « si {il:x} » donne « s'il ». */
export function accoler(avant: string, valeur: string): string {
  const m = MOT_ELIDABLE.exec(avant);
  if (!m || (m[2] ? !/^ils?(?!\p{L})/u.test(valeur) : !sElide(valeur))) return avant + valeur;
  return `${avant.slice(0, -2)}'${valeur}`;
}

// --- le nom ---------------------------------------------------------------------

const ARTICLES: Readonly<Record<string, Pick<Accordable, "genre" | "nombre" | "article">>> = {
  le: { genre: "m", nombre: "s", article: "defini" },
  la: { genre: "f", nombre: "s", article: "defini" },
  l: { genre: "inconnu", nombre: "s", article: "defini" },
  les: { genre: "inconnu", nombre: "p", article: "defini" },
  un: { genre: "m", nombre: "s", article: "indefini" },
  une: { genre: "f", nombre: "s", article: "indefini" },
  des: { genre: "inconnu", nombre: "p", article: "indefini" },
};

/** Le premier mot, s'il est un nom du lexique : au singulier ou au pluriel. */
function teteDe(texte: string, lexique: Lexique): { genre: Genre; nombre: Nombre } | null {
  const mot = premierMot(texte);
  if (Object.hasOwn(lexique.noms, mot)) return { genre: lexique.noms[mot]!.genre, nombre: "s" };
  const singulier = Object.keys(lexique.noms).find((n) => mot[0] === n[0] && pluriel(n, lexique.noms[n]!.pluriel) === mot);
  return singulier ? { genre: lexique.noms[singulier]!.genre, nombre: "p" } : null;
}

/**
 * Lit un nom tel qu'il est écrit : « Le Fanal », « une femme au manteau gris »,
 * « Auberge du Pont », « Valombre ». Rien n'est stocké : genre, nombre et article
 * se déduisent de l'orthographe et du lexique. L'article écrit l'emporte sur
 * `genre` (« une personne » reste au féminin), qui sert à tout le reste.
 */
export function accordable(nom: string, plus: { genre?: Genre; nombre?: Nombre; personne?: "tu" | "vous" } = {}, lexique: Lexique = LEXIQUE): Accordable {
  const personne = plus.personne ? { personne: plus.personne } : {};
  const donne = plus.genre ?? "inconnu";
  const m = /^(?:(le|la|les|un|une|des)\s+|(l)['’])(?=\S)/iu.exec(nom);
  if (m) {
    const lu = ARTICLES[(m[1] ?? m[2])!.toLowerCase()]!;
    const texte = nom.slice(m[0].length);
    return { ...lu, texte, genre: lu.genre !== "inconnu" ? lu.genre : (teteDe(texte, lexique)?.genre ?? donne), ...personne };
  }
  const tete = teteDe(nom, lexique);
  if (tete) return { texte: nom, ...tete, article: "defini", ...personne };
  return { texte: nom, genre: donne, nombre: plus.nombre ?? "s", article: "aucun", ...personne };
}
export const accordableDe = (r: Ref, personne?: "tu" | "vous"): Accordable => accordable(r.nom, { genre: r.genre, nombre: r.nombre, ...(personne ? { personne } : {}) });

/** Un nom qui prend un article a son genre à lui, féminin ou masculin : le neutre est celui d'une personne. */
const SELON_LE_GENRE = (x: Accordable, m: string, f: string): string | null => (x.genre === "m" ? `${m} ${x.texte}` : x.genre === "f" ? `${f} ${x.texte}` : null);

/** « le Fanal », « l'Ancre », « les Halles » ; un nom propre reste nu. */
export function avecLe(x: Accordable): string | null {
  if (x.article === "aucun") return x.texte;
  if (x.nombre === "p") return `les ${x.texte}`;
  if (sElide(x.texte)) return `l'${x.texte}`;
  return SELON_LE_GENRE(x, "le", "la");
}
/** « une auberge », « des halles » ; un nom propre n'en a pas. */
export function avecUn(x: Accordable): string | null {
  if (x.article === "aucun") return null;
  if (x.nombre === "p") return `des ${x.texte}`;
  return SELON_LE_GENRE(x, "un", "une");
}
/** Le nom comme la phrase le porte, avec son article à lui. */
export const nomme = (x: Accordable): string | null => (x.article === "indefini" ? avecUn(x) : avecLe(x));

const CONTRACTIONS: Readonly<Record<"de" | "a", readonly [RegExp, string][]>> = {
  de: [[/^le /, "du "], [/^les? /, "des "], [/^des /, "de "]],
  a: [[/^le /, "au "], [/^les /, "aux "]],
};
/** « du Fanal », « de l'Ancre », « d'Anna », « d'une femme », « des Halles ». */
export function avecDe(x: Accordable): string | null {
  return preposer("de", nomme(x), x);
}
/** « au Fanal », « à l'Ancre », « à Anna », « aux Halles ». */
export function avecA(x: Accordable): string | null {
  return preposer("a", nomme(x), x);
}
function preposer(p: "de" | "a", groupe: string | null, x: Accordable): string | null {
  if (groupe === null) return null;
  // L'article vient d'ici, jamais du nom : « Le Goff », nom de famille nu, garderait le sien.
  if (x.article !== "aucun") for (const [article, contracte] of CONTRACTIONS[p]) if (article.test(groupe)) return groupe.replace(article, contracte);
  return p === "a" ? `à ${groupe}` : sElide(groupe) ? `d'${groupe}` : `de ${groupe}`;
}

/** « de » et « à » devant un nom écrit, hors d'une tournure ; faute de genre, sans article. */
export const deNom = (nom: string): string => avecDe(accordable(nom)) ?? `de ${nom}`;
export const aNom = (nom: string): string => avecA(accordable(nom)) ?? `à ${nom}`;

const EN_X = new Set(["bijou", "caillou", "chou", "genou", "hibou", "pou"]);
const EN_AUX = new Set(["bail", "corail", "émail", "soupirail", "travail", "vitrail"]);
const EN_S = new Set(["bal", "banal", "carnaval", "chacal", "fatal", "festival", "final", "landau", "bleu", "pneu", "natal", "naval", "régal"]);
/** Le pluriel d'un mot seul, nom ou adjectif masculin. */
export function pluriel(mot: string, irregulier?: string): string {
  if (irregulier) return irregulier;
  if (/[sxz]$/.test(mot)) return mot;
  if (EN_S.has(mot)) return `${mot}s`;
  if (EN_AUX.has(mot)) return mot.replace(/ail$/, "aux");
  if (/al$/.test(mot)) return mot.replace(/al$/, "aux");
  return /(?:au|eu)$/.test(mot) || EN_X.has(mot) ? `${mot}x` : `${mot}s`;
}

const EN_LETTRES = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
/** « une heure », « trois jours », « 24 portions » : le nombre exact, en lettres jusqu'à seize. */
export function compter(n: number, nom: string, lexique: Lexique = LEXIQUE): string | null {
  const fiche = Object.hasOwn(lexique.noms, nom) ? lexique.noms[nom]! : null;
  if (!fiche) return null;
  const mot = n === 1 && fiche.genre === "f" ? "une" : (EN_LETTRES[n] ?? String(n));
  return `${mot} ${n > 1 ? pluriel(nom, fiche.pluriel) : nom}`;
}

// --- l'adjectif et le participe ----------------------------------------------------

/** « blessé·e », « heureux·se », « actif·ve », « premier·ère », « beau·belle ». */
function neutre(m: string, f: string): string {
  if (m === f) return m;
  if (f.startsWith(m)) return `${m}·${f.slice(m.length)}`;
  const fin = /(?:ère|[^aeiouyéèêâîôû]e)$/.exec(f)?.[0];
  return fin && !/[aeiouyé]$/.test(m) && f.startsWith(m.slice(0, -fin.length + 1)) ? `${m}·${fin}` : `${m}·${f}`;
}
/** L'adjectif aux quatre formes, plus la neutre. `null` : genre inconnu, et le mot en a deux. */
export function accorderLAdjectif(m: string, f: string, genre: Genre, nombre: Nombre): string | null {
  if (genre === "inconnu" && m !== f) return null;
  if (genre === "f") return nombre === "p" ? `${f}s` : f;
  const forme = genre === "n" ? neutre(m, f) : m;
  if (nombre === "s") return forme;
  return forme === m ? pluriel(m) : `${forme}s`;
}
const PRONOMS: Readonly<Record<Genre, string | null>> = { f: "elle", m: "il", n: "iel", inconnu: null };
export const pronom = (x: Accordable): string | null => x.personne ?? (PRONOMS[x.genre] && `${PRONOMS[x.genre]}${x.nombre === "p" ? "s" : ""}`);

/**
 * Pour une phrase du journal, qui n'a pas d'autre tournure à prendre : un genre
 * inconnu y reçoit la forme neutre, comme le projet l'écrit déjà.
 */
export const auNeutreSiInconnu = (x: Accordable): Accordable => (x.genre === "inconnu" ? { ...x, genre: "n" } : x);

/**
 * Le pronom devant son verbe (V4-386), avec ce qui l'en sépare : « lui », « te », « vous » (`lui`) ; « le », « la »,
 * « l' » (`cod`). `suite` : ce que la tournure écrit après. Élidé, il se passe du genre ; sinon un genre inconnu rend `null`.
 */
export function complement(op: "lui" | "cod", x: Accordable, suite: string): string | null {
  const elide = sElide(suite.trimStart());
  if (x.personne) return x.personne === "tu" ? (elide ? "t'" : "te") : "vous";
  if (op === "lui") return x.nombre === "p" ? "leur" : "lui";
  if (x.nombre === "p") return "les";
  return elide ? "l'" : x.genre === "m" ? "le" : x.genre === "f" ? "la" : null;
}

// --- le verbe ------------------------------------------------------------------------

export const TEMPS = ["present", "imparfait", "passe"] as const;
export type Temps = (typeof TEMPS)[number];
type Rang = "tu" | "il" | "vous" | "ils";
type Formes = Readonly<Record<Rang | "nous", string>>;
const ETRE: Formes = { tu: "es", il: "est", nous: "sommes", vous: "êtes", ils: "sont" };
const AVOIR: Formes = { tu: "as", il: "a", nous: "avons", vous: "avez", ils: "ont" };

function auPresent(infinitif: string, v: FicheDeVerbe): Formes | null {
  if (infinitif === "être") return ETRE;
  if (infinitif === "avoir") return AVOIR;
  if (v.present) {
    const [tu, il, nous, ils] = v.present;
    return { tu, il, nous, ils, vous: v.vous ?? nous.replace(/ons$/, "ez") };
  }
  const tige = infinitif.slice(0, -2);
  if (infinitif.endsWith("er")) {
    const muette = v.double
      ? tige + tige.slice(-1)
      : tige
          .replace(/([ou])y$/, "$1i")
          .replace(/e([^aeiouy])$/, "è$1")
          .replace(/é([^aeiouyé]{1,2})$/, "è$1");
    const pleine = tige.replace(/g$/, "ge").replace(/c$/, "ç");
    return { tu: `${muette}es`, il: `${muette}e`, nous: `${pleine}ons`, vous: `${tige}ez`, ils: `${muette}ent` };
  }
  if (infinitif.endsWith("ir")) return { tu: `${tige}is`, il: `${tige}it`, nous: `${tige}issons`, vous: `${tige}issez`, ils: `${tige}issent` };
  if (infinitif.endsWith("dre")) return { tu: `${tige}s`, il: tige, nous: `${tige}ons`, vous: `${tige}ez`, ils: `${tige}ent` };
  return null;
}

function aLImparfait(present: Formes): Formes {
  const pleine = present === ETRE ? "ét" : present.nous.replace(/ons$/, "");
  // « mangeait » mais « mangiez », « lançait » mais « lanciez ».
  const claire = pleine.replace(/ge$/, "g").replace(/ç$/, "c");
  return { tu: `${pleine}ais`, il: `${pleine}ait`, nous: `${claire}ions`, vous: `${claire}iez`, ils: `${pleine}aient` };
}

function participeDe(infinitif: string, v: FicheDeVerbe): string {
  if (v.participe) return v.participe;
  if (infinitif === "être") return "été";
  if (infinitif === "avoir") return "eu";
  return infinitif.endsWith("er") ? `${infinitif.slice(0, -2)}é` : infinitif.endsWith("ir") ? infinitif.slice(0, -1) : `${infinitif.slice(0, -2)}u`;
}

const REFLECHI: Readonly<Record<Rang, string>> = { tu: "te", il: "se", vous: "vous", ils: "se" };

/** Un verbe du lexique, accordé avec `x`. `null` : hors du lexique, ou un genre qu'il faudrait connaître. */
export function conjuguer(verbe: string, temps: Temps, x: Accordable, lexique: Lexique = LEXIQUE): string | null {
  const fiche = Object.hasOwn(lexique.verbes, verbe) ? lexique.verbes[verbe]! : null;
  if (!fiche) return null;
  const reflechi = /^(?:se |s')/.test(verbe);
  const infinitif = verbe.replace(/^(?:se |s')/, "");
  const rang: Rang = x.personne ?? (x.nombre === "p" ? "ils" : "il");
  const present = auPresent(infinitif, fiche);
  if (!present) return null;
  let dit: string;
  if (temps === "passe") {
    const etre = reflechi || fiche.etre === true;
    const participe = participeDe(infinitif, fiche);
    const accorde = etre ? accorderLAdjectif(participe, `${participe}e`, x.genre, x.nombre) : participe;
    if (accorde === null) return null;
    dit = `${(etre ? ETRE : AVOIR)[rang]} ${accorde}`;
  } else dit = (temps === "present" ? present : aLImparfait(present))[rang];
  return reflechi ? accoler(`${REFLECHI[rang]} `, dit) : dit;
}

// --- les cases d'une tournure ----------------------------------------------------------

export const OPERATIONS = ["nom", "il", "le", "un", "de", "a", "adj", "v", "chiffre", "lui", "cod"] as const;
/** Une case accordée, « {de:lieu} », « {v.passe:arriver:x} » : ses morceaux ; `null` si elle est mal écrite. */
export interface CaseAccordee {
  op: (typeof OPERATIONS)[number];
  temps: Temps;
  /** L'adjectif, le verbe ou le nom compté. */
  mot: string | null;
  /** Le nom, ou le nombre, que l'appelant donne. */
  cle: string;
}
export const estAccordee = (corps: string) => corps.includes(":");
export function lireLaCase(corps: string): CaseAccordee | null {
  const [tete = "", ...reste] = corps.split(":");
  const [op, temps = "present"] = tete.split(".");
  if (!(OPERATIONS as readonly string[]).includes(op!) || !(TEMPS as readonly string[]).includes(temps) || (temps !== "present" && op !== "v")) return null;
  const avecMot = op === "adj" || op === "v" || op === "chiffre";
  if (reste.length !== (avecMot ? 2 : 1) || reste.some((r) => r === "")) return null;
  return { op: op as CaseAccordee["op"], temps: temps as Temps, mot: avecMot ? reste[0]! : null, cle: reste[reste.length - 1]! };
}
/** Une tournure qui a besoin du genre de quelqu'un ; son symbole doit en avoir une autre, qui s'en passe. */
export function veutLeGenre(c: CaseAccordee, lexique: Lexique = LEXIQUE): boolean {
  if (c.op === "il" || c.op === "cod") return true;
  if (c.op === "adj") return lexique.adjectifs[c.mot!] !== c.mot;
  return c.op === "v" && c.temps === "passe" && (/^(?:se |s')/.test(c.mot!) || lexique.verbes[c.mot!]?.etre === true);
}

export interface Donnees {
  noms?: Readonly<Record<string, Accordable>>;
  cases?: Readonly<Record<string, string>>;
}
/** Le texte d'une case accordée ; `suite`, ce qui la suit. `null` : la tournure ne convient pas, la grammaire en prend une autre. */
export function accorder(corps: string, d: Donnees, lexique: Lexique = LEXIQUE, suite = ""): string | null {
  const c = lireLaCase(corps);
  if (!c) return null;
  if (c.op === "chiffre") {
    const n = d.cases && Object.hasOwn(d.cases, c.cle) ? Number(d.cases[c.cle]) : NaN;
    return Number.isInteger(n) && n >= 0 ? compter(n, c.mot!, lexique) : null;
  }
  const x = d.noms && Object.hasOwn(d.noms, c.cle) ? d.noms[c.cle]! : null;
  if (!x) return null;
  switch (c.op) {
    case "nom":
      return x.personne ?? nomme(x);
    case "il":
      return pronom(x);
    case "le":
      return avecLe(x);
    case "un":
      return avecUn(x);
    case "de":
      return avecDe(x);
    case "a":
      return avecA(x);
    case "lui":
    case "cod":
      return complement(c.op, x, suite);
    case "adj":
      return Object.hasOwn(lexique.adjectifs, c.mot!) ? accorderLAdjectif(c.mot!, lexique.adjectifs[c.mot!]!, x.genre, x.nombre) : null;
    case "v":
      return conjuguer(c.mot!, c.temps, x, lexique);
  }
}
