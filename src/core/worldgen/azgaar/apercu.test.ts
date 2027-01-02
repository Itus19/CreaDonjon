import { describe, expect, it } from "vitest";
import { apercuDeLaCarte } from "./apercu";
import { petiteCarteClimat, petiteCarteDessinable } from "./petiteCarte";
import { azgaarFileToWorldExport } from "./toWorldExport";

describe("l'aperçu d'une carte générée (V4-245)", () => {
  it("annonce le même monde que l'import, sans simuler l'histoire", () => {
    const carte = petiteCarteClimat();
    const { summary } = azgaarFileToWorldExport(carte);
    expect(apercuDeLaCarte(carte)).toMatchObject({ nom: summary.name, anneePresente: summary.presentYear, deLaCarte: { villes: summary.sites, etats: summary.states, dureeMinimum: summary.minYears }, deLaTerre: null });
  });

  it("dessine les terres sans rien dévoiler : ni ville, ni route, ni frontière", () => {
    const terres = apercuDeLaCarte(petiteCarteDessinable()).terres;
    if (!terres) return expect.unreachable("la petite carte se dessine");
    expect(terres.cells.biome.length).toBeGreaterThan(0);
    expect([terres.sites, terres.states, terres.routes]).toEqual([[], [], []]);
    expect(terres.cells.state.every((s) => s === null)).toBe(true);
  });

  it("refuse ce qui n'est pas une carte", () => {
    expect(() => apercuDeLaCarte({ pack: {} })).toThrow();
  });
});
