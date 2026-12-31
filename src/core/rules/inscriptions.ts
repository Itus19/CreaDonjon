import type { LangueEcrite } from "./etudesEtat";

/**
 * V4-383 — ce qu'on lit d'une inscription. Un texte qu'on ne sait pas lire ne
 * quitte jamais le serveur (règle 5) : il ne reste que sa langue. Une énigme
 * (V4-358) passe ses indices par la même porte. Module PUR.
 */
export type InscriptionVue<T> = { lue: true; dit: T } | { lue: false; langue: LangueEcrite };

/** `langue` : `null` là où tout le monde se comprend. */
export const lireLInscription = <T>(i: { langue: LangueEcrite | null; dit: T }, saitLire: (l: LangueEcrite) => boolean): InscriptionVue<T> =>
  i.langue === null || saitLire(i.langue) ? { lue: true, dit: i.dit } : { lue: false, langue: i.langue };

export type ParoleDesInscriptions = "lire" | "copier" | "scribe";
const ECRIT = "(?:les |l'|une |des |cette |ces |mes |ma |la )?(?:inscriptions?|gravures?|runes?|steles?|copies?(?: des inscriptions)?)\\b";
const PAROLES: readonly (readonly [ParoleDesInscriptions, RegExp])[] = [
  ["scribe", new RegExp(`\\b(?:fais|faire) (?:lire|traduire|dechiffrer) ${ECRIT}|\\b(?:donne|montre|confie|apporte) ${ECRIT}.{0,30}\\bscribe\\b`)],
  ["copier", new RegExp(`\\b(?:recopi\\w*|copi(?:e|er|ons)|releve|relever|note|noter) ${ECRIT}`)],
  ["lire", new RegExp(`\\b(?:lis|lire|relis|dechiffre|dechiffrer|traduis|traduire|etudie|examine) ${ECRIT}`)],
];
const simple = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[’`]/g, "'");

/** Ce que la phrase fait des inscriptions d'un lieu ; `null` : rien. */
export function paroleDesInscriptions(texte: string): ParoleDesInscriptions | null {
  const t = simple(texte);
  return PAROLES.find(([, r]) => r.test(t))?.[0] ?? null;
}
