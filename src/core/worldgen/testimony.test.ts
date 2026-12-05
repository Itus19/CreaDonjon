import { describe, expect, it } from "vitest";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { notablesOfCity } from "../intrigues/notables";
import { absentsDeLaVille, figuresPubliques, segmentDeTemoignage, validerTemoignage } from "./testimony";

const ville: SettlementBlockData = { __v: 1, seed: 5, population: 9000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [] };
const notables = notablesOfCity(ville, "ville-1").people;

describe("les personnalités publiques (V3.2-38)", () => {
  it("le noble et le prêtre de la ville, toujours les mêmes", () => {
    const figures = figuresPubliques(notables);
    expect(figures.map((f) => f.archetype)).toEqual(["noble", "pretre"]);
    expect(figuresPubliques(notablesOfCity(ville, "ville-1").people)).toEqual(figures);
  });
});

describe("les absents dont on peut parler", () => {
  it("les notables de la ville, sous leur page quand elle existe, jamais les présents", () => {
    const pages = new Map([[notables[1]!.id, "ent-marchand"]]);
    const absents = absentsDeLaVille({ notables, pages, presents: new Set(["ent-marchand"]) });
    expect(absents.some((a) => a.id === "ent-marchand")).toBe(false);
    expect(absents.some((a) => a.id === notables[0]!.id && a.label.startsWith("noble"))).toBe(true);
    const sansPresent = absentsDeLaVille({ notables, pages, presents: new Set() });
    expect(sansPresent.find((a) => a.notableId === notables[1]!.id)?.id).toBe("ent-marchand");
  });
});

describe("le témoignage", () => {
  const absents = absentsDeLaVille({ notables, pages: new Map(), presents: new Set() });
  const ctx = { informants: ["mabelle"], absents };

  it("un présent parle d'un absent connu : accepté", () => {
    const v = validerTemoignage({ informant_id: "mabelle", about_id: notables[3]!.id, claim: "il boit au Chaudron tous les soirs" }, ctx);
    expect(v.ok).toBe(true);
  });

  it("un informateur absent, ou un absent inventé : refusé", () => {
    expect(validerTemoignage({ informant_id: "inconnu", about_id: notables[3]!.id, claim: "x" }, ctx)).toEqual({ ok: false, raison: "informateur_inconnu" });
    expect(validerTemoignage({ informant_id: "mabelle", about_id: "notable:ailleurs:9", claim: "x" }, ctx)).toEqual({ ok: false, raison: "absent_inconnu" });
  });

  it("se note comme un témoignage attribué, jamais comme un fait", () => {
    expect(segmentDeTemoignage("Mabelle", "il boit au Chaudron")).toBe("Selon Mabelle : « il boit au Chaudron »");
  });
});
