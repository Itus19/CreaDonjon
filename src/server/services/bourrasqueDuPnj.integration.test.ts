import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Database, Json } from "@/src/types/database";
import { effectToRow } from "@/src/core/rules/durableEffects";
import { allumer, lumiereDeLObjet } from "@/src/core/rules/lumieres";
import { getReusableTestAccount, type ReusableAccount } from "../testUtils/reusableTestAccounts";

vi.mock("server-only", () => ({}));
/**
 * La fiche de Bourrasque n'a son activation en base qu'après l'ingestion des
 * sorts, qu'on ne lance jamais depuis une branche : le test la lit dans
 * `playable-2024.json`, comme l'ingestion l'écrira.
 */
/** Le plan de la pièce : une salle de 20 m, sans meuble (le tour des PNJ ne lit Bourrasque que sur un plan). */
vi.mock("./scenePlan", async (importOriginal) => {
  const reel = await importOriginal<typeof import("./scenePlan")>();
  return { ...reel, planDeLaPiece: async () => ({ plan: { width: 20, depth: 20, exits: [], furniture: [], unplaced: [] }, exposure: "indoor", spaceKey: "salle" }) };
});
vi.mock("./rules", async (importOriginal) => {
  const reel = await importOriginal<typeof import("./rules")>();
  const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
  return {
    ...reel,
    resolveEntryBlocksInRuleset: async (...args: Parameters<typeof reel.resolveEntryBlocksInRuleset>) =>
      args[2] === "gust-of-wind" ? { blocksByType: new Map([["activation", PLAYABLE["gust-of-wind"]?.activation]]), rejectedBlocks: [], name: "Gust of Wind" } : reel.resolveEntryBlocksInRuleset(...args),
  };
});
const { getOrOpenSessionForCampaign } = await import("./sessions");
const { lancerBourrasqueDuPnj } = await import("./bourrasqueDuPnj");
const { listCombatParticipants } = await import("@/src/server/repos/combats");
const { pasDuPjEnCombat } = await import("./scenePlan");
const { jouerTourDesPnj } = await import("./soloNpcTurns");
const { putSceneState } = await import("../repos/sceneStates");
const { emptyScene, enterScene } = await import("@/src/core/rules/scene");

