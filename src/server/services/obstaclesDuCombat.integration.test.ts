import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Obstacle } from "@/src/core/rules/obstaclesDuCombat";
import { getReusableTestAccount, type ReusableAccount } from "../testUtils/reusableTestAccounts";

vi.mock("server-only", () => ({}));
const { ecrireObstacles } = await import("./obstaclesDuCombat");
const { resolveTargetedRoll } = await import("./targetedRoll");
const { getRuleEntryForWorld } = await import("./rules");
const { getOrOpenSessionForCampaign } = await import("./sessions");

/**
 * V4-161 (ADR 0167, migration `20261212100000`) — les critères du ticket contre la vraie base : un mur
 * sur la ligne refuse le jet, une caisse donne +2, une créature debout aussi, et le MJ peut ignorer
 * l'abri (noté « À la main »). Un gobelin case (0, 0), Lia case (4, 0). Monde jetable.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY);

describe.skipIf(!hasCreds)("obstacles et abris sur le plan (V4-161, integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: ReusableAccount;
  let worldId: string;
  let campaignId: string;
  let combatId: string;
  let attaque = "";
  const lignes: Record<string, string> = {};
  const client = () => gm.client as unknown as SupabaseClient<Database>;

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    gm = await getReusableTestAccount(admin, "gm");
    const { data: official } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).single();
    const { data: world, error } = await admin.from("worlds").insert({ name: "Monde de test obstacles", slug: `integration-test-obstacles-${Date.now()}`, owner_id: gm.id, default_ruleset_id: official!.id }).select("id").single();
    if (error || !world) throw new Error(error?.message ?? "monde");
    worldId = world.id;
    const { data: campaign } = await admin.from("campaigns").insert({ world_id: worldId, name: "Campagne", ruleset_id: official!.id, mode: "campaign", gm_user_id: gm.id }).select("id").single();
    campaignId = campaign!.id;
    await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: gm.id, role: "gm" });
    const sessionId = await getOrOpenSessionForCampaign(client(), campaignId);
    const { data: combat } = await admin.from("combats").insert({ campaign_id: campaignId, session_id: sessionId, name: "Obstacles", status: "running", round: 1, turn_index: 0 }).select("id").single();
    combatId = combat!.id;
    const base = { combat_id: combatId, source_kind: "statblock", entity_id: null, rule_key: "goblin-warrior", temp_hp: 0, conditions: [] as unknown as Json, hp_max: 10, hp_current: 10 };
    const { data: rows, error: re } = await admin
      .from("combat_participants")
      .insert([
        { ...base, label: "Gobelin", initiative: 15, display_order: 1, ac: 15, is_ally: false, pos_x: 0.75, pos_y: 0.75 },
        { ...base, label: "Lia", initiative: 10, display_order: 2, ac: 16, is_ally: true, pos_x: 6.75, pos_y: 0.75 },
        { ...base, label: "Témoin", initiative: 5, display_order: 3, ac: 12, is_ally: true, pos_x: 6.75, pos_y: 9.75 },
      ])
      .select("id, label");
    if (re || !rows) throw new Error(re?.message ?? "participants");
    for (const r of rows) lignes[r.label] = r.id;
    const fiche = await getRuleEntryForWorld(client(), worldId, "goblin-warrior", "fr");
    const actions = (fiche?.blocks.find((b) => b.blockType === "actions")?.data as { actions?: { name: string; attack_bonus?: number }[] } | undefined)?.actions ?? [];
    attaque = actions.find((a) => a.attack_bonus !== undefined)?.name ?? "";
    if (!attaque) throw new Error("le gobelin n'a pas d'attaque");
  }, 180000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  const peindre = async (obstacles: Obstacle[]) => {
    const r = await ecrireObstacles(client(), { campaignId, combatId, obstacles });
    if (!r.ok) throw new Error(r.reason);
  };
  const frapper = (cover?: "none" | "half" | "three_quarters") =>
    resolveTargetedRoll(client(), {
      campaignId, combatId, callerId: gm.id, locale: "fr",
      input: { kind: "attack", actor: { kind: "participant", participantId: lignes.Gobelin! }, action: { kind: "monster_action", name: attaque }, targetId: lignes.Lia!, advantage: "normal", critical: false, secret: false, ...(cover ? { cover } : {}) },
    });

  it("un mur sur la ligne : la cible ne peut pas être visée", async () => {
    await peindre([{ c: 2, r: 0, k: "wall" }]);
    expect(await frapper()).toEqual({ ok: false, reason: "total_cover" });
  }, 60000);

  it("une caisse (abri partiel) sur la ligne : +2 à la CA, dit au verdict", async () => {
    await peindre([{ c: 2, r: 0, k: "half" }]);
    const r = await frapper();
    if (!r.ok) throw new Error(r.reason);
    expect(r.facts).toContain("Abri partiel (lu sur le plan) : +2 à la CA de Lia.");
  }, 60000);

  it("une autre créature debout sur la ligne donne l'abri partiel", async () => {
    await peindre([]);
    await admin.from("combat_participants").update({ pos_x: 3.75, pos_y: 0.75 }).eq("id", lignes["Témoin"]!);
    const r = await frapper();
    if (!r.ok) throw new Error(r.reason);
    expect(r.facts).toContain("Abri partiel (lu sur le plan) : +2 à la CA de Lia.");
    await admin.from("combat_participants").update({ pos_x: 6.75, pos_y: 9.75 }).eq("id", lignes["Témoin"]!);
  }, 60000);

  it("le MJ ignore l'abri proposé : le jet part, « À la main » au journal", async () => {
    await peindre([{ c: 2, r: 0, k: "wall" }]);
    const r = await frapper("none");
    if (!r.ok) throw new Error(r.reason);
    expect(r.facts).toContain("À la main : aucun abri pour Lia.");
  }, 60000);
});
