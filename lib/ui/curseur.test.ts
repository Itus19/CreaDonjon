import { describe, expect, it } from "vitest";
import { partRemplie } from "./curseur";

describe("partRemplie", () => {
  it("place la valeur entre ses bornes", () => {
    expect(partRemplie("780", "300", "2000")).toBeCloseTo(28.235, 2);
    expect(partRemplie("300", "300", "2000")).toBe(0);
    expect(partRemplie("2000", "300", "2000")).toBe(100);
  });

  it("prend les bornes du navigateur quand elles manquent", () => {
    expect(partRemplie("25", "", "")).toBe(25);
  });

  it("reste entre 0 et 100, même avec des bornes impossibles", () => {
    expect(partRemplie("-50", "-100", "100")).toBe(25);
    expect(partRemplie("5", "10", "10")).toBe(0);
    expect(partRemplie("abc", "0", "10")).toBe(0);
  });
});
