import { describe, expect, it } from "vitest";
import { Alea } from "./alea";
import { Graph } from "./graph";
import { Pt } from "./point";
import { borders, buffer, compactness, cut, findEdge, rect, shrinkEq, square } from "./polygon";
import { Voronoi } from "./voronoi";

/** V3.2-130 — la géométrie portée de TownGeneratorOS, vérifiée sur des cas faits à la main. */

describe("l'aléa de Watabou", () => {
  it("suit la congruence 48271 modulo 2³¹−1, et la même graine rend la même suite", () => {
    const a = new Alea(1);
    expect(a.float()).toBeCloseTo(48271 / 2147483647, 12);
    const b = new Alea(42);
    const c = new Alea(42);
    expect([b.float(), b.int(0, 10), b.bool()]).toEqual([c.float(), c.int(0, 10), c.bool()]);
  });

  it("une graine nulle ne fige pas la suite", () => {
    const a = new Alea(0);
    expect(a.float()).not.toBe(a.float());
  });
});

describe("les polygones", () => {
  it("l'aire d'un rectangle, et sa compacité", () => {
    expect(Math.abs(square(rect(4, 2)))).toBeCloseTo(8, 9);
    expect(compactness(rect(1, 1))).toBeCloseTo(Math.PI / 4, 6);
  });

  it("couper un carré en deux garde l'aire, et la rue en retire", () => {
    const carre = rect(10, 10);
    const [a, b] = cut(carre, new Pt(0, -20), new Pt(0, 20));
    expect(Math.abs(square(a!)) + Math.abs(square(b!))).toBeCloseTo(100, 6);
    const [c, d] = cut(carre, new Pt(0, -20), new Pt(0, 20), 2);
    expect(Math.abs(square(c!)) + Math.abs(square(d!))).toBeCloseTo(80, 6);
  });

  it("une droite qui ne traverse pas laisse le polygone entier", () => {
    expect(cut(rect(2, 2), new Pt(5, -1), new Pt(5, 1))).toHaveLength(1);
  });

  it("rentrer un carré de 1 de chaque côté", () => {
    expect(Math.abs(square(shrinkEq(rect(10, 10), 1)))).toBeCloseTo(64, 6);
    expect(Math.abs(square(buffer(rect(10, 10), [1, 1, 1, 1])))).toBeCloseTo(64, 6);
  });

  it("deux polygones voisins partagent une arête, par identité de sommets", () => {
    const a = new Pt(0, 0);
    const b = new Pt(1, 0);
    const p1 = [a, b, new Pt(0.5, 1)];
    const p2 = [b, a, new Pt(0.5, -1)];
    expect(borders(p1, p2)).toBe(true);
    expect(findEdge(p2, b, a)).toBe(0);
    // Mêmes coordonnées, autres objets : pas voisins.
    expect(borders(p1, [new Pt(1, 0), new Pt(0, 0), new Pt(0.5, -1)])).toBe(false);
  });
});

describe("le Voronoï", () => {
  it("chaque point intérieur a sa cellule, et les cellules réelles ne touchent pas le cadre", () => {
    const alea = new Alea(7);
    const pts = Array.from({ length: 40 }, () => new Pt(alea.float() * 100, alea.float() * 100));
    const v = Voronoi.build(pts);
    const regions = v.partioning();
    expect(regions.length).toBeGreaterThan(5);
    expect(regions.length).toBeLessThan(40);
    for (const r of regions) expect(v.frame).not.toContain(r.seed);
  });

  it("un relâchement garde le nombre de germes", () => {
    // Des points en position générale : deux sommets alignés sur un axe donnent un cercle circonscrit
    // indéfini, comme dans le code d'origine (ses points en spirale ne le sont jamais).
    const alea = new Alea(3);
    const pts = Array.from({ length: 20 }, () => new Pt(alea.float() * 50, alea.float() * 50));
    const avant = Voronoi.build(pts);
    const apres = Voronoi.relax(avant);
    expect(apres.points.length).toBe(avant.points.length);
  });
});

describe("le graphe", () => {
  it("trouve un chemin, à l'envers (du but au départ), et rien sans lien", () => {
    const g = new Graph();
    const [a, b, c, d] = [g.add(), g.add(), g.add(), g.add()];
    a!.link(b!, 1);
    b!.link(c!, 1);
    a!.link(c!, 5);
    expect(g.aStar(a!, c!)).toEqual([c, b, a]);
    expect(g.aStar(a!, d!)).toBeNull();
  });
});

describe("le cercle d'un triangle", () => {
  it("se calcule même quand le réordonnancement aligne deux sommets sur un axe", async () => {
    const { Triangle } = await import("./voronoi");
    // Remis dans le sens direct, (0,0) et (-10,0) se suivent : même y, tangente infinie.
    const t = new Triangle(new Pt(0, 0), new Pt(0, 10), new Pt(-10, 0));
    expect(t.c.x).toBeCloseTo(-5, 9);
    expect(t.c.y).toBeCloseTo(5, 9);
    expect(t.r).toBeCloseTo(Math.SQRT2 * 5, 9);
  });
});
