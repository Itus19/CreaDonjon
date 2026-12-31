import { deriveSeed } from "../worldgen/seed";
import type { LanguesDuPersonnage } from "./languesEtat";

/**
 * V4-383 (`specs/societes.md` §1.10 quinquies) — les trois langues qui servent
 * à autre chose qu'à converser : l'argot des voleurs, le druidique et la langue
 * des signes. Elles viennent de la fiche ; aucun sort ne les donne (le SRD dit
 * que Compréhension des langues ne déchiffre pas un message secret). Elles ne
 * comptent que là où les langues comptent. Module PUR.
 */
export const LANGUES_SECRETES = ["thieves-cant", "druidic", "common-sign"] as const;
export type LangueSecrete = (typeof LANGUES_SECRETES)[number];

export const connaitLaSecrete = (l: LanguesDuPersonnage | undefined, langue: LangueSecrete): boolean => l?.regles.includes(langue) ?? false;

/** Ce dont les marques druidiques préviennent, et qu'on contourne. Ni gens, ni temps qu'il fait. */
export const DANGERS_MARQUES = ["bete", "eboulement", "gue_en_crue", "egarement"] as const;
export type DangerMarque = (typeof DANGERS_MARQUES)[number];
const estMarque = (cle: string): cle is DangerMarque => (DANGERS_MARQUES as readonly string[]).includes(cle);

/** Le danger qu'une marque annonce au bord du chemin : une fois sur deux, toujours la même pour un même danger ; `null` : rien n'est gravé. */
export const dangerAnnonce = (imprevu: { key: string; seed: number }): DangerMarque | null => (estMarque(imprevu.key) && deriveSeed(imprevu.seed, "marque-druidique") % 2 === 0 ? imprevu.key : null);

/** Une source, une heure de marche sur vingt : rien d'autre ne s'y passe. */
const UNE_SOURCE_SUR = 20;
export const sourceMarquee = (graine: number, p: { cle: string; jour: number; heure: number }): boolean => deriveSeed(graine, "source-druidique", p.cle, p.jour, p.heure) % UNE_SOURCE_SUR === 0;

/** Parle-t-il avec les mains ? */
export const enSignes = (texte: string): boolean => /\b(?:en|par|avec (?:des|les)) signes\b|\blangue des signes\b|\bje signe (?:a|à) /i.test(texte.normalize("NFC"));

const METIERS_DU_SILENCE: ReadonlySet<string> = new Set(["malfrat", "revendeur"]);
/** Cette personne connaît-elle les signes ? Sa fiche d'abord ; sinon une sur douze, une sur trois chez qui vit de se taire (choix maison). */
export function comprendLesSignes(p: { id: string; langues?: string | null | undefined; archetype?: string | null | undefined }): boolean {
  if (p.langues?.trim() && /signes|sign language/i.test(p.langues)) return true;
  return deriveSeed(0, "langue-des-signes", p.id) % (p.archetype && METIERS_DU_SILENCE.has(p.archetype) ? 3 : 12) === 0;
}
