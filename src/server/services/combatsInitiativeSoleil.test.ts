import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

/**
 * V4-190 — l'initiative est un test de Dextérité : la Sensibilité au soleil
 * lui donne le désavantage. Un kobold à fiche allégée en solo (dehors, de
 * jour), un kobold du bestiaire à la table sous la pastille « Plein soleil ».
 * La base est simulée.
 */

vi.mock("server-only", () => ({}));
const SOLEIL = [{ name: "Sunlight Sensitivity", text: "" }];
let traits: { name: string; text: string }[] = SOLEIL;
let lighting: string | null = "sunlight";
let lecturesDuCombat = 0;
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => null, getOrInitializeRuntimeState: async () => null }));
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("@/src/server/repos/blocks", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  listBlocksByTypeForEntities: async () => [{ entity_id: "kobold", data: { __v: 1, size: "small", creature_type: "dragon", ac: { value: 12 }, hp: { value: 7 }, speed: "9 m", abilities: { str: 7, dex: 15, con: 9, int: 8, wis: 7, cha: 8 }, traits, actions: [], reactions: [], legendary_actions: [] } }],
}));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => ({ rulesetId: "rs" }) }));
vi.mock("@/src/server/repos/rules", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getRulesetEntryByKey: async () => ({ id: "e-kobold" }),
  listBlocksForRulesetEntry: async () => [
    { block_type: "stat_block", data: { armor_class: 12, hit_points: 7, abilities: { str: 7, dex: 15, con: 9, int: 8, wis: 7, cha: 8 } } },
    { block_type: "traits", data: { traits } },
  ],
}));
vi.mock("@/src/server/repos/combats", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getCombatById: async () => {
    lecturesDuCombat += 1;
    return { id: "c", lighting };
  },
  listCombatParticipants: async () => lignes,
  updateCombatParticipant: async (_s: unknown, id: string, patch: { initiative: number }) => ({ id, initiative: patch.initiative }),
}));
let lignes: CombatParticipantRow[] = [];
vi.mock("@/src/server/repos/campaigns", async (importOriginal) => ({ ...(await importOriginal<object>()), listCampaignCharacters: async () => [{ entity_id: "ysolde", is_pc: true }] }));
// Les lignes dans l'aura d'un Nimbe sacré allumé (sur le plan ou dites à la main) : simulé.
let dansLeNimbe: string[] = [];
vi.mock("@/src/server/services/zonesLecture", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  enPleinSoleilParUneZone: async (_s: unknown, p: { ligne: CombatParticipantRow }) => dansLeNimbe.includes(p.ligne.id),
}));

const { initiativeForParticipant } = await import("./combats");
const supabase = {} as SupabaseClient<Database>;
const ligne = (p: Partial<CombatParticipantRow>) => ({ id: "p", combat_id: "c", source_kind: "entity", entity_id: "kobold", rule_key: null, conditions: [], ...p }) as CombatParticipantRow;

beforeEach(() => {
  traits = SOLEIL;
  lighting = "sunlight";
  lecturesDuCombat = 0;
  dansLeNimbe = [];
});

describe("V4-190 — la Sensibilité au soleil sur l'initiative", () => {
  it("solo : dehors, de jour, le kobold lance au désavantage ; à l'ombre, normalement", async () => {
    expect(await initiativeForParticipant(supabase, ligne({}), "camp", "fr", async () => true)).toEqual({ mod: 2, advantage: "disadvantage" });
    expect(await initiativeForParticipant(supabase, ligne({}), "camp", "fr", async () => false)).toEqual({ mod: 2, advantage: "normal" });
  });

  it("le soleil n'est lu que pour une créature sensible", async () => {
    traits = [];
    let lu = false;
    expect(await initiativeForParticipant(supabase, ligne({}), "camp", "fr", async () => (lu = true))).toEqual({ mod: 2, advantage: "normal" });
    expect(lu).toBe(false);
  });

  it("un état qui donne l'avantage (Invisible) annule le désavantage du soleil", async () => {
    expect(await initiativeForParticipant(supabase, ligne({ conditions: ["invisible"] }), "camp", "fr", async () => true)).toEqual({ mod: 2, advantage: "normal" });
  });

  it("table : « Lancer toutes les initiatives » sous la pastille « Plein soleil » : chaque kobold garde le pire dé ; le combat lu une fois", async () => {
    const { rollAllInitiatives } = await import("./combats");
    const kobold = ligne({ id: "k1", source_kind: "statblock", entity_id: null, rule_key: "kobold" });
    lignes = [kobold, { ...kobold, id: "k2" }];
    const de = (valeurs: number[]) => ({ nextInt: () => valeurs.shift()! - 1 });
    const sous = await rollAllInitiatives(supabase, { combatId: "c", campaignId: "camp", locale: "fr", rng: de([18, 3, 15, 4]) });
    expect(sous.map((l) => l.initiative)).toEqual([5, 6]);
    expect(lecturesDuCombat).toBe(1);
    lighting = null;
    const ombre = await rollAllInitiatives(supabase, { combatId: "c", campaignId: "camp", locale: "fr", rng: de([18, 15]) });
    expect(ombre.map((l) => l.initiative)).toEqual([20, 17]);
  });

  it("table : sans la pastille, le kobold dans le Nimbe sacré d'un paladin garde le pire dé, l'autre non", async () => {
    const { rollAllInitiatives } = await import("./combats");
    const kobold = ligne({ id: "k1", source_kind: "statblock", entity_id: null, rule_key: "kobold" });
    lignes = [kobold, { ...kobold, id: "k2" }];
    lighting = null;
    dansLeNimbe = ["k1"];
    const de = (valeurs: number[]) => ({ nextInt: () => valeurs.shift()! - 1 });
    const r = await rollAllInitiatives(supabase, { combatId: "c", campaignId: "camp", locale: "fr", rng: de([18, 3, 15]) });
    expect(r.map((l) => l.initiative)).toEqual([5, 17]);
  });
});
