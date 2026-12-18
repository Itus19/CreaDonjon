import { describe, expect, it } from "vitest";
import { familiariteDuLieu, issueDeTeleportation, lieuLePlusProche, phraseDeTeleportation, pointDeDeviation, resoudreTeleportation } from "./voyageLointain";

/** Un Rng qui rend les faces données dans l'ordre (face 1 à N). */
const des = (...faces: number[]) => {
  let k = 0;
  return { nextInt: (max: number) => Math.min(max - 1, (faces[k++] ?? 1) - 1) };
};

describe("V4-116 (G3) — le voyage lointain", () => {
  it("la table de Téléportation du SRD 5.2.1", () => {
    expect(issueDeTeleportation("very_familiar", 5)).toBe("mishap");
    expect(issueDeTeleportation("very_familiar", 13)).toBe("similar_area");
    expect(issueDeTeleportation("very_familiar", 24)).toBe("off_target");
    expect(issueDeTeleportation("very_familiar", 25)).toBe("on_target");
    expect(issueDeTeleportation("seen_casually", 33)).toBe("mishap");
    expect(issueDeTeleportation("seen_casually", 54)).toBe("on_target");
    expect(issueDeTeleportation("viewed_once", 73)).toBe("off_target");
    expect(issueDeTeleportation("viewed_once", 74)).toBe("on_target");
    expect(issueDeTeleportation("false_destination", 50)).toBe("mishap");
    expect(issueDeTeleportation("false_destination", 100)).toBe("similar_area");
    expect(issueDeTeleportation("permanent_circle", 1)).toBe("on_target");
    expect(issueDeTeleportation("linked_object", 1)).toBe("on_target");
  });

  it("la familiarité d'après ce que le moteur sait", () => {
    expect(familiariteDuLieu({ existe: true, visible: true, visites: 0 })).toBe("very_familiar");
    expect(familiariteDuLieu({ existe: true, visible: false, visites: 1 })).toBe("seen_casually");
    expect(familiariteDuLieu({ existe: true, visible: false, visites: 0 })).toBe("viewed_once");
    expect(familiariteDuLieu({ existe: false, visible: false, visites: 0 })).toBe("false_destination");
  });

  it("Téléportation : un incident blesse de 3d10 puis on relance ; la déviation donne 2d12 × 1,5 km et une direction", () => {
    // d100 3 (incident), 3d10 = 4+5+6, puis d100 30 (déviation pour « vu plusieurs fois » ? non : incident jusqu'à 33)
    const r = resoudreTeleportation("viewed_once", des(3, 4, 5, 6, 60, 2, 3, 7));
    expect(r.etapes[0]).toEqual({ d100: 3, issue: "mishap", degats: 15 });
    expect(r.issue).toBe("off_target");
    expect(r.degats).toBe(15);
    expect(r.deviation).toEqual({ km: 7.5, direction: "nord", angle: 270 });
  });

  it("Téléportation sur place dès le premier d100", () => {
    const r = resoudreTeleportation("very_familiar", des(80));
    expect(r).toEqual({ etapes: [{ d100: 80, issue: "on_target" }], issue: "on_target", degats: 0 });
    expect(phraseDeTeleportation(r, { sort: "Téléportation", destination: "Ostral", arrivee: "Ostral", voyageurs: 1 })).toEqual(["Téléportation : d100 80, sur place ; le personnage arrive à Ostral."]);
  });

  it("la déviation pose l'arrivée près du lieu le plus proche du point", () => {
    const p = pointDeDeviation({ x: 0, y: 0 }, { km: 10, angle: 0 });
    expect(p.x).toBeCloseTo(10);
    const lieux = [{ id: "a", km: { x: 0, y: 0 } }, { id: "b", km: { x: 9, y: 1 } }];
    expect(lieuLePlusProche(lieux, p)?.id).toBe("b");
    expect(lieuLePlusProche(lieux, { x: 0, y: 0 }, "a")?.id).toBe("b");
  });
});
