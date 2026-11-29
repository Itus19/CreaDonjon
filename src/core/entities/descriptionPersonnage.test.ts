import { describe, expect, it } from "vitest";
import { zTextBlockData } from "../schemas/blocks/text";
import { descriptionEnBlocTexte, descriptionRemplie } from "./descriptionPersonnage";

describe("descriptionEnBlocTexte — V3.2-104, l'étape Description devient le bloc Texte", () => {
  const ids = () => {
    let n = 0;
    return () => `seg-${++n}`;
  };

  it("un paragraphe par entrée, public, valide pour le bloc Texte", () => {
    const data = descriptionEnBlocTexte(
      [
        { text: "  Grand, roux, une cape de pluie rapiécée.  ", concealedDc: null },
        { text: "Un serpent tatoué sous le bandage du poignet.", concealedDc: 15 },
      ],
      ids()
    );
    expect(zTextBlockData.safeParse(data).success).toBe(true);
    expect(data.segments).toHaveLength(2);
    expect(data.segments[0]).toMatchObject({ id: "seg-1", blockType: "paragraph", visibility: { level: "public", scopeId: null }, content: [{ t: "text", v: "Grand, roux, une cape de pluie rapiécée." }] });
    expect(data.segments[0]).not.toHaveProperty("concealed");
    expect(data.segments[1]).toMatchObject({ id: "seg-2", concealed: { dc: 15 } });
  });

  it("les paragraphes vides sont ignorés", () => {
    expect(descriptionEnBlocTexte([{ text: "   ", concealedDc: null }], ids()).segments).toEqual([]);
  });
});

describe("descriptionRemplie — une phrase suffit, mais il en faut une qui se voie", () => {
  it("vide, ou seulement des signes dissimulés : pas remplie", () => {
    expect(descriptionRemplie([])).toBe(false);
    expect(descriptionRemplie([{ text: "  ", concealedDc: null }])).toBe(false);
    expect(descriptionRemplie([{ text: "Un tatouage caché.", concealedDc: 12 }])).toBe(false);
  });

  it("un paragraphe visible non vide : remplie", () => {
    expect(descriptionRemplie([{ text: "Petite et vive.", concealedDc: null }])).toBe(true);
  });
});
