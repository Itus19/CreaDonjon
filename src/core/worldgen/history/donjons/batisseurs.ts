import type { GenreDeLieu } from "../lieuxAventure";
import type { Occupant } from "../pagesDesLieux";

/**
 * V4-356 (`specs/histoire-du-monde.md` §32.3) — les vingt bâtisseurs de salle,
 * fermés, et ce qu'une salle garde de la chute du lieu et de qui l'occupe.
 * Des données : les phrases vivent dans `src/i18n/donjonsFr.ts`, et le plan de
 * chaque salle est un gabarit de `SPACE_TEMPLATES` (ADR 0132). Module PUR.
 */

export const BATISSEURS = [
  "corridor", "stair", "guard_room", "store", "chapel", "crypt", "well", "collapse", "flooded", "nest",
  "cell", "barracks", "forge", "archive", "kitchen", "great_hall", "vault", "shaft", "gallery", "sanctum",
] as const;
export type Batisseur = (typeof BATISSEURS)[number];

interface BatisseurDef {
  /** Les genres qui le prennent ; `tous` : tout lieu profond. */
  genres: readonly GenreDeLieu[] | "tous";
  /** Le gabarit du plan. */
  plan: "crypte" | "galerie" | "salle-ruinee";
  /** Au plus tant dans un niveau : autant de noms différents dans `donjonsFr.ts`. */
  max: number;
  /** On y a gravé quelque chose, dans la langue de qui a bâti. */
  grave?: true;
}

/** Un camp et un village ne descendent que si le MJ l'écrit (V4-359) : des caves et des galeries. */
export const BATISSEURS_DEF: Readonly<Record<Batisseur, BatisseurDef>> = {
  corridor: { genres: "tous", plan: "galerie", max: 3 },
  // L'escalier et le fond ne se tirent pas : le graphe dit où ils sont.
  stair: { genres: "tous", plan: "salle-ruinee", max: 1 },
  guard_room: { genres: ["forteresse", "tombeau", "temple"], plan: "salle-ruinee", max: 2 },
  store: { genres: "tous", plan: "salle-ruinee", max: 2 },
  chapel: { genres: ["temple", "tombeau", "lazaret", "forteresse"], plan: "salle-ruinee", max: 2, grave: true },
  crypt: { genres: ["tombeau", "temple"], plan: "crypte", max: 2, grave: true },
  well: { genres: ["forteresse", "ville_morte", "mine", "village"], plan: "salle-ruinee", max: 2 },
  collapse: { genres: ["mine", "ville_morte", "antre", "camp", "village"], plan: "galerie", max: 2 },
  flooded: { genres: ["mine", "ville_morte", "village"], plan: "galerie", max: 2 },
  nest: { genres: ["antre"], plan: "galerie", max: 2 },
  cell: { genres: ["forteresse", "temple", "camp"], plan: "crypte", max: 2 },
  barracks: { genres: ["forteresse", "lazaret", "mine", "camp"], plan: "salle-ruinee", max: 2 },
  forge: { genres: ["forteresse", "mine", "ville_morte"], plan: "salle-ruinee", max: 2 },
  archive: { genres: ["temple", "forteresse", "ville_morte"], plan: "salle-ruinee", max: 2, grave: true },
  kitchen: { genres: ["forteresse", "lazaret", "temple", "village"], plan: "salle-ruinee", max: 2 },
  great_hall: { genres: ["forteresse", "ville_morte", "antre"], plan: "salle-ruinee", max: 2 },
  vault: { genres: ["forteresse", "tombeau", "ville_morte", "village"], plan: "crypte", max: 2 },
  shaft: { genres: ["mine"], plan: "galerie", max: 2 },
  gallery: { genres: ["mine", "camp"], plan: "galerie", max: 2 },
  sanctum: { genres: "tous", plan: "crypte", max: 1, grave: true },
};

/** Les bâtisseurs qu'un niveau de ce lieu peut tirer ; `habite` : des monstres y ont leur nid. */
export const batisseursDuGenre = (genre: GenreDeLieu, habite: boolean): Batisseur[] =>
  BATISSEURS.filter((b) => {
    if (b === "stair" || b === "sanctum") return false;
    const { genres } = BATISSEURS_DEF[b];
    return genres === "tous" || genres.includes(genre) || (b === "nest" && habite);
  });

/** Les salles faites pour le plus grand danger d'un niveau, et pour ce qu'on y gagne ; à défaut, n'importe laquelle. */
export const POUR_LE_SOMMET: ReadonlySet<Batisseur> = new Set(["great_hall", "nest", "chapel", "crypt", "barracks", "gallery", "collapse"]);
export const POUR_LA_PRISE: ReadonlySet<Batisseur> = new Set(["vault", "crypt", "archive", "store", "shaft", "well", "nest"]);

