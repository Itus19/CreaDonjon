import { describe, expect, it } from "vitest";
import { selleDuVolet } from "./selleDuVolet";

describe("la ligne « Monter… » du volet (V4-188, esquisse 1A)", () => {
  const lignes = [
    { id: "pj", label: "Bram", conditions: [] },
    { id: "loup", label: "Loup", conditions: [] },
    { id: "cheval", label: "Cheval de selle", conditions: [] },
    { id: "mort", label: "Poney", conditions: [], hpCurrent: 0 },
    { id: "arme", label: "Arme spirituelle", conditions: [], objetDeSort: true },
  ];
  it("à pied : les montures possibles, dressées d'abord, sans les tombées ni les objets de sort", () => {
    expect(selleDuVolet(lignes, "pj")).toEqual({ kind: "a_pied", montures: [{ id: "cheval", label: "Cheval de selle" }, { id: "loup", label: "Loup" }] });
  });
  it("en selle : la monture et son mode ; la monture : son cavalier", () => {
    const liees = [
      { id: "pj", label: "Bram", conditions: ["en_selle_sur:cheval:9"] },
      { id: "cheval", label: "Cheval de selle", conditions: ["monture_de:pj:controlee"] },
    ];
    expect(selleDuVolet(liees, "pj")).toEqual({ kind: "cavalier", monture: { id: "cheval", label: "Cheval de selle" }, controlee: true });
    expect(selleDuVolet(liees, "cheval")).toEqual({ kind: "monture", cavalier: { id: "pj", label: "Bram" }, controlee: true });
  });
});

describe("l'ordre du tour affiché (V4-188, esquisse 1A)", () => {
  it("la monture contrôlée passe sous son cavalier, en retrait ; une libre garde sa place", async () => {
    const { montureSousSonCavalier } = await import("./selleDuVolet");
    const e = (id: string, conditions: string[] = []) => ({ participant: { id, conditions }, second: false, cle: id });
    const ordre = montureSousSonCavalier([e("cheval", ["monture_de:pj:controlee"]), e("bandit"), e("pj", ["en_selle_sur:cheval"]), e("loup", ["monture_de:gob:libre"]), e("gob", ["en_selle_sur:loup"])]);
    expect(ordre.map((x) => [x.cle, x.enRetrait])).toEqual([["bandit", false], ["pj", false], ["cheval", true], ["loup", false], ["gob", false]]);
  });
});
