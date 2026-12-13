import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-138 — la page des noms en solo : hors combat, écrire ne coûte rien ; en
 * combat, son propre nom coûte l'action de l'occultiste, effacer son action
 * Magie, et un autre que lui n'écrit pas le sien (le tour ne joue que le PJ).
 */

vi.mock("server-only", () => ({}));
let enCombat = false;
const depenses: string[] = [];
const ecritures: unknown[] = [];
vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignCharacters: async () => [{ entity_id: "pj" }, { entity_id: "brann" }] }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [{ id: "pj", name: "Ysolde" }, { id: "brann", name: "Brann" }] }));
vi.mock("@/src/server/repos/blocks", () => ({
  updateBlockWithVersionCheck: async (_s: unknown, p: unknown) => {
    ecritures.push(p);
    return {};
  },
}));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ resources: {} }) }));
vi.mock("@/src/server/services/turnBudgetWrite", () => ({
  lireTourDuPj: async () => (enCombat ? { budget: {} } : null),
  depenserGesteSolo: async (_s: unknown, p: { cout: { kind: string } }) => {
    depenses.push(p.cout.kind);
    return { budget: {}, over: false, neuf: true, lu: {} };
  },
}));

const { pageDesNomsSolo } = await import("./pageDesNoms");
const supabase = {} as SupabaseClient<Database>;
const ctx = (page: string[] = []) =>
  ({
    entityId: "pj",
    entityName: "Ysolde",
    characterData: { choices: { "warlock-gift-of-the-protectors-names": page } },
    characterBlockRow: { id: "b", version: 1, display: null, visibility_level: "public", visibility_scope_id: null },
    sheet: { features: [{ key: "eldritch-invocation-gift-of-the-protectors" }], abilities: { cha: { mod: 3 } }, resources: [], attacksPerAction: 1 },
  }) as unknown as CharacterActionContext;
const jouer = (text: string, page?: string[]) => pageDesNomsSolo(supabase, { ctx: ctx(page), campaignId: "camp", text });

beforeEach(() => {
  enCombat = false;
  depenses.length = 0;
  ecritures.length = 0;
});

describe("V4-138 — le coût de la page des noms en solo", () => {
  it("hors combat, Brann écrit son nom sans rien dépenser", async () => {
    const r = await jouer("Brann inscrit son nom sur la page de mon grimoire");
    expect(r?.fait).toMatch(/Brann écrit son nom/);
    expect(r?.geste).toBeUndefined();
    expect(depenses).toEqual([]);
  });

  it("en combat, son propre nom coûte l'action de l'occultiste", async () => {
    enCombat = true;
    const r = await jouer("j'inscris mon nom sur la page du grimoire");
    expect(depenses).toEqual(["action"]);
    expect(r?.geste).toBeDefined();
    expect(ecritures).toHaveLength(1);
  });

  it("en combat, effacer un nom coûte l'action Magie", async () => {
    enCombat = true;
    await jouer("j'efface le nom de Brann de la page du grimoire", ["brann"]);
    expect(depenses).toEqual(["magic"]);
  });

  it("en combat, un autre n'écrit pas son nom : rien n'est dépensé ni écrit", async () => {
    enCombat = true;
    const r = await jouer("Brann inscrit son nom sur la page de mon grimoire");
    expect(r?.fait).toMatch(/prend une action à Brann/);
    expect(depenses).toEqual([]);
    expect(ecritures).toHaveLength(0);
  });
});