/**
 * V4-187 — en solo, le mage ennemi lance Bourrasque vers Mira, qui porte une
 * torche allumée : la torche s'éteint, et l'effet du sort (concentration) est
 * posé sur la ligne du mage. Comptes du groupe fixe, monde supprimé à la fin.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

describe.skipIf(!hasCreds)("Bourrasque d'un PNJ en solo (V4-187, integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: ReusableAccount;
  let worldId: string;
  let campaignId: string;
  let combatId: string;
  let mira: string;
  const ligne: Record<string, string> = {};
  const client = () => gm.client as unknown as SupabaseClient<Database>;

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    gm = await getReusableTestAccount(admin, "gm");
    const { data: official } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).single();
    const { data: world, error } = await admin
      .from("worlds")
      .insert({ name: "Monde de test Bourrasque de PNJ", slug: `integration-test-bourrasque-pnj-${Date.now()}`, owner_id: gm.id, default_ruleset_id: official!.id })
      .select("id")
      .single();
    if (error || !world) throw new Error(error?.message ?? "monde");
    worldId = world.id;
    const { data: campaign } = await admin.from("campaigns").insert({ world_id: worldId, name: "Partie", ruleset_id: official!.id, mode: "solo", gm_user_id: gm.id }).select("id").single();
    campaignId = campaign!.id;
    await admin.from("campaign_members").insert([{ campaign_id: campaignId, user_id: gm.id, role: "gm" }]);
    const { data: e } = await admin.from("entities").insert({ world_id: worldId, slug: `mira-${Date.now()}`, name: "Mira", entity_kind: "character", created_by: gm.id }).select("id").single();
    mira = e!.id;
    await admin.from("campaign_characters").insert({ campaign_id: campaignId, entity_id: mira, user_id: gm.id, is_pc: true });
    const sessionId = await getOrOpenSessionForCampaign(client(), campaignId);
    const { data: combat } = await admin.from("combats").insert({ campaign_id: campaignId, session_id: sessionId, name: "Ruelle", status: "running", round: 1, turn_index: 0 }).select("id").single();
    combatId = combat!.id;
    const { data: rows, error: re } = await admin
      .from("combat_participants")
      .insert([
        { combat_id: combatId, source_kind: "entity", entity_id: mira, label: "Mira", initiative: 15, display_order: 1, ac: 12, hp_max: 50, hp_current: 50, temp_hp: 0, is_ally: true, conditions: [], pos_x: 0, pos_y: 0 },
        { combat_id: combatId, source_kind: "custom", label: "Mage", initiative: 10, display_order: 2, ac: 12, hp_max: 40, hp_current: 40, temp_hp: 0, is_ally: false, conditions: [], pos_x: 6, pos_y: 0 },
      ])
      .select("id, label");
    if (re || !rows) throw new Error(re?.message ?? "participants");
    for (const r of rows) ligne[r.label] = r.id;
  }, 120000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  it("le mage lance Bourrasque vers Mira : sa torche s'éteint, l'effet du sort est sur la ligne du mage", async () => {
    const t = allumer(lumiereDeLObjet("torch")!, { ligneId: "t1", porteur: mira, round: 1 });
    const row = effectToRow(t, "torch");
    const { data: torche } = await admin
      .from("entity_active_effects")
      .insert({ campaign_id: campaignId, entity_id: mira, source_kind: "feature", source_key: row.source_key, label: t.label, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json })
      .select("id")
      .single();
    const mage = (await listCombatParticipants(client(), combatId)).find((l) => l.id === ligne.Mage)!;
    const phrases = await lancerBourrasqueDuPnj(client(), { campaignId, combatId, callerId: gm.id, pnj: mage, vers: { x: 0, y: 0 }, dd: 13, round: 1 });
    expect(phrases?.join(" ")).toContain("éteint la torche de Mira");
    expect((await admin.from("entity_active_effects").select("id").eq("id", torche!.id)).data).toEqual([]);
    const sort = (await admin.from("entity_active_effects").select("payload").eq("combat_participant_id", ligne.Mage!)).data ?? [];
    expect(sort.some((s) => (s.payload as { zone?: { aimed?: unknown } } | null)?.zone?.aimed !== undefined)).toBe(true);
  }, 90000);

  it("Mira rallume sa torche hors du vent, puis entre d'elle-même dans la Bourrasque du mage : la torche est soufflée", async () => {
    const t = allumer(lumiereDeLObjet("torch")!, { ligneId: "t2", porteur: mira, round: 1 });
    const row = effectToRow(t, "torch");
    const { data: torche } = await admin
      .from("entity_active_effects")
      .insert({ campaign_id: campaignId, entity_id: mira, source_kind: "feature", source_key: row.source_key, label: t.label, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json })
      .select("id")
      .single();
    await admin.from("combat_participants").update({ pos_x: 0, pos_y: 6 }).eq("id", ligne.Mira!);
    await admin.from("combat_participants").update({ concentration: { label: "Bourrasque" } as unknown as Json }).eq("id", ligne.Mage!);
    const rows = await listCombatParticipants(client(), combatId);
    const pas = await pasDuPjEnCombat(client(), { combatId, rows, plan: { width: 20, depth: 20, exits: [], furniture: [], unplaced: [] }, dest: { x: 0, y: 0 }, vitesse: 9, pcId: mira, campaignId });
    expect(pas?.point).toEqual({ x: 0, y: 0 });
    expect(pas?.disperses?.join(" ")).toContain("éteint la torche de Mira");
    expect((await admin.from("entity_active_effects").select("id").eq("id", torche!.id)).data).toEqual([]);
  }, 90000);

  it("au contact de Mira et sans arme de corps à corps, le mage de l'incantation lance Bourrasque pour la repousser", async () => {
    const { data: official } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).single();
    const { data: monde } = await admin.from("worlds").insert({ name: "Monde du mage", slug: `integration-test-mage-${Date.now()}`, owner_id: gm.id, default_ruleset_id: official!.id }).select("id").single();
    try {
      const { data: partie } = await admin.from("campaigns").insert({ world_id: monde!.id, name: "Partie du mage", ruleset_id: official!.id, mode: "solo", gm_user_id: gm.id }).select("id").single();
      await admin.from("campaign_members").insert([{ campaign_id: partie!.id, user_id: gm.id, role: "gm" }]);
      const entite = async (name: string, kind: "character" | "location") => (await admin.from("entities").insert({ world_id: monde!.id, slug: `${name.toLowerCase()}-${Date.now()}`, name, entity_kind: kind, created_by: gm.id }).select("id").single()).data!.id;
      const [nox, mage, lieu] = [await entite("Nox", "character"), await entite("Mage", "character"), await entite("Tour", "location")];
      const { error: be } = await admin.from("blocks").insert([
        {
          entity_id: nox, block_type: "character", display: { label: "Personnage", layout: "character" }, visibility_level: "players", created_by: gm.id,
          data: { __v: 1, species: { kind: "rule", key: "human" }, background: null, classes: [{ class: { kind: "rule", key: "fighter" }, level: 1, subclass: null }], abilities: { method: "manual", base: { str: 10, dex: 10, con: 12, int: 10, wis: 10, cha: 10 } }, choices: {}, hp_method: "fixed", portrait_asset_id: null },
        },
        {
          entity_id: mage, block_type: "statblock", display: { label: "Profil", layout: "statblock" }, visibility_level: "players", created_by: gm.id,
          data: {
            __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 40 }, speed: "9 m",
            abilities: { str: 9, dex: 14, con: 11, int: 17, wis: 12, cha: 11 }, traits: [], reactions: [], legendary_actions: [],
            actions: [{ name: "Spellcasting", text: "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): 1/Day each: Gust of Wind" }],
          },
        },
      ]);
      if (be) throw new Error(be.message);
      await admin.from("campaign_characters").insert({ campaign_id: partie!.id, entity_id: nox, user_id: gm.id, is_pc: true });
      const sessionId = await getOrOpenSessionForCampaign(client(), partie!.id);
      const { data: combat } = await admin.from("combats").insert({ campaign_id: partie!.id, session_id: sessionId, name: "Tour", status: "running", round: 1, turn_index: 0 }).select("id").single();
      const { data: rows } = await admin
        .from("combat_participants")
        .insert([
          { combat_id: combat!.id, source_kind: "entity", entity_id: nox, label: "Nox", initiative: 15, display_order: 1, ac: 10, hp_max: 50, hp_current: 50, temp_hp: 0, is_ally: true, conditions: [], pos_x: 8.5, pos_y: 10 },
          { combat_id: combat!.id, source_kind: "entity", entity_id: mage, label: "Mage", initiative: 10, display_order: 2, ac: 12, hp_max: 40, hp_current: 40, temp_hp: 0, is_ally: false, conditions: [], pos_x: 10, pos_y: 10 },
        ])
        .select("id, label");
      const scene = enterScene(enterScene(emptyScene(lieu), { entityId: nox, zone: "engaged" }), { entityId: mage, zone: "engaged" });
      await putSceneState(client(), { campaignId: partie!.id, state: { ...scene, activeCombatId: combat!.id }, updatedBy: gm.id });
      const tour = await jouerTourDesPnj(client(), { campaignId: partie!.id, callerId: gm.id, pcEntityId: nox, locale: "fr" });
      expect(JSON.stringify(tour)).toContain("Mage lance Bourrasque vers Nox (action).");
      const idMage = rows!.find((r) => r.label === "Mage")!.id;
      const sort = (await admin.from("entity_active_effects").select("payload").eq("combat_participant_id", idMage)).data ?? [];
      expect(sort.length).toBe(1);
    } finally {
      await admin.from("worlds").delete().eq("id", monde!.id);
    }
  }, 120000);
});
