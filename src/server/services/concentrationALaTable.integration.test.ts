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
const { getEntityRuntimeState } = await import("./runtimeState");
const { putRuntimeState } = await import("../repos/runtimeState");
const { concentrationSaveDc } = await import("@/src/core/rules/spellCast");
const { insertSaveRequest } = await import("../repos/saveRequests");

/**
 * V4-168 — la concentration d'un PJ touché à la table, contre la vraie base : le MJ touche Lia (PJ de la
 * joueuse) concentrée par l'attaque d'un gobelin, dés de la table saisis ; une sauvegarde de Constitution
 * lui est demandée, au DD de la moitié des dégâts (au moins 10) ; ratée, la concentration tombe ; réussie,
 * elle tient ; tombée à 0 PV, elle tombe sans demande. Monde jetable, comptes du groupe fixe.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY);

describe.skipIf(!hasCreds)("concentration d'un PJ touché à la table (V4-168, integration, base reelle)", () => {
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

  const remettre = async (hp: number) => {
    const etat = await getEntityRuntimeState(admin, lia, campaignId);
    await putRuntimeState(admin, { entityId: lia, campaignId, state: { ...etat, hp: { current: hp, temp: 0 }, conditions: [], concentration: { spell_key: "bless", label: "Bénédiction" } } as unknown as Json });
    await admin.from("combat_participants").update({ hp_current: hp }).eq("id", lignes.Lia!);
  };
  const concentration = async () => (await getEntityRuntimeState(admin, lia, campaignId)).concentration;
  /** Un coup critique du gobelin, ses deux dés saisis à la table : dégâts certains. */
  const frapper = (d6: [number, number]) =>
    resolveTargetedRoll(client(gm), {
      campaignId, combatId, callerId: gm.id, locale: "fr",
      input: { kind: "damage", actor: { kind: "participant", participantId: lignes.Gobelin! }, action: { kind: "monster_action", name: attaque }, targetId: lignes.Lia!, advantage: "normal", critical: true, secret: false, tableDice: [{ faces: 6, value: d6[0] }, { faces: 6, value: d6[1] }] },
    });
  const demandes = async () => (await admin.from("save_requests").select("id, ability, dc, status, target_user_id, effect").eq("campaign_id", campaignId).eq("status", "pending")).data ?? [];

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    [gm, joueuse] = await Promise.all([getReusableTestAccount(admin, "gm"), getReusableTestAccount(admin, "player")]);
    const { data: official } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).single();
    const { data: world, error } = await admin.from("worlds").insert({ name: "Monde de test concentration", slug: `integration-test-concentration-${Date.now()}`, owner_id: gm.id, default_ruleset_id: official!.id }).select("id").single();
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
    const { data: combat } = await admin.from("combats").insert({ campaign_id: campaignId, session_id: sessionId, name: "Concentration", status: "running", round: 1, turn_index: 0 }).select("id").single();
    combatId = combat!.id;
    const { data: rows, error: re } = await admin
      .from("combat_participants")
      .insert([
        { combat_id: combatId, source_kind: "statblock", entity_id: null, rule_key: "goblin-warrior", label: "Gobelin", initiative: 15, display_order: 1, ac: 15, is_ally: false, temp_hp: 0, conditions: [] as unknown as Json, hp_max: 10, hp_current: 10 },
        { combat_id: combatId, source_kind: "entity", entity_id: lia, rule_key: null, label: "Lia", initiative: 10, display_order: 2, ac: 16, is_ally: true, temp_hp: 0, conditions: [] as unknown as Json, hp_max: liaMax, hp_current: liaMax },
      ])
      .select("id, label");
    if (re || !rows) throw new Error(re?.message ?? "participants");
    for (const r of rows) lignes[r.label] = r.id;
    const fiche = await getRuleEntryForWorld(client(gm), worldId, "goblin-warrior", "fr");
    const actions = (fiche?.blocks.find((b) => b.blockType === "actions")?.data as { actions?: { name: string; attack_bonus?: number }[] } | undefined)?.actions ?? [];
    attaque = actions.find((a) => a.attack_bonus !== undefined)?.name ?? "";
    if (!attaque) throw new Error("le gobelin n'a pas d'attaque");
  }, 180000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  it("le MJ touche Lia concentrée : une sauvegarde de Constitution lui est demandée ; ratée, la concentration tombe", async () => {
    await remettre(liaMax);
    const r = await frapper([6, 6]);
    if (!r.ok) throw new Error(r.reason);
    const degats = liaMax - ((await admin.from("combat_participants").select("hp_current").eq("id", lignes.Lia!).single()).data!.hp_current ?? 0);
    expect(degats).toBeGreaterThan(0);
    const [d] = await demandes();
    expect(d).toMatchObject({ ability: "con", dc: concentrationSaveDc(degats), target_user_id: joueuse.id });
    expect((d!.effect as { concentration?: { label: string } }).concentration).toEqual({ label: "Bénédiction" });
    expect(r.hints.some((f) => f.includes("sauvegarde de Constitution DD"))).toBe(true);
    // La joueuse répond avec un 1 : ratée, la concentration tombe.
    const reponse = await answerSaveRequest(client(joueuse), { campaignId, requestId: d!.id, callerId: joueuse.id, locale: "fr", input: { mode: "die", natural: 1, modifierIncluded: false } });
    expect(reponse).toMatchObject({ ok: true, passed: false });
    expect(await concentration()).toBeNull();
  }, 120000);

  it("le MJ répond pour elle avec un 20 : réussie, la concentration tient", async () => {
    await remettre(liaMax);
    const r = await frapper([1, 1]);
    if (!r.ok) throw new Error(r.reason);
    const [d] = await demandes();
    expect(d?.dc).toBe(10);
    const reponse = await answerSaveRequest(client(gm), { campaignId, requestId: d!.id, callerId: gm.id, locale: "fr", input: { mode: "die", natural: 20, modifierIncluded: false } });
    expect(reponse).toMatchObject({ ok: true, passed: true });
    if (reponse.ok) expect(reponse.hints).toContain("Lia garde sa concentration sur Bénédiction.");
    expect((await concentration())?.label).toBe("Bénédiction");
  }, 120000);

  it("tombée à 0 PV : la concentration tombe sans demande", async () => {
    await remettre(1);
    const r = await frapper([3, 3]);
    if (!r.ok) throw new Error(r.reason);
    expect(await demandes()).toHaveLength(0);
    expect(await concentration()).toBeNull();
  }, 120000);

  /** Une sauvegarde de Dextérité qui fait 8 dégâts ratée, 4 réussie (un souffle de monstre), demandée par le MJ. */
  const souffle = () =>
    insertSaveRequest(client(gm), {
      campaignId, combatId, originRollId: null, targetKind: "participant", targetId: lignes.Lia!, targetEntityId: lia, targetUserId: joueuse.id,
      label: "Souffle", ability: "dex", dc: 30, effect: { on_fail: { damage: 8, conditions: [] }, on_success: { damage: 4, conditions: [] } } as unknown as Json,
    });

  it("complément : la joueuse rate la sauvegarde d'un souffle ; ses dégâts demandent la sauvegarde de concentration (changement signé)", async () => {
    await remettre(liaMax);
    const demande = await souffle();
    const r = await answerSaveRequest(client(joueuse), { campaignId, requestId: demande.id, callerId: joueuse.id, locale: "fr", input: { mode: "die", natural: 1, modifierIncluded: false } });
    expect(r).toMatchObject({ ok: true, passed: false });
    const [d] = await demandes();
    expect(d).toMatchObject({ ability: "con", dc: 10, target_user_id: joueuse.id });
    expect((d!.effect as { concentration?: { label: string } }).concentration).toEqual({ label: "Bénédiction" });
    await answerSaveRequest(client(joueuse), { campaignId, requestId: d!.id, callerId: joueuse.id, locale: "fr", input: { mode: "die", natural: 20, modifierIncluded: false } });
    expect((await concentration())?.label).toBe("Bénédiction");
  }, 120000);

  it("complément : le MJ répond pour elle au souffle ; la sauvegarde de concentration est demandée aussi", async () => {
    await remettre(liaMax);
    const demande = await souffle();
    expect(await answerSaveRequest(client(gm), { campaignId, requestId: demande.id, callerId: gm.id, locale: "fr", input: { mode: "die", natural: 1, modifierIncluded: false } })).toMatchObject({ ok: true, passed: false });
    const [d] = await demandes();
    expect(d).toMatchObject({ ability: "con", dc: 10 });
    expect(await answerSaveRequest(client(gm), { campaignId, requestId: d!.id, callerId: gm.id, locale: "fr", input: { mode: "die", natural: 1, modifierIncluded: false } })).toMatchObject({ ok: true, passed: false });
    expect(await concentration()).toBeNull();
  }, 120000);
});
