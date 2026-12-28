import { describe, expect, it } from "vitest";
import { BRIGANDS, compositionDeRencontre, difficulteTiree, distanceDeRencontre, MAX_CREATURES } from "./rencontre";
import { betesDeLaRoute, type PaysDesBetes } from "../nature/betes";
import { ANIMALS } from "../nature/catalogue";
import { climateOf, DEFAULT_WORLD_CLIMATE } from "../weather/climate";
import { BIOMES, type Biome } from "../worldgen/biomes";

/** La table du Guide du maître 2024 pour les premiers niveaux (budget de PX par personnage). */
const TABLE = [
  { level: 1, low: 50, moderate: 75, high: 100 },
  { level: 2, low: 100, moderate: 150, high: 200 },
  { level: 3, low: 150, moderate: 225, high: 400 },
  { level: 5, low: 500, moderate: 750, high: 1100 },
];

const pays = (biome: Biome, relief: PaysDesBetes["relief"] = []): PaysDesBetes => ({ biome, relief, climat: climateOf({ biome }, DEFAULT_WORLD_CLIMATE) });
/** V4-78 : les bêtes de la contrée, au lieu d'une liste par terrain. */
const betes = (biome: Biome, relief?: PaysDesBetes["relief"]) => betesDeLaRoute(pays(biome, relief));

describe("rencontres hostiles de la route (V3.2-227)", () => {
  it("chaque biome a sa faune", () => {
    for (const b of BIOMES) if (b !== "marine") expect(betes(b, b === "glacier" ? ["coast"] : []).length, b).toBeGreaterThan(2);
  });

  it("V4-78 : sur cent tirages en forêt tropicale humide, aucune bête de la taïga", () => {
    const deLaTaiga = new Set(ANIMALS.filter((a) => a.biomes.includes("taiga") && !a.biomes.includes("tropical_rainforest")).map((a) => a.key));
    const vues = new Set<string>();
    for (let seed = 0; seed < 100; seed++) {
      const tirage = compositionDeRencontre({ genre: "bete", betes: betes("tropical_rainforest"), levels: [3], danger: "normal", seed, table: TABLE });
      expect(tirage.length).toBeGreaterThan(0);
      for (const c of tirage) vues.add(c.espece!);
    }
    expect([...vues].filter((k) => deLaTaiga.has(k))).toEqual([]);
    expect(vues.size).toBeGreaterThan(5);
  });

  it("un personnage de niveau 1 ne croise jamais plus que le budget « élevé »", () => {
    for (let seed = 0; seed < 500; seed++) {
      const tirage = compositionDeRencontre({ genre: "bete", betes: betes("temperate_deciduous_forest"), levels: [1], danger: "perilous", seed, table: TABLE });
      expect(tirage.reduce((n, c) => n + c.xp, 0)).toBeLessThanOrEqual(100);
    }
  });

  it("une bête vient avec les siens, une seule espèce ; au plus huit", () => {
    for (let seed = 0; seed < 200; seed++) {
      const tirage = compositionDeRencontre({ genre: "bete", betes: betes("grassland"), levels: [5], danger: "perilous", seed, table: TABLE });
      expect(new Set(tirage.map((c) => c.key)).size).toBeLessThanOrEqual(1);
      expect(tirage.length).toBeLessThanOrEqual(MAX_CREATURES);
    }
  });

  it("des brigands sont des brigands, numérotés quand ils sont plusieurs", () => {
    const tirage = compositionDeRencontre({ genre: "brigands", levels: [3], danger: "normal", seed: 4, table: TABLE });
    expect(tirage.length).toBeGreaterThan(0);
    for (const c of tirage) expect(BRIGANDS.some((b) => b.key === c.key)).toBe(true);
    if (tirage.filter((c) => c.key === "bandit").length > 1) expect(tirage.some((c) => c.label === "Brigand 2")).toBe(true);
  });

  it("la même rencontre se rejoue à l'identique ; sans table, aucune", () => {
    const a = compositionDeRencontre({ genre: "bete", betes: betes("wetland"), levels: [2], danger: "normal", seed: 77, table: TABLE });
    expect(compositionDeRencontre({ genre: "bete", betes: betes("wetland"), levels: [2], danger: "normal", seed: 77, table: TABLE })).toEqual(a);
    expect(compositionDeRencontre({ genre: "bete", betes: betes("wetland"), levels: [2], danger: "normal", seed: 77, table: null })).toEqual([]);
    expect(compositionDeRencontre({ genre: "bete", betes: betes("wetland"), levels: [12], danger: "normal", seed: 77, table: TABLE })).toEqual([]);
  });

  it("Paisible tire rarement au-delà du faible", () => {
    const fortes = Array.from({ length: 1000 }, (_, s) => difficulteTiree("calm", s)).filter((d) => d === "high");
    expect(fortes).toEqual([]);
  });

  it("la distance suit les dés du SRD : 2d8 × 10 pieds en forêt", () => {
    for (let seed = 0; seed < 100; seed++) {
      const m = distanceDeRencontre("forest", seed);
      expect(m).toBeGreaterThanOrEqual(6);
      expect(m).toBeLessThanOrEqual(48);
    }
  });

  it("V4-240 : une menace n'envoie que ses créatures, dans le budget ; sans créature, rien", () => {
    const menace = [{ key: "skeleton", xp: 50, nom: "Squelette" }, { key: "zombie", xp: 50, nom: "Zombie" }, { key: "ghoul", xp: 200, nom: "Goule" }];
    for (let seed = 0; seed < 100; seed++) {
      const tirage = compositionDeRencontre({ genre: "menace", menace, levels: [1], danger: "perilous", seed, table: TABLE });
      expect(tirage.length).toBeGreaterThan(0);
      expect(tirage.every((c) => c.key === "skeleton" || c.key === "zombie")).toBe(true);
    }
    expect(compositionDeRencontre({ genre: "menace", levels: [1], danger: "perilous", seed: 1, table: TABLE })).toEqual([]);
  });
});
