import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { SettlementBlockData } from "../../schemas/blocks/settlement";
import { batimentsDesLieux, espacesDesRues, placeANoter, type LieuARaccorder } from "./lieuxDuPlan";
import { planDeVille, type PlanPoint, type TownPlan } from "./planDeVille";
import { distanceALaLigne } from "./riviere";
import { directionDe, ecartDeDirection, type SiteDeVille } from "./site";

/** V5-13 — le plan d'une ville suit ce que la carte dit de son site, et sa société. */

const centre = (l: readonly PlanPoint[]) => ({ x: l.reduce((s, p) => s + p.x, 0) / l.length, y: l.reduce((s, p) => s + p.y, 0) / l.length });
const ville = (seed: number, site: SiteDeVille, plus: Partial<SettlementBlockData> = {}) =>
  planDeVille({ seed, population: 6_000, zone: "ville", wealth: "correcte", townFeatures: { walls: true, plaza: true, temple: true }, trades: [{ key: "artisan·e", share: 70 }], ...plus, site });
const batis = (p: TownPlan) => p.wards.flatMap((w) => w.buildings);
const genres = (p: TownPlan) => p.wards.filter((w) => w.withinCity).map((w) => w.kind).sort();
const GRAINES = [1, 2, 3, 4, 5, 6];

describe("sans site : l'ancien tirage", () => {
  it("rend le même plan qu'avant V5-13, au bâtiment près", () => {
    const empreinte = (p: TownPlan) =>
      createHash("sha256").update(JSON.stringify([p.wards.map((w) => [w.kind, w.shape, w.withinCity, w.withinWalls, w.buildings]), p.wall, p.citadel, p.plaza, p.streets, p.water, p.radius])).digest("hex").slice(0, 16);
    expect([
      empreinte(planDeVille({ seed: 42, population: 6_000, townFeatures: { walls: true, plaza: true } })),
      empreinte(planDeVille({ seed: 7, population: 800 })),
      empreinte(planDeVille({ seed: 9, population: 30_000, townFeatures: { port: true, citadel: true } })),
    ]).toEqual(["751226ce78f07796", "e3cc4cb838d2dddc", "92b17a41396773c8"]);
  });
});

describe("le site d'une ville", () => {
  it("met la mer du côté que dit la carte, et des quais au bord", () => {
    for (const seed of GRAINES) {
      const p = ville(seed, { sea: 180, roads: [0] }, { townFeatures: { port: true, walls: true } });
      const eau = centre(p.water.map(centre));
      expect(ecartDeDirection(directionDe(eau.x, eau.y), 180)).toBeLessThan(45);
      expect(p.quays.length).toBeGreaterThan(0);
    }
  });

  it("ouvre une porte vers chaque route", () => {
    for (const seed of GRAINES) {
      const p = ville(seed, { roads: [90, 210] });
      const portes = p.wall!.gates.map((g) => directionDe(g.x, g.y));
      for (const voie of [90, 210]) expect(Math.min(...portes.map((d) => ecartDeDirection(d, voie)))).toBeLessThan(60);
    }
  });

  it("n'enclot jamais un trou au lieu de la ville", () => {
    // La graine 24 prenait le contour de trois sommets d'un creux entre deux quartiers.
    expect(ville(24, { roads: [90, 210] }, { population: 20_000, townFeatures: { walls: true, plaza: true } }).wall!.shape.length).toBeGreaterThan(12);
  });

  it("laisse passer le fleuve : un pont au moins, et rien de bâti sur l'eau", () => {
    for (const seed of GRAINES) {
      const p = ville(seed, { river: { from: 0, to: 180, width: 20 }, roads: [90, 270] });
      expect(p.bridges.length).toBeGreaterThan(0);
      const [lit] = p.water;
      for (const b of batis(p)) expect(distanceALaLigne(centre(b), [...lit!, lit![0]!])).toBeGreaterThan(1);
      expect(p.plaza).not.toBeNull();
    }
  });

  it("sous cinq cents âmes, un village : ni muraille, ni quartiers, des maisons le long de ses chemins", () => {
    for (const seed of GRAINES) {
      const p = planDeVille({ seed, population: 200, site: { roads: [45, 200] } });
      expect([p.wall, p.citadel]).toEqual([null, null]);
      expect(batis(p).length).toBeGreaterThan(20);
      expect(p.wards.filter((w) => w.buildings.length > 0).every((w) => ["village", "farm", "temple", "countryside"].includes(w.kind))).toBe(true);
      expect(p.streets.length).toBeGreaterThan(0);
    }
  });
});

