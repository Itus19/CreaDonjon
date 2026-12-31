import { describe, expect, it } from "vitest";
import { valeurDeClasseDArmure } from "./classeDArmure";

describe("classe d'armure d'un monstre (V6-19)", () => {
  it("lit la valeur de la liste du SRD", () => {
    expect(valeurDeClasseDArmure([{ type: "natural", value: 19 }])).toBe("19");
    expect(valeurDeClasseDArmure(12)).toBe("12");
    expect(valeurDeClasseDArmure([])).toBe("?");
  });
});
