import { describe, expect, it } from "vitest";
import { clueFitsArrival, clueSegment, clueTarget, cluesOnArrival, outdoorKindOf, parentsWithin, stateSegment, CLUE_DC, type ClueWorld } from "./clues";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { startIntrigue, type ResolvedClue } from "./progress";
import { intrigueSeedOfSegment } from "./contact";
import { zSegment } from "../schemas/entities/segments";

// Garin vit rue des Tanneurs (quartier du quai) et travaille à l'atelier.
const EDGES = [
  { source_entity_id: "logis-garin", target_entity_id: "rue-tanneurs" },
  { source_entity_id: "rue-tanneurs", target_entity_id: "quai" },
  { source_entity_id: "rue-sel", target_entity_id: "quai" },
  { source_entity_id: "quai", target_entity_id: "ville" },
  { source_entity_id: "rue-haute", target_entity_id: "colline" },
  { source_entity_id: "colline", target_entity_id: "ville" },
  { source_entity_id: "ville", target_entity_id: "royaume" },
];
const WORLD: ClueWorld = {
  homeOf: (p) => (p === "garin" ? "logis-garin" : null),
  workOf: (p) => (p === "garin" ? "atelier" : null),
  parentsOf: (id) => parentsWithin(id, EDGES, "ville"),
};
const clue = (c: Partial<ResolvedClue>): ResolvedClue => ({ key: "k", label: "l", difficulty: "easy", ...c });

describe("clueTarget", () => {
  it("un indice sur une personne va sur sa page", () => {
    expect(clueTarget(clue({ person: "mabelle" }), WORLD)).toBe("mabelle");
  });

  it("le logis ou le travail d'une personne connue vont sur sa page de lieu", () => {
    expect(clueTarget(clue({ place: "home", near: "garin" }), WORLD)).toBe("logis-garin");
    expect(clueTarget(clue({ place: "work", near: "garin" }), WORLD)).toBe("atelier");
  });

  it("jamais sur la ville : sans page certaine, l'indice attend", () => {
    expect(clueTarget(clue({ place: "tavern" }), WORLD)).toBeNull();
    expect(clueTarget(clue({ place: "street", near: "garin" }), WORLD)).toBeNull();
    expect(clueTarget(clue({ place: "home", near: "inconnu" }), WORLD)).toBeNull();
    expect(clueTarget(clue({ place: "home" }), WORLD)).toBeNull();
  });
});

describe("parentsWithin", () => {
  it("remonte jusqu'à la ville, sans elle, sans boucle", () => {
    expect(parentsWithin("logis-garin", EDGES, "ville")).toEqual(["rue-tanneurs", "quai"]);
    expect(parentsWithin("quai", EDGES, "ville")).toEqual([]);
    expect(parentsWithin("a", [{ source_entity_id: "a", target_entity_id: "b" }, { source_entity_id: "b", target_entity_id: "a" }], "ville")).toEqual(["b"]);
  });
});

describe("outdoorKindOf", () => {
  it("lit une rue ou un logis dans un nom", () => {
    expect(outdoorKindOf("Rue des Tanneurs")).toBe("street");
    expect(outdoorKindOf("Le quai")).toBe("street");
    expect(outdoorKindOf("Maison de Garin")).toBe("home");
    expect(outdoorKindOf("La Chope fendue")).toBeNull();
  });
});

