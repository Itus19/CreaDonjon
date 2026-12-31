import { describe, expect, it } from "vitest";
import { lireFabrication, trouverParLeNom } from "@/src/core/rules/fabrication";
import { lireCommandeDAtelier } from "@/src/core/butin/commande";
import { direLAssemblage, lireLAssemblage } from "@/src/core/butin/ouvrage";
import { phraseDeCommande, phraseDeFabrication, phraseDeTravail, PHRASE_DE_RETRAIT } from "./atelierPhrases";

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

  it("fabriquer ou commander un objet assemblé : le moteur relit la matière et les traits choisis (V4-408)", () => {
    const acier = direLAssemblage({ material: "steel" });
    const fabrique = phraseDeFabrication("Épée longue", acier, ["renforcée", "acérée"]);
    expect(lireFabrication(fabrique)).toEqual({ kind: "nouveau", jours: 1 });
    expect(lireLAssemblage(fabrique, "Épée longue")).toEqual({ material: "steel", traits: ["reinforced", "keen"] });
    expect(lireCommandeDAtelier(phraseDeCommande("Cotte de mailles", acier, ["vite mise"]))).toMatchObject({ kind: "passer", base: { key: "chain-mail" }, make: { material: "steel", traits: ["quick"] } });
    expect(lireCommandeDAtelier(PHRASE_DE_RETRAIT)).toEqual({ kind: "retirer" });
  });
});
