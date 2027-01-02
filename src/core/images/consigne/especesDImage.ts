import { normalizeForMatching } from "../../linker/normalize";
import { especeDe } from "../../worldgen/especes";

/**
 * V5-56 — Ce qui fait venir une espèce à l'image, réglé à l'essai (étude
 * `docs/audit/2026-12-30-generateur-d-images.md` §7, §9, §10) : son nom, des
 * mots de silhouette, et ceux qui la ratent. Rien ici ne dit un trait que la
 * page tait : le visage, les cheveux et le teint viennent des traits.
 *
 * Module PUR.
 */
export interface FicheDImage {
  nom: string;
  /** Du plus distinctif au moins distinctif. */
  mots: readonly string[];
  /** Ce que l'essai a montré pour une femme, à la place de `mots`. */
  motsPourUneFemme?: readonly string[];
  /** Et pour une personne qui n'est pas adulte : ni muscles, ni stature de géant. */
  motsPourUnEnfant?: readonly string[];
  /** « female dragonborn » peint un visage humain sous des écailles. */
  sansGenre?: true;
  /** Un teint que le lignage porte, quand la page n'en dit pas. */
  peau?: string;
  /** Ce qui ferait rater l'image : un test le garde hors de toutes ses consignes. */
  jamais: readonly string[];
}

const OREILLES = ["long pointed ears clearly visible"] as const;
const FICHES = {
  human: { nom: "human", mots: [], jamais: [] },
  elf: { nom: "elf", mots: OREILLES, jamais: [] },
  dwarf: { nom: "dwarf", mots: ["short and stocky"], jamais: [] },
  halfling: { nom: "halfling", mots: ["hobbit"], jamais: ["size of a child"] },
  gnome: { nom: "gnome", mots: ["big pointed ears", "bare head without hat", "large head"], jamais: [] },
  orc: { nom: "orc", mots: ["big boar tusks sticking up from the lower lip", "hornless"], motsPourUneFemme: ["two small lower tusks", "hornless", "feminine face"], motsPourUnEnfant: ["two small lower tusks", "hornless"], jamais: [] },
  // « female » et « male » ramènent un visage humain sous les écailles.
  dragonborn: { nom: "dragonborn", mots: ["humanoid dragon head, reptile snout", "scales"], sansGenre: true, jamais: ["woman", "man", "girl", "boy"] },
  tiefling: { nom: "tiefling", mots: ["large curved horns on forehead"], motsPourUnEnfant: ["small horns on forehead"], jamais: ["tail"] },
  // « wingless » retire les ailes, sauf si un de ces mots les ramène.
  aasimar: { nom: "wingless aasimar", mots: ["ring halo above the head"], jamais: ["radiant", "metallic", "feathers", "feathered", "saint", "angel"] },
  goliath: { nom: "goliath", mots: ["giant", "black tattoos", "huge muscles"], motsPourUneFemme: ["giantess", "black tattoos", "muscular"], motsPourUnEnfant: ["dark skin markings"], jamais: [] },
} as const satisfies Record<string, FicheDImage>;
export const ESPECES_A_IMAGE = Object.keys(FICHES) as (keyof typeof FICHES)[];

/** Les lignages qui se voient. Les autres (Héritages fiélons, Ancêtres géants) ont l'image de leur espèce. */
const LIGNAGES: readonly { motif: RegExp; de: keyof typeof FICHES; change: Partial<FicheDImage> }[] = [
  { motif: /\bdrow\b/, de: "elf", change: { nom: "drow dark elf", peau: "obsidian dark grey" } },
  { motif: /\b(high|hauts?)\b/, de: "elf", change: { nom: "high elf" } },
  { motif: /\b(wood|sylvestres?|des bois)\b/, de: "elf", change: { nom: "wood elf" } },
  { motif: /\b(rock|roches?)\b/, de: "gnome", change: { nom: "rock gnome" } },
  { motif: /\b(forest|forets?)\b/, de: "gnome", change: { nom: "forest gnome" } },
];
const ECAILLES: readonly [RegExp, string][] = [
  [/\b(black|noire?)\b/, "black"], [/\b(blue|bleue?)\b/, "blue"], [/\b(brass|airain)\b/, "brass"], [/\b(bronze)\b/, "bronze"], [/\b(copper|cuivre)\b/, "copper"],
  [/\b(gold|or)\b/, "gold"], [/\b(green|verte?)\b/, "green"], [/\b(red|rouge)\b/, "red"], [/\b(silver|argent)\b/, "silver"], [/\b(white|blanche?)\b/, "white"],
];

/**
 * La fiche d'une espèce, par sa clé de règles (`elven-lineage-drow`) ou son
 * nom. Une espèce maison que le modèle ne connaît pas ne vient que par ses
 * traits : on écrit « humanoid », jamais un nom qu'il prendrait pour autre chose.
 */
export function ficheDImage(espece: string | null): FicheDImage {
  if (espece === null) return FICHES.human;
  const lu = normalizeForMatching(espece).replace(/[-_]+/g, " ");
  if (/\bhumaine?s?\b|\bhuman\b/.test(lu)) return FICHES.human;
  const cle = (especeDe(espece)?.cle ?? especeDe(lu)?.cle) as keyof typeof FICHES | undefined;
  if (!cle) return { nom: "humanoid", mots: [], jamais: [] };
  const fiche: FicheDImage = FICHES[cle];
  if (cle === "dragonborn") {
    const couleur = ECAILLES.find(([motif]) => motif.test(lu))?.[1];
    return couleur ? { ...fiche, mots: [fiche.mots[0]!, `${couleur} scales`] } : fiche;
  }
  return { ...fiche, ...LIGNAGES.find((l) => l.de === cle && l.motif.test(lu))?.change };
}
