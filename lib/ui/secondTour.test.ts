import { describe, expect, it } from "vitest";
import { ordreAvecSecondsTours, secondsToursDeLaVue } from "./secondTour";

const ps = [
  { id: "nyx", initiative: 18 },
  { id: "ogre", initiative: 12 },
  { id: "loup", initiative: 5 },
];

describe("V4-126 — l'ordre affiché avec le second tour", () => {
  it("une ligne « 2e tour » à 8, active quand le second tour est ouvert sur la ligne de Nyx", () => {
    const fermes = ordreAvecSecondsTours(ps, [{ index: 0, rang: 8, ouvert: false }], { turnIndex: 0, enCours: true });
    expect(fermes.map((e) => [e.cle, e.initiative, e.actif])).toEqual([
      ["nyx", 18, true],
      ["ogre", 12, false],
      ["nyx:second", 8, false],
      ["loup", 5, false],
    ]);
    const ouvert = ordreAvecSecondsTours(ps, [{ index: 0, rang: 8, ouvert: true }], { turnIndex: 0, enCours: true });
    expect(ouvert.filter((e) => e.actif).map((e) => e.cle)).toEqual(["nyx:second"]);
  });

  it("sans second tour, l'ordre tel quel ; la vue des joueuses donne ses seconds tours par index", () => {
    expect(ordreAvecSecondsTours(ps, [], { turnIndex: 1, enCours: true }).map((e) => `${e.cle}${e.actif ? "*" : ""}`)).toEqual(["nyx", "ogre*", "loup"]);
    expect(secondsToursDeLaVue([{}, { secondTour: { rang: 3, ouvert: false } }])).toEqual([{ index: 1, rang: 3, ouvert: false }]);
  });
});
