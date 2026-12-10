import { describe, expect, it } from "vitest";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";
import { distance } from "./geometry";
import { arriveeDansLaPiece, verifierTeleportation, zonesApresTeleportation } from "./teleportation";

const glyph = { char: "#", ink: "#888", ground: "#222" };
const mur = (id: string, x: number, y: number, w: number, d: number): PlanFurniture => ({ id, landmark: id, x, y, w, d, blocksSight: true, cover: "total", glyph });
const salle: SpacePlan = { width: 20, depth: 10, exits: [], furniture: [], unplaced: [] };

describe("V4-113 (brique C12) — la téléportation vers un point choisi sur le plan de la table", () => {
  const depuis = { x: 5, y: 5 };
  it("accepte un espace libre, vu, à la portée", () => {
    expect(verifierTeleportation({ depuis, vers: { x: 11, y: 5 }, porteeM: 9, autres: [{ x: 6.5, y: 5 }], voit: true })).toBeNull();
  });
  it("refuse au-delà de la portée", () => {
    expect(verifierTeleportation({ depuis, vers: { x: 15, y: 5 }, porteeM: 9, autres: [], voit: true })).toBe("too_far");
  });
  it("refuse un espace occupé par une autre créature", () => {
    expect(verifierTeleportation({ depuis, vers: { x: 8, y: 5 }, porteeM: 9, autres: [{ x: 8.5, y: 5 }], voit: true })).toBe("occupied");
  });
  it("refuse un point que le personnage ne voit pas", () => {
    expect(verifierTeleportation({ depuis, vers: { x: 8, y: 5 }, porteeM: 9, autres: [], voit: false })).toBe("unseen");
  });
});

describe("V4-113 (brique C12) — la téléportation en solo, dans le plan de la pièce", () => {
  it("près d'une créature : la place libre vue la plus proche d'elle, à la portée", () => {
    const at = { pj: { x: 2.25, y: 5.25 }, garde: { x: 9.75, y: 5.25 } };
    const p = arriveeDansLaPiece({ plan: salle, at, moiId: "pj", porteeM: 9, vise: { pres: at.garde } })!;
    expect(distance(p, at.pj)).toBeLessThanOrEqual(9);
    expect(distance(p, at.garde)).toBeLessThanOrEqual(1.6);
    expect(distance(p, at.garde)).toBeGreaterThan(0.5);
  });
  it("loin des menaces : la place vue qui s'en écarte le plus, sans dépasser la portée", () => {
    const at = { pj: { x: 10.25, y: 5.25 }, orc: { x: 11.75, y: 5.25 } };
    const p = arriveeDansLaPiece({ plan: salle, at, moiId: "pj", porteeM: 9, vise: { loinDe: [at.orc] } })!;
    expect(distance(p, at.pj)).toBeLessThanOrEqual(9.01);
    expect(distance(p, at.orc)).toBeGreaterThan(8);
  });
  it("jamais derrière un mur qui cache la vue", () => {
    const cloison = { ...salle, furniture: [mur("une cloison", 6, 0, 1, 10)] };
    const at = { pj: { x: 2.25, y: 5.25 }, garde: { x: 9.75, y: 5.25 } };
    const p = arriveeDansLaPiece({ plan: cloison, at, moiId: "pj", porteeM: 9, vise: { pres: at.garde } });
    expect(p === null || p.x < 6).toBe(true);
  });
  it("sans position, rien", () => {
    expect(arriveeDansLaPiece({ plan: salle, at: {}, moiId: "pj", porteeM: 9, vise: { loinDe: [] } })).toBeNull();
  });
});

describe("V4-113 (brique C12) — sans plan, par les zones", () => {
  it("loin : 9 m font quitter le contact, et passer de proche à loin", () => {
    expect(zonesApresTeleportation({ orc: "engaged", archer: "near", mage: "far" }, 9, { loinDe: ["orc", "archer", "mage"] })).toEqual({ orc: "near", archer: "far", mage: "far" });
  });
  it("près d'une créature : au contact d'elle ; celles qu'on quitte passent à proche, les autres ne bougent pas", () => {
    expect(zonesApresTeleportation({ orc: "engaged", archer: "near", mage: "far" }, 9, { pres: "archer" })).toEqual({ orc: "near", archer: "engaged", mage: "far" });
  });
  it("près d'une créature trop loin pour la portée : elle se rapproche seulement d'un cran", () => {
    expect(zonesApresTeleportation({ mage: "far" }, 9, { pres: "mage" })).toEqual({ mage: "near" });
  });
});
