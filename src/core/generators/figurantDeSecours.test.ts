import { describe, expect, it } from "vitest";
import { DETAILS_DE_SECOURS, figurantDeSecours, TRAITS_DE_SECOURS } from "./figurantDeSecours";

describe("figurantDeSecours (V3.2-266)", () => {
  it("rend un nom et un trait non vides", () => {
    const f = figurantDeSecours(42);
    expect(f.name.length).toBeGreaterThan(1);
    expect(f.trait.length).toBeGreaterThan(3);
  });

  it("la même graine redonne le même figurant", () => {
    expect(figurantDeSecours(1234)).toEqual(figurantDeSecours(1234));
  });

  it("des graines différentes varient le nom", () => {
    const noms = new Set(Array.from({ length: 50 }, (_, i) => figurantDeSecours(i * 7919).name));
    expect(noms.size).toBeGreaterThan(20);
  });

  it("le trait dit l'âge puis un détail de la liste fermée", () => {
    const f = figurantDeSecours(99);
    const [age, ...reste] = f.trait.split(", ");
    expect(["jeune", "d'âge mûr", "âgé·e"]).toContain(age);
    expect(TRAITS_DE_SECOURS).toContain(reste.join(", "));
  });

  it("V3.2-268 — le titre va avec le détail tiré", () => {
    const f = figurantDeSecours(5);
    const detail = DETAILS_DE_SECOURS.find((d) => f.trait.endsWith(d.trait));
    expect(f.titre).toBe(detail?.titre);
  });

  it("le nom commence par une majuscule et n'a pas de virgule (la tête avant la virgule sert à l'ancrage)", () => {
    for (let s = 0; s < 30; s++) {
      const { name } = figurantDeSecours(s);
      expect(name[0]).toBe(name[0]!.toUpperCase());
      expect(name).not.toContain(",");
    }
  });
});
