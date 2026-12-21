import { describe, expect, it } from "vitest";
import { coupsDuMoment, dansLaZone } from "./zones";
import { auFeuDeLaZone, auFeuDesCibles, auFeuDesCiblesCochees, auFeuSurLePlan, brulent, caseBruleeAuPoint, caseDuPoint, caseLaPlusProche, casesBrulees, casesDuQuadrillage, casesExposees, enFeuAuPoint, feuxEteints, marqueDeBrulure, metLeFeuALaToile, toileConsumee } from "./toileQuiBrule";

/** V4-195 (Toile d'araignée) — chaque case de 1,50 m exposée au feu brûle un round, puis la toile n'y est plus. */
describe("la toile qui brûle", () => {
  const q = { centre: { x: 10, y: 10 }, size: 6, cell: 1.5 };

  it("découpe le cube de 6 m en 16 cases", () => {
    expect(casesDuQuadrillage(q)).toHaveLength(16);
    expect(caseDuPoint(q, { x: 7.2, y: 7.2 })).toEqual({ i: 0, j: 0 });
    expect(caseDuPoint(q, { x: 13, y: 13 })).toEqual({ i: 3, j: 3 });
    expect(caseDuPoint(q, { x: 20, y: 10 })).toBeNull();
  });

  it("lit et écrit les marques, en feu ou éteintes", () => {
    const m = [marqueDeBrulure({ i: 1, j: 2, exposant: "ligne-a" }), marqueDeBrulure({ i: 0, j: 0, exposant: null }), "restrained"];
    expect(m.slice(0, 2)).toEqual(["brule:1:2:ligne-a", "brule:0:0"]);
    expect(casesBrulees(m)).toEqual([{ i: 1, j: 2, exposant: "ligne-a" }, { i: 0, j: 0, exposant: null }]);
  });

  it("le feu prend les cases sous lui, pas celles déjà brûlées", () => {
    const deja = [{ i: 0, j: 0, exposant: null }];
    const feu = (p: { x: number; y: number }) => p.x < 10 && p.y < 10;
    expect(casesExposees(q, deja, feu, "l").map((c) => `${c.i},${c.j}`).sort()).toEqual(["0,1", "1,0", "1,1"]);
  });

  it("une case en feu brûle qui y commence son tour ; éteinte, elle n'est plus que vide", () => {
    const brulees = [{ i: 0, j: 0, exposant: "l" }, { i: 3, j: 3, exposant: null }];
    expect(enFeuAuPoint(q, brulees, { x: 7.5, y: 7.5 })).toBe(true);
    expect(enFeuAuPoint(q, brulees, { x: 12.5, y: 12.5 })).toBe(false);
    expect(caseBruleeAuPoint(q, brulees, { x: 12.5, y: 12.5 })).not.toBeNull();
  });

  it("au tour suivant de qui l'a allumé, le feu s'éteint", () => {
    expect(feuxEteints(["brule:1:1:l", "brule:2:2:autre", "brule:0:0"], "l")).toEqual({ retirer: ["brule:1:1:l"], poser: ["brule:1:1"] });
  });

  it("toutes les cases brûlées, la toile est consumée", () => {
    const toutes = casesDuQuadrillage(q).map((c) => ({ i: c.i, j: c.j, exposant: null }));
    expect(toileConsumee(q, toutes)).toBe(true);
    expect(toileConsumee(q, toutes.slice(1))).toBe(false);
  });

  it("la case la plus proche d'un point, hors des brûlées", () => {
    expect(caseLaPlusProche(q, [{ i: 0, j: 0, exposant: null }], { x: 6, y: 6 })).toMatchObject({ i: 0, j: 1 });
  });

  it("lit la phrase qui met le feu à la toile", () => {
    expect(metLeFeuALaToile("Je mets le feu à la toile avec ma torche")).toBe(true);
    expect(metLeFeuALaToile("j'enflamme la toile")).toBe(true);
    expect(metLeFeuALaToile("je découpe la toile")).toBe(false);
  });
});

