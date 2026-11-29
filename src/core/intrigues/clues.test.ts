import { describe, expect, it } from "vitest";
import { clueSegment, clueTarget, CLUE_DC } from "./clues";
import { zSegment } from "../schemas/entities/segments";

const PLACES = [
  { id: "auberge", type: "inn" as const },
  { id: "temple", type: "temple" as const },
  { id: "atelier", type: "workshop" as const },
];

describe("clueTarget", () => {
  it("un indice sur une personne va sur sa page", () => {
    expect(clueTarget({ key: "k", label: "l", difficulty: "easy", person: "mabelle" }, PLACES, "ville")).toBe("mabelle");
  });

  it("un indice dans un lieu va sur un lieu de ce type dans la ville", () => {
    expect(clueTarget({ key: "k", label: "l", difficulty: "easy", place: "tavern" }, PLACES, "ville")).toBe("auberge");
    expect(clueTarget({ key: "k", label: "l", difficulty: "easy", place: "temple" }, PLACES, "ville")).toBe("temple");
    expect(clueTarget({ key: "k", label: "l", difficulty: "easy", place: "work" }, PLACES, "ville")).toBe("atelier");
  });

  it("sans lieu de ce type, ou pour la rue et une maison, l'indice va sur la ville", () => {
    expect(clueTarget({ key: "k", label: "l", difficulty: "easy", place: "market" }, PLACES, "ville")).toBe("ville");
    expect(clueTarget({ key: "k", label: "l", difficulty: "easy", place: "street" }, PLACES, "ville")).toBe("ville");
    expect(clueTarget({ key: "k", label: "l", difficulty: "easy", place: "home" }, PLACES, "ville")).toBe("ville");
  });
});

describe("clueSegment", () => {
  it("un paragraphe dissimulé, lu du seul MJ, avec la difficulté du palier", () => {
    const s = clueSegment(42, { key: "lettre", label: "Une lettre cachetée", difficulty: "hard" });
    expect(zSegment.parse(s)).toEqual(s);
    expect(s.concealed).toEqual({ dc: CLUE_DC.hard });
    expect(s.visibility).toEqual({ level: "gm", scopeId: null });
  });

  it("son identifiant ne dépend que de l'intrigue et de l'indice : le reposer ne le double pas", () => {
    expect(clueSegment(42, { key: "lettre", label: "a", difficulty: "easy" }).id).toBe(clueSegment(42, { key: "lettre", label: "b", difficulty: "hard" }).id);
    expect(clueSegment(43, { key: "lettre", label: "a", difficulty: "easy" }).id).not.toBe(clueSegment(42, { key: "lettre", label: "a", difficulty: "easy" }).id);
  });
});
