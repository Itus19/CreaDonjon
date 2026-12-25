/**
 * V4-238 — Les âges d'une famille, tant que les espèces ne vivent pas
 * chacune leur temps (V4-41). Table par défaut de `specs/intrigues.md`
 * §16.2 : adulte à dix-huit ans, de dix-huit à quarante-cinq ans entre un
 * parent et son enfant. Quand V4-41 sera fait, l'âge adulte se lira dans l'espèce ;
 * les bornes de V4-49 valent déjà : aucune union avant l'âge adulte.
 *
 * Module PUR.
 */

import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";

export const AGE_ADULTE = 18;
export const ECART_PARENT_ENFANT_MIN = 18;
export const ECART_PARENT_ENFANT_MAX = 45;
const SEMAINES_PAR_AN = 52;

/**
 * V4-239 — La semaine de l'année où tombe son anniversaire (0 à 51), à
 * graine fixe : sans elle, tout le monde prenait un an la même semaine.
 */
export function semaineDeNaissance(graine: number, cle: string): number {
  return new SeededRng(deriveSeed(graine, "family-birthweek", cle)).nextInt(SEMAINES_PAR_AN);
}

/** L'âge à une semaine de jeu, d'après l'âge au début de la partie et la semaine de naissance. */
export function ageALaSemaine(age: number, naissance: number, semaine: number): number {
  return age + Math.floor((Math.max(0, semaine) + naissance) / SEMAINES_PAR_AN);
}

/** La semaine de jeu où une personne atteint un âge ; négative ou nulle quand c'est déjà fait au début de la partie. */
export function semaineOuAtteint(age: number, naissance: number, cible: number): number {
  return (cible - age) * SEMAINES_PAR_AN - naissance;
}

/** Une durée de vie se tire entre ces bornes (point de départ, à régler avec V4-41). */
export const DUREE_DE_VIE_MIN = 50;
export const DUREE_DE_VIE_MAX = 90;

/** Les âges que dit le libellé d'un notable (« noble, d'âge mûr ») : l'âge s'y tire, à graine fixe. */
export function bornesDuLibelle(label: string): readonly [number, number] | null {
  if (label.includes("âgé")) return [56, 80];
  if (label.includes("mûr")) return [31, 55];
  if (label.includes("jeune")) return [18, 30];
  return null;
}
