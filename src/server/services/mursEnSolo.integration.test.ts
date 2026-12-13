import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { getReusableTestAccount, type ReusableAccount } from "../testUtils/reusableTestAccounts";

vi.mock("server-only", () => ({}));
const { getOrOpenSessionForCampaign } = await import("./sessions");
const { resolveCharacterActionContext } = await import("./characterActions");
const { poserLaZoneEnSolo } = await import("./zonesDeSortEnSolo");
const { finDuRoundSolo } = await import("./soloNpcTurns");
const { lireZonesDuPlan } = await import("./zonesDuPlan");
const { listCombatParticipants } = await import("@/src/server/repos/combats");

/**
 * V4-179 (esquisse C) — en solo, le moteur pose le Mur de feu de Mira entre
 * elle et le gobelin nommé, le côté brûlant vers lui ; à la fin du round des
 * PNJ, le gobelin brûle, le mercenaire derrière Mira non. Le Silence se pose
 * sur la cible nommée. Comptes du groupe fixe, monde supprimé à la fin.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

describe.skipIf(!hasCreds)("murs en solo (V4-179, integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: ReusableAccount;
  let worldId: string;
  let campaignId: string;
  let combatId: string;
  let mira: string;
  const ligne: Record<string, string> = {};
  const client = () => gm.client as unknown as SupabaseClient<Database>;
  const pv = async (id: string) => (await admin.from("combat_participants").select("hp_current").eq("id", id).single()).data?.hp_current ?? null;

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    gm = await getReusableTestAccount(admin, "gm");
    const { data: official } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).single();
    const { data: world, error } = await admin
      .from("worlds")
      .insert({ name: "Monde de test murs en solo", slug: `integration-test-murs-solo-${Date.now()}`, owner_id: gm.id, default_ruleset_id: official!.id })
      .select("id")
      .single();
    if (error || !world) throw new Error(error?.message ?? "monde");
    worldId = world.id;
    const { data: campaign } = await admin.from("campaigns").insert({ world_id: worldId, name: "Partie", ruleset_id: official!.id, mode: "solo", gm_user_id: gm.id }).select("id").single();
    campaignId = campaign!.id;
    await admin.from("campaign_members").insert([{ campaign_id: campaignId, user_id: gm.id, role: "gm" }]);
    const { data: e } = await admin.from("entities").insert({ world_id: worldId, slug: `mira-${Date.now()}`, name: "Mira", entity_kind: "character", created_by: gm.id }).select("id").single();
    mira = e!.id;
    const { error: be } = await admin.from("blocks").insert({
      entity_id: mira, block_type: "character", display: { label: "Personnage", layout: "character" }, visibility_level: "players", created_by: gm.id,
      data: { __v: 1, species: { kind: "rule", key: "human" }, background: null, classes: [{ class: { kind: "rule", key: "wizard" }, level: 9, subclass: null }], abilities: { method: "manual", base: { str: 10, dex: 12, con: 14, int: 16, wis: 10, cha: 10 } }, choices: {}, hp_method: "fixed", portrait_asset_id: null },
    });
    if (be) throw new Error(be.message);
    await admin.from("campaign_characters").insert({ campaign_id: campaignId, entity_id: mira, user_id: gm.id, is_pc: true });
    const sessionId = await getOrOpenSessionForCampaign(client(), campaignId);
    const { data: combat } = await admin.from("combats").insert({ campaign_id: campaignId, session_id: sessionId, name: "Défilé", status: "running", round: 1, turn_index: 0 }).select("id").single();
    combatId = combat!.id;
    const { data: rows, error: re } = await admin
      .from("combat_participants")
      .insert([
        { combat_id: combatId, source_kind: "entity", entity_id: mira, label: "Mira", initiative: 15, display_order: 1, ac: 12, hp_max: 50, hp_current: 50, temp_hp: 0, is_ally: true, conditions: [], pos_x: 0, pos_y: 0 },
        { combat_id: combatId, source_kind: "custom", label: "Gobelin", initiative: 10, display_order: 2, ac: 13, hp_max: 200, hp_current: 200, temp_hp: 0, is_ally: false, conditions: [], pos_x: 6, pos_y: 0 },
        { combat_id: combatId, source_kind: "custom", label: "Mercenaire", initiative: 5, display_order: 3, ac: 12, hp_max: 200, hp_current: 200, temp_hp: 0, is_ally: false, conditions: [], pos_x: -3, pos_y: 0 },
      ])
      .select("id, label");
    if (re || !rows) throw new Error(re?.message ?? "participants");
    for (const r of rows) ligne[r.label] = r.id;
  }, 120000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  it("Mur de feu : posé entre Mira et le gobelin nommé, il brûle le gobelin à la fin du round, pas le mercenaire", async () => {
    const ctx = await resolveCharacterActionContext(client(), mira, campaignId, "fr");
    if (!ctx) throw new Error("fiche");
    const r = await poserLaZoneEnSolo(client(), { ctx, spellKey: "wall-of-fire", spellLabel: "Mur de feu", slotLevel: 4, campaignId, callerId: gm.id, locale: "fr", texte: "je lance Mur de feu entre moi et le gobelin", cibleIds: [`participant:${ligne.Gobelin}`] });
    expect(r?.facts.join(" ")).toContain("se dresse entre Mira et Gobelin");
    const lignes = await listCombatParticipants(client(), combatId);
    const objet = lignes.find((l) => l.rule_key === "wall-of-fire");
    expect({ x: Number(objet?.pos_x), y: Number(objet?.pos_y) }).toEqual({ x: 4.5, y: 0 });
    const plan = await lireZonesDuPlan(client(), { campaignId, combatId, userId: gm.id });
    expect(plan.ok && plan.zones.find((z) => z.mur)?.mur).toMatchObject({ forme: "ligne", taille: 18 });
    const pnjs = lignes.filter((l) => l.label === "Gobelin" || l.label === "Mercenaire");
    const faits = await finDuRoundSolo(client(), { campaignId, callerId: gm.id, combatId, pjEntityId: mira, pnjs, zones: true });
    expect(faits.join(" ")).toContain("Gobelin dans Mur de feu");
    const gobelin = (await pv(ligne.Gobelin))!;
    expect(gobelin).toBeLessThanOrEqual(200 - 5);
    expect(gobelin).toBeGreaterThanOrEqual(200 - 40);
    expect(await pv(ligne.Mercenaire)).toBe(200);
  }, 120000);

  it("Silence : posé sur la cible nommée", async () => {
    const ctx = await resolveCharacterActionContext(client(), mira, campaignId, "fr");
    if (!ctx) throw new Error("fiche");
    const r = await poserLaZoneEnSolo(client(), { ctx, spellKey: "silence", spellLabel: "Silence", slotLevel: 2, campaignId, callerId: gm.id, locale: "fr", texte: "je lance Silence sur le mercenaire", cibleIds: [`participant:${ligne.Mercenaire}`] });
    expect(r?.facts.join(" ")).toContain("posé sur Mercenaire");
    const objet = (await listCombatParticipants(client(), combatId)).find((l) => l.rule_key === "silence");
    expect({ x: Number(objet?.pos_x), y: Number(objet?.pos_y) }).toEqual({ x: -3, y: 0 });
  }, 60000);
});
