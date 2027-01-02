import { describe, expect, it } from "vitest";
import { estSansPage, lienDit, parentsDeSang } from "./filiation";

const l = (source_entity_id: string, relation_type: string, target_entity_id: string) => ({ source_entity_id, relation_type, target_entity_id });
const de = (...liens: ReturnType<typeof l>[]) => (id: string) => parentsDeSang(liens).get(id);

describe("parentsDeSang — V5-83", () => {
  it("les parents écrits, deux au plus ; une adoption n'en est pas une", () => {
    const p = de(l("pere", "parent_of", "a"), l("mere", "parent_of", "a"), l("b", "adopted_by", "mere"));
    expect(p("a")).toEqual(["mere", "pere"]);
    expect(p("b")).toBeUndefined();
  });

  it("une fratrie a les mêmes parents : ceux qu'une page nomme, sinon deux parents sans page", () => {
    const p = de(l("b", "sibling_of", "a"), l("b", "sibling_of", "c"));
    expect(p("a")).toHaveLength(2);
    expect(p("a")!.every(estSansPage)).toBe(true);
    expect([p("b"), p("c")]).toEqual([p("a"), p("a")]);
    const avecMere = de(l("b", "sibling_of", "a"), l("mere", "parent_of", "b"));
    expect(avecMere("a")).toEqual(avecMere("b"));
    expect(avecMere("a")![0]).toBe("mere");
  });

  it("une demi-fratrie en partage un seul", () => {
    const p = de(l("a", "half_sibling_of", "b"));
    expect(p("a")).toEqual(p("b"));
    expect(p("a")).toHaveLength(1);
    const deux = de(l("a", "half_sibling_of", "b"), l("mere", "parent_of", "a"), l("pere", "parent_of", "a"));
    expect(deux("b")).toEqual(["mere"]);
    // Chacun a déjà deux parents, tous différents : rien ne change.
    const pleins = de(l("a", "half_sibling_of", "b"), ...["m", "p"].map((x) => l(x, "parent_of", "a")), ...["n", "q"].map((x) => l(x, "parent_of", "b")));
    expect([pleins("a"), pleins("b")]).toEqual([["m", "p"], ["n", "q"]]);
  });

  it("une personne adoptée ne tient rien de la fratrie où elle est entrée", () => {
    const p = de(l("a", "adopted_by", "mere"), l("mere", "parent_of", "b"), l("a", "sibling_of", "b"));
    expect(p("a")).toBeUndefined();
    expect(p("b")).toEqual(["mere"]);
  });
});

describe("lienDit — V5-83", () => {
  it("le nom d'une page, ou un témoignage, dit le lien", () => {
    expect(lienDit("parent", "Bran", "Enfant de Bran")).toBe(true);
    expect(lienDit("parent", "Aubergiste, d'âge mûr", "Enfant de « Aubergiste, d'âge mûr »")).toBe(true);
    expect(lienDit("parent", "Mère d'Anselma", "Anselma")).toBe(true);
    expect(lienDit("fratrie", "Membre de la fratrie de Mira", "Mira")).toBe(true);
    expect(lienDit("parent", "Bran", "Mira", ["Selon Mabelle : « Bran est parent de Mira. »"])).toBe(true);
    expect(lienDit("fratrie", "Bran", "Mira", ["Selon Mabelle : « Mira et Bran sont de la même fratrie. »"])).toBe(true);
  });

  it("au moindre doute, non", () => {
    expect(lienDit("parent", "Bran", "Mira")).toBe(false);
    expect(lienDit("parent", "Bran", "Enfant par adoption de Bran")).toBe(false);
    expect(lienDit("parent", "Bran", "Enfant de Brandon")).toBe(false);
    expect(lienDit("parent", "Bran", "Mira", ["Selon Mabelle : « Bran n'est pas le parent de Mira. »", "Bran connaît la mère de Mira."])).toBe(false);
    expect(lienDit("parent", "Mira", "Bran", ["Selon Mabelle : « Bran est parent de Mira. »"])).toBe(false);
  });
});
