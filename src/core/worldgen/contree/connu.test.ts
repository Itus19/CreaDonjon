import { describe, expect, it } from "vitest";
import type { Voyage } from "../../voyage/etat";
import { campagneDuDepart, contreeDuDepart } from "./campagne";
import { debutDeLaLigne, ouEstLePersonnage, trajetsConnus } from "./connu";
import { mondeDEssai } from "./essai";

/** V5-12 — le connu ne vient que des trajets faits, jamais de la route qui reste. */
const { monde } = mondeDEssai();
const [b1, b2] = [monde.villes.get("b-1")!, monde.villes.get("b-2")!];
const loin = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const voyage = (kmFaits: number, plus: object = {}) =>
  ({ originSiteId: "b-1", destinationSiteId: "b-2", index: 0, kmFaits, troncons: [{ from: "b-1", to: "b-2", km: 80, kind: "road" }], ...plus }) as unknown as Voyage;

describe("debutDeLaLigne", () => {
  const ligne = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
  it("coupe à la part de la longueur", () => {
    expect(debutDeLaLigne(ligne, 0.75)).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }]);
    expect(debutDeLaLigne(ligne, 0)).toEqual([{ x: 0, y: 0 }]);
    expect(debutDeLaLigne(ligne, 2)).toEqual(ligne);
  });
});

describe("où est le personnage", () => {
  it("à sa ville, à son hameau, ou nulle part", () => {
    expect(ouEstLePersonnage(monde, { lieu: "b-1" })).toEqual({ x: b1.x, y: b1.y });
    expect(ouEstLePersonnage(monde, { lieu: "hameau:61:70" })).toEqual({ x: 61.5, y: 70.5 });
    expect(ouEstLePersonnage(monde, { lieu: null })).toBeNull();
    expect(ouEstLePersonnage(monde, { lieu: "inconnu" })).toBeNull();
  });

  it("en route, entre les deux villes, du bon côté", () => {
    const debut = ouEstLePersonnage(monde, { voyage: voyage(8), lieu: null })!;
    const fin = ouEstLePersonnage(monde, { voyage: voyage(72), lieu: null })!;
    expect(loin(debut, b1)).toBeLessThan(15);
    expect(loin(fin, b2)).toBeLessThan(15);
  });

  it("sur un chemin de campagne, à la case atteinte", () => {
    const contree = contreeDuDepart(monde, "b-1")!;
    const h = contree.habitats.find((x) => Math.hypot(x.i - 60, x.j - 60) > 8)!;
    const campagne = campagneDuDepart(monde, contree, { origine: "b-1", vers: h.id, nommer: () => "Lormel" })!;
    const km = campagne.liens[0]!.km;
    const v = voyage(km, { campagne, troncons: [{ from: "b-1", to: h.id, km, kind: "trail" }] });
    expect(ouEstLePersonnage(monde, { voyage: v, lieu: null })).toEqual({ x: h.i + 0.5, y: h.j + 0.5 });
  });
});

describe("les trajets connus", () => {
  it("une route qui a sa page est connue entière ; celle où l'on marche, jusqu'où l'on en est", () => {
    const base = { routes: ["b-1|b-2|road"], pas: undefined, ici: null };
    const entiere = trajetsConnus(monde, base).flat();
    expect(Math.min(...entiere.map((p) => loin(p, b2)))).toBeLessThan(2);
    const enChemin = trajetsConnus(monde, { ...base, voyage: voyage(20) }).flat();
    expect(enChemin.length).toBeGreaterThan(1);
    expect(Math.min(...enChemin.map((p) => loin(p, b2)))).toBeGreaterThan(40);
  });

  it("les pas hors des routes comptent, une traversée en mer ne trace rien", () => {
    expect(trajetsConnus(monde, { routes: ["b-1|b-2|sea"], pas: { "b-1": [61, 62] }, ici: { x: 1, y: 2 } })).toEqual([[{ x: 61.5, y: 62.5 }], [{ x: 1, y: 2 }]]);
  });
});
