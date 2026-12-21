import { describe, expect, it } from "vitest";
import { opDAttirer, permiseParLesObstacles, phraseDesBranches, placeAupresDansLaPiece, placeAupresDe, sauvegardeReussie } from "./branchesDeLArbre";
import type { SpacePlan } from "../worldgen/spacePlan";
import { distance } from "./geometry";
import { zActivation, zEventTrigger, eventOperationProblems } from "../schemas/rule-blocks/playable";

const op = { op: "pull_near" as const, save: { ability: "str" as const, dc: { op: "num" as const, value: 14 } }, within_m: 1.5, speed_zero: true as const };

describe("Branches de l'arbre (pull_near)", () => {
  it("le déclencheur turn_started accepte une autre créature à portée, et l'opération n'a de sens que là", () => {
    expect(zEventTrigger.safeParse({ on: "event", event: "turn_started", subject: "any", range: { value: 9, unit: "m" } }).success).toBe(true);
    expect(zEventTrigger.safeParse({ on: "event", event: "turn_started", subject: "self" }).success).toBe(false);
    expect(eventOperationProblems({ on: "event", event: "turn_started", subject: "enemy" }, [op])).toEqual([]);
    expect(eventOperationProblems({ on: "event", event: "turn_ended", subject: "enemy" }, [op])).toHaveLength(1);
  });

  it("lit l'opération d'une activation", () => {
    const a = zActivation.parse({ id: "b", label: { fr: "Branches" }, cost: { action: "reaction", resources: [] }, targets: { kind: "self" }, effects: [], variants: null, trigger: { on: "event", event: "turn_started", subject: "enemy", range: { value: 9, unit: "m" } }, event_operations: [op] });
    expect(opDAttirer(a)?.within_m).toBe(1.5);
    expect(opDAttirer({ event_operations: [] })).toBeNull();
  });

  it("pose la créature à 1,5 m du barbare, la place la plus proche d'elle", () => {
    const q = placeAupresDe({ pres: { x: 0, y: 0 }, depuis: { x: 9, y: 0 }, autres: [], rayonM: 1.5 });
    expect(q).toEqual({ x: 1.5, y: 0 });
  });

  it("évite une place prise ou interdite, et passe à l'anneau suivant quand tout est pris", () => {
    const q = placeAupresDe({ pres: { x: 0, y: 0 }, depuis: { x: 9, y: 0 }, autres: [{ x: 1.5, y: 0 }], rayonM: 1.5 });
    expect(q && distance(q, { x: 0, y: 0 })).toBeLessThanOrEqual(2.2);
    expect(q).not.toEqual({ x: 1.5, y: 0 });
    const autour = [-1.5, 0, 1.5].flatMap((x) => [-1.5, 0, 1.5].map((y) => ({ x, y }))).filter((p) => p.x !== 0 || p.y !== 0);
    const loin = placeAupresDe({ pres: { x: 0, y: 0 }, depuis: { x: 9, y: 0 }, autres: autour, rayonM: 1.5 });
    expect(loin).toEqual({ x: 3, y: 0 });
    const mur = permiseParLesObstacles([{ c: 1, r: 0, k: "wall" }]);
    expect(placeAupresDe({ pres: { x: 0.75, y: 0.75 }, depuis: { x: 9.75, y: 0.75 }, autres: [], rayonM: 1.5, permis: mur })).not.toEqual({ x: 2.25, y: 0.75 });
  });

  it("déjà au contact, elle reste où elle est", () => {
    expect(placeAupresDe({ pres: { x: 0, y: 0 }, depuis: { x: 1.5, y: 0 }, autres: [], rayonM: 1.5 })).toBeNull();
  });

  it("dit l'issue du jet", () => {
    expect(sauvegardeReussie({ total: 14, dd: 14 })).toBe(true);
    const rate = phraseDesBranches({ nom: "Branches", reacteur: "Brune", cible: "le gobelin", caracteristique: "Force", jet: { d20: 3, total: 5, dd: 14 }, vitesseZero: true, deplacee: true });
    expect(rate).toContain("téléportée près de Brune");
    expect(rate).toContain("Vitesse tombe à 0");
    expect(phraseDesBranches({ nom: "Branches", reacteur: "Brune", cible: "le gobelin", caracteristique: "Force", jet: { d20: 18, total: 20, dd: 14 }, vitesseZero: true, deplacee: false })).toContain("résiste");
  });
});

describe("Branches de l'arbre en solo, dans le plan de la pièce", () => {
  const salle: SpacePlan = { width: 20, depth: 10, exits: [], furniture: [], unplaced: [] };
  it("pose la créature près du barbare, du côté d'où elle vient", () => {
    const at = { pj: { x: 5, y: 5 }, orc: { x: 14, y: 5 } };
    const q = placeAupresDansLaPiece({ plan: salle, at, presId: "pj", cibleId: "orc", rayonM: 1.5 })!;
    expect(distance(q, at.pj)).toBeLessThanOrEqual(1.5 * Math.SQRT2 + 1e-9);
    expect(q.x).toBeGreaterThan(5);
  });
  it("déjà au contact, rien ne bouge", () => {
    expect(placeAupresDansLaPiece({ plan: salle, at: { pj: { x: 5, y: 5 }, orc: { x: 6, y: 5 } }, presId: "pj", cibleId: "orc", rayonM: 1.5 })).toBeNull();
  });
});
