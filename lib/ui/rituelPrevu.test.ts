import { describe, expect, it } from "vitest";
import { rituelPrevu } from "./rituelPrevu";

describe("V5-42 — ce qu'un rituel permettrait", () => {
  const prix = { cout: 12, points: 12, depasse: 7 };
  it("les heures et les personnes relèvent le plafond, et les points se réunissent", () => {
    expect(rituelPrevu({ prix, heures: 1, reserves: [20] })).toEqual({ renfort: 0, bloque: "tropHaut" });
    expect(rituelPrevu({ prix, heures: 4, reserves: [20] })).toEqual({ renfort: 2, force: 22 });
    expect(rituelPrevu({ prix, heures: 4, reserves: [4, 4] })).toEqual({ renfort: 3, bloque: "sansPoints" });
    expect(rituelPrevu({ prix: { ...prix, depasse: 3 }, heures: 4, reserves: [8, 4] })).toEqual({ renfort: 3 });
  });
});
