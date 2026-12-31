import { describe, expect, it } from "vitest";
import { adresseDuCran, cleDuCran, type Cran } from "./filDesPaliers";

describe("un cran du fil de la carte", () => {
  it("se lit à son adresse ; la pièce et le donjon ont leur propre lecture", () => {
    const adresse = (c: Cran) => adresseDuCran("p", c);
    expect(adresse({ palier: "monde", nom: "Anteau" })).toBe("/api/campaigns/p/carte");
    expect(adresse({ palier: "contree", id: "b-12", nom: null })).toBe("/api/campaigns/p/paliers?autour=b-12");
    expect(adresse({ palier: "ville", id: "v", nom: "Paignter" })).toBe("/api/campaigns/p/ville?lieu=v");
    expect(adresse({ palier: "lieu", id: "l", nom: "Le Cerf d'Or", donjon: false })).toBe("/api/campaigns/p/lieu?lieu=l");
    expect(adresse({ palier: "lieu", id: "m", nom: "Mine, niveau 2", donjon: true })).toBeNull();
    expect(adresse({ palier: "piece", genre: "rue", nom: null })).toBeNull();
  });

  it("deux villes sont deux crans ; la pièce n'en fait qu'un, quel que soit son nom", () => {
    expect(cleDuCran({ palier: "ville", id: "a", nom: "A" })).not.toBe(cleDuCran({ palier: "ville", id: "b", nom: "A" }));
    expect(cleDuCran({ palier: "piece", genre: "piece", nom: "Cuisine" })).toBe(cleDuCran({ palier: "piece", genre: "principale", nom: null }));
  });
});
