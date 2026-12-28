import type { Biome } from "../worldgen/biomes";

/**
 * V4-84 (specs/economie-des-denrees.md §3, docs/economie/denrees.md) — les
 * familles de denrées et ce que chaque biome en produit. Ce sont des tables
 * de conception du jeu, relues par l'auteur le 9 décembre 2026 (V4-83), pas
 * du contenu de règles : elles vivent dans le code, comme le climat des
 * biomes de la simulation.
 */

/** La liste fermée des familles (spec §3), `drugs` ajoutée le 21 décembre (V4-213). */
export const FAMILLES_DE_DENREES = [
  "grain",
  "meat",
  "fish",
  "produce",
  "salt",
  "spices",
  "drink",
  "timber",
  "stone",
  "iron",
  "precious",
  "cloth",
  "craft",
  "luxury",
  "livestock",
  "remedies",
  "drugs",
] as const;
export type FamilleDeDenree = (typeof FAMILLES_DE_DENREES)[number];

/** « de » + la famille, pour finir une phrase : « manque de sel », « regorge d'épices » ; puis avec l'article : « l'essentiel du sel ». */
export const DE_LA_FAMILLE: Readonly<Record<FamilleDeDenree, readonly [string, string]>> = {
  grain: ["de grain", "du grain"],
  meat: ["de viande", "de la viande"],
  fish: ["de poisson", "du poisson"],
  produce: ["de fruits et de légumes", "des fruits et légumes"],
  salt: ["de sel", "du sel"],
  spices: ["d'épices", "des épices"],
  drink: ["de boissons", "des boissons"],
  timber: ["de bois", "du bois"],
  stone: ["de pierre", "de la pierre"],
  iron: ["de fer", "du fer"],
  precious: ["de métaux précieux", "des métaux précieux"],
  cloth: ["d'étoffes et de cuir", "des étoffes et du cuir"],
  craft: ["d'ouvrages fins", "des ouvrages fins"],
  luxury: ["de produits de luxe", "des produits de luxe"],
  livestock: ["de bêtes", "des bêtes"],
  remedies: ["de remèdes", "des remèdes"],
  drugs: ["de drogues", "des drogues"],
};

