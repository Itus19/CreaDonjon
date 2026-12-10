import { describe, expect, it } from "vitest";
import { sourceDeMagieALaFiche } from "./sourceDeMagie";

describe("sourceDeMagieALaFiche (V4-134, esquisse 3A)", () => {
  it("montre les restants, les emplacements créés et le gain d'une conversion", () => {
    const r = sourceDeMagieALaFiche({ slots: { 1: 4, 2: 3, 3: 2 }, depenses: { "1": 2, "2": -1, "3": 2 }, pointsMax: 5, pointsUtilises: 4, niveauEnsorceleur: 5 });
    expect(r.lignes).toEqual([
      { niveau: 1, total: 4, restants: 2, crees: 0, gain: 1 },
      { niveau: 2, total: 3, restants: 4, crees: 1, gain: 2 },
      { niveau: 3, total: 2, restants: 0, crees: 0, gain: 0 },
    ]);
    expect(r.points).toEqual({ restants: 1, max: 5 });
  });

  it("propose les créations du niveau d'ensorceleur, grisées faute de points", () => {
    const r = sourceDeMagieALaFiche({ slots: { 1: 4, 2: 3, 3: 2 }, depenses: {}, pointsMax: 5, pointsUtilises: 2, niveauEnsorceleur: 5 });
    expect(r.creations).toEqual([
      { niveau: 1, cout: 2, possible: true },
      { niveau: 2, cout: 3, possible: true },
      { niveau: 3, cout: 5, possible: false },
    ]);
  });

  it("aucun gain quand tous les points sont là", () => {
    const r = sourceDeMagieALaFiche({ slots: { 1: 2 }, depenses: {}, pointsMax: 2, pointsUtilises: 0, niveauEnsorceleur: 2 });
    expect(r.lignes[0]?.gain).toBe(0);
  });
});
