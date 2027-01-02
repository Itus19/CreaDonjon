import { describe, expect, it } from "vitest";
import { genreAEcrire, kinId } from "../family/family";
import { genreDeLaPage, pronomsDeLaPage } from "./genreDeLaPage";

const fiche = (pronouns: unknown) => ({ block_type: "character", data: { pronouns } });
const encadre = (label: string, value: string) => ({ block_type: "infobox", data: { __v: 1, entries: [{ label, value }] } });

describe("pronomsDeLaPage — V5-82", () => {
  it("la fiche l'emporte, puis la ligne « Genre » d'un encadré", () => {
    expect(pronomsDeLaPage([encadre("Genre", "féminin"), fiche({ sets: ["neutral"] })])).toEqual({ sets: ["neutral"] });
    expect(pronomsDeLaPage([encadre("Genre", "Féminin"), fiche({ sets: [] })])).toEqual({ sets: ["she"] });
    expect(pronomsDeLaPage([encadre("Genre", "neutre")])).toEqual({ sets: ["neutral"] });
  });

  it("rien ne se devine", () => {
    expect(pronomsDeLaPage([])).toBeNull();
    expect(pronomsDeLaPage([encadre("Métier", "féminin"), encadre("Genre", "à déterminer")])).toBeNull();
  });

  it("une famille ne lit que femme ou homme, sans hésitation", () => {
    expect(genreDeLaPage([encadre("Genre", "masculin")])).toBe("m");
    expect(genreDeLaPage([encadre("Genre", "neutre")])).toBeUndefined();
    expect(genreDeLaPage([fiche({ sets: ["he", "she"] }), encadre("Genre", "masculin")])).toBeUndefined();
  });
});

describe("genreAEcrire — V5-82", () => {
  it("la place dans la famille l'emporte ; les autres se tirent, neutre compris, toujours pareil", () => {
    expect(genreAEcrire(3, kinId("a", "parent", 0))).toBe("masculine");
    expect(genreAEcrire(3, kinId("a", "parent", 1))).toBe("feminine");
    expect(genreAEcrire(3, kinId("a", "spouse", 0), "f")).toBe("feminine");
    const tires = Array.from({ length: 1_000 }, (_, i) => genreAEcrire(3, `n${i}`));
    for (const [g, part] of [["feminine", 0.45], ["masculine", 0.45], ["neutral", 0.1]] as const) expect(tires.filter((t) => t === g).length / 1_000).toBeCloseTo(part, 1);
    expect(tires[4]).toBe(genreAEcrire(3, "n4"));
  });
});
