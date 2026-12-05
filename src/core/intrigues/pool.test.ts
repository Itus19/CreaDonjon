import { describe, expect, it } from "vitest";
import { archetypesOfSheets, placesOfCity, poolFromWiki } from "./pool";
import { zPersonalityBlockData } from "../schemas/blocks/personality";

const EDGES = [
  { source_entity_id: "auberge", target_entity_id: "ville" },
  { source_entity_id: "cave", target_entity_id: "auberge" },
  { source_entity_id: "ailleurs", target_entity_id: "royaume" },
];

describe("placesOfCity", () => {
  it("suit part_of vers le bas, sans remonter ni s'égarer", () => {
    expect([...placesOfCity("ville", EDGES)].sort()).toEqual(["auberge", "cave", "ville"]);
  });
});

describe("poolFromWiki", () => {
  const personnalite = zPersonalityBlockData.parse({ __v: 1, poles: [{ key: "curiosity_caution", value: -40 }], motive: "comfort" });
  const pool = poolFromWiki({
    siteId: "ville",
    placeIds: placesOfCity("ville", EDGES),
    relations: [
      { source: "mabelle", type: "works_at", target: "auberge" },
      { source: "garin", type: "located_in", target: "cave" },
      { source: "loin", type: "works_at", target: "ailleurs" },
      { source: "mabelle", type: "hates", target: "garin" },
      { source: "mabelle", type: "hates", target: "loin" },
    ],
    personalities: new Map([["mabelle", personnalite]]),
    playerId: "pj",
    regime: null,
  });

  it("prend les gens des lieux de la ville et le personnage joué", () => {
    expect(pool.people.map((p) => p.id)).toEqual(["garin", "mabelle", "pj"]);
    expect(pool.people.find((p) => p.id === "pj")!.isPlayer).toBe(true);
  });

  it("lit le motif et les pôles", () => {
    const mabelle = pool.people.find((p) => p.id === "mabelle")!;
    expect(mabelle.motive).toBe("comfort");
    expect(mabelle.poles).toEqual({ curiosity_caution: -40 });
  });

  it("ne garde que les relations entre gens du vivier, hors liens de lieu", () => {
    expect(pool.relations).toEqual([{ from: "mabelle", type: "hates", to: "garin" }]);
  });
});

describe("archetypesOfSheets", () => {
  const entree = (label: string, value: string) => ({ label, value });

  it("un PNJ écrit à la main tient l'archétype de son métier ; le choix à la main l'emporte ; sans métier, rien", () => {
    const main = zPersonalityBlockData.parse({ __v: 1, poles: [], motive: null, routine: "malfrat" });
    const out = archetypesOfSheets(
      ["greta", "faux", "muet"],
      new Map([["faux", main]]),
      new Map([
        ["greta", [entree("Métier", "Aubergiste")]],
        ["faux", [entree("Métier", "Aubergiste")]],
      ]),
    );
    expect(out.get("greta")).toBe("personnel_de_lieu");
    expect(out.get("faux")).toBe("malfrat");
    expect(out.has("muet")).toBe(false);
  });
});
