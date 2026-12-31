import donnees from "../../../data/srd/langues-2024.json";
import type { Parler } from "../worldgen/parlers";

/**
 * V4-376 (`specs/societes.md` §1.10 ter) — les dix-neuf langues du SRD 5.2.1,
 * lues dans `data/srd/langues-2024.json` : dix courantes, neuf rares, chacune
 * avec l'espèce d'où elle vient quand elle en a une. Module PUR et léger.
 */

export type LanguageKey = keyof typeof donnees.langues;
export const SRD_LANGUAGES = Object.keys(donnees.langues) as LanguageKey[];

export const estUneLangueDesRegles = (cle: string): cle is LanguageKey => Object.hasOwn(donnees.langues, cle);
export const langueDesRegles = (cle: LanguageKey) => donnees.langues[cle];

/** Une langue des règles, comme celle d'un peuple ; `null` : la clé n'en nomme pas. */
export const parlerDesRegles = (cle: string): Parler | null => (estUneLangueDesRegles(cle) ? { key: cle, name: donnees.langues[cle].fr } : null);
export const LE_COMMUN: Parler = { key: "common", name: donnees.langues.common.fr };

/** L'espèce d'où vient une langue de règles. */
export const ESPECE_DE_LA_LANGUE: Readonly<Record<string, string>> = Object.fromEntries(SRD_LANGUAGES.flatMap((cle) => (donnees.langues[cle].espece ? [[cle, donnees.langues[cle].espece]] : [])));

/** La langue courante que parle une espèce entre soi ; sans elle, ou quand la sienne est rare, le commun. */
export function parlerDeLEspece(espece: string | undefined): Parler {
  const cle = SRD_LANGUAGES.find((k) => espece !== undefined && donnees.langues[k].espece === espece && donnees.langues[k].table === "standard");
  return (cle && parlerDesRegles(cle)) ?? LE_COMMUN;
}