describe("la société d'une ville", () => {
  const site: SiteDeVille = { roads: [90, 270] };

  it("donne d'autres quartiers à deux villes de même taille", () => {
    const riche = ville(3, site, { population: 20_000, wealth: "reputee" });
    const pauvre = ville(3, site, { population: 20_000, wealth: "modeste", trades: [{ key: "mineur·euse", share: 60 }, { key: "forgeron·ne", share: 20 }] });
    expect(genres(riche)).not.toEqual(genres(pauvre));
    expect(genres(riche).filter((k) => k === "patriciate").length).toBeGreaterThan(genres(pauvre).filter((k) => k === "patriciate").length);
    expect(pauvre.wards.map((w) => w.trade)).toContain("mineur·euse");
  });

  it("un quartier qui change ne redessine pas les autres", () => {
    const [avant, apres] = [ville(5, site, { trades: [{ key: "tisserand·e", share: 40 }] }), ville(5, site, { trades: [{ key: "mineur·euse", share: 40 }] })];
    expect(apres.streets).toEqual(avant.streets);
    const memes = avant.wards.filter((w, k) => JSON.stringify(w.buildings) === JSON.stringify(apres.wards[k]!.buildings));
    expect(memes.length).toBeGreaterThan(avant.wards.length * 0.8);
  });
});

describe("les lieux d'une ville qui a son site", () => {
  const plan = ville(11, { roads: [90, 210], river: { from: 0, to: 160, width: 14 } });
  const aire = (l: readonly PlanPoint[]) => Math.abs(l.reduce((s, a, k) => s + a.x * l[(k + 1) % l.length]!.y - l[(k + 1) % l.length]!.x * a.y, 0)) / 2;
  const forme = (p: TownPlan, b: { ward: number; building: number }) => p.wards[b.ward]!.buildings[b.building]!;

  it("un lieu à beaucoup de pièces prend un bâtiment où elles tiennent", () => {
    const lieux: LieuARaccorder[] = Array.from({ length: 8 }, (_, k) => ({ id: `auberge-${k}`, type: "inn", besoin: { petit: 7, grand: 11, sol: 90, total: 250 } }));
    for (const b of batimentsDesLieux(plan, lieux, 11).values()) expect(aire(forme(plan, b))).toBeGreaterThanOrEqual(100);
  });

  it("une place notée reste la même, quand la ville grandit comme quand d'autres lieux naissent", () => {
    const lieux: LieuARaccorder[] = [{ id: "auberge", type: "inn" }, { id: "forge", type: "workshop" }];
    const espaces = espacesDesRues(plan);
    const places = Object.fromEntries([...batimentsDesLieux(plan, lieux, 11)].map(([id, b]) => [id, placeANoter(plan, espaces, b)]));
    const relu = batimentsDesLieux(plan, [{ id: "nouveau", type: "inn" }, ...lieux], 11, places);
    expect(relu.get("auberge")).toEqual(batimentsDesLieux(plan, lieux, 11).get("auberge"));
    const grande = ville(11, { roads: [90, 210], river: { from: 0, to: 160, width: 14 } }, { population: 12_000 });
    const apres = batimentsDesLieux(grande, lieux, 11, places);
    for (const { id } of lieux) {
      const c = centre(forme(grande, apres.get(id)!));
      expect(Math.hypot(c.x - places[id]!.x, c.y - places[id]!.y)).toBeLessThan(40);
    }
  });
});
