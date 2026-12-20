import { describe, expect, it } from "vitest";
import { lireFabrication, trouverParLeNom } from "@/src/core/rules/fabrication";
import { phraseDeTravail } from "./atelierPhrases";

describe("phrases de l'atelier (V4-212)", () => {
  it("travailler N jours : le lexique lit une suite d'ouvrage de N jours", () => {
    expect(lireFabrication(phraseDeTravail("Arbalète lourde", 3))).toEqual({ kind: "continuer", jours: 3 });
    expect(lireFabrication(phraseDeTravail("Arbalète lourde", 1))).toEqual({ kind: "continuer", jours: 1 });
  });

  it("travailler jusqu'au bout : le lexique lit « jusqu'au bout »", () => {
    expect(lireFabrication(phraseDeTravail("Armure +1 (Harnois)", Infinity))).toEqual({ kind: "continuer", jours: Infinity });
  });

  it("le moteur retrouve l'ouvrage nommé par son libellé, parenthèses comprises", () => {
    const ouvrages = [{ id: "a", noms: ["Arbalète lourde"] }, { id: "b", noms: ["Armure +1 (Harnois)", "Armure +1"] }];
    expect(trouverParLeNom(phraseDeTravail("Armure +1 (Harnois)", 2), ouvrages)?.id).toBe("b");
    expect(trouverParLeNom(phraseDeTravail("Arbalète lourde", 2), ouvrages)?.id).toBe("a");
  });

  it("les phrases de départ du serveur sont des fabrications d'un jour, et le parchemin une écriture", () => {
    expect(lireFabrication("Je fabrique Arbalète lourde pendant 1 jour.")).toEqual({ kind: "nouveau", jours: 1 });
    expect(lireFabrication("Je recopie Boule de feu sur un parchemin pendant 1 jour.")).toEqual({ kind: "parchemin", jours: 1 });
    expect(lireFabrication("Je fabrique Épée longue +1 pendant 1 jour.")).toEqual({ kind: "nouveau", jours: 1 });
  });
});