/** Pourquoi le lieu est tombé, lu sur son fait de naissance. */
export const CHUTES = ["epidemic", "siege", "closure", "schism", "extinction", "revolt", "power", "spell", "scourge", "decline"] as const;
export type Chute = (typeof CHUTES)[number];

const CHUTE_DU_FAIT: Readonly<Record<string, Chute>> = {
  epidemic: "epidemic",
  war: "siege", war_end: "siege", town_taken: "siege",
  economic_era: "closure",
  schism: "schism", state_religion: "schism",
  state_fall: "extinction",
  uprising: "revolt", tax_revolt: "revolt", servile_revolt: "revolt",
  power_end: "power", power_rise: "power",
  magic_disaster: "spell",
  climate_era: "scourge",
};

/** `cause` : celle que le résumé donne à une ville désertée. */
export function chuteDuFait(genreDuFait: string, cause: string | null): Chute {
  if (genreDuFait !== "ruin") return CHUTE_DU_FAIT[genreDuFait] ?? "scourge";
  if (cause === null || cause === "declin") return "decline";
  return CHUTE_DU_FAIT[cause] ?? (cause === "guerre" ? "siege" : "scourge");
}

/** Ce que la chute a laissé dans les salles, par bâtisseur ; ailleurs, rien ne s'en voit. */
export const TRACES_DE_LA_CHUTE = {
  beds_and_bodies: ["barracks", "chapel", "great_hall", "cell"],
  chalked_walls: ["corridor", "kitchen", "store"],
  barricade: ["corridor", "guard_room", "stair", "great_hall"],
  empty_stores: ["store", "kitchen", "vault", "forge"],
  tools_left: ["gallery", "shaft", "forge", "store", "barracks"],
  hasty_props: ["corridor", "collapse", "flooded"],
  hammered_images: ["chapel", "sanctum", "corridor", "archive"],
  walled_niches: ["crypt", "cell", "guard_room"],
  sealed_slabs: ["crypt", "vault", "sanctum"],
  withered_wreaths: ["chapel", "corridor", "guard_room"],
  broken_chains: ["cell", "store", "barracks"],
  torched: ["great_hall", "archive", "corridor"],
  polished_stone: ["corridor", "nest", "great_hall", "sanctum"],
  fused_offerings: ["store", "collapse", "stair"],
  warped_stone: ["corridor", "well", "archive", "great_hall", "sanctum"],
  packed_in_haste: ["store", "kitchen", "barracks", "archive"],
  silt_and_cracks: ["corridor", "well", "collapse", "flooded"],
  stripped_bare: ["store", "forge", "great_hall", "kitchen", "vault"],
} as const satisfies Record<string, readonly Batisseur[]>;
export type TraceDeLaChute = keyof typeof TRACES_DE_LA_CHUTE;

export const TRACES_PAR_CHUTE: Readonly<Record<Chute, readonly TraceDeLaChute[]>> = {
  epidemic: ["beds_and_bodies", "chalked_walls"],
  siege: ["barricade", "empty_stores"],
  closure: ["tools_left", "hasty_props"],
  schism: ["hammered_images", "walled_niches"],
  extinction: ["sealed_slabs", "withered_wreaths"],
  revolt: ["broken_chains", "torched"],
  power: ["polished_stone", "fused_offerings"],
  spell: ["warped_stone"],
  scourge: ["packed_in_haste", "silt_and_cracks"],
  decline: ["stripped_bare"],
};

export const traceDeLaChute = (chute: Chute, b: Batisseur): TraceDeLaChute | null => TRACES_PAR_CHUTE[chute].find((t) => (TRACES_DE_LA_CHUTE[t] as readonly Batisseur[]).includes(b)) ?? null;

/** Ce que montre qui s'est installé : un signe au seuil, son gîte au sommet. */
export const SIGNES_DE_L_OCCUPANT: Readonly<Record<Exclude<Occupant, "personne">, { seuil: SigneDeLOccupant; sommet: SigneDeLOccupant }>> = {
  morts: { seuil: "scratched_door", sommet: "opened_graves" },
  monstres: { seuil: "gnawed_bones", sommet: "lair" },
  vases: { seuil: "eaten_stone", sommet: "slick_floor" },
  gardiens: { seuil: "swept_threshold", sommet: "worn_rounds" },
  brigands: { seuil: "barred_from_inside", sommet: "campfire" },
  adeptes: { seuil: "painted_signs", sommet: "fresh_candles" },
};
export const SIGNES = ["scratched_door", "opened_graves", "gnawed_bones", "lair", "eaten_stone", "slick_floor", "swept_threshold", "worn_rounds", "barred_from_inside", "campfire", "painted_signs", "fresh_candles"] as const;
export type SigneDeLOccupant = (typeof SIGNES)[number];
