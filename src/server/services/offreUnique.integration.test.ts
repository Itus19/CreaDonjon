import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { getReusableTestAccount, type ReusableAccount } from "../testUtils/reusableTestAccounts";

vi.mock("server-only", () => ({}));
const { prendreOffre } = await import("./opportunitesTable");

/**
 * V4-169 (ADR 0168, migration `20261212130000`) — deux réponses au même instant à la même offre :
 * la base n'en écrit qu'une. Monde jetable, compte du MJ du groupe fixe.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && process.env.ENGINE_SIGNING_KEY);

describe.skipIf(!hasCreds)("une seule réponse à une offre (V4-169, integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: ReusableAccount;
  let worldId: string;
  let campaignId: string;
  let ligneId: string;
  const CLE = "opportunite:00000000-0000-4000-8000-000000000001";

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    gm = await getReusableTestAccount(admin, "gm");
    const { data: official } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).single();
    const { data: world, error } = await admin.from("worlds").insert({ name: "Monde de test offre unique", slug: `integration-test-offre-unique-${Date.now()}`, owner_id: gm.id, default_ruleset_id: official!.id }).select("id").single();
    if (error || !world) throw new Error(error?.message ?? "monde");
    worldId = world.id;
    const { data: campaign } = await admin.from("campaigns").insert({ world_id: worldId, name: "Campagne", ruleset_id: official!.id, mode: "campaign", gm_user_id: gm.id }).select("id").single();
    campaignId = campaign!.id;
    await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: gm.id, role: "gm" });
    const { data: combat } = await admin.from("combats").insert({ campaign_id: campaignId, name: "Offre", status: "running", round: 2, turn_index: 0 }).select("id").single();
    const { data: ligne, error: le } = await admin
      .from("combat_participants")
      .insert({ combat_id: combat!.id, source_kind: "statblock", entity_id: null, rule_key: "goblin-warrior", label: "Garde", initiative: 10, display_order: 1, ac: 12, hp_max: 10, hp_current: 10, temp_hp: 0, is_ally: true, conditions: [], turn_usage: { reaction_at: null, once: { [CLE]: "2:0" } } as unknown as Json })
      .select("id")
      .single();
    if (le || !ligne) throw new Error(le?.message ?? "ligne");
    ligneId = ligne.id;
  }, 120000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  it("deux prises simultanées : une seule passe, l'offre est retirée et la réaction datée une fois", async () => {
    const client = gm.client as unknown as SupabaseClient<Database>;
    const prise = () => prendreOffre(client, { campaignId, id: ligneId, cle: CLE, usage: { reaction_at: "2:0", once: {} } });
    const issues = await Promise.all([prise(), prise()]);
    expect(issues.filter(Boolean)).toHaveLength(1);
    const { data } = await admin.from("combat_participants").select("turn_usage").eq("id", ligneId).single();
    expect(data!.turn_usage).toEqual({ reaction_at: "2:0", once: {} });
    // Une troisième, plus tard : l'offre n'est plus là.
    expect(await prise()).toBe(false);
  }, 60000);
});
