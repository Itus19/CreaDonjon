import { describe, expect, it } from "vitest";
import { textePresentation } from "./presentationFiche";

const bloc = (...textes: string[]) => ({ blockType: "description", data: { segments: textes.map((text) => ({ text })) } });

describe("textePresentation", () => {
  it("rend le texte du bloc description", () => {
    expect(textePresentation([{ blockType: "background", data: {} }, bloc("Vous avez grandi dans un temple.")])).toBe("Vous avez grandi dans un temple.");
  });
  it("sépare les segments par une ligne vide", () => {
    expect(textePresentation([bloc("Un.", "Deux.")])).toBe("Un.\n\nDeux.");
  });
  it("écarte la ligne de repli de l'import", () => {
    expect(textePresentation([bloc("Sage — voir le tableau de donnees pour le detail.")])).toBeNull();
  });
  it("rend null sans bloc, sans segment ou sans texte", () => {
    expect(textePresentation(undefined)).toBeNull();
    expect(textePresentation([])).toBeNull();
    expect(textePresentation([{ blockType: "description", data: {} }])).toBeNull();
    expect(textePresentation([bloc("  ")])).toBeNull();
  });
});