describe("clueFitsArrival", () => {
  it("un indice n'apparaît qu'à portée des sens : le logis de la personne, et aucun autre", () => {
    const c = clue({ place: "home", near: "garin" });
    expect(clueFitsArrival(c, { id: "logis-garin", kind: "home" }, WORLD)).toBe(true);
    expect(clueFitsArrival(c, { id: "logis-autre", kind: "home" }, WORLD)).toBe(false);
    expect(clueFitsArrival(clue({ place: "home" }), { id: "logis-autre", kind: "home" }, WORLD)).toBe(false);
  });

  it("une taverne ou un temple sans personne : un lieu de ce type", () => {
    expect(clueFitsArrival(clue({ place: "tavern" }), { id: "chope", kind: "inn" }, WORLD)).toBe(true);
    expect(clueFitsArrival(clue({ place: "tavern" }), { id: "temple", kind: "temple" }, WORLD)).toBe(false);
    expect(clueFitsArrival(clue({ place: "tavern" }), { id: "x", kind: null }, WORLD)).toBe(false);
  });

  it("une rue près d'une personne : sa rue ou une rue de son quartier, pas une rue d'ailleurs", () => {
    const c = clue({ place: "street", near: "garin" });
    expect(clueFitsArrival(c, { id: "rue-tanneurs", kind: "street" }, WORLD)).toBe(true);
    expect(clueFitsArrival(c, { id: "quai", kind: "street" }, WORLD)).toBe(true);
    expect(clueFitsArrival(c, { id: "rue-sel", kind: "street" }, WORLD)).toBe(true);
    expect(clueFitsArrival(c, { id: "rue-haute", kind: "street" }, WORLD)).toBe(false);
    expect(clueFitsArrival(c, { id: "logis-garin", kind: "home" }, WORLD)).toBe(false);
  });

  it("une rue près d'une personne sans logis connu : n'importe quelle rue de la ville", () => {
    expect(clueFitsArrival(clue({ place: "street", near: "inconnu" }), { id: "rue-haute", kind: "street" }, WORLD)).toBe(true);
  });

  it("un indice sur une personne ne se pose jamais dans un lieu", () => {
    expect(clueFitsArrival(clue({ person: "garin" }), { id: "logis-garin", kind: "home" }, WORLD)).toBe(false);
  });
});

describe("cluesOnArrival", () => {
  const template = INTRIGUE_TEMPLATES.find((t) => t.key === "disparition")!;
  const roles = Object.fromEntries(template.roles.map((r, i) => [r.key, r.key === "disparu" ? "garin" : `p${i}`]));
  const { state } = startIntrigue({ templateKey: template.key, siteId: "ville", roles, seed: 7 }, template, 0);
  const atLutte = { ...state, stage: template.stages.findIndex((s) => s.clues.some((c) => c.key === "lutte")) };

  it("pose les indices ouverts qui conviennent, avec leur libellé habillé, une seule fois", () => {
    const dressed = { ...atLutte, dressing: { name: "n", summary: "h", clues: { lutte: "Du sang sur les pavés" } } };
    const out = cluesOnArrival([{ state: dressed, template }], { id: "rue-tanneurs", kind: "street" }, WORLD);
    expect(out.map((o) => o.clue.key)).toEqual(["lutte"]);
    expect(out[0]!.clue.label).toBe("Du sang sur les pavés");
    expect(out[0]!.seed).toBe(7);
    expect(cluesOnArrival([{ state: { ...atLutte, placedClues: { lutte: "rue-sel" } }, template }], { id: "rue-tanneurs", kind: "street" }, WORLD)).toEqual([]);
  });

  it("une intrigue finie ne pose plus rien", () => {
    expect(cluesOnArrival([{ state: { ...atLutte, status: "succeeded" }, template }], { id: "rue-tanneurs", kind: "street" }, WORLD)).toEqual([]);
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

  it("V4-241 : une personne rendue à la ville reçoit sa propre trace, à côté de celle de sa disparition", () => {
    const rendue = stateSegment(42, "p", "released", "L'enlèvement contre rançon", null);
    expect(rendue.content).toEqual([{ t: "text", v: "A retrouvé la liberté (L'enlèvement contre rançon)." }]);
    expect(rendue.id).not.toBe(stateSegment(42, "p", "missing", "L'enlèvement contre rançon", null).id);
  });

  it("son identifiant ne dépend que de l'intrigue, de l'état et de la personne", () => {
    expect(stateSegment(42, "p", "fled", "a", null).id).toBe(stateSegment(42, "p", "fled", "b", "x").id);
    expect(stateSegment(42, "p", "fled", "a", null).id).not.toBe(stateSegment(42, "p", "dead", "a", null).id);
  });
});
