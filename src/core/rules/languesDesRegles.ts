import donnees from "../../../data/srd/langues-2024.json";
import type { Parler } from "../worldgen/parlers";

/**
 * V4-376 (`specs/societes.md` §1.10 ter) — les dix-neuf langues du SRD 5.2.1,
 * lues dans `data/srd/langues-2024.json` : dix courantes, neuf rares, chacune
 * avec l'espèce d'où elle vient quand elle en a une. V4-420 : un jeu de règles
 * peut en ajouter ; sa liste vient de ses fiches. Module PUR et léger.
 */

export type LanguageKey = keyof typeof donnees.langues;
export const SRD_LANGUAGES = Object.keys(donnees.langues) as LanguageKey[];

export const estUneLangueDuSrd = (cle: string): cle is LanguageKey => Object.hasOwn(donnees.langues, cle);

/** V4-420 — la clé d'une langue ajoutée par un jeu de règles : elle se reconnaît seule, et ne se confond ni avec un peuple, ni avec une langue née du monde. */
const AJOUTEE = "regle:";
export const cleDeLangueAjoutee = (fiche: string): string => `${AJOUTEE}${fiche}`;
export const estUneLangueAjoutee = (cle: string): boolean => cle.startsWith(AJOUTEE);
export const estUneLangueDesRegles = (cle: string): boolean => estUneLangueDuSrd(cle) || estUneLangueAjoutee(cle);
export const langueDesRegles = (cle: LanguageKey) => donnees.langues[cle];

/** Une langue des règles, comme celle d'un peuple ; `null` : la clé n'en nomme pas. */
export const parlerDesRegles = (cle: string, ajoutees: readonly Parler[] = []): Parler | null => (estUneLangueDuSrd(cle) ? { key: cle, name: donnees.langues[cle].fr } : (ajoutees.find((l) => l.key === cle) ?? null));
export const LE_COMMUN: Parler = { key: "common", name: donnees.langues.common.fr };

/** L'espèce d'où vient une langue de règles. */
export const ESPECE_DE_LA_LANGUE: Readonly<Record<string, string>> = Object.fromEntries(SRD_LANGUAGES.flatMap((cle) => (donnees.langues[cle].espece ? [[cle, donnees.langues[cle].espece]] : [])));

/** La langue courante que parle une espèce entre soi ; sans elle, ou quand la sienne est rare, le commun. */
export function parlerDeLEspece(espece: string | undefined): Parler {
  const cle = SRD_LANGUAGES.find((k) => espece !== undefined && donnees.langues[k].espece === espece && donnees.langues[k].table === "standard");
  return (cle && parlerDesRegles(cle)) ?? LE_COMMUN;
}

/** La langue d'un peuple au cran des règles : celle que son jeu de règles donne à son espèce (V4-420), sinon celle du SRD. */
export const parlerDuPeuple = (espece: { key: string; language?: Parler | undefined } | undefined): Parler => espece?.language ?? parlerDeLEspece(espece?.key);

/** Une langue d'un jeu de règles : `rare` ne se parle pas entre soi, elle s'apprend ; `species` est l'espèce d'où elle vient. */
export interface LangueDuJeu extends Pick<Parler, "key" | "name"> {
  rare?: boolean | undefined;
  species?: string | undefined;
}

/**
 * V4-420 — les langues d'un jeu de règles : les dix-neuf du SRD quand il en
 * hérite, et celles de ses fiches. Un jeu qui n'hérite pas du SRD n'a que les
 * siennes, et le commun ; sans aucune fiche de langue, les dix-neuf du SRD.
 */
export function languesDuJeu(fiches: readonly { key: string; name: string; rare?: boolean | undefined; species?: string | undefined }[], heriteDuSrd: boolean): LangueDuJeu[] {
  const srd = SRD_LANGUAGES.map((k): LangueDuJeu => ({ key: k, name: donnees.langues[k].fr, ...(donnees.langues[k].table === "rare" ? { rare: true } : {}), ...(donnees.langues[k].espece ? { species: donnees.langues[k].espece } : {}) }));
  const siennes = fiches.map((f): LangueDuJeu => ({ key: cleDeLangueAjoutee(f.key), name: f.name, ...(f.rare ? { rare: true } : {}), ...(f.species ? { species: f.species } : {}) }));
  return [...(heriteDuSrd || siennes.length === 0 ? srd : srd.filter((l) => l.key === LE_COMMUN.key)), ...siennes];
}

/** La langue courante que ce jeu de règles ajoute à une espèce ; rien quand le SRD suffit. */
export function langueAjoutee(langues: readonly LangueDuJeu[], espece: string): Parler | undefined {
  const l = langues.find((x) => estUneLangueAjoutee(x.key) && x.species === espece && !x.rare);
  return l && { key: l.key, name: l.name };
}
