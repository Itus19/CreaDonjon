import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { getReusableTestAccount, type ReusableAccount } from "../testUtils/reusableTestAccounts";

vi.mock("server-only", () => ({}));
const { resolveTargetedRoll } = await import("./targetedRoll");
const { answerSaveRequest } = await import("./saveRequests");
const { getRuleEntryForWorld } = await import("./rules");
const { getOrOpenSessionForCampaign } = await import("./sessions");
const { resolveCharacterActionContext } = await import("./characterActions");

/**
 * V4-138 — la sauvegarde qu'une attaque de créature impose à la touche, jouée à la table contre la vraie
 * base : la morsure du diantrefosse (SRD 5.2.1 : « Constitution Saving Throw: DC 21. Failure: Poisoned »)
 * touche Lia, PJ de la joueuse ; une sauvegarde de Constitution DD 21 lui est demandée ; ratée, elle est
 * empoisonnée. Monde jetable, comptes du groupe fixe.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY);

describe.skipIf(!hasCreds)("sauvegarde à la touche d'une créature à la table (V4-138, integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: ReusableAccount;
  let joueuse: ReusableAccount;
  let worldId: string;
  let campaignId: string;
  let combatId: string;
  let lia: string;
  let liaMax: number;
  let attaque = "";
  const lignes: Record<string, string> = {};
  const client = (a: ReusableAccount) => a.client as unknown as SupabaseClient<Database>;

  const demandes = async () => (await admin.from("save_requests").select("id, ability, dc, status, target_user_id, effect").eq("campaign_id", campaignId).eq("status", "pending")).data ?? [];

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    [gm, joueuse] = await Promise.all([getReusableTestAccount(admin, "gm"), getReusableTestAccount(admin, "player")]);
    const { data: official } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).single();
    const { data: world, error } = await admin.from("worlds").insert({ name: "Monde de test sauvegarde à la touche", slug: `integration-test-sauvegarde-touche-${Date.now()}`, owner_id: gm.id, default_ruleset_id: official!.id }).select("id").single();
    if (error || !world) throw new Error(error?.message ?? "monde");
    worldId = world.id;
    const { data: campaign } = await admin.from("campaigns").insert({ world_id: worldId, name: "Campagne", ruleset_id: official!.id, mode: "campaign", gm_user_id: gm.id }).select("id").single();
    campaignId = campaign!.id;
    await admin.from("campaign_members").insert([
      { campaign_id: campaignId, user_id: gm.id, role: "gm" },
      { campaign_id: campaignId, user_id: joueuse.id, role: "player" },
    ]);
    const { data: entite } = await admin.from("entities").insert({ world_id: worldId, slug: "lia", name: "Lia", entity_kind: "character", created_by: gm.id }).select("id").single();
    lia = entite!.id;
    const { error: be } = await admin.from("blocks").insert({
      entity_id: lia,
      block_type: "character",
      display: { label: "Personnage", layout: "character" },
      data: { __v: 1, species: { kind: "rule", key: "dwarf" }, background: null, classes: [{ class: { kind: "rule", key: "cleric" }, level: 5, subclass: null }], abilities: { method: "manual", base: { str: 10, dex: 10, con: 14, int: 10, wis: 16, cha: 10 } }, choices: {}, hp_method: "fixed", portrait_asset_id: null },
      visibility_level: "players",
      created_by: gm.id,
    });
    if (be) throw new Error(be.message);
    await admin.from("campaign_characters").insert({ campaign_id: campaignId, entity_id: lia, user_id: joueuse.id, is_pc: true });
    liaMax = (await resolveCharacterActionContext(admin, lia, campaignId, "fr"))!.sheet.hitPoints.max;
    const sessionId = await getOrOpenSessionForCampaign(client(gm), campaignId);
    const { data: combat } = await admin.from("combats").insert({ campaign_id: campaignId, session_id: sessionId, name: "Morsure", status: "running", round: 1, turn_index: 0 }).select("id").single();
    combatId = combat!.id;
    const { data: rows, error: re } = await admin
      .from("combat_participants")
      .insert([
        { combat_id: combatId, source_kind: "statblock", entity_id: null, rule_key: "pit-fiend", label: "Diantrefosse", initiative: 15, display_order: 1, ac: 21, is_ally: false, temp_hp: 0, conditions: [] as unknown as Json, hp_max: 337, hp_current: 337 },
        { combat_id: combatId, source_kind: "entity", entity_id: lia, rule_key: null, label: "Lia", initiative: 10, display_order: 2, ac: 16, is_ally: true, temp_hp: 0, conditions: [] as unknown as Json, hp_max: liaMax, hp_current: liaMax },
      ])
      .select("id, label");
    if (re || !rows) throw new Error(re?.message ?? "participants");
    for (const r of rows) lignes[r.label] = r.id;
    const fiche = await getRuleEntryForWorld(client(gm), worldId, "pit-fiend", "fr");
    const actions = (fiche?.blocks.find((b) => b.blockType === "actions")?.data as { actions?: { id?: string; name: string; attack_bonus?: number }[] } | undefined)?.actions ?? [];
    attaque = actions.find((a) => a.id === "bite" || /^(bite|morsure)$/i.test(a.name))?.name ?? "";
    if (!attaque) throw new Error("le diantrefosse n'a pas de morsure");
  }, 180000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  it("la morsure touche Lia : une sauvegarde de Constitution DD 21 lui est demandée ; ratée, elle est empoisonnée", async () => {
    const r = await resolveTargetedRoll(client(gm), {
      campaignId, combatId, callerId: gm.id, locale: "fr",
      input: { kind: "damage", actor: { kind: "participant", participantId: lignes.Diantrefosse! }, action: { kind: "monster_action", name: attaque }, targetId: lignes.Lia!, advantage: "normal", critical: false, secret: false },
    });
    if (!r.ok) throw new Error(r.reason);
    expect(r.saveRequestId).not.toBeNull();
    const [d] = await demandes();
    expect(d).toMatchObject({ ability: "con", dc: 21, target_user_id: joueuse.id });
    expect((d!.effect as { on_fail: { conditions: string[] } }).on_fail.conditions).toEqual(["poisoned"]);
    const reponse = await answerSaveRequest(client(joueuse), { campaignId, requestId: d!.id, callerId: joueuse.id, locale: "fr", input: { mode: "die", natural: 1, modifierIncluded: false } });
    expect(reponse).toMatchObject({ ok: true, passed: false });
  }, 120000);
});
