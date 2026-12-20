import { describe, expect, it } from "vitest";
import { choixExaltants, deplacementExaltantDOffice, voitLEnnemi } from "./deplacementExaltant";

// V4-197 — données inventées : un barde, un orc au contact, un allié à 6 m, un autre à 12 m.
const at = { barde: { x: 10, y: 10 }, orc: { x: 11.5, y: 10 }, brann: { x: 4, y: 10 }, loin: { x: 22, y: 10 } };
const base = {
  at,
  bardeId: "barde",
  metresBarde: 4.5,
  sourceId: "orc",
  ennemis: [{ id: "orc", label: "Orc" }],
  allies: [
    { id: "brann", label: "Brann", metres: 3 },
    { id: "loin", label: "Loin", metres: 4.5 },
  ],
  porteeAllieM: 9,
};

describe("V4-197 — Déplacement exaltant", () => {
  it("à la table (plan ouvert) : le barde a ses places, seul l'allié à 9 m peut suivre", () => {
    const c = choixExaltants(base);
    expect(c.barde.map((q) => q.cle)).toEqual(["rester", "ecarter", "allie:brann", "allie:loin"]);
    expect(c.barde[0]!.label).toBe("Rester");
    const ecarter = c.barde.find((q) => q.cle === "ecarter")!;
    expect(ecarter.point.x).toBeLessThan(10);
    expect(ecarter.metres).toBeLessThanOrEqual(4.5);
    expect(c.allies.map((a) => a.id)).toEqual(["brann"]);
    expect(c.allies[0]!.places.find((q) => q.cle === "ecarter")!.metres).toBeLessThanOrEqual(3);
    // On ne va pas vers l'ennemi qui vient de finir son tour.
    expect(c.barde.some((q) => q.cle === "ennemi:orc")).toBe(false);
  });

  it("en solo, d'office : le barde s'écarte, l'allié qui peut suivre aussi", () => {
    const d = deplacementExaltantDOffice(choixExaltants(base));
    expect(d.barde?.cle).toBe("ecarter");
    expect(d.allie?.id).toBe("brann");
  });

  it("à la table, un mur peint par le MJ barre la place derrière lui", () => {
    // Un mur de cases à gauche du barde (x 6 à 7,5, toute la hauteur utile).
    const mur = [5, 6, 7, 8].map((r) => ({ c: 4, r, k: "wall" as const }));
    const libre = choixExaltants(base).barde.find((q) => q.cle === "ecarter")!;
    const bloque = choixExaltants({ ...base, obstacles: mur }).barde.find((q) => q.cle === "ecarter");
    expect(libre.point.x).toBeLessThan(7);
    expect(bloque === undefined || bloque.point.x >= 7.5 - 1e-9).toBe(true);
  });

  it("seulement un ennemi que le barde voit", () => {
    expect(voitLEnnemi([], [])).toBe(true);
    expect(voitLEnnemi(["Aveuglé"], [])).toBe(false);
    expect(voitLEnnemi([], ["invisible"])).toBe(false);
    expect(voitLEnnemi([], ["caché"])).toBe(false);
  });

  it("ses sens particuliers comptent : la vision aveugle malgré la cécité, la vision véritable contre l'Invisible", () => {
    expect(voitLEnnemi(["Aveuglé"], [], { blindsight: 3 })).toBe(true);
    expect(voitLEnnemi([], ["invisible"], { truesight: 18 })).toBe(true);
    expect(voitLEnnemi([], ["invisible"], { darkvision: 18 })).toBe(false);
  });

  it("sans position pour le barde, rien", () => {
    expect(choixExaltants({ ...base, at: { orc: at.orc } })).toEqual({ barde: [], allies: [] });
  });
});
