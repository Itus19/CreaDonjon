import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { MARQUE_CHATIMENT_DE_PROTECTION } from "@/src/core/rules/abri";
import { getReusableTestAccount, type ReusableAccount } from "../testUtils/reusableTestAccounts";

vi.mock("server-only", () => ({}));
const { activateFeature } = await import("./featureActivation");
const { resolveTargetedRoll } = await import("./targetedRoll");
const { getRuleEntryForWorld } = await import("./rules");
const { getOrOpenSessionForCampaign } = await import("./sessions");

/**
 * V4-169 (critère « à la table » de V4-152) — un paladin de la Dévotion de
 * niveau 15 lance Châtiment divin : la marque du Châtiment de protection se
 * pose, et l'allié posé à 3 m a +2 à la CA contre l'attaque d'un gobelin.
 * Sur l'officiel 2024 APRÈS réimport du SRD (l'aura vient de
 * modifiers-2024.json). Monde jetable, comptes du groupe fixe.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY);

describe.skipIf(!hasCreds)("le Châtiment de protection à la table (V4-169, integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: ReusableAccount;
  let joueuse: ReusableAccount;
  let worldId: string;
  let campaignId: string;
  let combatId: string;
  const ids: Record<string, string> = {};
  const lignes: Record<string, string> = {};
  const client = () => gm.client as unknown as SupabaseClient<Database>;

  async function personnage(slug: string, classe: string, niveau: number, subclass: string | null) {
    const { data: e } = await admin.from("entities").insert({ world_id: worldId, slug, name: slug, entity_kind: "character", created_by: gm.id }).select("id").single();
    const { error } = await admin.from("blocks").insert({
      entity_id: e!.id, block_type: "character", display: { label: "Personnage", layout: "character" }, created_by: gm.id, visibility_level: "players",
      data: { __v: 1, species: { kind: "rule", key: "human" }, background: null, classes: [{ class: { kind: "rule", key: classe }, level: niveau, subclass: subclass ? { kind: "rule", key: subclass } : null }], abilities: { method: "manual", base: { str: 16, dex: 10, con: 14, int: 10, wis: 10, cha: 16 } }, choices: {}, hp_method: "fixed", portrait_asset_id: null } as unknown as Json,
    });
    if (error) throw new Error(error.message);
    await admin.from("campaign_characters").insert({ campaign_id: campaignId, entity_id: e!.id, user_id: joueuse.id, is_pc: true });
    ids[slug] = e!.id;
  }

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    [gm, joueuse] = await Promise.all([getReusableTestAccount(admin, "gm"), getReusableTestAccount(admin, "player")]);
    const { data: official } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).single();
    const { data: world, error } = await admin.from("worlds").insert({ name: "Monde de test Châtiment de protection", slug: `integration-test-chatiment-protection-${Date.now()}`, owner_id: gm.id, default_ruleset_id: official!.id }).select("id").single();
    if (error || !world) throw new Error(error?.message ?? "monde");
    worldId = world.id;
    const { data: campaign } = await admin.from("campaigns").insert({ world_id: worldId, name: "Campagne", ruleset_id: official!.id, mode: "campaign", gm_user_id: gm.id }).select("id").single();
    campaignId = campaign!.id;
    await admin.from("campaign_members").insert([{ campaign_id: campaignId, user_id: gm.id, role: "gm" }, { campaign_id: campaignId, user_id: joueuse.id, role: "player" }]);
    await personnage("aldric", "paladin", 15, "oath-of-devotion");
    await personnage("lia", "fighter", 3, null);

    const sessionId = await getOrOpenSessionForCampaign(client(), campaignId);
    const { data: combat } = await admin.from("combats").insert({ campaign_id: campaignId, session_id: sessionId, name: "Abri", status: "running", round: 1, turn_index: 0 }).select("id").single();
    combatId = combat!.id;
    const base = { combat_id: combatId, temp_hp: 0, is_ally: false, conditions: [] };
    const { data: rows, error: re } = await admin
      .from("combat_participants")
      .insert([
        { ...base, source_kind: "entity", entity_id: ids.aldric, rule_key: null, label: "Aldric", initiative: 20, display_order: 1, ac: 18, hp_max: 120, hp_current: 120, pos_x: 0, pos_y: 0 },
        { ...base, source_kind: "entity", entity_id: ids.lia, rule_key: null, label: "Lia", initiative: 15, display_order: 2, ac: 16, hp_max: 30, hp_current: 30, pos_x: 3, pos_y: 0 },
        { ...base, source_kind: "statblock", entity_id: null, rule_key: "goblin-warrior", label: "Gobelin", initiative: 10, display_order: 3, ac: 15, hp_max: 10, hp_current: 10, pos_x: 4.5, pos_y: 0 },
      ])
      .select("id, label");
    if (re || !rows) throw new Error(re?.message ?? "participants");
    for (const r of rows) lignes[r.label] = r.id;
  }, 180000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  it("Châtiment divin pose la marque ; le gobelin qui attaque Lia, à 3 m du paladin, voit sa CA à +2", async () => {
    const smite = await activateFeature(client(), {
      entityId: ids.aldric, campaignId, ruleKey: "paladin-paladins-smite", activationId: "divine-smite-free", variantId: null, targetParticipantIds: [], callerId: gm.id, callerIsGm: true, locale: "fr",
    });
    if (!smite.ok) throw new Error(`activation refusée : ${JSON.stringify(smite)}`);
    // La marque se pose sur l'état de jeu et passe à la ligne de combat (Châtiment divin vise son lanceur : bug corrigé par V4-169).
    const { data: ligne } = await admin.from("combat_participants").select("conditions").eq("id", lignes.Aldric).single();
    expect(ligne!.conditions).toContain(MARQUE_CHATIMENT_DE_PROTECTION);

    const fiche = await getRuleEntryForWorld(client(), worldId, "goblin-warrior", "fr");
    const actions = (fiche?.blocks.find((b) => b.blockType === "actions")?.data as { actions?: { name: string; attack_bonus?: number }[] } | undefined)?.actions ?? [];
    const nom = actions.find((a) => a.attack_bonus !== undefined)?.name;
    if (!nom) throw new Error("le gobelin n'a pas d'attaque");
    const attaque = await resolveTargetedRoll(client(), {
      campaignId, combatId, callerId: gm.id, locale: "fr",
      input: { kind: "attack", actor: { kind: "participant", participantId: lignes.Gobelin }, action: { kind: "monster_action", name: nom }, targetId: lignes.Lia, advantage: "normal", critical: false, secret: false },
    });
    if (!attaque.ok) throw new Error(attaque.reason);
    expect(attaque.facts).toContain("Abri partiel (Châtiment de protection) : +2 à la CA de Lia.");
  }, 180000);
});
