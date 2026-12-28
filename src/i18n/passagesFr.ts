import type { GenreDePassage } from "@/src/core/worldgen/passages";

/**
 * V4-215 — Les mots des gens qui passent : ce que la route montre d'un
 * passage, et qui sont ceux que l'on croise. Du texte seulement ; le moteur
 * dit qui, d'où et pourquoi.
 */
export type Fleau = "famine" | "guerre" | "epidemie";

const FLEAU_FR: Readonly<Record<Fleau, string>> = { famine: "la famine", guerre: "la guerre", epidemie: "l'épidémie" };
const elider = (nom: string) => (/^[aeiouyàâäéèêëîïôöùûüœæh]/i.test(nom) ? `d'${nom}` : `de ${nom}`);

interface MotsDuPassage {
  /** La ville du passage ; pour un pèlerinage, `foi` ; pour des réfugiés, `fleau`. */
  ville: string;
  foi?: string;
  fleau?: Fleau;
}

/** Ce qu'on remarque en s'engageant sur la route. */
export const PASSAGE_SUR_LA_ROUTE_FR: Readonly<Record<GenreDePassage, (p: MotsDuPassage) => string>> = {
  foire: (p) => `C'est la foire ${elider(p.ville)} cette semaine : marchands et curieux sont sur les chemins.`,
  pelerinage: (p) => `C'est le temps du pèlerinage à ${p.ville}${p.foi ? ` (${p.foi})` : ""} : on croise des files de pèlerins.`,
  transhumance: () => "C'est le moment où les troupeaux changent de pâture : le chemin sent la bête et le suint.",
  saisonniers: () => "La moisson appelle des bras : des gens à pied cherchent à se louer.",
  refugies: (p) => `Des familles chargées de leurs affaires fuient ${p.ville}${p.fleau ? `, où sévit ${FLEAU_FR[p.fleau]}` : ""}.`,
};

/** Qui l'on croise : `origine`, la ville du groupe ; `vers`, là où il va. */
export const GROUPE_CROISE_FR: Readonly<Record<GenreDePassage, (p: MotsDuPassage & { origine: string; vers: string }) => string>> = {
  foire: (p) => `Des marchands ${elider(p.origine)}, avec leurs charrettes, font le chemin de la foire ${elider(p.ville)}.`,
  pelerinage: (p) => `Un groupe de pèlerins ${elider(p.origine)} fait le chemin du pèlerinage de ${p.ville}${p.foi ? ` (${p.foi})` : ""}.`,
  transhumance: (p) => `Un troupeau mené par des gens ${elider(p.origine)} emplit tout le chemin, entre la plaine et les hauteurs.`,
  saisonniers: (p) => `Des gens ${elider(p.origine)}, faux sur l'épaule, vont louer leurs bras aux moissons ${elider(p.vers)}.`,
  refugies: (p) => `Des gens ${elider(p.origine)} fuient ${p.fleau ? FLEAU_FR[p.fleau] : "leur ville"} vers ${p.vers}, avec ce qu'ils ont pu emporter.`,
};

/** Le trait d'une personne du groupe : son allure, d'où elle vient, son peuple et sa foi. */
export const traitDuVoyageur = (p: { metier: string; detail: string; origine: string; peuple: string | null; foi: string | null }): string =>
  [p.metier.toLowerCase(), p.detail, `vient ${elider(p.origine)}`, ...(p.peuple ? [`peuple : ${p.peuple}`] : []), ...(p.foi ? [`foi : ${p.foi}`] : [])].join(", ");
