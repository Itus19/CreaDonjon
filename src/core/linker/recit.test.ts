import { describe, expect, it } from "vitest";
import { lierRecit, type FicheConnue } from "./recit";

const fanal: FicheConnue = { id: "e-fanal", name: "Le Fanal", aliases: [], slug: "le-fanal" };
const halte: FicheConnue = { id: "e-halte", name: "La Halte", aliases: [], slug: "la-halte" };
const mira: FicheConnue = { id: "e-mira", name: "Mira la Rousse", aliases: ["Mira"], slug: "mira-la-rousse" };
const ourse: FicheConnue = { id: "e-ourse", name: "L'Ourse", aliases: [], slug: "l-ourse" };

/** Les seuls morceaux liés, pour des assertions lisibles. */
function liens(texte: string, index: FicheConnue[]): Array<[string, string]> {
  return lierRecit(texte, index).flatMap((m) => (m.slug ? [[m.texte, m.slug] as [string, string]] : []));
}

describe("lierRecit (V3.2-120, ADR 0129)", () => {
  it("rend le texte entier, sans perte, en morceaux liés ou nus", () => {
    const texte = "Tu entres au Fanal. Mira la Rousse lève les yeux.";
    const morceaux = lierRecit(texte, [fanal, mira]);
    expect(morceaux.map((m) => m.texte).join("")).toBe(texte);
    expect(liens(texte, [fanal, mira])).toEqual([
      ["Fanal", "le-fanal"],
      ["Mira la Rousse", "mira-la-rousse"],
    ]);
  });

  it("sans index, ou sans nom cité, un seul morceau nu", () => {
    expect(lierRecit("Il pleut.", [])).toEqual([{ texte: "Il pleut." }]);
    expect(lierRecit("Il pleut.", [fanal])).toEqual([{ texte: "Il pleut." }]);
    expect(lierRecit("", [fanal])).toEqual([]);
  });

  it("une fiche absente de l'index (non découverte) n'est jamais liée", () => {
    expect(liens("Tu passes devant le Fanal et la Halte.", [halte])).toEqual([["la Halte", "la-halte"]]);
  });

  it("retire l'article d'un nom : « du Fanal », « cette Halte », « de l'Ourse »", () => {
    expect(liens("La lumière du Fanal.", [fanal])).toEqual([["Fanal", "le-fanal"]]);
    expect(liens("Tu dors à cette Halte.", [halte])).toEqual([["Halte", "la-halte"]]);
    // L'article écrit en minuscule appartient encore au nom : le détecteur ignore la casse.
    expect(liens("Tu dors à la Halte.", [halte])).toEqual([["la Halte", "la-halte"]]);
    expect(liens("Le patron de l'Ourse.", [ourse])).toEqual([["l'Ourse", "l-ourse"]]);
    expect(liens("Le patron de l’Ourse.", [ourse])).toEqual([["Ourse", "l-ourse"]]);
  });

  it("garde le nom complet quand il est écrit en entier", () => {
    expect(liens("Le Fanal brille.", [fanal])).toEqual([["Le Fanal", "le-fanal"]]);
  });

  it("nom propre seulement : un passage sans majuscule reste du texte", () => {
    expect(liens("Vous faites une halte près du fanal.", [halte, fanal])).toEqual([]);
  });

  it("le plus long l'emporte : « Mira la Rousse » plutôt que « Mira »", () => {
    expect(liens("Mira la Rousse sourit.", [mira])).toEqual([["Mira la Rousse", "mira-la-rousse"]]);
    expect(liens("Mira sourit.", [mira])).toEqual([["Mira", "mira-la-rousse"]]);
  });

  it("un passage ambigu (deux fiches) n'est pas lié", () => {
    const autreMira: FicheConnue = { id: "e-mira-2", name: "Mira", aliases: [], slug: "mira" };
    expect(liens("Mira sourit.", [mira, autreMira])).toEqual([]);
    // Le nom complet, lui, ne désigne qu'une fiche.
    expect(liens("Mira la Rousse sourit.", [mira, autreMira])).toEqual([["Mira la Rousse", "mira-la-rousse"]]);
  });

  it("une seule mention liée par fiche et par paragraphe", () => {
    expect(liens("Mira entre. Plus tard, Mira la Rousse repart. Mira revient.", [mira])).toEqual([["Mira", "mira-la-rousse"]]);
  });

  it("respecte les frontières de mots", () => {
    expect(liens("Les Miraculés chantent.", [mira])).toEqual([]);
  });

  it("insensible aux accents de l'écriture, comme le wiki", () => {
    const eloise: FicheConnue = { id: "e-eloise", name: "Éloïse", aliases: [], slug: "eloise" };
    expect(liens("Eloise te salue.", [eloise])).toEqual([["Eloise", "eloise"]]);
  });

  it("un article seul ne devient jamais un nom", () => {
    const la: FicheConnue = { id: "e-la", name: "La", aliases: ["Le "], slug: "la" };
    expect(liens("La nuit tombe sur Le Port.", [la])).toEqual([["La", "la"]]);
  });
});
