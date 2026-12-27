import { describe, expect, it } from "vitest";
import { validateDressing } from "./dressing";
import { habillageDeSecours } from "./dressingDeSecours";
import { ALL_INTRIGUE_TEMPLATES as TOUS } from "./gabaritsDeSuite";

/** V4-26 — une intrigue naît avec un nom et des indices, sans aucun modèle. */
describe("habillageDeSecours", () => {
  it.each(TOUS.map((t) => [t.key, t] as const))("%s : un nom à elle, qui passe le même contrôle que l'IA", (_cle, template) => {
    const noms = new Set(Array.from({ length: 40 }, (_, graine) => habillageDeSecours(template, graine).name));
    expect(noms.size).toBe(3);
    for (let graine = 0; graine < 10; graine++) {
      expect(validateDressing(habillageDeSecours(template, graine), { template, cityName: "Hornver", cast: [] })).toMatchObject({ ok: true });
    }
  });

  it("la même graine donne le même nom", () => {
    expect(habillageDeSecours(TOUS[0]!, 7)).toEqual(habillageDeSecours(TOUS[0]!, 7));
  });
});
