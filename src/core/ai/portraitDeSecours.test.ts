import { describe, expect, it } from "vitest";
import { portraitDeSecours } from "./portraitDeSecours";

const portrait = (entityId: string, dejaDit = "", worn: string[] = []) => portraitDeSecours({ entityId, dejaDit, worn });

/** V4-26 — un PNJ a une apparence, toujours la même, sans aucun modèle. */
describe("portraitDeSecours", () => {
  it("le même PNJ a toujours le même portrait, deux PNJ rarement", () => {
    expect(portrait("a")).toBe(portrait("a"));
    expect(new Set(Array.from({ length: 50 }, (_, i) => portrait(`pnj-${i}`))).size).toBeGreaterThan(45);
  });

  it("dit la stature, les cheveux, les yeux, un signe et ce qui est porté", () => {
    const texte = portrait("a", "Aubergiste, d'âge mûr", ["Tablier", "Trousseau de clefs", "Couteau"]);
    expect(texte).toMatch(/taille/i);
    expect(texte).toMatch(/Cheveux .+ ; yeux .+\. On remarque .+\. À la vue de tous : Tablier, Trousseau de clefs et Couteau\.$/);
    expect(texte).not.toContain("Aubergiste");
  });

  it("tait un trait que la page dit déjà, sans changer les autres", () => {
    const libre = portrait("a");
    const page = portrait("a", "Une femme chauve aux yeux verts.");
    expect(page).not.toMatch(/cheveux|yeux/i);
    expect(libre.startsWith(page.split(".")[0]!)).toBe(true);
  });

  it("les cheveux d'une personne âgée ont blanchi, pas ceux d'une personne d'âge mûr", () => {
    const gris = /[Cc]heveux (gris|blancs|poivre et sel)/;
    for (let i = 0; i < 20; i++) {
      expect(portrait(`p${i}`, "Herboriste, âgé·e")).toMatch(gris);
      expect(portrait(`p${i}`, "Herboriste, d'âge mûr")).not.toMatch(gris);
    }
  });

  it("pas de cheveux pour qui n'en a pas ; jamais un bloc vide", () => {
    expect(portrait("a", "Un drakéide marchand")).not.toMatch(/cheveux|teint/i);
    expect(portrait("a", "Petite, trapue, la peau mate, chauve, borgne, une cicatrice.")).toBe("Rien d'autre ne se remarque au premier regard.");
  });
});
