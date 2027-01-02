import type { Corps } from "../../worldgen/culture/tenue";
import type { PalierDeVie } from "../../rules/servicesSrd";
import type { Trait, ValeurDe } from "../../worldgen/traits";

/**
 * V5-56 — Le vocabulaire fermé des traits d'une personne, en anglais : c'est la
 * langue que lit le modèle d'images. `satisfies` oblige chaque valeur des
 * listes du moteur à avoir ses mots : un trait ajouté sans eux ne compile pas.
 * Les cheveux se composent (« short wavy black hair »), d'où leurs adjectifs.
 * Le genre et le teint se disent dans la tête de la consigne (`consigneDImage.ts`).
 *
 * Module PUR.
 */
type TraitAMots = Exclude<Trait, "gender" | "skin" | "hair_color" | "hair_texture" | "hair_style">;

export const MOTS_DES_TRAITS = {
  stature: { short: "short", below_average: "fairly short", average: "average height", tall: "tall", very_tall: "very tall" },
  build: { thin: "very thin", lean: "lean wiry body", average: "average build", sturdy: "sturdy build", broad: "broad shoulders", round: "round plump body" },
  eyes: { brown: "brown eyes", black: "black eyes", hazel: "hazel eyes", grey: "grey eyes", green: "green eyes", blue: "blue eyes", amber: "amber eyes" },
  sign: {
    chin_scar: "pale scar on the chin",
    calloused_hands: "rough hands",
    freckles: "freckles",
    broken_nose: "crooked broken nose",
    ink_stains: "ink-stained fingers",
    missing_tooth: "missing front tooth",
    thick_eyebrows: "thick eyebrows",
    old_burn: "burn scar on the wrist",
    beauty_mark: "beauty mark near the eye",
    laugh_lines: "laugh lines",
    dimple: "dimple",
    long_fingers: "long thin fingers",
    split_brow: "scar through one eyebrow",
    copper_ring: "copper earring",
  },
  bearing: { upright: "upright posture", stooped: "slightly stooped", stiff: "stiff posture", lively: "lively expression", slow: "calm expression", wary: "wary sideways look", heavy: "heavy stance", light: "light stance" },
  ancestry: {
    human: "human features",
    elf: "slightly pointed ears",
    dwarf: "thick heavy bones",
    halfling: "round friendly face",
    gnome: "very large eyes",
    goliath: "pale marbled skin patterns",
    orc: "two small lower tusks",
    tiefling: "two tiny horns",
    aasimar: "faint golden shimmer",
    dragonborn: "a few scales on the temples",
  },
  face: { oval: "oval face", round: "round face", long: "long face", square: "square face", heart: "heart-shaped face", angular: "angular face" },
  nose: { straight: "straight nose", small: "small nose", broad: "broad nose", long: "long nose", hooked: "hooked nose", upturned: "upturned nose", bumpy: "bumpy nose" },
  jaw: { average: "plain chin", strong: "strong jaw", narrow: "narrow jaw", pointed: "pointed chin", receding: "receding chin", cleft: "cleft chin" },
  brows: { average: "plain eyebrows", thick: "thick eyebrows", thin: "thin eyebrows", arched: "arched eyebrows", joined: "unibrow" },
  mouth: { average: "plain mouth", thin: "thin lips", full: "full lips", wide: "wide mouth", small: "small mouth" },
  family_mark: {
    none: "unmarked face",
    freckles: "freckles",
    dimples: "dimples",
    white_streak: "white streak in the hair",
    temple_mole: "mole on the temple",
    gap_teeth: "gap between the front teeth",
    protruding_ears: "protruding ears",
    heavy_lids: "heavy eyelids",
  },
} as const satisfies { [T in TraitAMots]: Record<ValeurDe<T>, string> };

export const CHEVEUX = {
  hair_style: { short: "short", tied: "tied back", braided: "braided", long: "long loose", messy: "messy", combed: "neatly combed", shaved_sides: "side-shaved" },
  hair_texture: { straight: "straight", wavy: "wavy", curly: "curly", coily: "coily afro" },
  hair_color: { black: "black", brown: "brown", chestnut: "chestnut brown", blond: "blond", red: "red", grey: "grey", white: "white", salt_and_pepper: "salt and pepper" },
} as const satisfies { [T in "hair_style" | "hair_texture" | "hair_color"]: Record<ValeurDe<T>, string> };

/**
 * Une couleur qui s'écrit franche et se reteinte ensuite (étude §11) : pour le
 * modèle, « gris » est une palette, pas une peau, et « rouge » part dans la
 * robe. Les plages et les facteurs sont ceux de l'essai (`teinte.py`).
 */
export interface Reteinte {
  /** La plage de teinte à reprendre dans l'image, en degrés (0 à 360). */
  de: { min: number; max: number };
  /** La couleur d'arrivée : sa teinte (`null` : celle d'origine) et ce que devient la saturation. */
  vers: { teinte: number | null; saturation: number };
}
export type CouleurRepere = "green" | "blue";

export const PEAUX = {
  pale: { mot: "pale" },
  fair: { mot: "fair" },
  tan: { mot: "tanned" },
  olive: { mot: "olive" },
  brown: { mot: "brown" },
  dark: { mot: "dark brown" },
  grey: { mot: "grey", repere: { couleur: "green", reteinte: { de: { min: 55, max: 170 }, vers: { teinte: null, saturation: 0.1 } } } },
  // Le vert vient tel quel à chaque essai : sa couleur repère est la sienne, il n'y a rien à reteinter.
  green: { mot: "green", franche: true },
  red: { mot: "red", repere: { couleur: "blue", reteinte: { de: { min: 180, max: 285 }, vers: { teinte: 2, saturation: 1.25 } } } },
  scaled: { mot: "scaled" },
} as const satisfies Record<ValeurDe<"skin">, { mot: string; franche?: true; repere?: { couleur: CouleurRepere; reteinte: Reteinte } }>;

/** Ce que la richesse change à la tenue. */
export const MOTS_DE_RICHESSE: Record<PalierDeVie, string | null> = {
  mendiant: "ragged patched clothes",
  miserable: "worn patched clothes",
  pauvre: "worn clothes",
  modeste: null,
  confortable: "well-made clothes",
  riche: "fine embroidered clothes",
  aristocratique: "rich brocade, jewels",
};

/** Les corps que la coutume d'une ville laisse peu vêtus (`tenue.ts`). La consigne couvre toujours la poitrine et les hanches. */
export const PEU_VETU: Record<Corps, string | null> = { nude: "simple linen wrap around the chest and hips, bare arms", barely: "simple linen wrap around the chest and hips, bare arms", light: null, covered: null, head_to_toe: null };
