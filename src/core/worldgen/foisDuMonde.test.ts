import { describe, expect, it } from "vitest";
import { foisDuMonde, foiTiree, infoboxAvecLaFoi } from "./foisDuMonde";

const creeds = [
  ["r1", "Culte du Soleil", null, []],
  ["r2", "Rite de Nadal", "Culte du Soleil", [0]],
  ["r3", "Culte interdit", null, []],
];
// Rang du culte, part en dixièmes, statut (0 premier, 1 toléré, 2 caché).
const faiths = [
  ["a", [[1, 7, 0], [2, 2, 2]]],
  ["b", [[1, 8, 0], [0, 2, 1]]],
];

describe("foisDuMonde", () => {
  it("donne les fois pratiquées au grand jour, les plus répandues d'abord", () => {
    const fois = foisDuMonde({ creeds, faiths });
    expect(fois.map((f) => [f.nom, f.villes])).toEqual([["Rite de Nadal (Culte du Soleil)", 2], ["Culte du Soleil", 1]]);
    expect(fois[0]!.pratiques).toMatch(/^on y /);
  });

  it("tait une foi qui ne se pratique qu'en cachette", () => {
    expect(foisDuMonde({ creeds, faiths }).some((f) => f.nom === "Culte interdit")).toBe(false);
  });

  it("n'a rien à proposer sans histoire ou devant un présent illisible", () => {
    expect(foisDuMonde(null)).toEqual([]);
    expect(foisDuMonde({ creeds: null, faiths: null })).toEqual([]);
    expect(foisDuMonde({ creeds: "n'importe quoi", faiths })).toEqual([]);
  });
});

describe("foiTiree", () => {
  const fois = [{ nom: "Grande", villes: 9, pratiques: "" }, { nom: "Petite", villes: 1, pratiques: "" }];
  it("rend la même foi pour la même graine, suit le nombre de villes et laisse une part sans foi", () => {
    const tirages = Array.from({ length: 2_000 }, (_, i) => foiTiree(i, fois));
    expect(foiTiree(42, fois)).toBe(foiTiree(42, fois));
    const part = (x: string | null) => tirages.filter((t) => t === x).length / tirages.length;
    expect(part(null)).toBeGreaterThan(0.2);
    expect(part(null)).toBeLessThan(0.3);
    expect(part("Grande")).toBeGreaterThan(part("Petite") * 5);
    expect(part("Petite")).toBeGreaterThan(0);
  });
  it("n'invente aucune foi dans un monde qui n'en dit pas", () => expect(foiTiree(1, [])).toBeNull());
});

describe("infoboxAvecLaFoi", () => {
  const boite = { __v: 1 as const, entries: [{ label: "Métier", value: "Mage" }, { label: "Religion", value: "Culte du Soleil" }] };
  it("ajoute l'entrée, la remplace sans changer son libellé, ou la retire", () => {
    expect(infoboxAvecLaFoi(null, " Culte du Soleil ")?.entries).toEqual([{ label: "Foi", value: "Culte du Soleil" }]);
    expect(infoboxAvecLaFoi(boite, "Rite de Nadal")?.entries[1]).toEqual({ label: "Religion", value: "Rite de Nadal" });
    expect(infoboxAvecLaFoi(boite, "")?.entries).toEqual([{ label: "Métier", value: "Mage" }]);
  });
  it("ne demande aucune écriture quand rien ne change", () => {
    expect(infoboxAvecLaFoi(boite, "Culte du Soleil")).toBeNull();
    expect(infoboxAvecLaFoi(null, "")).toBeNull();
  });
});
