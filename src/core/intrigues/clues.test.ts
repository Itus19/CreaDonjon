import { describe, expect, it } from "vitest";
import { clueSegment, clueTarget, placeAndAncestors, placeToSearch, stateSegment, CLUE_DC } from "./clues";
import { intrigueSeedOfSegment } from "./contact";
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

describe("stateSegment", () => {
  it("un paragraphe lu du seul MJ, qui dit le sort et l'intrigue, sans passer pour un indice", () => {
    const s = stateSegment(42, "3f1c2b6e-0000-4000-8000-000000000001", "dead", "La vengeance ancienne", "12 du mois des Brumes, an 1200");
    expect(zSegment.parse(s)).toEqual(s);
    expect(s.visibility).toEqual({ level: "gm", scopeId: null });
    expect(s.content).toEqual([{ t: "text", v: "A trouvé la mort (La vengeance ancienne, 12 du mois des Brumes, an 1200)." }]);
    expect(intrigueSeedOfSegment(s.id)).toBeNull();
    expect("concealed" in s).toBe(false);
  });

  it("son identifiant ne dépend que de l'intrigue, de l'état et de la personne", () => {
    expect(stateSegment(42, "p", "fled", "a", null).id).toBe(stateSegment(42, "p", "fled", "b", "x").id);
    expect(stateSegment(42, "p", "fled", "a", null).id).not.toBe(stateSegment(42, "p", "dead", "a", null).id);
  });
});

describe("placeToSearch", () => {
  const edges = [
    { source_entity_id: "piece", target_entity_id: "quartier" },
    { source_entity_id: "quartier", target_entity_id: "ville" },
    { source_entity_id: "ville", target_entity_id: "region" },
    { source_entity_id: "region", target_entity_id: "royaume" },
  ];

  it("remonte du lieu à ceux qui le contiennent, trois niveaux au plus, sans boucle", () => {
    expect(placeAndAncestors("piece", edges)).toEqual(["piece", "quartier", "ville", "region"]);
    expect(placeAndAncestors("a", [{ source_entity_id: "a", target_entity_id: "b" }, { source_entity_id: "b", target_entity_id: "a" }])).toEqual(["a", "b"]);
  });

  it("le lieu s'il cache encore quelque chose, sinon le plus proche qui cache, sinon le lieu", () => {
    const marks = [{ id: "quartier", marks: [] }, { id: "ville", marks: ["m1"] }];
    expect(placeToSearch(marks, new Map())).toBe("ville");
    expect(placeToSearch(marks, new Map([["ville", new Set(["m1"])]]))).toBe("quartier");
    expect(placeToSearch([{ id: "quartier", marks: ["m0"] }, { id: "ville", marks: ["m1"] }], new Map())).toBe("quartier");
    expect(placeToSearch([], new Map())).toBeNull();
  });
});
