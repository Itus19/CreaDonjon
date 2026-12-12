import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { SRD_CONDITION_EFFECTS } from "@/src/core/rules/etats";

/**
 * V4-124 — charger les états d'un ruleset depuis leurs fiches : la base, la
 * variante, les fiches maison. La base est simulée ; on compte les lectures
 * pour vérifier qu'un second tour n'en fait aucune.
 */

let lectures = 0;
const empoisonneVariante = { ...SRD_CONDITION_EFFECTS.poisoned!, modifiers: [{ target: "check.con", op: "disadvantage" }] };
const maudit = { id: "maudit", label: {}, conditions: [], modifiers: [{ target: "save.wis", op: "disadvantage" }], duration: { unit: "permanent" }, concentration: false, ends_on: [], token: null };
const prose = [{ name: "Effet", description: "Un texte." }];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/campaigns", () => ({
  getCampaignById: async (_s: unknown, id: string) => {
    lectures++;
    return id === "c" ? { id: "c", ruleset_id: "variante" } : null;
  },
}));
vi.mock("@/src/server/repos/rules", () => ({
  listOverridesForRulesets: async () => {
    lectures++;
    return [{ ruleset_id: "variante", entry_key: "maudit", block_type: null, action: "add_entry", payload: { name: "Maudit", entry_type: "condition" }, created_at: "" }];
  },
}));
vi.mock("@/src/server/services/rules", () => ({
  walkRulesetChain: async () => {
    lectures++;
    return [
      { rulesetId: "variante", parentRulesetId: "srd", contentOrigin: "homebrew", isOfficialBase: false },
      { rulesetId: "srd", parentRulesetId: null, contentOrigin: "srd", isOfficialBase: true },
    ];
  },
  listChainEntries: async () => {
    lectures++;
    return ["poisoned", "stunned", "prone"].map((k) => ({ id: k, entry_key: k, entry_type: "condition", source_raw: {} }));
  },
  resolveEntryBlocksInRulesetBatch: async (_s: unknown, _r: string, keys: string[]) => {
    lectures++;
    const blocs: Record<string, unknown> = {
      // La variante a remplacé le bloc d'Empoisonné ; Étourdi n'a que sa prose ; À terre est désactivé (absent).
      poisoned: { effects: prose, effect: empoisonneVariante },
      stunned: { effects: prose },
      maudit: { effects: prose, effect: maudit },
    };
    return new Map(keys.filter((k) => k in blocs).map((k) => [k, { entryType: "condition", rejectedBlocks: [], name: k === "maudit" ? "Maudit" : k, blocksByType: new Map([["condition_effects", blocs[k]]]) }]));
  },
}));

const { definitionsDEtatsDeLaCampagne, listEtatsASource, oublierLesEtats } = await import("./definitionsDEtats");
const { marquerReglesEcrites } = await import("@/src/server/repos/epoqueDesRegles");
const supabase = {} as SupabaseClient<Database>;

beforeEach(() => {
  oublierLesEtats();
  lectures = 0;
});

describe("V4-124 — les états lus sur les fiches du ruleset", () => {
  it("la variante l'emporte, l'état maison est joué, la fiche sans briques retombe sur le SRD (signalé)", async () => {
    const avertir = vi.spyOn(console, "warn").mockImplementation(() => {});
    const d = await definitionsDEtatsDeLaCampagne(supabase, "c");
    expect(d.poisoned?.modifiers).toEqual([{ target: "check.con", op: "disadvantage" }]);
    expect(d.maudit?.label.fr).toBe("Maudit");
    expect(d.stunned).toBe(SRD_CONDITION_EFFECTS.stunned);
    // Désactivé par la variante : plus joué, pas même d'après le SRD.
    expect(d.prone).toBeUndefined();
    expect(avertir).toHaveBeenCalledWith(expect.stringContaining("stunned"));
    avertir.mockRestore();
  });

  it("un second tour ne relit rien : le ruleset est gardé en mémoire", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await definitionsDEtatsDeLaCampagne(supabase, "c");
    const premieres = lectures;
    expect(premieres).toBeGreaterThan(0);
    await definitionsDEtatsDeLaCampagne(supabase, "c");
    expect(lectures).toBe(premieres);
  });

  it("une écriture des règles par l'app : le tour suivant relit les fiches", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await definitionsDEtatsDeLaCampagne(supabase, "c");
    const premieres = lectures;
    marquerReglesEcrites();
    await definitionsDEtatsDeLaCampagne(supabase, "c");
    expect(lectures).toBeGreaterThan(premieres);
  });

  it("« par qui ? » : les états du SRD liés à leur source sont proposés", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await listEtatsASource(supabase, "variante")).toEqual(expect.arrayContaining(["Charmé", "Effrayé", "Empoigné"]));
  });

  it("sans partie, ou une partie introuvable : le SRD, sans lire les fiches", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await definitionsDEtatsDeLaCampagne(supabase, null)).toBe(SRD_CONDITION_EFFECTS);
    expect(await definitionsDEtatsDeLaCampagne(supabase, "autre")).toBe(SRD_CONDITION_EFFECTS);
    expect(lectures).toBe(1);
  });
});
