import { describe, expect, it } from "vitest";
import { mondeDEssai } from "./essai";
import { indexerLaContree, oasisDe } from "./monde";

/** V5-11 — ce que le palier Monde dit à la contrée. */
describe("indexerLaContree", () => {
  it("donne chaque cellule de terre au pays de la ville la plus proche, et la mer à personne", () => {
    const { monde } = mondeDEssai();
    expect(monde.cellules[0]!.pays).toBeNull();
    expect(monde.cellules[5]!.pays).toBe("b-1");
    expect(monde.cellules[7]!.pays).toBe("b-2");
    expect([...monde.pays.values()].flat().sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it("compte cinq ruraux pour une personne en ville, sans dépasser ce que la terre porte", () => {
    const { monde } = mondeDEssai({ population: 1_000 });
    for (const [id, cellules] of monde.pays) {
      const ruraux = cellules.reduce((n, c) => n + monde.cellules[c]!.ruraux, 0);
      expect(ruraux / monde.villes.get(id)!.population).toBeGreaterThan(4.9);
      expect(ruraux / monde.villes.get(id)!.population).toBeLessThan(5.1);
    }
    const bondee = mondeDEssai({ population: 2_000_000 }).monde;
    expect(Math.max(...bondee.cellules.map((c) => c.ruraux))).toBeLessThan(100_000);
  });

  it("peuple moins les cellules à l'écart de toute voie et de toute eau douce", () => {
    const { monde } = mondeDEssai();
    expect(monde.cellules[5]!.ruraux).toBeGreaterThan(3 * monde.cellules[1]!.ruraux);
  });

  it("reconnaît les voisines par leur arête commune, dans le même sens des deux côtés", () => {
    const { monde } = mondeDEssai();
    const deCinq = monde.cellules[5]!.aretes.find((a) => a.voisine === 6)!;
    const deSix = monde.cellules[6]!.aretes.find((a) => a.voisine === 5)!;
    expect(deCinq.sommets).toEqual(deSix.sommets);
    expect(monde.cote(deCinq)).toBe(monde.cote(deSix));
    expect(monde.cellules[5]!.aretes.map((a) => a.voisine).sort()).toEqual([1, 4, 6, 9]);
  });

  it("donne au tracé d'une route le genre que l'histoire lui voit aujourd'hui (V4-214)", () => {
    const { geo, aIndexer } = mondeDEssai();
    const partout = { x0: 0, y0: 0, x1: 160, y1: 120 };
    const abandonnee = indexerLaContree(geo, { ...aIndexer, links: [{ a: "b-1", b: "b-2", kind: "trail", distanceKm: 80 }] });
    expect(abandonnee.voiesDans(partout).map((v) => v.genre).sort()).toEqual(["road", "trail", "trail"]);
  });

  it("trace un lien de ville en ville, et rend le même chemin dans l'autre sens", () => {
    const { monde } = mondeDEssai();
    const aller = monde.traceDuLien("b-1", "b-2")!;
    expect(aller[0]).toEqual({ x: 60, y: 60 });
    expect(aller.at(-1)).toEqual({ x: 140, y: 60 });
    expect([...monde.traceDuLien("b-2", "b-1")!].reverse()).toEqual(aller);
    expect(monde.traceDuLien("b-1", "ailleurs")).toBeNull();
  });

  it("ne donne d'oasis qu'au désert habité et sans rivière", () => {
    const { monde } = mondeDEssai({ biome: "hot_desert", temperature: 27, pluie: 2 });
    expect(oasisDe(monde.cellules[5]!)).toBeGreaterThan(0);
    expect(oasisDe(monde.cellules[6]!)).toBe(0);
    expect(oasisDe(mondeDEssai().monde.cellules[5]!)).toBe(0);
  });
});
