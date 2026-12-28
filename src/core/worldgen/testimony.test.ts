import { describe, expect, it } from "vitest";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { notablesOfCity } from "../intrigues/notables";
import { absentsDeLaVille, figuresPubliques, rattachesALaVille, segmentDeTemoignage, validerTemoignage } from "./testimony";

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

describe("les personnages du wiki parmi les absents", () => {
  const wiki = [
    { id: "ent-vesemir", name: "Vesemir" },
    { id: "ent-loin", name: "Ciri" },
    { id: "ent-marchand", name: "Page du marchand" },
  ];
  const pages = new Map([[notables[1]!.id, "ent-marchand"]]);

  it("les personnalités publiques d'abord, puis ceux du wiki rattachés à la ville, puis les autres notables, puis le reste du wiki", () => {
    const absents = absentsDeLaVille({ notables, pages, presents: new Set(), wiki, wikiDeLaVille: new Set(["ent-vesemir"]) });
    const publics = figuresPubliques(notables).map((n) => pages.get(n.id) ?? n.id);
    expect(absents.slice(0, 2).map((a) => a.id)).toEqual(publics);
    expect(absents[2]).toEqual({ id: "ent-vesemir", notableId: null, label: "Vesemir", deLaVille: true });
    expect(absents.findIndex((a) => a.id === "ent-loin")).toBeGreaterThan(absents.findIndex((a) => a.notableId === notables[2]!.id));
  });

  it("une page de notable n'apparaît qu'une fois, sous le notable ; un présent du wiki n'apparaît pas", () => {
    const absents = absentsDeLaVille({ notables, pages, presents: new Set(["ent-vesemir"]), wiki, wikiDeLaVille: new Set(["ent-vesemir"]) });
    expect(absents.filter((a) => a.id === "ent-marchand")).toHaveLength(1);
    expect(absents.find((a) => a.id === "ent-marchand")?.notableId).toBe(notables[1]!.id);
    expect(absents.some((a) => a.id === "ent-vesemir")).toBe(false);
  });

  it("au plus vingt-quatre : les derniers du wiki sautent les premiers", () => {
    const beaucoup = Array.from({ length: 40 }, (_, i) => ({ id: `ent-${i}`, name: `P${i}` }));
    const absents = absentsDeLaVille({ notables, pages: new Map(), presents: new Set(), wiki: beaucoup, wikiDeLaVille: new Set() });
    expect(absents).toHaveLength(24);
    expect(absents.slice(0, notables.length).every((a) => a.notableId !== null)).toBe(true);
  });
});

describe("rattachés à la ville", () => {
  it("un lien vers la ville ou un lieu qui en fait partie, à toute profondeur", () => {
    const partOf = [
      { source_entity_id: "quartier", target_entity_id: "ville" },
      { source_entity_id: "auberge", target_entity_id: "quartier" },
      { source_entity_id: "autre-auberge", target_entity_id: "autre-ville" },
    ];
    const liens = [
      { source_entity_id: "aubergiste", target_entity_id: "auberge" },
      { source_entity_id: "maire", target_entity_id: "ville" },
      { source_entity_id: "etranger", target_entity_id: "autre-auberge" },
    ];
    expect(rattachesALaVille("ville", partOf, liens)).toEqual(new Set(["aubergiste", "maire"]));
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
