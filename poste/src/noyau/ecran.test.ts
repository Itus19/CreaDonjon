import { describe, expect, it } from "vitest";
import { melanger } from "./ecran";

describe("l'ordre du carrousel (ADR 0217)", () => {
  it("garde chaque image une fois, sans toucher à la liste reçue", () => {
    const images = ["a", "b", "c", "d"];
    const ordre = melanger(images, () => 0);
    expect(ordre).toEqual(["b", "c", "d", "a"]);
    expect([...ordre].sort()).toEqual(images);
    expect(images).toEqual(["a", "b", "c", "d"]);
  });
});
