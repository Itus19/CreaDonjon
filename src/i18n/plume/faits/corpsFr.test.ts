import { describe, expect, it } from "vitest";
import { phraseParDefaut, ref, type FaitADire } from "@/src/core/plume/fait";
import { CORPS } from "./corpsFr";

const edran = ref("pj", "Edran", { estLePersonnage: true });

/** Chaque sorte, avec la phrase écrite en dur avant V4-303, au caractère près. */
const DORES: [FaitADire, string][] = [
  [{ sorte: "soif_du_jour", mesures: { jour: 3, sur: 1, epuisement: 1 } }, "Fin du jour 3 : moins de 1 litres d'eau bus, la soif coûte 1 niveau d'Épuisement."],
  [{ sorte: "jeune", mesures: { jour: 6, jours: 5, epuisement: 1 } }, "Fin du jour 6 : 5 jours sans manger, 1 niveau d'Épuisement sans jet."],
  [{ sorte: "faim_du_jour", sauvegarde: "Constitution", mesures: { jour: 2, total: 12, dd: 10 }, issue: "reussite" }, "Fin du jour 2 : trop peu mangé, sauvegarde de Constitution 12 contre DD 10, réussie."],
  [{ sorte: "faim_du_jour", sauvegarde: "Constitution", mesures: { jour: 2, total: 7, dd: 10, epuisement: 1 }, issue: "echec" }, "Fin du jour 2 : trop peu mangé, sauvegarde de Constitution 7 contre DD 10, ratée : 1 niveau d'Épuisement."],
  [{ sorte: "repas_du_soir", moyen: { cle: "ration", nom: "une ration est mangée" } }, "Avant de dormir, une ration est mangée."],
  [{ sorte: "cueillette_mangee", moyen: { cle: "x", nom: "Mûres" }, mesures: { quantite: 1 } }, "Avant de dormir, une portion est mangée : Mûres."],
  [{ sorte: "cueillette_mangee", moyen: { cle: "x", nom: "Mûres" }, mesures: { quantite: 3 } }, "Avant de dormir, 3 portions sont mangées : Mûres."],
  [{ sorte: "chute_lente", acteur: edran, mesures: { metres: 9 } }, "Edran descend lentement de 9 m (chute lente) : aucun dégât, toujours debout."],
  [{ sorte: "chute", acteur: edran, mesures: { metres: 9, degats: 8 }, chiffres: "3d6 = 8", circonstances: ["a_terre"] }, "Edran tombe de 9 m : 3d6 = 8 dégâts contondants, à terre à l'arrivée."],
  [{ sorte: "chute", acteur: edran, mesures: { metres: 9, degats: 0 }, chiffres: "3d6 = 8, 8 amortis par Chute ralentie (Réaction)" }, "Edran tombe de 9 m : 3d6 = 8, 8 amortis par Chute ralentie (Réaction) : 0 dégâts contondants."],
];

describe("ce que le corps endure (V4-303)", () => {
  it.each(DORES)("redonne la phrase d'avant au caractère près (%#)", (f, phrase) => expect(phraseParDefaut(f)).toBe(phrase));
  it("chaque sorte de cette famille a sa phrase dorée", () => expect(new Set(DORES.map(([f]) => f.sorte))).toEqual(new Set(Object.keys(CORPS))));
});
