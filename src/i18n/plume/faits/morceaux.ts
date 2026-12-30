import { accordable, accordableDe, accorderLAdjectif, aNom, auNeutreSiInconnu, deNom } from "@/src/core/plume/accord";
import type { CorpsDuFait, Issue, Ref } from "@/src/core/plume/fait";
import { LEXIQUE } from "@/src/i18n/plume/lexiqueFr";

/** Les morceaux communs aux phrases par défaut (V4-303). */
export type F = CorpsDuFait;
export type Phrases = Readonly<Record<string, (f: F) => string>>;

export const nom = (r: Ref | undefined) => r?.nom ?? "";
export const qui = (f: F) => f.acteur?.nom ?? "Le personnage";
export const quoi = (f: F) => f.moyen?.nom ?? "";
export const reussi = (i: Issue | undefined) => i === "reussite" || i === "critique";
export const contre = (f: F) => `${f.mesures?.total} contre DD ${f.mesures?.dd}`;
/** « JS de Constitution 12 contre DD 10 ». */
export const js = (f: F) => `JS de ${f.sauvegarde ?? quoi(f)} ${contre(f)}`;
export const s = (n: number | undefined) => ((n ?? 0) > 1 ? "s" : "");
/** « (a, b) », ou rien. */
export const parmi = (...morceaux: (string | undefined)[]) => {
  const dits = morceaux.filter((m) => m);
  return dits.length > 0 ? ` (${dits.join(", ")})` : "";
};
/** « : suite », ou rien. */
export const puis = (suite: string | undefined) => (suite ? ` : ${suite}` : "");

// --- l'accord (V4-305) : un genre inconnu prend ici la forme neutre, faute d'autre phrase à dire ---
const personne = (r: Ref | undefined) => auNeutreSiInconnu(r ? accordableDe(r) : accordable(""));
/** « d'Aube », « du brigand ». */
export const de = (r: Ref | string | undefined) => deNom(typeof r === "string" ? r : nom(r));
export const a = (r: Ref | string | undefined) => aNom(typeof r === "string" ? r : nom(r));
/** « secoué », « secouée », « secoué·e », d'après la personne. Le mot est au lexique. */
export const accorde = (r: Ref | undefined, mot: string) => {
  const { genre, nombre } = personne(r);
  return accorderLAdjectif(mot, LEXIQUE.adjectifs[mot]!, genre, nombre)!;
};
export const capitale = (texte: string) => texte.charAt(0).toLocaleUpperCase("fr") + texte.slice(1);
