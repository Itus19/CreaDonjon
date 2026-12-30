import { describe, expect, it } from "vitest";
import { DEFAULT_GENERATED_WORLD_BLOCK_DATA, zGeneratedWorldBlockData, type GeneratedWorldBlockData } from "../schemas/blocks/generatedWorld";
import { assemblerLeMonde, mondeBrutDesBlocs, rangerLeMonde } from "./rangementDuMonde";

/** V4-285 — le monde généré rangé en trois blocs, par rythme d'écriture. */
const ancien: GeneratedWorldBlockData = {
  ...DEFAULT_GENERATED_WORLD_BLOCK_DATA,
  places: [{ siteId: "lieu", entity: { kind: "entity", id: "e1" } }],
  roads: [{ key: "a|b|route", entity: { kind: "entity", id: "e2" } }],
  history: { present: { year: 12 } } as unknown as GeneratedWorldBlockData["history"],
  simulation: { derniereAnnee: 12 } as unknown as GeneratedWorldBlockData["simulation"],
};

describe("V4-285 — ranger le monde par rythme", () => {
  it("la carte garde le monde et l'histoire sans son présent ; les pages et la saison partent à part", () => {
    const r = rangerLeMonde(ancien);
    expect(r.carte.places).toEqual([]);
    expect(r.carte.factions).toEqual([]);
    expect(r.carte).not.toHaveProperty("simulation");
    expect(r.carte.history).not.toHaveProperty("present");
    expect(r.pages.places).toEqual(ancien.places);
    expect(r.pages.roads).toEqual(ancien.roads);
    expect(r.saison.present).toEqual({ year: 12 });
    expect(r.saison.simulation).toEqual({ derniereAnnee: 12 });
  });

  it("rangé puis rassemblé : le même monde", () => {
    expect(assemblerLeMonde(rangerLeMonde(ancien))).toEqual(ancien);
  });

  it("un monde rangé à l'ancienne (sans pages ni saison) se lit tel quel", () => {
    expect(assemblerLeMonde({ carte: ancien, pages: null, saison: null })).toEqual(ancien);
  });

  it("la carte rangée passe le schéma de toujours", () => {
    expect(zGeneratedWorldBlockData.safeParse(rangerLeMonde(DEFAULT_GENERATED_WORLD_BLOCK_DATA).carte).success).toBe(true);
  });

  it("une fois rangé, ce que l'ancien bloc garderait encore ne compte plus : pages et saison font foi", () => {
    const r = rangerLeMonde(ancien);
    const lu = assemblerLeMonde({ carte: { ...r.carte, places: [] }, pages: { ...r.pages, places: [] }, saison: { ...r.saison, simulation: undefined } });
    expect(lu.places).toEqual([]);
    expect(lu.simulation).toBeUndefined();
  });
});

describe("V4-285 — le monde brut des lignes", () => {
  it("rassemble les trois blocs, ou rend la carte seule d'un monde à l'ancienne", () => {
    const r = rangerLeMonde(ancien);
    expect(mondeBrutDesBlocs([{ block_type: "generated_world", data: r.carte }, { block_type: "world_pages", data: r.pages }, { block_type: "world_season", data: r.saison }])).toEqual(ancien);
    expect(mondeBrutDesBlocs([{ block_type: "generated_world", data: ancien }])).toEqual(ancien);
    expect(mondeBrutDesBlocs([])).toBeUndefined();
  });
});
