import { describe, expect, it } from "vitest";
import { JEU_D_ESSAI } from "../../rules/naissanceEssai";
import { zGiftBlockData, zOriginBlockData } from "./birthBlocks";

const sansNom = <T extends { key: string; name: string }>({ key, name, ...bloc }: T) => (void key, void name, bloc);

describe("les blocs gift et origin (V5-25)", () => {
  it("se relisent tels quels", () => {
    for (const d of JEU_D_ESSAI.dons) expect(zGiftBlockData.parse(sansNom(d))).toEqual(sansNom(d));
    for (const o of JEU_D_ESSAI.origines) expect(zOriginBlockData.parse(sansNom(o))).toEqual(sansNom(o));
  });
  it("une clé inconnue est refusée : un effet mal écrit ne se perd pas en silence", () => {
    expect(zGiftBlockData.safeParse({ kind: "gift", cost: 1, level: 3 }).success).toBe(false);
    expect(zOriginBlockData.safeParse({ milieu: "town", literate: "no", skills: [{ choose: {}, level: 2 }] }).success).toBe(false);
  });
});