/** La famille seule, pour une liste : « Sel », « Fruits et légumes ». */
export function nomDeLaFamille(f: FamilleDeDenree): string {
  const nom = DE_LA_FAMILLE[f][1].replace(/^(?:du |des |de la |de l')/, "");
  return nom.charAt(0).toUpperCase() + nom.slice(1);
}

/** Les familles qui lisent les réserves de la nature (spec §3, `specs/faune-et-flore.md` §4). */
export const FAMILLES_SAUVAGES: ReadonlySet<FamilleDeDenree> = new Set(["meat", "fish", "produce", "spices", "timber", "remedies"]);

/** Les familles qui se mangent : la famine les fait tomber. */
export const FAMILLES_NOURRICIERES: ReadonlySet<FamilleDeDenree> = new Set(["grain", "meat", "fish", "produce"]);

/** Les cinq niveaux d'abondance, du plus maigre au plus riche (spec §4). */
export const NIVEAUX_D_ABONDANCE = ["penurie", "rare", "ordinaire", "abondant", "surabondant"] as const;
export type NiveauDAbondance = (typeof NIVEAUX_D_ABONDANCE)[number];

type Ligne = readonly [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];
/** Ordre des colonnes de `denrees.md` §2 (seize familles, sans `drugs`). */
const COLONNES: readonly FamilleDeDenree[] = FAMILLES_DE_DENREES.slice(0, 16);

/** `docs/economie/denrees.md` §2, recopiée telle quelle : de 0 (rien) à 4 (beaucoup). */
const TABLE: Readonly<Record<Biome, Ligne>> = {
  marine: [1, 1, 4, 1, 4, 0, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1],
  hot_desert: [1, 1, 0, 2, 3, 2, 0, 0, 2, 1, 2, 1, 1, 2, 2, 1],
  cold_desert: [1, 2, 0, 1, 2, 1, 0, 0, 2, 2, 2, 2, 1, 1, 3, 1],
  savanna: [2, 3, 1, 2, 1, 2, 1, 1, 1, 1, 2, 2, 1, 2, 3, 2],
  grassland: [4, 3, 1, 3, 0, 1, 3, 1, 1, 1, 0, 3, 2, 1, 4, 2],
  tropical_seasonal_forest: [3, 2, 2, 3, 0, 4, 2, 4, 1, 1, 2, 3, 2, 3, 2, 3],
  temperate_deciduous_forest: [3, 3, 2, 3, 0, 1, 3, 4, 2, 2, 1, 2, 3, 1, 3, 3],
  tropical_rainforest: [2, 2, 3, 4, 0, 4, 1, 4, 0, 0, 2, 1, 1, 3, 1, 4],
  temperate_rainforest: [2, 2, 4, 2, 0, 0, 2, 4, 1, 1, 1, 1, 2, 0, 2, 2],
  taiga: [1, 3, 3, 1, 0, 0, 1, 4, 1, 2, 1, 3, 1, 1, 1, 2],
  tundra: [0, 2, 2, 0, 0, 0, 0, 0, 1, 1, 1, 2, 0, 1, 2, 1],
  glacier: [0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
  wetland: [2, 1, 4, 2, 1, 1, 1, 2, 0, 1, 0, 2, 1, 0, 1, 3],
};

/**
 * V4-217 (docs/economie/substances.md) — ce qu'un biome donne de drogues : 3 ou
 * 4 là où pousse une plante de grande culture (le pavot des prairies et des
 * steppes, la coca et le bétel des forêts humides, le tabac et le khat des
 * tropiques secs), 1 ou 2 là où il n'y a que des plantes sauvages, 0 ailleurs.
 * `substances.test.ts` vérifie que la table et la flore disent la même chose.
 */
export const DROGUES_DU_BIOME: Readonly<Record<Biome, number>> = {
  marine: 0,
  hot_desert: 2,
  cold_desert: 4,
  savanna: 3,
  grassland: 3,
  tropical_seasonal_forest: 3,
  temperate_deciduous_forest: 1,
  tropical_rainforest: 4,
  temperate_rainforest: 1,
  taiga: 1,
  tundra: 0,
  glacier: 0,
  wetland: 0,
};

/**
 * Ce que la campagne d'une ville de ce biome produit de chaque famille, de 0
 * à 4, avant le relief, la ville et le commerce.
 *
 * `drugs` n'a pas de colonne dans `denrees.md` : elle suit les plantes du
 * catalogue de la nature (`DROGUES_DU_BIOME`).
 */
export function productionDuBiome(biome: Biome): Record<FamilleDeDenree, number> {
  const ligne = TABLE[biome];
  const out = {} as Record<FamilleDeDenree, number>;
  COLONNES.forEach((f, k) => {
    out[f] = ligne[k];
  });
  out.drugs = DROGUES_DU_BIOME[biome];
  return out;
}

/**
 * Le relief d'une ville, d'après son altitude. Les seuils sont ceux du voyage
 * (`HILL_HEIGHT` 50 et `MOUNTAIN_HEIGHT` 67 sur l'échelle d'Azgaar), passés en
 * mètres par la formule de l'import (`(h − 18)²`) : 1 000 m et 2 400 m.
 */
export const COLLINES_M = 1_000;
export const MONTAGNE_M = 2_400;
export type Relief = "plaine" | "collines" | "montagne";

export function reliefDe(altitudeM: number | undefined): Relief {
  if (altitudeM !== undefined && altitudeM >= MONTAGNE_M) return "montagne";
  if (altitudeM !== undefined && altitudeM >= COLLINES_M) return "collines";
  return "plaine";
}

/** Les corrections du relief de `denrees.md` §2, sur une ligne de production (pur, rend une copie). */
export function corrigerDuRelief(
  prod: Readonly<Record<FamilleDeDenree, number>>,
  lieu: { relief: Relief; cotiere: boolean; fleuve: boolean; desert: boolean },
): Record<FamilleDeDenree, number> {
  const p = { ...prod };
  if (lieu.cotiere) {
    p.fish = Math.max(p.fish, 3);
    p.salt = Math.max(p.salt, 3);
  }
  if (lieu.fleuve) {
    p.fish += 1;
    p.grain += 1;
    if (lieu.desert) p.produce += 1;
  }
  if (lieu.relief === "collines") {
    p.stone += 1;
    p.iron += 1;
    p.drink += 1;
    p.livestock += 1;
  } else if (lieu.relief === "montagne") {
    p.stone += 2;
    p.iron += 2;
    p.precious += 1;
    p.grain -= 2;
    p.produce -= 1;
  }
  for (const f of FAMILLES_DE_DENREES) p[f] = Math.min(4, Math.max(0, p[f]));
  return p;
}

/**
 * Les biens d'une carte d'Azgaar et leur famille (`denrees.md` §7). Un bien
 * que la table ne connaît pas est ignoré, sans erreur ; « Slaves » n'entre
 * dans aucune famille (décision de mœurs laissée à l'auteur).
 */
export const FAMILLE_DES_BIENS_D_AZGAAR: Readonly<Record<string, FamilleDeDenree>> = Object.fromEntries(
  (
    [
      ["grain", ["Grain"]],
      ["meat", ["Game", "Blubber", "Cheese", "Candles"]],
      ["fish", ["Fish"]],
      ["produce", ["Olives", "Honey", "Dates", "Sugar", "Oil", "Vinegar"]],
      ["salt", ["Salt", "Preserved food"]],
      ["spices", ["Spices", "Incense", "Tobacco"]],
      ["drink", ["Wine", "Tea", "Beer", "Liquor"]],
      ["timber", ["Wood", "Mahogany", "Tar", "Barrels", "Boats"]],
      ["stone", ["Stone", "Marble", "Clay", "White sand"]],
      ["iron", ["Iron", "Copper", "Tin", "Bronze", "Coal", "Tools", "Arms", "Artillery"]],
      ["precious", ["Silver", "Gold", "Gemstones", "Pearls", "Amber", "Ivory", "Jewelry", "Coins"]],
      ["cloth", ["Hemp", "Wool", "Furs", "Leather", "Cloth", "Ropes", "Sails", "Boots", "Tack"]],
      ["craft", ["Ceramics", "Glass", "Paper", "Ink", "Books", "Gunpowder", "Saltpeter"]],
      ["luxury", ["Silk", "Dyes", "Garments", "Perfume", "Soap"]],
      ["livestock", ["Cattle", "Horses", "Camels"]],
    ] as const
  ).flatMap(([famille, biens]) => biens.map((b) => [b, famille] as const)),
);

/**
 * Où une denrée nommée se produit (spec §3.1, `denrees.md` §5) : une zone
 * (biomes, côte, relief) où elle est commune, et parfois quelques villes ou
 * une région tirées à graine fixe par monde, où elle fait la réputation du
 * lieu.
 */
export interface DenreeNommee {
  cle: string;
  famille: FamilleDeDenree;
  /** Les lieux où elle est commune : un de ces biomes, ou la côte, ou un de ces reliefs ; rien : seulement là où elle est tirée. */
  biomes: readonly Biome[];
  cote?: boolean;
  reliefs?: readonly Relief[];
  /**
   * Des villes tirées par monde parmi celles d'un de ces biomes (tous si vide)
   * et d'un de ces reliefs ; `region` : toute leur région en produit. Un monde
   * sans ce relief tire parmi les seuls biomes (s'il y en a) : chaque monde a
   * son vin réputé, même sans collines.
   */
  tirage?: { combien: readonly [number, number]; biomes: readonly Biome[]; reliefs?: readonly Relief[]; region?: boolean };
  /** Le besoin d'une ville : 2 pour ce dont tout le monde a besoin, 1 pour ce que peu cherchent. */
  besoin: number;
  /**
   * La denrée est la famille même (le sel, le fer) : là où la table de
   * production en donne plus que la zone, la table l'emporte. Sans cela, le
   * fer nommé manquerait partout où le fer de la famille est ordinaire.
   */
  suitLaFamille?: boolean;
}

const TEMPERE: readonly Biome[] = ["grassland", "temperate_deciduous_forest"];
const TROPIQUES: readonly Biome[] = ["tropical_seasonal_forest", "tropical_rainforest"];

/** Les dix denrées nommées gardées par l'auteur le 9 décembre 2026, et l'opium (V4-217), qui suit le pavot ; leurs clés sont génériques, chaque monde leur donnera un nom. */
export const DENREES_NOMMEES: readonly DenreeNommee[] = [
  { cle: "sel", famille: "salt", biomes: ["hot_desert", "cold_desert"], cote: true, tirage: { combien: [1, 3], biomes: [], reliefs: ["montagne"] }, besoin: 2, suitLaFamille: true },
  { cle: "fer", famille: "iron", biomes: [], reliefs: ["montagne", "collines"], tirage: { combien: [2, 4], biomes: [], reliefs: ["montagne", "collines"] }, besoin: 2, suitLaFamille: true },
  { cle: "vin_repute", famille: "drink", biomes: [], tirage: { combien: [1, 3], biomes: TEMPERE, reliefs: ["collines"] }, besoin: 1 },
  { cle: "epice_rare", famille: "spices", biomes: [], tirage: { combien: [1, 1], biomes: TROPIQUES, region: true }, besoin: 1 },
  { cle: "soie", famille: "luxury", biomes: ["temperate_deciduous_forest", "tropical_seasonal_forest"], besoin: 1 },
  { cle: "fourrures", famille: "cloth", biomes: ["taiga", "tundra"], besoin: 1 },
  { cle: "ivoire", famille: "precious", biomes: ["savanna", "tundra"], besoin: 1 },
  { cle: "encens", famille: "spices", biomes: ["hot_desert"], reliefs: ["collines"], besoin: 1 },
  { cle: "teinture_rare", famille: "luxury", biomes: [], tirage: { combien: [1, 1], biomes: ["marine", ...TROPIQUES], region: true }, besoin: 1 },
  { cle: "chevaux", famille: "livestock", biomes: ["grassland", "cold_desert"], besoin: 1 },
  { cle: "opium", famille: "drugs", biomes: ["grassland", "cold_desert"], besoin: 2 },
];
