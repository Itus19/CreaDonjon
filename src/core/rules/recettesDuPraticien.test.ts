import { describe, expect, it } from "vitest";
import type { SortDuMonde } from "../worldgen/sortsDeLaVille";
import type { CatalogueDeCompetences } from "./competences";
import { heuresPour } from "./pratique";
import { recettesDuPraticien } from "./recettesDuPraticien";

const JEU: CatalogueDeCompetences = [{ key: "t-canal", name: "Canal", family: "f", roles: ["channeling"] }, { key: "t-forge", name: "Forge", family: "f" }];
const SORTS: SortDuMonde[] = [["a", "A", 1], ["b", "B", 2], ["c", "C", 3], ["d", "D", 9]];

describe("les recettes d'un praticien (V5-38)", () => {
  it("autant de sorts que son niveau, parmi ceux que sa ville tient et qu'il atteint ; toujours les mêmes", () => {
    const r = recettesDuPraticien(7, { "t-canal": heuresPour(2) }, JEU, SORTS);
    expect(Object.keys(r)).toHaveLength(2);
    expect(r["recipe:d"]).toBeUndefined();
    expect(r).toEqual(recettesDuPraticien(7, { "t-canal": heuresPour(2) }, JEU, SORTS));
    for (const [cle, , cout] of SORTS) if (r[`recipe:${cle}`]) expect(r[`recipe:${cle}`]).toBe(cout * 4);
  });
  it("qui ne canalise pas n'en a aucune ; une ville sans sorts n'en donne pas", () => {
    expect(recettesDuPraticien(7, { "t-forge": 9_000 }, JEU, SORTS)).toEqual({});
    expect(recettesDuPraticien(7, { "t-canal": 9_000 }, JEU, [])).toEqual({});
  });
});
