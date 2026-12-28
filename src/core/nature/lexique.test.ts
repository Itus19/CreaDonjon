import { describe, expect, it } from "vitest";
import { ditLaNature, gesteDeRecolte, viseeDeRecolte } from "./lexique";

describe("V4-76 — ce que la phrase cherche dans la nature", () => {
  it.each([
    ["Je cueille des baies", "fruits"],
    ["Je cherche des champignons sous les chênes", "mushrooms"],
    ["Je vais ramasser des cèpes", "mushrooms"],
    ["je cueille des myrtilles", "fruits"],
    ["Je déterre quelques racines", "roots"],
    ["Je cherche des herbes médicinales au bord du ruisseau", "herbs"],
    ["Je pose des collets", "small_game"],
    ["Je chasse un peu avant la nuit", "small_game"],
    ["Je pêche dans le lac", "fish"],
    ["Je ramasse du bois mort pour le feu", "wood"],
    ["Je vais chercher du bois", "wood"],
    ["Je coupe du bois", "wood"],
    ["je cherche de quoi manger dans les fourrés", "nourriture"],
    ["Je cherche de quoi me nourrir", "nourriture"],
    ["Je cherche de l'eau", "eau"],
    ["Je cherche une source", "eau"],
  ])("%s : %s", (phrase, visee) => expect(viseeDeRecolte(phrase)).toBe(visee));

  it.each([
    "« je chasse », dit-il en riant",
    "je mange ma ration",
    "Je cherche Aldric dans les bois",
    "Je cherche un passage à travers la forêt",
    "Je ramasse mon épée",
    "Je cherche un abri pour la nuit",
    "Je me cache dans les hautes herbes",
  ])("%s : rien", (phrase) => expect(viseeDeRecolte(phrase)).toBeNull());

  it("reconnaît un lieu de nature à son nom, pas à la matière", () => {
    expect(ditLaNature("Le bois de Sorbe")).toBe(true);
    expect(ditLaNature("Je sors dans la campagne cueillir des baies")).toBe(true);
    expect(ditLaNature("Je ramasse du bois mort")).toBe(false);
    expect(ditLaNature("La place du marché")).toBe(false);
  });

  it("distingue le geste sans équivoque d'une recherche au marché", () => {
    expect(gesteDeRecolte("Je cueille des baies")).toBe(true);
    expect(gesteDeRecolte("Je cherche des herbes à l'étal")).toBe(false);
  });
});
