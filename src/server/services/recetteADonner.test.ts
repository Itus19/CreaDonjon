import { describe, expect, it, vi } from "vitest";

// V4-275 : la liste des entrées ne porte PAS la rareté (sa lecture ne ramène
// que le nom) : la recette se choisit sur la fiche.
const RARETES: Record<string, string> = { "epee-de-legende": "Legendary", "potion-simple": "Common", "gants-utiles": "Uncommon", "relique": "Artifact" };

vi.mock("@/src/server/repos/rules", async (original) => ({
  ...(await original<object>()),
  listRulesetEntries: async () => Object.keys(RARETES).map((k) => ({ id: k, entry_key: k, entry_type: "magic_item", source_raw: { name: k }, translated_name: `Nom de ${k}` })),
}));
vi.mock("@/src/server/services/rules", async (original) => ({
  ...(await original<object>()),
  walkRulesetChain: async () => [{ rulesetId: "r1" }],
  resolveEntryBlocksInRulesetBatch: async (_s: unknown, _r: string, cles: string[]) =>
    new Map(
      cles
        .filter((c) => c in RARETES)
        .map((c) => [c, { entryType: "magic_item", blocksByType: new Map([["item_properties", { rarity: RARETES[c], category: "Potions" }]]) }])
    ),
}));

import { recetteADonner } from "@/src/server/services/fabrication";

const demander = (graine: number, connues: string[] = []) => recetteADonner({} as never, { rulesetId: "r1", graine, connues });

describe("recetteADonner", () => {
  it("ne donne que du commun ou du peu commun, quel que soit le tirage", async () => {
    for (let g = 0; g < 20; g++) expect(["potion-simple", "gants-utiles"]).toContain((await demander(g))?.cle);
  });

  it("donne la même recette au même groupe, et jamais une recette déjà connue", async () => {
    expect(await demander(7)).toEqual(await demander(7));
    expect((await demander(7, ["potion-simple"]))?.cle).toBe("gants-utiles");
    expect(await demander(7, ["potion-simple", "gants-utiles"])).toBeNull();
  });
});
