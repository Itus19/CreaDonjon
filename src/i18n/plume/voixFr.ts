import type { FaconDePrononcer } from "@/src/core/plume/voix";

/**
 * V4-309 — Les mots des voix (`specs/plume-du-moteur.md` §9). Des données, lues
 * par `voix.ts`. Tournures sans accord : le genre de la personne n'est pas connu ici.
 */

/** Après « il parle », « c'est dit » : la façon, en un complément. */
export const FACONS_FR: Readonly<Record<FaconDePrononcer, string>> = {
  lisp: "en zozotant",
  hushing: "en chuintant",
  stutter: "en bégayant",
  nasal: "du nez",
  clipped: "en mangeant ses mots",
  halting: "d'un débit haché",
  loud: "d'une voix qui porte",
  whisper: "dans un murmure",
};

/** L'incise, quand l'écriture ne montre pas la façon. */
export const INCISE_FR = "C'est dit {facon}.";

/** Une façon de parler déjà écrite qui dirait le contraire : ces racines (sans accents) écartent la voix du tirage. */
export const VOIX_CONTRAIRES_FR: Readonly<Partial<Record<FaconDePrononcer, readonly string[]>>> = {
  loud: ["voix basse", "doux", "sans jamais hausser", "timide", "egale"],
  whisper: ["trop fort", "sonore", "ordre", "foire", "volubile", "coupant la parole"],
  stutter: ["sans une hesitation", "volubile", "enjoleur"],
  halting: ["lent", "volubile", "digressions", "chantant"],
  clipped: ["precis", "recherche", "solennel"],
};

/** Les nombres écrits en lettres ne se déforment pas plus que les chiffres. */
export const NOMBRES_FR: readonly string[] = [
  "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize",
  "vingt", "trente", "quarante", "cinquante", "soixante", "cent", "cents", "mille",
];
