import { describe, expect, it } from "vitest";
import { BRIGANDS, compositionDeRencontre, difficulteTiree, distanceDeRencontre, FAUNE, MAX_CREATURES } from "./rencontre";
import { TRAVEL_TERRAINS } from "./terrain";

/** La table du Guide du maître 2024 pour les premiers niveaux (budget de PX par personnage). */
const TABLE = [
  { level: 1, low: 50, moderate: 75, high: 100 },
  { level: 2, low: 100, moderate: 150, high: 200 },
  { level: 3, low: 150, moderate: 225, high: 400 },
  { level: 5, low: 500, moderate: 750, high: 1100 },
];

describe("rencontres hostiles de la route (V3.2-227)", () => {
  it("chaque terrain a sa faune", () => {
    for (const t of TRAVEL_TERRAINS) expect(FAUNE[t].length).toBeGreaterThan(2);
  });

  it("un personnage de niveau 1 ne croise jamais plus que le budget « élevé »", () => {
    for (let seed = 0; seed < 500; seed++) {
      const tirage = compositionDeRencontre({ genre: "bete", terrain: "forest", levels: [1], danger: "perilous", seed, table: TABLE });
      expect(tirage.reduce((n, c) => n + c.xp, 0)).toBeLessThanOrEqual(100);
    }
  });

  it("une bête vient avec les siens, une seule espèce ; au plus huit", () => {
    for (let seed = 0; seed < 200; seed++) {
      const tirage = compositionDeRencontre({ genre: "bete", terrain: "grassland", levels: [5], danger: "perilous", seed, table: TABLE });
      expect(new Set(tirage.map((c) => c.key)).size).toBeLessThanOrEqual(1);
      expect(tirage.length).toBeLessThanOrEqual(MAX_CREATURES);
    }
  });

  it("des brigands sont des brigands, numérotés quand ils sont plusieurs", () => {
    const tirage = compositionDeRencontre({ genre: "brigands", terrain: "mountain", levels: [3], danger: "normal", seed: 4, table: TABLE });
    expect(tirage.length).toBeGreaterThan(0);
    for (const c of tirage) expect(BRIGANDS.some((b) => b.key === c.key)).toBe(true);
    if (tirage.filter((c) => c.key === "bandit").length > 1) expect(tirage.some((c) => c.label === "Brigand 2")).toBe(true);
  });

  it("la même rencontre se rejoue à l'identique ; sans table, aucune", () => {
    const a = compositionDeRencontre({ genre: "bete", terrain: "swamp", levels: [2], danger: "normal", seed: 77, table: TABLE });
    expect(compositionDeRencontre({ genre: "bete", terrain: "swamp", levels: [2], danger: "normal", seed: 77, table: TABLE })).toEqual(a);
    expect(compositionDeRencontre({ genre: "bete", terrain: "swamp", levels: [2], danger: "normal", seed: 77, table: null })).toEqual([]);
    expect(compositionDeRencontre({ genre: "bete", terrain: "swamp", levels: [12], danger: "normal", seed: 77, table: TABLE })).toEqual([]);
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
      const tirage = compositionDeRencontre({ genre: "menace", menace, terrain: "forest", levels: [1], danger: "perilous", seed, table: TABLE });
      expect(tirage.length).toBeGreaterThan(0);
      expect(tirage.every((c) => c.key === "skeleton" || c.key === "zombie")).toBe(true);
    }
    expect(compositionDeRencontre({ genre: "menace", terrain: "forest", levels: [1], danger: "perilous", seed: 1, table: TABLE })).toEqual([]);
  });
});
