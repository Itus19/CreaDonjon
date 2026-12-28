import { describe, expect, it } from "vitest";
import { DROGUES_DU_BIOME } from "../economie/familles";
import { BIOMES } from "../worldgen/biomes";
import { ANIMALS, PLANTS } from "./catalogue";
import { SUBSTANCES, biomesDeLaSubstance } from "./substances";

describe("le catalogue des substances (V4-217)", () => {
  it("n'a aucune clé en double, et chacune vient de quelque chose qui existe", () => {
    const cles = SUBSTANCES.map((s) => s.key);
    expect(new Set(cles).size).toBe(cles.length);
    const connues = new Set([...cles, ...PLANTS.map((p) => p.key), ...ANIMALS.map((a) => a.key)]);
    expect(SUBSTANCES.flatMap((s) => (s.from ?? []).filter((o) => !connues.has(o)))).toEqual([]);
  });

  it("une substance née de la terre a au moins un biome ; l'opium suit le pavot", () => {
    for (const s of SUBSTANCES) if (s.from) expect(biomesDeLaSubstance(s.key).size, s.key).toBeGreaterThan(0);
    expect([...biomesDeLaSubstance("opium")].sort()).toEqual(["cold_desert", "grassland"]);
  });

  it("chaque plante à usage de drogue est au catalogue des substances", () => {
    const sources = new Set(SUBSTANCES.flatMap((s) => s.from ?? []));
    expect(PLANTS.filter((p) => p.wild?.uses.includes("drug") || p.cultivated?.goods.includes("drugs")).map((p) => p.key).filter((k) => !sources.has(k))).toEqual([]);
  });

  it.each(BIOMES)("%s : la table de production dit la même chose que la flore", (biome) => {
    // Une culture dont la drogue est la première denrée : 3 ou 4 ; une plante sauvage, ou une culture d'abord cultivée pour autre chose : 1 ou 2.
    const culture = PLANTS.some((p) => p.cultivated?.goods[0] === "drugs" && p.cultivated.biomes.includes(biome));
    const autre = PLANTS.some((p) => (p.wild?.uses.includes("drug") && p.wild.biomes.includes(biome)) || (p.cultivated?.goods.includes("drugs") && p.cultivated.biomes.includes(biome)));
    const attendu = culture ? [3, 4] : autre ? [1, 2] : [0];
    expect(attendu).toContain(DROGUES_DU_BIOME[biome]);
  });

  it("ne porte ni effet, ni prix, ni degré de dépendance : ce sont des règles", () => {
    for (const s of SUBSTANCES) expect(Object.keys(s).filter((k) => !["key", "name", "kind", "family", "from", "taken", "workshop", "tints", "connoisseurs", "adultsOnly"].includes(k))).toEqual([]);
  });
});
