import { describe, expect, it } from "vitest";
import { calculerLHistoire, CalculAnnule } from "./calculerLHistoire";
import { azgaarFileToWorldExportAvecInstantane } from "@/src/core/worldgen/azgaar/toWorldExport";
import { petiteCarte } from "@/src/core/worldgen/azgaar/petiteCarte";

describe("calculerLHistoire (V3.2-197), sans Web Worker", () => {
  it("rend le même monde que le calcul direct, avec un avancement par siècle", async () => {
    expect(typeof Worker).toBe("undefined");
    const siecles: number[] = [];
    const calcul = calculerLHistoire({ json: petiteCarte(), years: 350 }, (m) => siecles.push(m.siecle));
    expect(await calcul.resultat).toEqual(await azgaarFileToWorldExportAvecInstantane(petiteCarte(), { years: 350 }));
    expect(siecles).toEqual([1, 2, 3, 4]);
  });

  it("annuler rejette le calcul sans résultat", async () => {
    const calcul = calculerLHistoire({ json: petiteCarte(), years: 350 }, () => calcul.annuler());
    await expect(calcul.resultat).rejects.toBeInstanceOf(CalculAnnule);
  });

  it("une carte illisible rejette avec le message du noyau", async () => {
    await expect(calculerLHistoire({ json: {} }, () => {}).resultat).rejects.toThrow(/carte Azgaar/);
  });
});
