import { describe, expect, it } from "vitest";
import { CLE_PV_LIES, lierDesPv, pvLiesDuPayload, pvTemporairesApresLaFin } from "./pvTemporairesLies";
import { zEffect } from "./triggers";

describe("PV temporaires liés à un effet (V4-197)", () => {
  it("la brique `ends_with` fait partie du vocabulaire des PV temporaires", () => {
    const lu = zEffect.safeParse({ action: "temp_hp", who: "self", amount: { op: "num", value: 5 }, ends_with: "fureur" });
    expect(lu.success && "ends_with" in lu.data && lu.data.ends_with).toBe("fureur");
  });

  it("lit les liens d'une charge utile, rien d'une charge mal formée", () => {
    expect(pvLiesDuPayload({ effectId: "fureur", [CLE_PV_LIES]: [{ porteur: "participant:a", montant: 4 }] })).toEqual([{ porteur: "participant:a", montant: 4 }]);
    expect(pvLiesDuPayload({ [CLE_PV_LIES]: [{ porteur: "", montant: 4 }] })).toEqual([]);
    expect(pvLiesDuPayload(null)).toEqual([]);
  });

  it("un nouveau don au même porteur remplace l'ancien", () => {
    const l = lierDesPv([{ porteur: "e1", montant: 9 }, { porteur: "participant:b", montant: 3 }], [{ porteur: "participant:b", montant: 7 }, { porteur: "x", montant: 0 }]);
    expect(l).toEqual([{ porteur: "e1", montant: 9 }, { porteur: "participant:b", montant: 7 }]);
  });

  it("à la fin, ce qui reste du don tombe ; un total plus haut vient d'ailleurs et reste", () => {
    expect(pvTemporairesApresLaFin(9, 9)).toBe(0);
    expect(pvTemporairesApresLaFin(4, 9)).toBe(0);
    expect(pvTemporairesApresLaFin(12, 9)).toBe(12);
    expect(pvTemporairesApresLaFin(0, 9)).toBe(0);
  });
});