describe("la toile qui brûle, lue par les zones", () => {
  const zone = {
    area: { shape: "cube" as const, size: 6, origin: "point" as const },
    anchor: "spell_object" as const,
    affects: "all" as const,
    self: true,
    hits: [{ when: ["enter" as const, "turn_start" as const], save: { ability: "dex" as const, dc: 13 }, conditions: ["restrained"], while_inside: true }],
    flammable: { cell_m: 1.5, damage: { amount: { op: "dice" as const, count: { op: "num" as const, value: 2 }, faces: 4 }, damage_type: "fire" } },
  };
  const posee = (brulees: { i: number; j: number; exposant: string | null }[]) => ({ instanceId: "toile", label: "Toile", source: "pj", bearer: "pj", centre: { x: 10, y: 10 }, zone, brulees });
  const campDe = () => "x";
  const jamais = () => false;

  it("une case brûlée n'est plus de la toile ; une case voisine l'est encore", () => {
    const z = posee([{ i: 0, j: 0, exposant: null }]);
    expect(dansLaZone(z, { x: 7.5, y: 7.5 })).toBe(false);
    expect(dansLaZone(z, { x: 9, y: 7.5 })).toBe(true);
  });

  it("dans une case en feu, le feu frappe au début du tour, sans la toile qui entrave", () => {
    const z = posee([{ i: 0, j: 0, exposant: "l" }]);
    const dus = coupsDuMoment({ zones: [z], creature: { id: "ogre", team: "pnj", pos: { x: 7.5, y: 7.5 } }, moment: "turn_start", campDe, dejaFrappe: jamais });
    expect(dus.map((d) => d.coup.damage?.damage_type ?? d.coup.conditions?.[0])).toEqual(["fire"]);
  });

  it("dans la toile intacte, rien ne brûle : la toile entrave", () => {
    const z = posee([{ i: 0, j: 0, exposant: "l" }]);
    const dus = coupsDuMoment({ zones: [z], creature: { id: "ogre", team: "pnj", pos: { x: 12, y: 12 } }, moment: "turn_start", campDe, dejaFrappe: jamais });
    expect(dus.map((d) => d.coup.conditions?.[0] ?? d.coup.damage?.damage_type)).toEqual(["restrained"]);
  });
});

describe("où brûle un sort", () => {
  it("une boule de feu brûle dans sa sphère ; des mains brûlantes dans leur cône", () => {
    const boule = auFeuDeLaZone({ shape: "sphere", size: 6, origin: "point" }, { x: 0, y: 0 }, { x: 10, y: 10 })!;
    expect(boule({ x: 12, y: 10 })).toBe(true);
    expect(boule({ x: 20, y: 10 })).toBe(false);
    const cone = auFeuDeLaZone({ shape: "cone", size: 4.5, origin: "self" }, { x: 0, y: 0 }, undefined, { x: 3, y: 0 })!;
    expect(cone({ x: 2, y: 0 })).toBe(true);
    expect(cone({ x: -2, y: 0 })).toBe(false);
    expect(auFeuDeLaZone({ shape: "cone", size: 4.5, origin: "self" }, { x: 0, y: 0 })).toBeNull();
  });
  it("un trait de feu brûle la case de sa cible", () => {
    const feu = auFeuDesCibles([{ x: 7.5, y: 7.5 }], 1.5);
    expect(feu({ x: 7.75, y: 7.75 })).toBe(true);
    expect(feu({ x: 9.25, y: 7.75 })).toBe(false);
  });
  it("le sort d'une créature sur le plan : sur sa cible, ou depuis elle", () => {
    expect(auFeuSurLePlan(null, { x: 0, y: 0 }, { x: 7.5, y: 7.5 })!({ x: 7.75, y: 7.75 })).toBe(true);
    const boule = auFeuSurLePlan({ shape: "sphere", size: 6, origin: "point" }, { x: 0, y: 0 }, { x: 10, y: 10 })!;
    expect(boule({ x: 14, y: 10 })).toBe(true);
    const souffle = auFeuSurLePlan({ shape: "cone", size: 9, origin: "self" }, { x: 0, y: 0 }, { x: 5, y: 0 })!;
    expect(souffle({ x: 8, y: 0 })).toBe(true);
    expect(auFeuSurLePlan(null, null, null)).toBeNull();
  });
  it("lit le feu dans la charge", () => {
    expect(brulent([{ action: "deal_damage", damage_type: "fire" }])).toBe(true);
    expect(brulent([{ action: "deal_damage", damage_type: "cold" }])).toBe(false);
  });
});

describe("auFeuDesCiblesCochees (V4-195, monstre à la table)", () => {
  it("brûle toute l'aire d'une sphère posée au centre des cibles cochées, pas seulement leurs cases", () => {
    const feu = auFeuDesCiblesCochees({ shape: "sphere", size: 6, origin: "point" }, { x: 0, y: 0 }, [{ x: 20, y: 20 }, { x: 24, y: 20 }]);
    expect(feu({ x: 22, y: 24 })).toBe(true);
    expect(feu({ x: 22, y: 30 })).toBe(false);
  });
  it("sans zone, seulement les cases des cibles", () => {
    const feu = auFeuDesCiblesCochees(null, { x: 0, y: 0 }, [{ x: 10, y: 10 }]);
    expect(feu({ x: 10.5, y: 10 })).toBe(true);
    expect(feu({ x: 13, y: 10 })).toBe(false);
  });
  it("un cône part du lanceur vers le centre des cibles", () => {
    const feu = auFeuDesCiblesCochees({ shape: "cone", size: 4.5, origin: "self" }, { x: 0, y: 0 }, [{ x: 4, y: 0 }]);
    expect(feu({ x: 2, y: 0 })).toBe(true);
    expect(feu({ x: -2, y: 0 })).toBe(false);
  });
});
