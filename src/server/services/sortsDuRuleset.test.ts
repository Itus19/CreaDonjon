import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V5-38 — la base est simulée : une variante sans classes au-dessus d'une base. */
vi.mock("server-only", () => ({}));
const base = { composee: true, lectures: 0 };
const incantation = (level: number, plus: object = {}) => ({ level, school: "evocation", casting_time: { unit: "action", amount: 1 }, range: { kind: "self" }, duration: { unit: "instantaneous" }, concentration: false, components: ["V"], ritual: false, classes: [], ...plus });
const BLOCS: Record<string, { entry_key: string; data: unknown }[]> = {
  variante: [{ entry_key: "boule", data: incantation(3, { recipe: { cost: 4, skills: ["t-a"] } }) }],
  srd: [{ entry_key: "boule", data: incantation(3) }, { entry_key: "lumiere", data: incantation(0) }, { entry_key: "retire", data: incantation(1) }, { entry_key: "casse", data: {} }],
};
vi.mock("@/src/server/services/rules", () => ({ walkRulesetChain: async (_s: unknown, id: string) => (id === "illisible" ? [] : [{ rulesetId: "variante" }, { rulesetId: "srd", isOfficialBase: true }]) }));
vi.mock("@/src/server/services/profilDuRuleset", () => ({ profilDuRuleset: async () => ({ contenu: { magieComposee: base.composee } }) }));
vi.mock("@/src/server/services/referenceChips", () => ({ resolveRuleNames: async (_s: unknown, _r: string, _l: string, cles: string[]) => new Map(cles.filter((c) => c === "lumiere").map((c) => [c, "Lumière"])) }));
vi.mock("@/src/server/repos/rules", () => ({
  listEntryBlocksOfType: async (_s: unknown, id: string) => (base.lectures++, BLOCS[id]),
  listEntryLevelOverridesForRuleset: async (_s: unknown, id: string) => (id === "variante" ? [{ action: "disable_entry", entry_key: "retire" }] : []),
}));
const { sortsDuRuleset, oublierLesSorts } = await import("./sortsDuRuleset");
const client = {} as SupabaseClient<Database>;

beforeEach(() => (oublierLesSorts(), void Object.assign(base, { composee: true, lectures: 0 })));

describe("les sorts qu'une histoire peut trouver (V5-38)", () => {
  it("le coût de la recette ou celui du niveau, la variante devant sa base, sans les fiches retirées ; lus une fois", async () => {
    expect(await sortsDuRuleset(client, "r")).toEqual([["boule", "boule", 4], ["lumiere", "Lumière", 1]]);
    await sortsDuRuleset(client, "r");
    expect(base.lectures).toBe(2);
  });
  it("aucun quand la magie vient des règles, ou que ce jeu ne se lit pas", async () => {
    base.composee = false;
    expect(await sortsDuRuleset(client, "r")).toEqual([]);
    base.composee = true;
    expect(await sortsDuRuleset(client, "illisible")).toEqual([]);
    expect(base.lectures).toBe(0);
  });
});
