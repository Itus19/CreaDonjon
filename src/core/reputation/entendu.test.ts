import { describe, expect, it } from "vitest";
import { ceQueTuAsEntendu } from "./entendu";
import { deformation, type HautFaitConnu } from "./rumeur";

const fait = (f: Partial<HautFaitConnu> = {}): HautFaitConnu => ({
  id: "d1",
  kind: "meurtre",
  gravity: "marquant",
  cityId: "bourg",
  occurredHour: 1000,
  witnesses: 6,
  factionId: null,
  summary: "Ash a tué Bram.",
  pcName: "Ash",
  isTrue: true,
  ...f,
});
const ville = { cityId: "bourg", population: 2000, sautsDepuis: () => null, hour: 1048, seed: 7 };

describe("ceQueTuAsEntendu — V3.2-169 (specs/reputation.md §7)", () => {
  it("une rumeur jamais entendue n'apparaît pas, même si toute la ville la connaît", () => {
    const r = ceQueTuAsEntendu([fait(), fait({ id: "d2", summary: "Ash a sauvé Mira." })], { ...ville, entendus: new Set(["d2"]) });
    expect(r.rumeurs.map((x) => x.deedId)).toEqual(["d2"]);
  });

  it("une rumeur s'affiche telle que la ville la raconte, déformation comprise", () => {
    const f = fait();
    const r = ceQueTuAsEntendu([f], { ...ville, entendus: new Set(["d1"]) });
    expect(r.rumeurs).toEqual([{ deedId: "d1", version: deformation(f, "bourg", 0, 7).version }]);
  });

  it("rien entendu : inconnu, sans rumeur", () => {
    expect(ceQueTuAsEntendu([fait()], { ...ville, entendus: new Set() })).toEqual({ bande: "inconnu", rumeurs: [] });
  });

  it("la renommée se devine d'après ce qu'on a entendu seulement", () => {
    const entendu = ceQueTuAsEntendu([fait()], { ...ville, entendus: new Set(["d1"]) });
    expect(entendu.bande).not.toBe("inconnu");
  });

  it("une rumeur éteinte reste dans le souvenir du personnage, mais ne fait plus sa renommée", () => {
    const r = ceQueTuAsEntendu([fait({ gravity: "notable" })], { ...ville, hour: 1000 + 24 * 365, entendus: new Set(["d1"]) });
    expect(r.rumeurs).toHaveLength(1);
    expect(r.bande).toBe("inconnu");
  });

  it("ni portée, ni véracité dans ce qui sort (règle 5)", () => {
    const r = ceQueTuAsEntendu([fait({ isTrue: false })], { ...ville, entendus: new Set(["d1"]) });
    expect(Object.keys(r.rumeurs[0]!).sort()).toEqual(["deedId", "version"]);
  });
});
