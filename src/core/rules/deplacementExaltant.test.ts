import { describe, expect, it } from "vitest";
import { choixExaltants, deplacementExaltantDOffice } from "./deplacementExaltant";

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

  it("sans position pour le barde, rien", () => {
    expect(choixExaltants({ ...base, at: { orc: at.orc } })).toEqual({ barde: [], allies: [] });
  });
});
