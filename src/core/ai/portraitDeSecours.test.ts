import { describe, expect, it } from "vitest";
import { encadreDesTraits, lireLesTraits, tirerLesTraits } from "../worldgen/traits";
import { contredit } from "./npcPortrait";
import { portraitDeSecours } from "./portraitDeSecours";

const motsDe = (id: string, texte = "") => lireLesTraits(encadreDesTraits(tirerLesTraits({ id, texte, peuples: [] })).entries).mots;

/** V4-26, V4-31 — un PNJ a une apparence, tirée de ses traits, sans aucun modèle. */
describe("portraitDeSecours", () => {
  it("reprend chaque trait et ce qui est porté", () => {
    const mots = motsDe("a");
    const texte = portraitDeSecours({ mots, worn: ["Tablier", "Trousseau de clefs", "Couteau"] });
    for (const mot of Object.entries(mots).flatMap(([trait, m]) => (trait === "gender" || (trait !== "build" && m.includes("ordinaire")) ? [] : [m]))) expect(texte.toLowerCase()).toContain(mot.toLowerCase());
    expect(texte).toMatch(/À la vue de tous : Tablier, Trousseau de clefs et Couteau\.$/);
  });

  it("ne contredit jamais les traits dont il vient", () => {
    for (let i = 0; i < 100; i++) expect(contredit(portraitDeSecours({ mots: motsDe(`p${i}`), worn: ["Manteau noir"] }), motsDe(`p${i}`))).toEqual([]);
  });

  it("tait un trait absent ; jamais un bloc vide", () => {
    expect(portraitDeSecours({ mots: motsDe("a", "Un drakéide"), worn: [] })).not.toMatch(/cheveux/i);
    expect(portraitDeSecours({ mots: {}, worn: [] })).toBe("Rien d'autre ne se remarque au premier regard.");
  });
});
