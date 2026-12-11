import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { getReusableTestAccount, type ReusableAccount } from "../testUtils/reusableTestAccounts";

vi.mock("server-only", () => ({}));
const { answerSaveRequest } = await import("./saveRequests");
const { answerRollWindow, resumeRollWindow } = await import("./rollWindowResume");
const { reactionsDesAllies } = await import("./rollWindows");
const { insertSaveRequest } = await import("../repos/saveRequests");
const { createRulesetVariant } = await import("./rules");

/**
 * V4-153 (esquisse A) — le Contre-charme d'un allié à la table, contre la base
 * réelle : le MJ note, en envoyant la demande, que Lyra (Barde 7, autre
 * joueuse) pourrait réagir ; Ysolde rate sa sauvegarde contre Charmé : la
 * fenêtre propose la ligne de Lyra à SA joueuse, qui la joue avec ses droits
 * (sa réaction du round est comptée) ; Ysolde reprend, la sauvegarde est
 * rejouée. La variante déclare l'activation (l'officiel attend le réimport).
 * Monde, variante, combat jetables ; comptes réutilisés.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && process.env.ENGINE_SIGNING_KEY);

describe.skipIf(!hasCreds)("le Contre-charme d'un allié à la table (V4-153, integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: ReusableAccount;
  let joueuse: ReusableAccount;
  let joueuseB: ReusableAccount;
  let worldId: string;
  let campaignId: string;
  let variantId: string;
  let combatId: string;
  const ids: Record<string, string> = {};
  const lignes: Record<string, string> = {};
  const client = (a: ReusableAccount) => a.client as unknown as SupabaseClient<Database>;

  async function personnage(slug: string, classe: string, niveau: number, proprio: ReusableAccount) {
    const { data: e } = await admin.from("entities").insert({ world_id: worldId, slug, name: slug, entity_kind: "character", created_by: gm.id }).select("id").single();
    const { error } = await admin.from("blocks").insert({
      entity_id: e!.id,
      block_type: "character",
      display: { label: "Personnage", layout: "character" },
      created_by: gm.id,
      data: {
        __v: 1,
        species: { kind: "rule", key: "human" },
        background: null,
        classes: [{ class: { kind: "rule", key: classe }, level: niveau, subclass: null }],
        abilities: { method: "manual", base: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 16 } },
        choices: {},
        hp_method: "fixed",
        portrait_asset_id: null,
      } as unknown as Json,
    });
    if (error) throw new Error(error.message);
    await admin.from("campaign_characters").insert({ campaign_id: campaignId, entity_id: e!.id, user_id: proprio.id, is_pc: true });
    ids[slug] = e!.id;
  }

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    [gm, joueuse, joueuseB] = await Promise.all([getReusableTestAccount(admin, "gm"), getReusableTestAccount(admin, "player"), getReusableTestAccount(admin, "playerB")]);
    const { data: official } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).single();
    variantId = (await createRulesetVariant(client(gm), { name: "Variante de test Contre-charme", parentRulesetId: official!.id }))!.id;
    const { error: e1 } = await client(gm).rpc("upsert_ruleset_override", {
      p_ruleset_id: variantId,
      p_entry_key: "bard-countercharm",
      p_block_type: "activation",
      p_action: "add_block",
      p_payload: {
        block_type: "activation",
        display: { label: "activation", layout: "key_values" },
        display_order: 900,
        data: {
          activations: [
            {
              id: "countercharm",
              label: { fr: "Contre-charme" },
              cost: { action: "reaction", resources: [] },
              targets: { kind: "self" },
              effects: [],
              variants: null,
              trigger: { on: "roll", roll: "save", subject: "any", when: "failed", against_conditions: ["charmed", "frightened"], range: { value: 9, unit: "m" } },
              roll_operations: [{ op: "reroll", advantage: true }],
            },
          ],
          durable_effects: [],
        },
      } as unknown as Json,
      p_patch: null as unknown as Json,
      p_note: "test V4-153",
    });
    if (e1) throw new Error(e1.message);
    const { data: world, error } = await admin
      .from("worlds")
      .insert({ name: "Monde de test Contre-charme", slug: `integration-test-contre-charme-${Date.now()}`, owner_id: gm.id, default_ruleset_id: variantId })
      .select("id")
      .single();
    if (error || !world) throw new Error(error?.message ?? "monde");
    worldId = world.id;
    const { data: campaign } = await admin.from("campaigns").insert({ world_id: worldId, name: "Campagne", ruleset_id: variantId, mode: "campaign", gm_user_id: gm.id }).select("id").single();
    campaignId = campaign!.id;
    await admin.from("campaign_members").insert([
      { campaign_id: campaignId, user_id: gm.id, role: "gm" },
      { campaign_id: campaignId, user_id: joueuse.id, role: "player" },
      { campaign_id: campaignId, user_id: joueuseB.id, role: "player" },
    ]);
    await personnage("ysolde", "fighter", 1, joueuse);
    await personnage("lyra", "bard", 7, joueuseB);
    const { data: seance } = await admin.from("sessions").insert({ campaign_id: campaignId, started_at: new Date().toISOString() }).select("id").single();
    const { data: combat } = await admin.from("combats").insert({ campaign_id: campaignId, name: "Sortilège", status: "running", session_id: seance!.id, round: 1, turn_index: 0 }).select("id").single();
    combatId = combat!.id;
    const base = { combat_id: combatId, source_kind: "entity", ac: 12, hp_max: 20, hp_current: 20, temp_hp: 0, is_ally: true, conditions: [] };
    const { data: rangs } = await admin
      .from("combat_participants")
      .insert([
        // Six mètres d'écart : dans les 9 m du Contre-charme.
        { ...base, entity_id: ids.ysolde, label: "Ysolde", initiative: 15, display_order: 0, pos_x: 0, pos_y: 0 },
        { ...base, entity_id: ids.lyra, label: "Lyra", initiative: 10, display_order: 1, pos_x: 6, pos_y: 0 },
      ])
      .select("id, label");
    for (const r of rangs ?? []) lignes[r.label] = r.id;
  }, 120000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
    if (variantId) await admin.from("rulesets").delete().eq("id", variantId);
  });

  it("la ligne de Lyra est notée par le MJ, offerte à sa joueuse sur l'échec d'Ysolde, jouée par elle ; la sauvegarde est rejouée", async () => {
    const { data: combat } = await admin.from("combats").select("*").eq("id", combatId).single();
    const { data: participants } = await admin.from("combat_participants").select("*").eq("combat_id", combatId);
    const pcs = [
      { entity_id: ids.ysolde!, user_id: joueuse.id },
      { entity_id: ids.lyra!, user_id: joueuseB.id },
    ];
    const allies = await reactionsDesAllies(client(gm), { campaignId, combat: combat!, participants: participants!, pcs, targetEntityId: ids.ysolde!, dc: 30, conditions: ["charmed"], locale: "fr" });
    expect(allies.map((a) => [a.view.actor_id, a.view.rule_key, a.view.user_id])).toEqual([[ids.lyra, "bard-countercharm", joueuseB.id]]);
    // Sans état en jeu (ou contre un autre état), rien n'est offert.
    expect(await reactionsDesAllies(client(gm), { campaignId, combat: combat!, participants: participants!, pcs, targetEntityId: ids.ysolde!, dc: 30, conditions: ["poisoned"], locale: "fr" })).toEqual([]);

    // DD 30 : la sauvegarde rate toujours, même rejouée.
    const demande = await insertSaveRequest(client(gm), {
      campaignId, combatId, originRollId: null, targetKind: "participant", targetId: lignes.Ysolde!, targetEntityId: ids.ysolde!, targetUserId: joueuse.id,
      label: "Charme-personne · JS Sagesse DD 30", ability: "wis", dc: 30,
      effect: { on_fail: { damage: 0, conditions: ["charmed"] }, on_success: { damage: 0, conditions: [] }, source: { spell: true, conditions: ["charmed"] }, allies } as unknown as Json,
    });
    const r = await answerSaveRequest(client(joueuse), { campaignId, requestId: demande.id, callerId: joueuse.id, locale: "fr", input: { mode: "roll" } });
    if (!r.ok || !r.rollWindowId) throw new Error(`fenêtre attendue : ${JSON.stringify(r)}`);
    const { data: fenetre } = await admin.from("roll_windows").select("choices, label").eq("id", r.rollWindowId).single();
    const choix = fenetre!.choices as { user_id: string; rule_key: string; actor_id?: string }[];
    const index = choix.findIndex((c) => c.rule_key === "bard-countercharm");
    expect(choix[index]).toMatchObject({ user_id: joueuseB.id, actor_id: ids.lyra });
    expect(fenetre!.label).toContain("ysolde");

    // La joueuse de Lyra répond « Utiliser » : elle joue la réaction avec ses droits.
    const reponse = await answerRollWindow(client(joueuseB), { windowId: r.rollWindowId, index, use: true, callerId: joueuseB.id, locale: "fr" });
    if (!reponse.ok) throw new Error(`réponse refusée : ${JSON.stringify(reponse)}`);
    expect(reponse.resumed).toBeNull();
    const usage = (await admin.from("combat_participants").select("turn_usage").eq("id", lignes.Lyra!).single()).data!.turn_usage as { reaction_at?: string | null; budget?: { reaction?: unknown } };
    expect(usage.reaction_at ?? usage.budget?.reaction).toBeTruthy();

    // Ysolde (autrice) reprend : la sauvegarde est rejouée (avec l'Avantage), toujours ratée contre DD 30.
    if (!reponse.closed) {
      const { data: ouverte } = await admin.from("roll_windows").select("status").eq("id", r.rollWindowId).single();
      throw new Error(`fenêtre restée ${ouverte?.status}`);
    }
    const fin = await resumeRollWindow(client(joueuse), { windowId: r.rollWindowId, campaignId, callerId: joueuse.id, locale: "fr" });
    if (fin.origin !== "save_request" || !fin.result.ok) throw new Error(`reprise : ${JSON.stringify(fin)}`);
    expect(fin.result.passed).toBe(false);
    expect((await admin.from("save_requests").select("status").eq("id", demande.id).single()).data!.status).toBe("answered");
  }, 180000);
});
