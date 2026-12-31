import { describe, expect, it } from "vitest";
import { BLOCK_TYPES } from "./registry";
import { CASES_PAR_PINCEAU, RETOUCHES_MAX, zMapEditsBlockData } from "./mapEdits";

const bloc = (edits: unknown[]) => zMapEditsBlockData.safeParse({ __v: 1, tirage: 1, edits });
const rase = (n: number) => ({ id: `rase-${n}`, palier: "ville", op: "batiment-raser", jour: 1, annee: 300, cible: { x: n, y: 0 } });

describe("le bloc des retouches", () => {
  it("est un type de bloc connu", () => expect(BLOCK_TYPES).toContain("map_edits"));

  it("tient quatre cents retouches, pas une de plus, et jamais deux du même identifiant", () => {
    const pleines = Array.from({ length: RETOUCHES_MAX }, (_, n) => rase(n));
    expect(bloc(pleines).success).toBe(true);
    expect(bloc([...pleines, rase(RETOUCHES_MAX)]).success).toBe(false);
    expect(bloc([rase(1), rase(1)]).success).toBe(false);
  });

  it("refuse plus de 64 ko, un pinceau trop large, un palier et un geste qui ne vont pas ensemble", () => {
    const cases = Array.from({ length: CASES_PAR_PINCEAU }, (_, i) => ({ i: 10_000 + i, j: 10_000 }));
    const peinte = (id: string, c = cases) => ({ id, palier: "contree", op: "sol-peindre", jour: 1, annee: 300, cible: { cases: c }, valeur: { sol: "bois" } });
    expect(bloc([peinte("abcd")]).success).toBe(true);
    expect(bloc([peinte("abcd", [...cases, { i: 1, j: 1 }])]).success).toBe(false);
    expect(bloc(Array.from({ length: 20 }, (_, n) => peinte(`peint-${n}`))).success).toBe(false);
    expect(bloc([{ ...rase(1), palier: "contree" }]).success).toBe(false);
  });
});
