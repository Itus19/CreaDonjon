import { SeededRng } from "../dice/rng";
import { normalizeForMatching } from "../linker/normalize";
import { deriveSeed } from "./seed";
import type { Repartition } from "./traits";

/**
 * V4-31, V4-34 — Ce qu'une espèce change au physique : des repères de
 * portrait, pas des règles. Rien ici n'a d'effet en jeu, et rien ne crée ni ne
 * modifie une fiche d'espèce (règle 18).
 *
 * Module PUR.
 */
export interface Espece {
  /** La clé de sa fiche de règles du SRD. */
  cle: string;
  /** Ce qui la dit, dans un texte sans accents ou dans la clé d'une fiche, lignage compris (`elven-lineage-drow`). */
  motif: RegExp;
  change: Partial<Repartition>;
  sansCheveux?: true;
}

const ESPECES: readonly Espece[] = [
  { cle: "elf", motif: /\b(elfes?|elf|drow|elfique|elven)\b/, change: { stature: [4, 16, 40, 32, 8], build: [22, 44, 28, 4, 2, 0], eyes: [10, 6, 12, 14, 24, 22, 12], face: [24, 2, 30, 4, 14, 26], brows: [30, 4, 30, 34, 2] } },
  { cle: "dwarf", motif: /\b(nain|naine|nains|naines|dwarf)\b/, change: { stature: [100, 0, 0, 0, 0], build: [0, 4, 20, 36, 32, 8], hair_color: [22, 24, 18, 10, 26, 0, 0, 0], face: [12, 26, 4, 44, 2, 12], nose: [14, 6, 40, 12, 12, 2, 14], brows: [18, 56, 2, 8, 16] } },
  { cle: "halfling", motif: /\b(halfelin\w*|halfling)\b/, change: { stature: [100, 0, 0, 0, 0], build: [8, 22, 40, 8, 0, 22], face: [20, 54, 2, 6, 16, 2] } },
  { cle: "gnome", motif: /\b(gnomes?|gnomish)\b/, change: { stature: [100, 0, 0, 0, 0], build: [8, 22, 40, 8, 0, 22], face: [20, 54, 2, 6, 16, 2] } },
  { cle: "goliath", motif: /\b(goliaths?|giant.ancestry)\b/, change: { stature: [0, 0, 0, 12, 88], build: [0, 6, 14, 40, 40, 0], skin: [10, 10, 10, 10, 10, 6, 44, 0, 0, 0], face: [12, 4, 20, 40, 2, 22], jaw: [24, 52, 2, 4, 2, 16] } },
  { cle: "orc", motif: /\b(orcs?|orques?|demi-orcs?)\b/, change: { stature: [0, 4, 26, 44, 26], build: [0, 8, 18, 38, 36, 0], skin: [0, 0, 0, 6, 8, 4, 40, 42, 0, 0], jaw: [22, 62, 2, 2, 4, 8], nose: [10, 8, 46, 6, 8, 8, 14] } },
  { cle: "tiefling", motif: /\b(tieffelin\w*|tiefelin\w*|tieflings?|fiendish)\b/, change: { skin: [10, 12, 8, 10, 10, 6, 0, 0, 44, 0], eyes: [10, 26, 6, 10, 8, 8, 32] } },
  { cle: "aasimar", motif: /\baasimars?\b/, change: { eyes: [10, 4, 10, 18, 10, 22, 26] } },
  { cle: "dragonborn", motif: /\b(drakeides?|sangdragon|dragonborn|draconic|kobolds?|hommes?-lezards?|tortues?|tortles?)\b/, change: { skin: [0, 0, 0, 0, 0, 0, 0, 0, 0, 100], eyes: [16, 14, 0, 4, 14, 6, 46] }, sansCheveux: true },
];

/** L'espèce qu'un texte nomme, ou celle d'une clé de règles. Rien pour une personne humaine : elle a le physique de son peuple. */
export const especeDe = (texte: string): Espece | undefined => {
  const lu = normalizeForMatching(texte);
  return ESPECES.find((e) => e.motif.test(lu));
};

/** Deux clés de la même famille : une drow et un haut-elfe sont de la même espèce. */
const famille = (cle: string): string => especeDe(cle)?.cle ?? cle;

/** Les espèces d'une personne : celle des règles d'abord, puis ses ascendances. */
export interface EspecesDUnePersonne {
  /** `null` : on ne sait pas. */
  species: string | null;
  ancestries: string[];
}

/**
 * V4-34 — Les espèces d'un enfant (choix de l'auteur, 8 décembre 2026) : pas
 * d'espèce intermédiaire. Il a les règles d'un de ses deux parents, à graine
 * fixe, et l'espèce de l'autre comme ascendance, sans effet de règle. Une
 * espèce déjà connue (`siennes` : une fiche remplie à la main) l'emporte sur
 * le tirage. Un parent dont on ignore l'espèce ne compte pas.
 */
export function especesDeLEnfant(id: string, siennes: EspecesDUnePersonne, parents: readonly (string | null)[]): EspecesDUnePersonne {
  const connues = parents.filter((p) => p !== null);
  const species = siennes.species ?? (connues.length > 0 ? connues[new SeededRng(deriveSeed(0, id, "espece-de-regles")).nextInt(connues.length)]! : null);
  if (species === null) return siennes;
  const vues = new Set([famille(species)]);
  const ancestries = [...siennes.ancestries, ...connues].filter((cle) => !vues.has(famille(cle)) && vues.add(famille(cle)));
  return { species, ancestries: ancestries.slice(0, ASCENDANCES_MAX) };
}

/** Au plus deux ascendances : une par parent, pour un personnage qui n'a l'espèce d'aucun des deux. */
export const ASCENDANCES_MAX = 2;
