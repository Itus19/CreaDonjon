import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type * as Repo from "@/src/server/repos/rules";

/** V5-23 — un fichier crée un jeu de règles entier : ses fiches, celles qu'il retire de sa base, et les blocs qu'il retouche. */
vi.mock("server-only", () => ({}));

const base = [
  { id: "1", ruleset_id: "srd", entry_key: "fighter", entry_type: "class", source_raw: { name: "Fighter" } },
  { id: "2", ruleset_id: "srd", entry_key: "elf", entry_type: "species", source_raw: { name: "Elf" } },
];
interface Surcharge { ruleset_id: string; entry_key: string; block_type: string | null; action: string; payload: unknown; patch: unknown; note: null }
let surcharges: Surcharge[] = [];
const de = (id: string) => surcharges.filter((o) => o.ruleset_id === id);

vi.mock("@/src/server/repos/rules", async (original) => ({
  ...(await original<typeof Repo>()),
  getOfficialBaseRulesetId: async (_s: unknown, b: string) => (b === "dnd_srd_52" ? "srd" : null),
  getRulesetById: async (_s: unknown, id: string) => ({ id, name: id, base_system: "dnd_srd_52", is_official_base: id === "srd", parent_ruleset_id: id === "srd" ? null : "srd", content_origin: "personal_reference" }),
  insertRulesetVariant: async () => ({ id: "neuf" }),
  listRulesetEntries: async (_s: unknown, id: string) => (id === "srd" ? base : []),
  listEntryLevelOverridesForRuleset: async (_s: unknown, id: string) => de(id).filter((o) => o.block_type === null),
  listOverridesForRuleset: async (_s: unknown, id: string, cle: string) => de(id).filter((o) => o.entry_key === cle),
  listOverridesAcrossRulesets: async (_s: unknown, _ids: string[], cle: string) => new Map(Object.entries(Object.groupBy(surcharges.filter((o) => o.entry_key === cle), (o) => o.ruleset_id))),
  getRulesetEntryByKeyAcrossRulesets: async (_s: unknown, _ids: string[], cle: string) => base.filter((e) => e.entry_key === cle),
  listBlocksForRulesetEntry: async (_s: unknown, id: string) => (id === "2" ? [{ block_type: "species_traits", schema_version: 1, display: {}, data: { traits: [] }, display_order: 100 }] : []),
  upsertRulesetOverride: async (_s: unknown, p: Repo.UpsertRulesetOverrideParams) => {
    surcharges.push({ ruleset_id: p.rulesetId, entry_key: p.entryKey, block_type: p.blockType, action: p.action, payload: p.payload, patch: p.patch, note: null });
    return p.rulesetId;
  },
}));
vi.mock("@/src/server/repos/worldExport", () => ({ listAllOverridesForRuleset: async (_s: unknown, id: string) => de(id) }));

const { createRulesetFromImport, exportRulesetEntries } = await import("./rules");
const supabase = { auth: { getUser: async () => ({ data: { user: { id: "moi" } } }) } } as unknown as SupabaseClient<Database>;
const FICHIER = {
  name: "Essai",
  baseSystem: "dnd_srd_52",
  entries: [{ entry_key: "comp-essai", name: "Essai", entry_type: "skill" as const, blocks: [{ block_type: "skill" as const, data: { family: "corps" } }] }],
  retire: ["fighter"],
  patches: [{ entry_key: "elf", block_type: "species_traits" as const, patch: { gifts: ["don-essai"] } }],
};

beforeEach(() => {
  surcharges = [];
});

describe("un jeu de règles importé d'un fichier", () => {
  it("écrit ses fiches, retire la classe et retouche l'espèce, sans toucher à la base", async () => {
    const r = await createRulesetFromImport(supabase, FICHIER);
    expect(r).toMatchObject({ ok: true, result: { errors: [], imported: [{ entryKey: "comp-essai" }], rulesetId: "neuf" } });
    expect(surcharges.map((o) => [o.ruleset_id, o.entry_key, o.action])).toEqual([
      ["neuf", "comp-essai", "add_entry"],
      ["neuf", "comp-essai", "add_block"],
      ["neuf", "fighter", "disable_entry"],
      ["neuf", "elf", "patch_block"],
    ]);
  });
  it("écarte une retouche impossible et dit pourquoi, sans perdre le reste", async () => {
    const r = await createRulesetFromImport(supabase, { ...FICHIER, retire: ["fighter", "inconnue"], patches: [{ entry_key: "elf", block_type: "species_traits", patch: { gifts: "faux" } }, { entry_key: "elf", block_type: "weapon", patch: {} }] });
    expect(r.ok && r.result.errors.map((e) => e.entryKey)).toEqual(["inconnue", "elf", "elf"]);
    expect(surcharges.map((o) => o.action)).toEqual(["add_entry", "add_block", "disable_entry"]);
  });
  it("s'exporte tel qu'il s'importe", async () => {
    await createRulesetFromImport(supabase, FICHIER);
    const exporte = await exportRulesetEntries(supabase, "neuf");
    expect(exporte).toMatchObject({ retire: ["fighter"], patches: FICHIER.patches, entries: [{ entry_key: "comp-essai", entry_type: "skill" }] });
  });
});
