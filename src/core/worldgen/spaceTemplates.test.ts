import { describe, expect, it } from "vitest";
import { drawSpacePlan } from "./spacePlan";
import { SPACE_TEMPLATES, spaceKindOf, spaceTemplateFor, zSpaceTemplate } from "./spaceTemplates";

describe("les gabarits d'espace (V3.2-123)", () => {
  it("offre au moins quinze gabarits, d'identifiants uniques", () => {
    expect(SPACE_TEMPLATES.length).toBeGreaterThanOrEqual(15);
    const keys = SPACE_TEMPLATES.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each(SPACE_TEMPLATES.map((t) => [t.key, t] as const))("%s passe le schéma", (_key, template) => {
    expect(() => zSpaceTemplate.parse(template)).not.toThrow();
  });

  it.each(SPACE_TEMPLATES.map((t) => [t.key, t] as const))("%s donne un plan valide pour trois graines", (_key, template) => {
    for (const seed of [1, 2024, 987654]) {
      const plan = drawSpacePlan({ template, roomId: "essai", exits: [{ to: "dehors" }, { to: "voisin" }], wealth: "correcte", seed });
      expect(plan.unplaced).toEqual([]);
      expect(plan.width).toBeLessThanOrEqual(40);
      expect(plan.depth).toBeLessThanOrEqual(40);
      expect(plan.furniture.length).toBeGreaterThan(0);
    }
  });

  it("donne à chaque meuble un caractère d'un seul signe et deux couleurs", () => {
    for (const t of SPACE_TEMPLATES) for (const f of t.furniture) {
      expect([...(f.glyph?.char ?? "")]).toHaveLength(1);
      expect(f.glyph?.ink).toMatch(/^#[0-9a-f]{6}$/);
      expect(f.glyph?.ground).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("fait éclairer la cheminée de la salle commune", () => {
    const salle = spaceTemplateFor({ name: "La salle commune" });
    expect(salle.furniture.find((f) => f.landmark === "la cheminée")?.light).toBeDefined();
  });

  it("meuble différemment une auberge modeste et une auberge réputée", () => {
    const salle = spaceTemplateFor({ name: "La salle commune" });
    const repères = (wealth: "modeste" | "reputee") =>
      new Set(drawSpacePlan({ template: salle, roomId: "salle", exits: [{ to: "dehors" }], wealth, seed: 7 }).furniture.map((f) => f.landmark));
    expect(repères("modeste")).not.toEqual(repères("reputee"));
  });

  it("déduit le genre d'une pièce de son nom, sans tenir compte des accents", () => {
    expect(spaceKindOf("La salle commune")).toBe("salle-commune");
    expect(spaceKindOf("La cave voûtée")).toBe("cave");
    expect(spaceKindOf("Écurie")).toBe("ecurie");
    expect(spaceKindOf("Rue des Tanneurs")).toBe("rue");
    expect(spaceKindOf("Impasse du Chat")).toBe("ruelle");
    expect(spaceKindOf("Le quai aux poissons")).toBe("quai");
    expect(spaceKindOf("Le bureau du maire")).toBeNull();
  });

  it("retombe sur une pièce ordinaire, ou une cour dehors, quand le nom ne dit rien", () => {
    expect(spaceTemplateFor({ name: "Le bureau du maire" }).key).toBe("piece");
    expect(spaceTemplateFor({ name: "Le terrain vague", exposure: "outdoor" }).key).toBe("cour");
  });

  it("préfère le genre donné à celui que le nom suggère", () => {
    expect(spaceTemplateFor({ name: "La cave", kind: "nef" }).key).toBe("nef");
  });
});
