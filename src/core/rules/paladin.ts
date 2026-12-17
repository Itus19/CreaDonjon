import type { RevealSpec } from "./reveler";

/**
 * V4-191 — le Conduit divin du paladin au tour solo, en fonctions PURES :
 * la phrase qui demande la Perception divine ou l'Abjuration d'ennemis, et
 * qui viser. Le reste (coût, sauvegarde, état, ce qui est perçu) est joué par
 * l'activation de la fiche (`paladin-channel-divinity`, `paladin-abjure-foes`).
 */
export const CONDUIT_DU_PALADIN = "paladin-channel-divinity";
export const ABJURATION_D_ENNEMIS = "paladin-abjure-foes";

/** « Pendant 10 minutes […], vous savez où se trouve toute créature des types précités dans un rayon de 18 m. » */
export const PERCEPTION_DIVINE: RevealSpec = { what: "creatures", creature_types: ["celestial", "fiend", "undead"], range_m: 18 };
/** 10 minutes, en rounds de 6 secondes. */
export const PERCEPTION_DIVINE_ROUNDS = 100;

const plat = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’']/g, " ");

/** « j'use de ma perception divine », « je sonde les alentours de mon sens divin », « divine sense ». */
export function perceptionDivineDemandee(texte: string): boolean {
  return /perception divine|sens divin|divine sense/.test(plat(texte));
}

/** « j'abjure le diable et le zombie », « abjuration d'ennemis », « abjure foes ». */
export function abjurationDemandee(texte: string): boolean {
  return /\babjur|abjure foes/.test(plat(texte));
}

/**
 * Les cibles de l'Abjuration : « un nombre de créatures égal à votre modificateur
 * de Charisme (minimum d'une créature) ». Les adversaires nommés d'abord, dans
 * l'ordre de la liste ; sans nom, le moteur prend les premiers (ceux de
 * l'ordre du combat), jusqu'au nombre permis.
 */
export function ciblesDAbjuration(nommes: readonly number[], adversaires: number, modCha: number): number[] {
  const max = Math.max(1, modCha);
  const uniques = [...new Set(nommes)].filter((i) => i >= 0 && i < adversaires);
  if (uniques.length > 0) return uniques.slice(0, max);
  return Array.from({ length: Math.min(max, adversaires) }, (_, i) => i);
}
