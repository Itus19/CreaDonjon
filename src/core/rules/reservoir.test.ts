import { describe, expect, it } from "vitest";
import { remplirLeReservoir, reservoirDesUsages, sansLesReservoirs } from "./reservoir";

describe("V4-197 (Égide arcanique) : le réservoir de points", () => {
  it("se lit dans les usages, s'il lui reste des points", () => {
    expect(reservoirDesUsages({ "ki": 2, "reservoir:garde": 7 })).toEqual({ key: "reservoir:garde", restant: 7, label: "Sa garde magique" });
    expect(reservoirDesUsages({ "reservoir:garde": 0 })).toBeUndefined();
  });

  it("tombe au repos long, les autres usages restent", () => {
    expect(sansLesReservoirs({ ki: 2, "reservoir:garde": 7 })).toEqual({ ki: 2 });
  });

  it("se remplit sans dépasser son maximum", () => {
    expect(remplirLeReservoir(0, { mode: "set", montant: 13, max: 13 })).toBe(13);
    expect(remplirLeReservoir(10, { mode: "add", montant: 6, max: 13 })).toBe(13);
    expect(remplirLeReservoir(2, { mode: "add", montant: 4, max: 13 })).toBe(6);
  });
});
