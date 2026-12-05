import { describe, expect, it } from "vitest";
import { etatVisible } from "./etatVisible";

describe("etatVisible", () => {
  it("indemne : la blessure en mot, jamais les PV", () => {
    const e = etatVisible({ hpCurrent: 9, hpMax: 9, conditions: [] });
    expect(e).toEqual({ blessure: "unhurt", conditions: [] });
    expect(JSON.stringify(e)).not.toContain("9");
  });
  it("les quatre seuils", () => {
    expect(etatVisible({ hpCurrent: 7, hpMax: 9, conditions: [] }).blessure).toBe("hurt");
    expect(etatVisible({ hpCurrent: 4, hpMax: 9, conditions: [] }).blessure).toBe("bloodied");
    expect(etatVisible({ hpCurrent: 0, hpMax: 9, conditions: [] }).blessure).toBe("down");
  });
  it("sans PV connus : indemne (jamais blessé hors d'un combat)", () => {
    expect(etatVisible({ hpCurrent: null, hpMax: null, conditions: [] }).blessure).toBe("unhurt");
  });
  it("les conditions visibles en français, sans l'invisibilité ni les marqueurs du moteur", () => {
    expect(etatVisible({ hpCurrent: 3, hpMax: 9, conditions: ["prone", "Grappled", "invisible", "Frightened"] }).conditions).toEqual(["À terre", "Agrippé", "Effrayé"]);
  });
  it("une condition inconnue du SRD ne part pas telle quelle", () => {
    expect(etatVisible({ hpCurrent: 3, hpMax: 9, conditions: ["mastery:sap:abc"] }).conditions).toEqual([]);
  });
});
