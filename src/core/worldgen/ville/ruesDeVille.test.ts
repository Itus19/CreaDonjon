import { describe, expect, it } from "vitest";
import { batimentsDesLieux, espacesDesRues } from "./lieuxDuPlan";
import { planDeVille } from "./planDeVille";
import {
  cheminDesRues,
  directionVers,
  entreeDeVille,
  grapheDesRues,
  minutesDeMarche,
  porteDuLieu,
  tronconCourant,
} from "./ruesDeVille";

/** V3.2-163 — marcher dans les rues : le graphe des tronçons, le plus court chemin, le tronçon courant. */

const plan = planDeVille({ seed: 11, population: 8_000, townFeatures: { walls: true, plaza: true } });
const graphe = grapheDesRues(plan);

describe("grapheDesRues", () => {
  it("reprend tous les tronçons et la place, et toute la ville se rejoint", () => {
    expect(graphe.espaces.map((e) => e.id)).toEqual(espacesDesRues(plan).map((e) => e.id));
    const vus = new Set([graphe.espaces[0]!.id]);
    const file = [graphe.espaces[0]!.id];
    while (file.length > 0) {
      for (const v of graphe.voisins.get(file.pop()!)!) {
        if (vus.has(v)) continue;
        vus.add(v);
        file.push(v);
      }
    }
    expect(vus.size).toBe(graphe.espaces.length);
  });

  it("deux tronçons qui se suivent sur la même rue sont voisins, dans les deux sens", () => {
    const rue = plan.streets.findIndex((_, s) => graphe.espaces.some((e) => e.id === `rue-${s}-1`));
    expect(rue).toBeGreaterThanOrEqual(0);
    expect(graphe.voisins.get(`rue-${rue}-0`)).toContain(`rue-${rue}-1`);
    expect(graphe.voisins.get(`rue-${rue}-1`)).toContain(`rue-${rue}-0`);
  });

  it("la place touche les rues qui y arrivent", () => {
    expect(graphe.voisins.get("place")!.length).toBeGreaterThan(0);
    for (const v of graphe.voisins.get("place")!) expect(graphe.voisins.get(v)).toContain("place");
  });

  it("le même plan rend le même graphe", () => {
    expect(grapheDesRues(plan)).toEqual(graphe);
  });
});

describe("cheminDesRues", () => {
  it("sur place, aucun pas", () => {
    expect(cheminDesRues(graphe, "place", "place")).toEqual({ troncons: ["place"], metres: 0 });
  });

  it("entre deux tronçons voisins, la moitié de chacun", () => {
    const a = graphe.espaces.find((e) => e.template === "rue")!;
    const b = graphe.espaces.find((e) => e.id === graphe.voisins.get(a.id)![0])!;
    const c = cheminDesRues(graphe, a.id, b.id)!;
    expect(c.troncons).toEqual([a.id, b.id]);
    expect(c.metres).toBeCloseTo(a.length / 2 + b.length / 2, 5);
  });

  it("suit les rues d'un bout à l'autre de la ville, chaque pas d'un tronçon à son voisin", () => {
    const [a, z] = [graphe.espaces[0]!, graphe.espaces[graphe.espaces.length - 2]!];
    const c = cheminDesRues(graphe, a.id, z.id)!;
    expect(c.troncons[0]).toBe(a.id);
    expect(c.troncons.at(-1)).toBe(z.id);
    for (let i = 1; i < c.troncons.length; i++) expect(graphe.voisins.get(c.troncons[i - 1]!)).toContain(c.troncons[i]);
    expect(new Set(c.troncons).size).toBe(c.troncons.length);
    expect(c.metres).toBeGreaterThan(0);
  });

  it("un tronçon inconnu n'a pas de chemin", () => {
    expect(cheminDesRues(graphe, "rue-999-0", "place")).toBeNull();
  });
});

describe("tronçons de la ville", () => {
  it("on entre par une porte de la muraille, sur le tronçon le plus proche d'elle", () => {
    const e = entreeDeVille(plan, graphe);
    expect(graphe.espaces).toContain(e);
    const porte = plan.wall!.gates[0]!;
    const proche = Math.min(...e.line.map((p) => Math.hypot(p.x - porte.x, p.y - porte.y)));
    expect(proche).toBeLessThan(plan.radius);
  });

  it("une ville sans muraille s'aborde par le bout de rue le plus loin du centre", () => {
    const ouverte = planDeVille({ seed: 5, population: 600, townFeatures: { walls: false } });
    const g = grapheDesRues(ouverte);
    const e = entreeDeVille(ouverte, g);
    const loin = (es: typeof g.espaces[number]) => Math.max(...es.line.map((p) => Math.hypot(p.x, p.y)));
    for (const autre of g.espaces) expect(loin(e)).toBeGreaterThanOrEqual(loin(autre));
  });

  it("la porte d'un lieu donne sur un tronçon ou sur la place", () => {
    const b = batimentsDesLieux(plan, [{ id: "chaudron", type: "inn" }], 11).get("chaudron")!;
    expect(graphe.espaces).toContain(porteDuLieu(plan, graphe, b));
  });

  it("le tronçon courant dit ses voisins, leur direction, et les lieux dont la porte y donne", () => {
    const lieux = [
      { id: "chaudron", type: "inn" as const },
      { id: "forge", type: "workshop" as const },
    ];
    const batiments = batimentsDesLieux(plan, lieux, 11);
    const porte = porteDuLieu(plan, graphe, batiments.get("chaudron")!);
    const t = tronconCourant(plan, graphe, batiments, porte.id);
    expect(t.piece).toBe(porte.id);
    expect(t.template).toBe(porte.template);
    expect(t.length).toBeCloseTo(porte.length, 5);
    expect(t.neighbours.map((n) => n.id).sort()).toEqual([...graphe.voisins.get(porte.id)!].sort());
    expect(t.doors).toContain("chaudron");
  });

  it("une direction en huit vents, le nord en haut du plan", () => {
    expect(directionVers({ x: 0, y: 0 }, { x: 0, y: -10 })).toBe("nord");
    expect(directionVers({ x: 0, y: 0 }, { x: 10, y: 0 })).toBe("est");
    expect(directionVers({ x: 0, y: 0 }, { x: -10, y: 10 })).toBe("sud-ouest");
  });

  it("le temps de marche, au pas d'une journée de voyage (80 m par minute), une minute au moins", () => {
    expect(minutesDeMarche(0)).toBe(0);
    expect(minutesDeMarche(10)).toBe(1);
    expect(minutesDeMarche(400)).toBe(5);
    expect(minutesDeMarche(401)).toBe(6);
  });
});
