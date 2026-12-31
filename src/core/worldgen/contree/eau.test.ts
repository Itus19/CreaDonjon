import { describe, expect, it } from "vitest";
import { cadreDe, rangDe, voisinesDe } from "./cadre";
import { batirLEau, EAU } from "./eau";
import { mondeDEssai } from "./essai";
import { batirLeTerrain } from "./terrain";

/** V5-11, rang 2. */
describe("batirLEau", () => {
  const { monde } = mondeDEssai();
  const entier = batirLeTerrain(monde, cadreDe({ x0: 0, y0: 0, x1: 160, y1: 120 }));
  const eaux = batirLEau(monde, entier);

  it("froisse la côte : la mer mord sur la terre et la terre sur la mer, sans s'en éloigner", () => {
    const echangees = [...eaux.eau.keys()].filter((k) => (entier.cellule[k] === 0) !== (eaux.eau[k] === EAU.mer) && eaux.eau[k] !== EAU.riviere);
    expect(echangees.length).toBeGreaterThan(20);
    for (const k of echangees) {
      const [i, j] = [k % 160, Math.floor(k / 160)];
      expect(Math.min(Math.abs(i - 40), Math.abs(j - 40))).toBeLessThan(14);
    }
  });

  it("mène la rivière d'un seul tenant d'un bout à l'autre", () => {
    const depart = rangDe(entier.cadre, 140, 20);
    const but = rangDe(entier.cadre, 100, 100);
    expect(eaux.eau[depart]).toBe(EAU.riviere);
    const vues = new Set([depart]);
    for (const k of vues) for (const v of voisinesDe(entier.cadre, k)) if (eaux.eau[v] === EAU.riviere) vues.add(v);
    expect(vues.has(but)).toBe(true);
  });

  it("n'ouvre de gué que sur la rivière, et aucun sur une rivière large", () => {
    expect([...eaux.gue.keys()].some((k) => eaux.gue[k] === 1)).toBe(true);
    expect([...eaux.gue.keys()].every((k) => eaux.gue[k] === 0 || eaux.eau[k] === EAU.riviere)).toBe(true);
  });

  it("creuse une oasis sous la ville du désert, et compte les distances à l'eau douce", () => {
    const desert = mondeDEssai({ biome: "hot_desert", temperature: 27, pluie: 2 }).monde;
    const t = batirLeTerrain(desert, cadreDe(desert.cellules[5]!.bornes, 7));
    const e = batirLEau(desert, t);
    const ville = rangDe(t.cadre, 60, 60);
    expect(e.eau[ville]).toBe(EAU.oasis);
    expect(e.douce[ville]).toBe(0);
    expect(e.douce[ville + 2]).toBe(2);
  });
});
