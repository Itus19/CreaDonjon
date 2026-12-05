import { describe, expect, it } from "vitest";
import { basculerGenre } from "./orientation";

describe("pastilles d'orientation", () => {
  it("ajoute un genre, dans l'ordre de la liste", () => {
    expect(basculerGenre(null, "m")).toEqual(["m"]);
    expect(basculerGenre(["n"], "f")).toEqual(["f", "n"]);
  });
  it("retirer le dernier revient à « Personne »", () => {
    expect(basculerGenre(["f"], "f")).toEqual([]);
  });
});
