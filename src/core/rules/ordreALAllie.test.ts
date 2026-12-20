import { describe, expect, it } from "vitest";
import { CLE_REPLACEMENT_SUR_ORDRE, epargneDuReplacement, poserReplacementSurOrdre, replacementDuCompagnon } from "./ordreALAllie";

describe("V4-197 — le replacement sur ordre n'épargne que la cible", () => {
  it("pose la marque datée du tour, avec l'ennemi épargné", () => {
    const once = poserReplacementSurOrdre({ autre: "x" }, "3:1", "loup");
    expect(once).toEqual({ autre: "x", [CLE_REPLACEMENT_SUR_ORDRE]: "3:1|loup" });
  });
  it("lit l'ennemi épargné pendant ce tour seulement", () => {
    const once = poserReplacementSurOrdre({}, "3:1", "loup");
    expect(epargneDuReplacement(once, "3:1")).toBe("loup");
    expect(epargneDuReplacement(once, "3:2")).toBeNull();
    expect(epargneDuReplacement({}, "3:1")).toBeNull();
    expect(epargneDuReplacement({ [CLE_REPLACEMENT_SUR_ORDRE]: "3:1|" }, "3:1")).toBeNull();
  });
});

describe("V4-197 — en solo, le compagnon se replace d'office sur le plan", () => {
  const plan = { width: 30, depth: 20, exits: [], furniture: [], unplaced: [] };
  const ennemis = [
    { id: "orc", label: "Orc" },
    { id: "gob", label: "Gobelin" },
  ];
  it("s'écarte de la cible, sans dépasser la moitié de sa Vitesse", () => {
    const at = { brann: { x: 10, y: 10 }, orc: { x: 11.5, y: 10 }, gob: { x: 25, y: 10 } };
    const r = replacementDuCompagnon({ plan, at, compagnonId: "brann", ciblePargneeId: "orc", metres: 4.5, ennemis });
    expect("place" in r).toBe(true);
    if ("place" in r) {
      expect(r.place.point.x).toBeLessThan(10);
      expect(r.place.metres).toBeLessThanOrEqual(4.5);
    }
  });
  it("reste en place plutôt que de quitter le contact d'un autre ennemi", () => {
    const at = { brann: { x: 10, y: 10 }, orc: { x: 11.5, y: 10 }, gob: { x: 10, y: 11.5 } };
    expect(replacementDuCompagnon({ plan, at, compagnonId: "brann", ciblePargneeId: "orc", metres: 4.5, ennemis })).toEqual({ reste: "expose" });
  });
});
