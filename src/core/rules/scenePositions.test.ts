import { describe, expect, it } from "vitest";
import type { SpacePlan } from "../worldgen/spacePlan";
import { approach, embuscadeAuContact, goTo, placeActors, readApproach, zoneBetween, type ScenePositions } from "./scenePositions";

/** Une salle de 10 × 8 m : porte au sud, comptoir au nord, une table au milieu. */
const salle: SpacePlan = {
  width: 10,
  depth: 8,
  exits: [{ to: "dehors", side: "south", at: 4, width: 1.5 }],
  furniture: [
    { id: "le-comptoir-1", landmark: "le comptoir", x: 3, y: 0, w: 4, d: 1, blocksSight: false, cover: "half", glyph: { char: "=", ink: "#a0703c", ground: "#2b1d12" } },
    { id: "une-table-1", landmark: "une table", x: 4, y: 4, w: 1.5, d: 1, blocksSight: false, cover: "half", glyph: { char: "π", ink: "#a0703c", ground: "#2b1d12" } },
  ],
  unplaced: [],
};

const inside = (p: { x: number; y: number }, plan: SpacePlan) =>
  p.x >= 0 && p.y >= 0 && p.x <= plan.width && p.y <= plan.depth &&
  !plan.furniture.some((f) => p.x > f.x && p.x < f.x + f.w && p.y > f.y && p.y < f.y + f.d);

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe("placer dans la pièce (V3.2-125)", () => {
  const placed = placeActors(salle, { pcId: "pj", entry: "dehors", others: [{ id: "tavernier", near: "le comptoir" }, { id: "client", near: null }], seed: 3 });

  it("pose le personnage près de la sortie empruntée", () => {
    expect(dist(placed.pj!, { x: 4.75, y: 8 })).toBeLessThanOrEqual(1.5);
  });

  it("pose une personne sur le repère de son métier", () => {
    expect(placed.tavernier!.y).toBeLessThanOrEqual(2);
    expect(placed.tavernier!.x).toBeGreaterThanOrEqual(2.5);
    expect(placed.tavernier!.x).toBeLessThanOrEqual(7.5);
  });

  it("ne pose personne dans un meuble ni hors de la pièce, ni deux personnes au même endroit", () => {
    for (const p of Object.values(placed)) expect(inside(p, salle)).toBe(true);
    const pts = Object.values(placed).map((p) => `${p.x},${p.y}`);
    expect(new Set(pts).size).toBe(pts.length);
  });

  it("rend toujours les mêmes positions pour la même graine", () => {
    expect(placeActors(salle, { pcId: "pj", entry: "dehors", others: [{ id: "tavernier", near: "le comptoir" }, { id: "client", near: null }], seed: 3 })).toEqual(placed);
  });

  it("garde ceux qui sont déjà posés, et ne pose que les nouveaux", () => {
    const again = placeActors(salle, { pcId: "pj", entry: "dehors", others: [{ id: "tavernier", near: "le comptoir" }, { id: "client", near: null }, { id: "nouveau", near: null }], seed: 3, keep: { pj: { x: 1, y: 1 }, tavernier: placed.tavernier! } });
    expect(again.pj).toEqual({ x: 1, y: 1 });
    expect(again.tavernier).toEqual(placed.tavernier);
    expect(again.client).toBeDefined();
    expect(again.nouveau).toBeDefined();
  });

  it("sans sortie connue, pose le personnage au milieu de la pièce", () => {
    const p = placeActors({ ...salle, exits: [] }, { pcId: "pj", entry: null, others: [], seed: 1 });
    expect(inside(p.pj!, salle)).toBe(true);
  });
});

describe("s'approcher (V3.2-125)", () => {
  const at = { pj: { x: 4.75, y: 7.25 }, tavernier: { x: 5, y: 1.75 } };

  it("« je m'approche du comptoir » met le personnage au contact du tavernier", () => {
    const moved = approach(salle, at, "pj", { landmark: "le comptoir" });
    expect(moved).not.toBeNull();
    expect(zoneBetween({ ...at, pj: moved!.point }, "pj", "tavernier")).toBe("engaged");
    expect(moved!.metres).toBeGreaterThan(4);
  });

  it("s'approcher de quelqu'un met au contact", () => {
    const moved = approach(salle, at, "pj", { person: "tavernier" });
    expect(dist(moved!.point, at.tavernier)).toBeLessThanOrEqual(1.5);
    expect(inside(moved!.point, salle)).toBe(true);
  });

  it("rend null pour un repère que la pièce n'a pas, ou une personne absente", () => {
    expect(approach(salle, at, "pj", { landmark: "la cheminée" })).toBeNull();
    expect(approach(salle, at, "pj", { person: "absent" })).toBeNull();
  });
});

