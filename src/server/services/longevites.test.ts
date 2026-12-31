import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V4-419 — les espèces d'un jeu de règles, avec les siennes, et la longévité réglée d'un monde. */
vi.mock("server-only", () => ({}));

const SRD = "srd-52";
const VIEUX = "srd-51";
const PERSO = "dnd-2024";
const traits = (plus: object = {}) => ({ __v: 1, traits: [], ...plus });
type Fiche = { entry_key: string; source_raw?: unknown; fr?: { name: string; lifespan?: string; adult_age?: number }; bloc?: object };
const FICHES: Record<string, Fiche[]> = {
  [SRD]: [
    { entry_key: "human", fr: { name: "Humain", lifespan: "Environ 80 ans" } },
    { entry_key: "elf", fr: { name: "Elfe", lifespan: "Environ 750 ans", adult_age: 100 } },
    { entry_key: "drow", fr: { name: "Drow", lifespan: "Environ 750 ans" }, bloc: { lineage_of: { kind: "rule", key: "elf" } } },
  ],
  [VIEUX]: [{ entry_key: "elf" }, { entry_key: "high-elf", source_raw: { race: { index: "elf" } } }],
};
const SURCHARGES: Record<string, { entry_key: string; action: string; payload: unknown }[]> = {
  [PERSO]: [
    { entry_key: "aasimar", action: "add_entry", payload: { name: "Aasimar", entry_type: "species" } },
    { entry_key: "boule-de-cire", action: "add_entry", payload: { name: "Boule de cire", entry_type: "spell" } },
    { entry_key: "human", action: "disable_entry", payload: {} },
  ],
};
const monde = vi.hoisted(() => ({ cultures: null as unknown }));
vi.mock("@/src/server/repos/rules", async (vrai) => ({
  ...(await vrai<object>()),
  getOfficialBaseRulesetId: async () => SRD,
  listEntryLevelOverridesForRuleset: async (_: unknown, id: string) => SURCHARGES[id] ?? [],
  listEntryTranslationsWithBlocks: async (_: unknown, ids: string[]) =>
    ids.flatMap((id) => {
      const fr = Object.values(FICHES).flat().find((f) => f.fr && `${SRD}:${f.entry_key}` === id)?.fr;
      return fr ? [{ entry_id: id, name: fr.name, blocks: { species_traits: traits({ lifespan: fr.lifespan, adult_age: fr.adult_age }) } }] : [];
    }),
}));
vi.mock("@/src/server/repos/blocks", async (vrai) => ({ ...(await vrai<object>()), getCulturesForWorld: async () => monde.cultures }));
vi.mock("./languesDuRuleset", () => ({ languesDuRuleset: async (_: unknown, id: string) => (id === PERSO ? [{ key: "regle:aasimarien", name: "Aasimarien", species: "aasimar" }] : []) }));
vi.mock("./rules", () => ({
  entryNameFrom: (e: { entry_key: string }) => `en:${e.entry_key}`,
  speciesParentKey: (s: unknown) => (s as { race?: { index: string } } | undefined)?.race?.index,
  walkRulesetChain: async (_: unknown, id: string) => (id === PERSO ? [{ rulesetId: PERSO }, { rulesetId: SRD }] : id === "a-un-autre" ? [] : [{ rulesetId: id }]),
  listChainEntries: async (_: unknown, id: string) => {
    const source = id === PERSO ? SRD : id;
    return (FICHES[source] ?? []).map((f) => ({ id: `${source}:${f.entry_key}`, entry_key: f.entry_key, entry_type: "species", source_raw: f.source_raw ?? {} }));
  },
  resolveEntryBlocksInRulesetBatch: async (_: unknown, __: string, cles: string[]) =>
    new Map(cles.map((k) => [k, { name: k === "aasimar" ? "Aasimar" : `en:${k}`, blocksByType: new Map([["species_traits", traits(k === "aasimar" ? { lifespan: "Environ 160 ans" } : FICHES[SRD]!.find((f) => f.entry_key === k)?.bloc)]]) }])),
  listRuleEntryBlocksByKeys: async (_: unknown, __: string, cles: string[]) => Object.fromEntries(cles.map((k) => [k, [{ blockType: "species_traits", data: traits(k === "drow" ? { lineage_of: { kind: "rule", key: "elf" } } : { lifespan: "Environ 750 ans" }) }]])),
}));

const { especesDuRuleset, viesDesEspeces } = await import("./longevites");
const supabase = {} as SupabaseClient<Database>;
beforeEach(() => {
  monde.cultures = null;
});

describe("les espèces d'un jeu de règles (V4-419)", () => {
  it("le ruleset de l'auteur : l'aasimar y est, une fiche retirée n'y est plus, un lignage n'est pas un peuple", async () => {
    expect(await especesDuRuleset(supabase, PERSO)).toEqual([
      { key: "aasimar", name: "Aasimar", lifespan: 160, adult: 32, language: { key: "regle:aasimarien", name: "Aasimarien" } },
      { key: "elf", name: "Elfe", lifespan: 750, adult: 100 },
    ]);
  });
  it("sans choix, le SRD 5.2 ; les règles de 2014, muettes, prennent la vie du SRD 5.2", async () => {
    expect((await especesDuRuleset(supabase)).map((e) => [e.key, e.lifespan])).toEqual([["elf", 750], ["human", 80]]);
    expect(await especesDuRuleset(supabase, VIEUX)).toEqual([{ key: "elf", name: "en:elf", lifespan: 750, adult: 100 }]);
  });
  it("un ruleset que l'on ne peut pas lire n'a rien à montrer", async () => {
    expect(await especesDuRuleset(supabase, "a-un-autre")).toEqual([]);
  });
});

describe("la longévité réglée d'un monde (V4-419)", () => {
  it("l'emporte sur la fiche, lignages compris", async () => {
    expect((await viesDesEspeces(supabase, "m", ["elf"])).get("elf")).toBeCloseTo(750 / 90);
    monde.cultures = [{ id: "c-1", species: { key: "elf", name: "Elfe", lifespan: 10_000, adult: 100 } }, { id: "c-2" }];
    const vies = await viesDesEspeces(supabase, "m", ["elf", "drow"]);
    expect([vies.get("elf"), vies.get("drow")]).toEqual([10_000 / 90, 10_000 / 90]);
  });
});
