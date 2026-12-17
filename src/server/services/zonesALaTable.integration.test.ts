import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { getReusableTestAccount, type ReusableAccount } from "../testUtils/reusableTestAccounts";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { planActivation } from "@/src/core/rules/activation";
import { effectToRow } from "@/src/core/rules/durableEffects";

vi.mock("server-only", () => ({}));
const { moveParticipant } = await import("./combatPositions");
const { advanceCombatTurnWithPcStart } = await import("./debutDeTour");
const { getOrOpenSessionForCampaign } = await import("./sessions");
const { lireZonesDuPlan } = await import("./zonesDuPlan");
const { expireFeatureEffects } = await import("./effectExpiry");
const { seLibererDeLaZone } = await import("./liberationDeZone");
const { eteindreLesFlammes, ramasserLObjet, retendreLePiege } = await import("./secoursALaTable");
const { pasDuPjEnCombat } = await import("./scenePlan");

/**
 * V4-108 — les zones qui durent contre la vraie base : les Esprits gardiens de
 * Mira frappent un gobelin qui entre dans la zone, une seule fois dans le
 * tour, puis encore à la fin de son propre tour. Comptes du groupe fixe,
 * monde supprimé à la fin.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
const OBJETS = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/objets-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
const OBJETS_2014 = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/objets-2014.json"), "utf-8")) as Record<string, { activation?: unknown }>;

describe.skipIf(!hasCreds)("zones qui durent (V4-108, integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: ReusableAccount;
  let a: ReusableAccount;
  let worldId: string;
  let campaignId: string;
  let combatId: string;
  let mira: string;
  const ligne: Record<string, string> = {};
  const client = (u: ReusableAccount) => u.client as unknown as SupabaseClient<Database>;
  const pv = async (id: string) => (await admin.from("combat_participants").select("hp_current").eq("id", id).single()).data?.hp_current ?? null;

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    [gm, a] = await Promise.all([getReusableTestAccount(admin, "gm"), getReusableTestAccount(admin, "player")]);
    const { data: official } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).single();
    const { data: world, error } = await admin
      .from("worlds")
      .insert({ name: "Monde de test zones", slug: `integration-test-zones-${Date.now()}`, owner_id: gm.id, default_ruleset_id: official!.id })
      .select("id")
      .single();
    if (error || !world) throw new Error(error?.message ?? "monde");
    worldId = world.id;
    const { data: campaign } = await admin.from("campaigns").insert({ world_id: worldId, name: "Campagne", ruleset_id: official!.id, mode: "campaign", gm_user_id: gm.id }).select("id").single();
    campaignId = campaign!.id;
    await admin.from("campaign_members").insert([
      { campaign_id: campaignId, user_id: gm.id, role: "gm" },
      { campaign_id: campaignId, user_id: a.id, role: "player" },
    ]);
    const { data: e } = await admin.from("entities").insert({ world_id: worldId, slug: `mira-${Date.now()}`, name: "Mira", entity_kind: "character", created_by: gm.id }).select("id").single();
    mira = e!.id;
    const { error: be } = await admin.from("blocks").insert({
      entity_id: mira, block_type: "character", display: { label: "Personnage", layout: "character" }, visibility_level: "players", created_by: gm.id,
      data: { __v: 1, species: { kind: "rule", key: "human" }, background: null, classes: [{ class: { kind: "rule", key: "cleric" }, level: 5, subclass: null }], abilities: { method: "manual", base: { str: 10, dex: 12, con: 14, int: 10, wis: 16, cha: 10 } }, choices: {}, hp_method: "fixed", portrait_asset_id: null },
    });
    if (be) throw new Error(be.message);
    await admin.from("campaign_characters").insert({ campaign_id: campaignId, entity_id: mira, user_id: a.id, is_pc: true });
    const sessionId = await getOrOpenSessionForCampaign(client(gm), campaignId);
    const { data: combat } = await admin.from("combats").insert({ campaign_id: campaignId, session_id: sessionId, name: "Crypte", status: "running", round: 1, turn_index: 0 }).select("id").single();
    combatId = combat!.id;
    const { data: rows, error: re } = await admin
      .from("combat_participants")
      .insert([
        { combat_id: combatId, source_kind: "entity", entity_id: mira, label: "Mira", initiative: 15, display_order: 1, ac: 16, hp_max: 38, hp_current: 38, temp_hp: 0, is_ally: false, conditions: [], pos_x: 0, pos_y: 0 },
        { combat_id: combatId, source_kind: "custom", label: "Gobelin", initiative: 10, display_order: 2, ac: 13, hp_max: 200, hp_current: 200, temp_hp: 0, is_ally: false, conditions: [], pos_x: 9, pos_y: 0 },
        { combat_id: combatId, source_kind: "custom", label: "Mercenaire", initiative: 5, display_order: 3, ac: 12, hp_max: 50, hp_current: 50, temp_hp: 0, is_ally: false, conditions: [], pos_x: 0, pos_y: 20 },
      ])
      .select("id, label");
    if (re || !rows) throw new Error(re?.message ?? "participants");
    for (const r of rows) ligne[r.label] = r.id;

    // Les Esprits gardiens de Mira, posés comme le fait l'activation (zone figée : DD 30, que le gobelin rate toujours).
    const bloc = zActivationBlockData.parse(PLAYABLE["spirit-guardians"]?.activation);
    const r = planActivation({
      block: bloc, activationId: "spirit-guardians", actorId: mira, targetIds: [mira], resources: [], used: {}, budget: null, currentTurn: mira, round: 1, slotLevel: 3,
      ctx: { actors: { [mira]: { conditions: [], features: [], numbers: { spell_save_dc: 30, level: 5 } } } },
      rng: { nextInt: () => 0 },
      // Le mercenaire s'est rendu : Mira le désigne pour que les esprits l'épargnent.
      spared: [`participant:${ligne.Mercenaire}`],
    });
    if (!r.ok) throw new Error(r.reason);
    const row = effectToRow(r.plan.applied[0]!, "spirit-guardians");
    const { error: ee } = await admin.from("entity_active_effects").insert({ campaign_id: campaignId, entity_id: mira, source_kind: "feature", source_key: row.source_key, label: row.label, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
    if (ee) throw new Error(ee.message);
  }, 120000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  it("le gobelin qui entre est frappé une fois dans le tour, puis à la fin de son tour", async () => {
    const entre = await moveParticipant(client(gm), { campaignId, combatId, userId: gm.id, participantId: ligne.Gobelin, position: { x: 3, y: 0 }, locale: "fr" });
    expect(entre.ok).toBe(true);
    const apresEntree = (await pv(ligne.Gobelin))!;
    expect(apresEntree).toBeLessThanOrEqual(200 - 3);
    expect(apresEntree).toBeGreaterThanOrEqual(200 - 24);
    // Ressortir et rentrer dans le même tour : rien de plus.
    await moveParticipant(client(gm), { campaignId, combatId, userId: gm.id, participantId: ligne.Gobelin, position: { x: 9, y: 0 }, locale: "fr" });
    await moveParticipant(client(gm), { campaignId, combatId, userId: gm.id, participantId: ligne.Gobelin, position: { x: 3, y: 0 }, locale: "fr" });
    expect(await pv(ligne.Gobelin)).toBe(apresEntree);
    // Tour du gobelin (début : rien), puis la fin de son tour dans la zone : frappé à nouveau.
    await advanceCombatTurnWithPcStart(client(gm), { combatId, actorUserId: gm.id });
    expect(await pv(ligne.Gobelin)).toBe(apresEntree);
    await advanceCombatTurnWithPcStart(client(gm), { combatId, actorUserId: gm.id });
    expect((await pv(ligne.Gobelin))!).toBeLessThan(apresEntree);
    // Mira, au centre, n'est jamais touchée.
    expect(await pv(ligne.Mira)).toBe(38);
  }, 120000);

  it("le mercenaire épargné entre dans la zone sans être frappé", async () => {
    const entre = await moveParticipant(client(gm), { campaignId, combatId, userId: gm.id, participantId: ligne.Mercenaire, position: { x: 0, y: 3 }, locale: "fr" });
    expect(entre.ok).toBe(true);
    expect(await pv(ligne.Mercenaire)).toBe(50);
  }, 60000);

  it("le plan reçoit la zone, centrée sur Mira, chez le MJ comme chez la joueuse", async () => {
    const attendu = { label: "Esprits gardiens", forme: "cercle", taille: 4.5, ancreId: ligne.Mira, opaque: false, epargnes: [ligne.Mercenaire] };
    const mj = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    expect(mj).toMatchObject({ ok: true, zones: [attendu] });
    const joueuse = await lireZonesDuPlan(client(a), { campaignId, combatId, userId: a.id });
    expect(joueuse).toMatchObject({ ok: true, zones: [attendu] });
  }, 60000);

  it("la Toile prend fin : le gobelin pris dedans n'est plus entravé", async () => {
    // L'objet du sort (la Toile) posé sur le gobelin, et l'effet de Mira qui la porte.
    const { data: objet, error: oe } = await admin
      .from("combat_participants")
      .insert({ combat_id: combatId, source_kind: "custom", label: "Toile", display_order: 9, is_ally: false, conditions: [], temp_hp: 0, pos_x: 3, pos_y: 0, rule_key: "web", source_rule_key: "web", summoned_by: ligne.Mira })
      .select("id")
      .single();
    if (oe || !objet) throw new Error(oe?.message ?? "objet");
    const bloc = zActivationBlockData.parse(PLAYABLE["web"]?.activation);
    const r = planActivation({
      block: bloc, activationId: "web", actorId: mira, targetIds: [mira], resources: [], used: {}, budget: null, currentTurn: mira, round: 1, slotLevel: 2,
      ctx: { actors: { [mira]: { conditions: [], features: [], numbers: { spell_save_dc: 15, level: 5 } } } },
      rng: { nextInt: () => 0 },
    });
    if (!r.ok) throw new Error(r.reason);
    const row = effectToRow(r.plan.applied[0]!, "web");
    await admin.from("entity_active_effects").insert({ campaign_id: campaignId, entity_id: mira, source_kind: "feature", source_key: row.source_key, label: row.label, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
    await admin.from("combat_participants").update({ conditions: ["restrained"] }).eq("id", ligne.Gobelin);

    // Se libérer : le plan l'offre au MJ, puis le serveur lance le dé (Force 10, DD 15) et paie l'action.
    const plan = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    const offerte = plan.ok ? plan.liberations.find((l) => l.participantId === ligne.Gobelin) : undefined;
    expect(offerte).toMatchObject({ label: "Toile d’araignée", ability: "str", skill: "athletics", dc: 15 });
    const tente = await seLibererDeLaZone(client(gm), { campaignId, combatId, participantId: ligne.Gobelin, zoneId: offerte!.zoneId, userId: gm.id, locale: "fr" });
    expect(tente.ok).toBe(true);
    const { data: apres } = await admin.from("combat_participants").select("conditions").eq("id", ligne.Gobelin).single();
    expect(apres?.conditions).toEqual(tente.ok && tente.reussi ? [] : ["restrained"]);
    await admin.from("combat_participants").update({ conditions: ["restrained"] }).eq("id", ligne.Gobelin);

    await expireFeatureEffects(client(gm), { campaignId, events: [{ kind: "concentration_broken", source: mira }], callerId: gm.id, callerIsGm: true, combatId });
    const { data: gob } = await admin.from("combat_participants").select("conditions").eq("id", ligne.Gobelin).single();
    expect(gob?.conditions).toEqual([]);
  }, 60000);
  it("V4-132 : le piège à mâchoires prend le loup, puis, refermé, laisse passer l'ours", async () => {
    const { data: rows, error: re } = await admin
      .from("combat_participants")
      .insert([
        { combat_id: combatId, source_kind: "custom", label: "Piège", display_order: 10, is_ally: false, conditions: [], temp_hp: 0, pos_x: 40, pos_y: 0, rule_key: "hunting-trap", source_rule_key: "hunting-trap", summoned_by: ligne.Mira },
        { combat_id: combatId, source_kind: "custom", label: "Loup", initiative: 3, display_order: 11, ac: 13, hp_max: 50, hp_current: 50, temp_hp: 0, is_ally: false, conditions: [], pos_x: 46, pos_y: 0 },
        { combat_id: combatId, source_kind: "custom", label: "Ours", initiative: 2, display_order: 12, ac: 13, hp_max: 50, hp_current: 50, temp_hp: 0, is_ally: false, conditions: [], pos_x: 46, pos_y: 6 },
      ])
      .select("id, label");
    if (re || !rows) throw new Error(re?.message ?? "participants");
    for (const r of rows) ligne[r.label] = r.id;
    const bloc = zActivationBlockData.parse(OBJETS["hunting-trap"]?.activation);
    const r = planActivation({
      block: bloc, activationId: "set", actorId: mira, targetIds: [mira], resources: [], used: {}, budget: null, currentTurn: mira, round: 1,
      ctx: { actors: { [mira]: { conditions: [], features: [], numbers: { level: 5 } } } },
      rng: { nextInt: () => 0 },
    });
    if (!r.ok) throw new Error(r.reason);
    const effet = r.plan.applied.find((e) => e.zone)!;
    // DD 30 : le loup rate toujours sa sauvegarde.
    const piege = { ...effet, zone: { ...effet.zone!, hits: effet.zone!.hits!.map((h) => ({ ...h, save: { ...h.save!, dc: 30 } })) } };
    const row = effectToRow(piege, "hunting-trap");
    const { data: pose, error: pe } = await admin.from("entity_active_effects").insert({ campaign_id: campaignId, entity_id: mira, source_kind: "feature", source_key: row.source_key, label: row.label, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json }).select("id").single();
    if (pe || !pose) throw new Error(pe?.message ?? "effet");

    await moveParticipant(client(gm), { campaignId, combatId, userId: gm.id, participantId: ligne.Loup, position: { x: 40, y: 0 }, locale: "fr" });
    const { data: loup } = await admin.from("combat_participants").select("conditions").eq("id", ligne.Loup).single();
    expect(loup?.conditions).toEqual(expect.arrayContaining(["immobilise", "pris-au-piege"]));
    const { data: apres } = await admin.from("entity_active_effects").select("payload").eq("id", pose.id).single();
    expect((apres?.payload as { zone?: { sprung?: boolean } } | null)?.zone?.sprung).toBe(true);

    await moveParticipant(client(gm), { campaignId, combatId, userId: gm.id, participantId: ligne.Ours, position: { x: 40, y: 0.5 }, locale: "fr" });
    const { data: ours } = await admin.from("combat_participants").select("conditions, hp_current").eq("id", ligne.Ours).single();
    expect(ours).toMatchObject({ conditions: [], hp_current: 50 });

    // Retendre : pas tant que le loup y est pris ; libéré, l'ours (à portée de main) le retend, et le piège est réarmé.
    expect(await retendreLePiege(client(gm), { campaignId, combatId, participantId: ligne.Ours, zoneId: pose.id, userId: gm.id })).toEqual({ ok: false, reason: "nothing_to_reset" });
    await admin.from("combat_participants").update({ conditions: [] }).eq("id", ligne.Loup);
    const plan = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    expect(plan.ok && plan.retensions.filter((x) => x.zoneId === pose.id).map((x) => x.participantId).sort()).toEqual([ligne.Loup, ligne.Ours].sort());
    expect(await retendreLePiege(client(gm), { campaignId, combatId, participantId: ligne.Ours, zoneId: pose.id, userId: gm.id })).toMatchObject({ ok: true, retendu: true });
    const { data: rearme } = await admin.from("entity_active_effects").select("payload").eq("id", pose.id).single();
    expect((rearme?.payload as { zone?: { sprung?: boolean } } | null)?.zone?.sprung).toBeUndefined();

    // Ramasser : l'ours l'atteint de la main ; l'effet prend fin et le jeton du piège quitte le plan.
    const offerts = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    expect(offerts.ok && offerts.ramassages.some((x) => x.zoneId === pose.id && x.participantId === ligne.Ours)).toBe(true);
    expect(await ramasserLObjet(client(gm), { campaignId, combatId, participantId: ligne.Ours, zoneId: pose.id, userId: gm.id })).toMatchObject({ ok: true, ramasse: true });
    const { count: effets } = await admin.from("entity_active_effects").select("id", { count: "exact", head: true }).eq("id", pose.id);
    expect(effets).toBe(0);
    const { count: jetons } = await admin.from("combat_participants").select("id", { count: "exact", head: true }).eq("id", ligne.Piège);
    expect(jetons).toBe(0);
    expect(await ramasserLObjet(client(gm), { campaignId, combatId, participantId: ligne.Ours, zoneId: pose.id, userId: gm.id })).toEqual({ ok: false, reason: "nothing_to_pick_up" });
  }, 60000);
  it("V4-132 : l'ours en feu éteint ses flammes : l'action est payée, « En feu » tombe, il est À terre", async () => {
    const bloc = zActivationBlockData.parse(OBJETS["alchemists-fire"]?.activation);
    const enFeu = bloc.durable_effects.find((d) => d.id === "burning")!;
    const row = { label: "En feu", source_key: "alchemists-fire", modifiers: [], duration: { remainingRounds: null, untilTurnEnd: null, untilRest: false }, payload: { effectId: enFeu.id, activationId: "throw", source: mira, conditions: [], endsOn: [], concentration: false, tokenGrants: "extinguish", tokenUsesLeft: 1, startedRound: 1, periodic: [{ when: "turn_start", kind: "damage", amount: { op: "dice", count: 1, faces: 4 }, damage_type: "fire" }] } };
    const { error: ee } = await admin.from("entity_active_effects").insert({ campaign_id: campaignId, combat_participant_id: ligne.Ours, source_kind: "feature", source_key: row.source_key, label: row.label, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
    if (ee) throw new Error(ee.message);

    const plan = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    expect(plan.ok && plan.extinctions.find((x) => x.participantId === ligne.Ours)).toMatchObject({ label: "En feu" });
    const r = await eteindreLesFlammes(client(gm), { campaignId, combatId, participantId: ligne.Ours, userId: gm.id });
    expect(r).toMatchObject({ ok: true, eteint: true });
    const { data: ours } = await admin.from("combat_participants").select("conditions").eq("id", ligne.Ours).single();
    expect(ours?.conditions).toContain("prone");
    const { count } = await admin.from("entity_active_effects").select("id", { count: "exact", head: true }).eq("combat_participant_id", ligne.Ours).eq("source_key", "alchemists-fire");
    expect(count).toBe(0);
    // Plus en feu : rien à éteindre.
    expect(await eteindreLesFlammes(client(gm), { campaignId, combatId, participantId: ligne.Ours, userId: gm.id })).toEqual({ ok: false, reason: "not_burning" });
  }, 60000);
  it("V4-132 (SRD 5.1) : la flasque de 2014 s'éteint par un test de Dextérité DD 10, sans tomber À terre", async () => {
    await admin.from("combat_participants").update({ conditions: [] }).eq("id", ligne.Ours);
    const payload = { effectId: "burning", activationId: "throw", source: mira, conditions: [], endsOn: [], concentration: false, tokenGrants: "extinguish", tokenUsesLeft: 1, startedRound: 1, periodic: [{ when: "turn_start", kind: "damage", amount: { op: "dice", count: 1, faces: 4 }, damage_type: "fire" }] };
    const { error: ee } = await admin.from("entity_active_effects").insert({ campaign_id: campaignId, combat_participant_id: ligne.Ours, source_kind: "feature", source_key: "alchemists-fire-flask", label: "En feu", modifiers: [] as unknown as Json, duration: { remainingRounds: null, untilTurnEnd: null, untilRest: false } as unknown as Json, payload: payload as unknown as Json });
    if (ee) throw new Error(ee.message);
    const plan = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    expect(plan.ok && plan.extinctions.some((x) => x.participantId === ligne.Ours)).toBe(true);
    const r = await eteindreLesFlammes(client(gm), { campaignId, combatId, participantId: ligne.Ours, userId: gm.id });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.phrase).toMatch(/Dextérité/);
    const { data: ours } = await admin.from("combat_participants").select("conditions").eq("id", ligne.Ours).single();
    expect(ours?.conditions).not.toContain("prone");
    const { count } = await admin.from("entity_active_effects").select("id", { count: "exact", head: true }).eq("combat_participant_id", ligne.Ours).eq("source_key", "alchemists-fire-flask");
    expect(count).toBe(r.eteint ? 0 : 1);
    await admin.from("entity_active_effects").delete().eq("combat_participant_id", ligne.Ours).eq("source_key", "alchemists-fire-flask");
  }, 60000);

  it("V4-132 (SRD 5.1) : le lièvre qui traverse les chausse-trappes prudemment n'a pas de jet ; le renard, pressé, en a un", async () => {
    const { data: rows, error: re } = await admin
      .from("combat_participants")
      .insert([
        { combat_id: combatId, source_kind: "custom", label: "Chausse-trappes", display_order: 20, is_ally: false, conditions: [], temp_hp: 0, pos_x: 80, pos_y: 0, rule_key: "caltrops", source_rule_key: "caltrops", summoned_by: ligne.Mira },
        { combat_id: combatId, source_kind: "custom", label: "Lièvre", initiative: 1, display_order: 21, ac: 12, hp_max: 20, hp_current: 20, temp_hp: 0, is_ally: false, conditions: [], pos_x: 84, pos_y: 0 },
        { combat_id: combatId, source_kind: "custom", label: "Renard", initiative: 1, display_order: 22, ac: 12, hp_max: 20, hp_current: 20, temp_hp: 0, is_ally: false, conditions: [], pos_x: 84, pos_y: 0.4 },
      ])
      .select("id, label");
    if (re || !rows) throw new Error(re?.message ?? "participants");
    for (const r of rows) ligne[r.label] = r.id;
    const bloc = zActivationBlockData.parse(OBJETS_2014.caltrops?.activation);
    const r = planActivation({
      block: bloc, activationId: bloc.activations[0]!.id, actorId: mira, targetIds: [mira], resources: [], used: {}, budget: null, currentTurn: mira, round: 1,
      ctx: { actors: { [mira]: { conditions: [], features: [], numbers: { level: 5 } } } },
      rng: { nextInt: () => 0 },
    });
    if (!r.ok) throw new Error(r.reason);
    const effet = r.plan.applied.find((e) => e.zone)!;
    // DD 30 : qui fait le jet le rate toujours.
    const zone = { ...effet, zone: { ...effet.zone!, hits: effet.zone!.hits!.map((h) => ({ ...h, save: { ...h.save!, dc: 30 } })) } };
    const row = effectToRow(zone, "caltrops");
    const { error: pe } = await admin.from("entity_active_effects").insert({ campaign_id: campaignId, entity_id: mira, source_kind: "feature", source_key: row.source_key, label: row.label, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
    if (pe) throw new Error(pe.message);

    await moveParticipant(client(gm), { campaignId, combatId, userId: gm.id, participantId: ligne.Lièvre, position: { x: 79, y: 0 }, locale: "fr", prudent: true });
    const { data: lievre } = await admin.from("combat_participants").select("conditions, hp_current").eq("id", ligne.Lièvre).single();
    expect(lievre).toMatchObject({ conditions: [], hp_current: 20 });

    await moveParticipant(client(gm), { campaignId, combatId, userId: gm.id, participantId: ligne.Renard, position: { x: 79, y: 0.4 }, locale: "fr" });
    const { data: renard } = await admin.from("combat_participants").select("conditions, hp_current").eq("id", ligne.Renard).single();
    expect(renard?.hp_current).toBe(19);
    expect(renard?.conditions).toEqual(expect.arrayContaining(["immobilise", "pieds-blesses"]));
  }, 60000);

  it("V4-132 (SRD 5.1, solo) : le pas de Mira entre dans les chausse-trappes ; prudente, pas de jet ; pressée, elle s'y arrête", async () => {
    const plan = { width: 100, depth: 20, exits: [], furniture: [], unplaced: [] };
    const placer = async () => {
      await admin.from("combat_participants").update({ pos_x: 84, pos_y: 0, turn_usage: {} as unknown as Json, conditions: [] }).eq("id", ligne.Mira);
      await admin.from("combat_participants").update({ pos_x: 60, pos_y: 15 }).in("id", [ligne.Lièvre!, ligne.Renard!]);
      return (await admin.from("combat_participants").select("*").eq("combat_id", combatId)).data ?? [];
    };
    const avant = await pv(ligne.Mira);
    const prudente = await pasDuPjEnCombat(client(gm), { combatId, rows: await placer(), plan, dest: { x: 70, y: 0 }, vitesse: 12, pcId: mira, campaignId, prudent: true });
    // Chaque mètre en coûte deux : 12 m de mouvement la mènent à 6 m au plus, au-delà des chausse-trappes.
    expect(prudente!.metres).toBeLessThanOrEqual(6.05);
    expect(prudente!.cout).toBeLessThanOrEqual(12);
    expect(prudente!.point.x).toBeLessThan(79.25);
    expect(prudente?.frappes?.join(" ")).toMatch(/prudemment/);
    expect(await pv(ligne.Mira)).toBe(avant);

    const pressee = await pasDuPjEnCombat(client(gm), { combatId, rows: await placer(), plan, dest: { x: 70, y: 0 }, vitesse: 9, pcId: mira, campaignId });
    expect(pressee?.retenu).toBe(true);
    expect(pressee?.point.x).toBeGreaterThan(80);
    expect(pressee?.point.x).toBeLessThan(81);
    const { data: apres } = await admin.from("combat_participants").select("pos_x").eq("id", ligne.Mira).single();
    expect(Number(apres?.pos_x)).toBeCloseTo(pressee!.point.x, 1);
  }, 60000);
});