describe("aller à un point du plan (V3.2-140)", () => {
  const at = { pj: { x: 4.75, y: 7.25 }, tavernier: { x: 5.25, y: 1.25 } };

  it("prend la place libre la plus proche du point visé", () => {
    const r = goTo(salle, at, "pj", { x: 1.1, y: 1.1 });
    expect(r).not.toBeNull();
    expect(dist(r!.point, { x: 1.1, y: 1.1 })).toBeLessThanOrEqual(0.5);
    expect(r!.metres).toBeCloseTo(dist(at.pj, r!.point), 1);
  });

  it("ne pose jamais dans un meuble ni sur quelqu'un", () => {
    const dansTable = goTo(salle, at, "pj", { x: 4.75, y: 4.5 })!;
    expect(inside(dansTable.point, salle)).toBe(true);
    const surTavernier = goTo(salle, at, "pj", at.tavernier)!;
    expect(dist(surTavernier.point, at.tavernier)).toBeGreaterThanOrEqual(0.5);
  });

  it("refuse un point hors du plan, ou un acteur absent", () => {
    expect(goTo(salle, at, "pj", { x: -2, y: 3 })).toBeNull();
    expect(goTo(salle, at, "pj", { x: 3, y: 9 })).toBeNull();
    expect(goTo(salle, at, "inconnu", { x: 3, y: 3 })).toBeNull();
  });
});

describe("lire la zone depuis les positions", () => {
  const positions: ScenePositions["at"] = { a: { x: 0, y: 0 }, b: { x: 1, y: 1 }, c: { x: 5, y: 0 }, d: { x: 20, y: 0 } };
  it("contact, proche, loin", () => {
    expect(zoneBetween(positions, "a", "b")).toBe("engaged");
    expect(zoneBetween(positions, "a", "c")).toBe("near");
    expect(zoneBetween(positions, "a", "d")).toBe("far");
  });
  it("rend null quand l'un des deux n'est pas posé", () => {
    expect(zoneBetween(positions, "a", "z")).toBeNull();
  });
});

describe("lire une approche dans la phrase", () => {
  const verbs = ["je m'approche", "je vais", "je me dirige", "je rejoins", "je m'avance"];
  const landmarks = ["le comptoir", "une table", "la cheminée"];
  const people = [{ id: "garin", name: "Garin" }];

  it("reconnaît un repère, sans article ni accent", () => {
    expect(readApproach("Je m'approche du comptoir.", verbs, landmarks, people)).toEqual({ landmark: "le comptoir" });
    expect(readApproach("je vais vers la cheminee", verbs, landmarks, people)).toEqual({ landmark: "la cheminée" });
  });

  it("reconnaît une personne", () => {
    expect(readApproach("Je rejoins Garin au fond.", verbs, landmarks, people)).toEqual({ person: "garin" });
  });

  it("ne lit rien sans verbe de déplacement, ou sans cible connue", () => {
    expect(readApproach("Je regarde le comptoir.", verbs, landmarks, people)).toBeNull();
    expect(readApproach("Je m'approche de l'âtre.", verbs, landmarks, people)).toBeNull();
  });
});

describe("le repère d'un métier", () => {
  it("prend le premier repère du métier que la pièce possède", async () => {
    const { landmarkFor } = await import("./scenePositions");
    expect(landmarkFor("personnel_de_lieu", salle)).toBe("le comptoir");
    expect(landmarkFor("pretre", salle)).toBeNull();
    expect(landmarkFor(null, salle)).toBeNull();
  });
});

describe("la phrase du déplacement", () => {
  it("contracte l'article avec « de »", async () => {
    const { deLandmark } = await import("./scenePositions");
    expect(deLandmark("le comptoir")).toBe("du comptoir");
    expect(deLandmark("la cheminée")).toBe("de la cheminée");
    expect(deLandmark("l'âtre")).toBe("de l'âtre");
    expect(deLandmark("une table")).toBe("d'une table");
    expect(deLandmark("Garin")).toBe("de Garin");
  });
});

describe("V4-198 — l'embuscade de l'appât", () => {
  it("il surgit au contact du personnage, de derrière le meuble le plus proche", () => {
    const at = { pj: { x: 4.75, y: 3.25 }, mage: { x: 9, y: 7 } };
    const r = embuscadeAuContact(salle, at, "pj", "mage")!;
    expect(r.obstacle).toBe("une table");
    expect(dist(r.point, at.pj)).toBeLessThanOrEqual(1.5);
    expect(inside(r.point, salle)).toBe(true);
    expect(dist(r.point, at.pj)).toBeGreaterThanOrEqual(0.5);
  });
  it("sans meuble à portée, une place libre au contact ; sans personnage posé, rien", () => {
    const vide: SpacePlan = { ...salle, furniture: [] };
    const r = embuscadeAuContact(vide, { pj: { x: 5, y: 5 } }, "pj", "mage")!;
    expect(r.obstacle).toBeNull();
    expect(dist(r.point, { x: 5, y: 5 })).toBeLessThanOrEqual(1.5);
    expect(embuscadeAuContact(salle, {}, "pj", "mage")).toBeNull();
  });
});
