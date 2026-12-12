import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  castSpell,
  changeHp,
  getOrInitializeRuntimeState,
  resolveCharacterActionContext,
  rollDeathSaveForCharacter,
  rollWeaponAttack,
  rollWeaponDamage,
  takeLongRest,
  refreshCharacterChoice,
  takeShortRest,
} from "./characterActions";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import { changeConditions, changeHitDice, changeSpellSlotUsage } from "./characterActions";
import { getTableParty } from "./tableParty";
import { upsertRulesetOverride } from "../repos/rules";

/**
 * V1-B5 : verifie contre la base reelle que l'orchestration cablee dans
 * characterActions.ts (assemblage de fiche, arme resolue depuis le SRD,
 * jets serveur, ecriture dice_rolls/entity_runtime_state) fonctionne bout
 * en bout — pas seulement que chaque brique testee isolement (action.ts,
 * srdMapping.ts) est correcte. Reprend le nain guerrier de
 * resolvedRuleset.integration.test.ts (V1-B4), avec un cimeterre equipe
 * (finesse, comme le shortsword du fixture srdMapping.test.ts).
 *
 * Contact reel a Supabase : se saute silencieusement si .env.local n'est
 * pas configure (meme pattern que les autres tests d'integration).
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY);

describe.skipIf(!hasCreds)("characterActions (integration, base reelle)", () => {
  let admin: SupabaseClient;
  let ownerId: string;
  let worldId: string;
  let rulesetId: string;
  let entityId: string;
  let campaignId: string;
  let weaponItemId: string;

  beforeAll(async () => {
    admin = createSupabaseClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

    ownerId = (await getReusableTestAccount(admin, "owner")).id;

    const { data: world, error: worldError } = await admin
      .from("worlds")
      .insert({ name: "Monde de test actions", slug: `integration-test-actions-${Date.now()}`, owner_id: ownerId })
      .select("id")
      .single();
    if (worldError || !world) throw new Error(worldError?.message ?? "creation monde echouee");
    worldId = world.id;

    const { data: official, error: officialError } = await admin
      .from("rulesets")
      .select("id")
      .eq("base_system", "dnd_srd_51")
      .eq("is_official_base", true)
      .limit(1)
      .single();
    if (officialError || !official) throw new Error(officialError?.message ?? "aucun ruleset SRD 5.1 officiel en base");
    rulesetId = official.id;

    await admin.from("worlds").update({ default_ruleset_id: rulesetId }).eq("id", worldId);

    const { data: campaign, error: campaignError } = await admin
      .from("campaigns")
      .insert({ world_id: worldId, name: "Campagne de test", ruleset_id: rulesetId, mode: "solo" })
      .select("id")
      .single();
    if (campaignError || !campaign) throw new Error(campaignError?.message ?? "creation campagne echouee");
    campaignId = campaign.id;

    const { data: entity, error: entityError } = await admin
      .from("entities")
      .insert({ world_id: worldId, slug: "brunhild", name: "Brunhild", entity_kind: "character", created_by: ownerId })
      .select("id")
      .single();
    if (entityError || !entity) throw new Error(entityError?.message ?? "creation entite echouee");
    entityId = entity.id;

    // Meme build que le cas dore de resolvedRuleset.integration.test.ts (V1-B4).
    const { error: characterError } = await admin.from("blocks").insert({
      entity_id: entityId,
      block_type: "character",
      display: { label: "Personnage", layout: "character" },
      data: {
        __v: 1,
        species: { kind: "rule", key: "dwarf" },
        background: null,
        classes: [{ class: { kind: "rule", key: "fighter" }, level: 1, subclass: null }],
        abilities: { method: "manual", base: { str: 16, dex: 10, con: 12, int: 8, wis: 13, cha: 10 } },
        choices: {},
        hp_method: "fixed",
        portrait_asset_id: null,
      },
      visibility_level: "players",
      created_by: ownerId,
    });
    if (characterError) throw new Error(characterError.message);

    weaponItemId = "i1";
    const { error: inventoryError } = await admin.from("blocks").insert({
      entity_id: entityId,
      block_type: "inventory",
      display: { label: "Inventaire", layout: "inventory" },
      data: {
        __v: 1,
        items: [{ id: weaponItemId, ref: { kind: "rule", key: "shortsword" }, qty: 1, equipped: true }],
        containers: [],
        currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
      },
      visibility_level: "players",
      created_by: ownerId,
    });
    if (inventoryError) throw new Error(inventoryError.message);
  });

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  it("assemble une fiche derivee reelle et resout le cimeterre depuis le SRD", async () => {
    const ctx = await resolveCharacterActionContext(admin, entityId, null, "fr");
    expect(ctx).not.toBeNull();
    expect(ctx!.sheet.hitPoints.max).toBe(12); // meme cas dore que V1-B4
    expect(ctx!.sheet.abilities.str.mod).toBe(3);
    expect(ctx!.weaponByKey.shortsword).toMatchObject({ damageDice: "1d6", properties: expect.arrayContaining(["finesse"]) });
    expect(ctx!.hitDiceTotals).toEqual({ d10: 1 });
  });

  it("jet d'attaque hors campagne : non enregistre dans dice_rolls", async () => {
    const result = await rollWeaponAttack(admin, {
      entityId,
      campaignId: null,
      itemId: weaponItemId,
      advantage: "normal",
      locale: "fr",
    });
    if ("error" in result) throw new Error(`echec inattendu : ${result.error}`);
    expect(result.recorded).toBe(false);
    // FOR +3 (finesse : max(3,0)) + maitrise +2 = modificateur +5, total entre 6 et 25.
    expect(result.attack!.total).toBeGreaterThanOrEqual(6);
    expect(result.attack!.total).toBeLessThanOrEqual(25);
  });

  it("jet de degats hors campagne : formule de l'arme reelle, modificateur de Force", async () => {
    const result = await rollWeaponDamage(admin, {
      entityId,
      campaignId: null,
      itemId: weaponItemId,
      critical: false,
      versatile: false,
      locale: "fr",
    });
    if ("error" in result) throw new Error(`echec inattendu : ${result.error}`);
    // 1d6 + 3 (Force) : entre 4 et 9.
    expect(result.damage!.total).toBeGreaterThanOrEqual(4);
    expect(result.damage!.total).toBeLessThanOrEqual(9);
  });

  it("jet d'attaque EN campagne : enregistre reellement dans dice_rolls, avec une session ouverte a la volee", async () => {
    const result = await rollWeaponAttack(admin, {
      entityId,
      campaignId,
      itemId: weaponItemId,
      advantage: "advantage",
      locale: "fr",
    });
    if ("error" in result) throw new Error(`echec inattendu : ${result.error}`);
    expect(result.recorded).toBe(true);

    const { data: rolls, error } = await admin.from("dice_rolls").select("*").eq("campaign_id", campaignId);
    if (error) throw new Error(error.message);
    expect(rolls).toHaveLength(1);
    expect(rolls![0].rolled_by).toBe("player");
    expect(rolls![0].session_id).not.toBeNull();
    expect(rolls![0].result).toBe(result.attack!.total);
    // V3.1-89 : le PJ, la nature, et le d20 gardé (avantage : le plus haut des deux).
    expect(rolls![0].entity_id).toBe(entityId);
    expect(rolls![0].detail.kind).toBe("attack");
    const traceD20 = (rolls![0].detail.trace as { text: string; value: number }[])[0];
    expect(traceD20.text.startsWith("2d20kh1")).toBe(true);
    expect(rolls![0].detail.naturalD20).toBe(traceD20.value);

    const { data: session, error: sessionError } = await admin
      .from("sessions")
      .select("id, ended_at")
      .eq("campaign_id", campaignId)
      .single();
    if (sessionError) throw new Error(sessionError.message);
    expect(session.ended_at).toBeNull();
  });

  it("initialise l'etat de jeu au premier acces (PV au maximum), puis reste stable", async () => {
    const ctx = await resolveCharacterActionContext(admin, entityId, campaignId, "fr");
    const first = await getOrInitializeRuntimeState(admin, ctx!, { persist: true });
    expect(first.state.hp.current).toBe(12);
    expect(first.state.hit_dice).toEqual({ d10: 1 });

    const second = await getOrInitializeRuntimeState(admin, ctx!, { persist: true });
    expect(second.state).toEqual(first.state); // pas de reinitialisation au second appel
  });

  it("repos long : restaure les PV au maximum et les emplacements de sort", async () => {
    await changeHp(admin, { entityId, campaignId, delta: -8, actorUserId: ownerId, locale: "fr" });
    const result = await takeLongRest(admin, { entityId, campaignId, actorUserId: ownerId, locale: "fr" });
    expect(result).toEqual({ ok: true });

    const ctx = await resolveCharacterActionContext(admin, entityId, campaignId, "fr");
    const state = await getOrInitializeRuntimeState(admin, ctx!, { persist: true });
    expect(state.state.hp.current).toBe(12);
    expect(state.state.spell_slots_used).toEqual({});
  });

  it("V3-C6 — repos court et repos long avancent l'horloge de la scene, et son eclairage", async () => {
    const state = {
      __v: 4,
      locationId: "lieu-test-repos",
      present: [],
      time: { day: 1, hour: 17, minute: 50 },
      lighting: "bright",
      activeCombatId: null,
      recentEvents: [],
      budgets: {},
      sketches: [],
      weather: null,
    };
    const { error: sceneError } = await admin.from("scene_states").upsert({ campaign_id: campaignId, state }, { onConflict: "campaign_id" });
    if (sceneError) throw new Error(sceneError.message);

    await takeShortRest(admin, { entityId, campaignId, hitDiceSpent: {}, actorUserId: ownerId, locale: "fr" });
    const { data: afterShort } = await admin.from("scene_states").select("state").eq("campaign_id", campaignId).single();
    expect((afterShort!.state as typeof state).time).toEqual({ day: 1, hour: 18, minute: 50 });
    expect((afterShort!.state as typeof state).lighting).toBe("dim"); // 18h50 : la nuit tombe

    await takeLongRest(admin, { entityId, campaignId, actorUserId: ownerId, locale: "fr" });
    const { data: afterLong } = await admin.from("scene_states").select("state").eq("campaign_id", campaignId).single();
    expect((afterLong!.state as typeof state).time).toEqual({ day: 2, hour: 2, minute: 50 });
    expect((afterLong!.state as typeof state).lighting).toBe("dark");

    await admin.from("scene_states").delete().eq("campaign_id", campaignId);
  });

  it("V3.1-24 — un repos long emet `long_rest` (declencheur factice), un repos court non", async () => {
    // Une variante du SRD (jamais une base officielle, regle 18) porte, sur
    // l'espece « dwarf » du personnage, un declencheur factice : a `long_rest`,
    // accorder l'inspiration. Observable dans l'etat de jeu, sans rien d'autre.
    const owner = await getReusableTestAccount(admin, "owner");
    const { data: variant, error: variantError } = await admin
      .from("rulesets")
      .insert({
        name: "Variante de test integration — repos long",
        base_system: "dnd_srd_51",
        parent_ruleset_id: rulesetId,
        is_official_base: false,
        created_by: ownerId,
        content_origin: "user_created",
      })
      .select("id")
      .single();
    if (variantError || !variant) throw new Error(variantError?.message ?? "creation variante echouee");
    let variantId: string = variant.id;
    let pinned = false;

    try {
      variantId = await upsertRulesetOverride(owner.client, {
        rulesetId: variantId,
        entryKey: "dwarf",
        blockType: "triggers",
        action: "add_block",
        payload: {
          block_type: "triggers",
          display: { label: "Declencheurs", layout: "key_values" },
          data: {
            triggers: [{ id: "test-24-repos-long", when: { event: "long_rest", subject: "self" }, then: [{ action: "grant_inspiration", who: "self" }] }],
          },
          display_order: 100,
        },
        patch: null,
        note: null,
      });

      // Un monde n'a qu'une campagne : on epingle temporairement celle du test sur la variante.
      const { error: pinError } = await admin.from("campaigns").update({ ruleset_id: variantId }).eq("id", campaignId);
      if (pinError) throw new Error(pinError.message);
      pinned = true;

      const stateOf = async () => {
        const ctx = await resolveCharacterActionContext(admin, entityId, campaignId, "fr");
        return (await getOrInitializeRuntimeState(admin, ctx!, { persist: true })).state;
      };
      expect((await stateOf()).inspiration).toBe(0);

      await takeShortRest(admin, { entityId, campaignId, hitDiceSpent: {}, actorUserId: ownerId, locale: "fr" });
      expect((await stateOf()).inspiration).toBe(0); // `short_rest` n'est pas `long_rest`

      await takeLongRest(admin, { entityId, campaignId, actorUserId: ownerId, locale: "fr" });
      expect((await stateOf()).inspiration).toBe(1);
    } finally {
      if (pinned) await admin.from("campaigns").update({ ruleset_id: rulesetId }).eq("id", campaignId);
      await admin.from("rulesets").delete().eq("id", variantId);
    }
  });

  it("lancer un sort sur un personnage qui ne le connait pas est rejete", async () => {
    const result = await castSpell(admin, {
      entityId,
      campaignId,
      spellKey: "fireball",
      slotLevel: 3,
      critical: false,
      actorUserId: ownerId,
      locale: "fr",
    });
    expect(result).toEqual({ error: "item_not_found" });
  });
  it("V3.1-32 — jets contre la mort : refuses hors de 0 PV, 1 compte deux echecs, 20 relève a 1 PV", async () => {
    const jet = (natural: number) =>
      rollDeathSaveForCharacter(admin, { entityId, campaignId, natural, actorUserId: ownerId, locale: "fr" });
    const etat = async () => {
      const ctx = await resolveCharacterActionContext(admin, entityId, campaignId, "fr");
      return (await getOrInitializeRuntimeState(admin, ctx!, { persist: true })).state;
    };

    await takeLongRest(admin, { entityId, campaignId, actorUserId: ownerId, locale: "fr" });
    expect(await jet(15)).toEqual({ ok: false, reason: "not_dying" });

    // A 0 PV (dégâts non massifs : 12 PV max, 12 dégâts).
    await changeHp(admin, { entityId, campaignId, delta: -12, actorUserId: ownerId, locale: "fr" });
    const un = await jet(1);
    expect(un).toMatchObject({ ok: true, natural: 1, deathSaves: { success: 0, fail: 2 }, hpCurrent: 0, dead: false });

    const vingt = await jet(20);
    expect(vingt).toMatchObject({ ok: true, revived: true, hpCurrent: 1, deathSaves: { success: 0, fail: 0 } });
    const apres = await etat();
    expect(apres.hp.current).toBe(1);
    expect(apres.conditions).not.toContain("unconscious");

    // Jet lancé par le serveur : un d20 entre 1 et 20, jamais refusé à 0 PV.
    await changeHp(admin, { entityId, campaignId, delta: -1, actorUserId: ownerId, locale: "fr" });
    const serveur = await rollDeathSaveForCharacter(admin, { entityId, campaignId, natural: null, actorUserId: ownerId, locale: "fr" });
    expect(serveur.ok).toBe(true);
    if (serveur.ok) {
      expect(serveur.natural).toBeGreaterThanOrEqual(1);
      expect(serveur.natural).toBeLessThanOrEqual(20);
    }
    await takeLongRest(admin, { entityId, campaignId, actorUserId: ownerId, locale: "fr" });
  }, 120000); // V4-169 : une vingtaine d'aller-retours vers la vraie base, plus de 30 s quand elle est lente.

  it("V3.1-34 — outil Table : états posés et retirés sans doublon, dés de vie bornés, la table chargée comme la fiche", async () => {
    const etat = async () => {
      const ctx = await resolveCharacterActionContext(admin, entityId, campaignId, "fr");
      return (await getOrInitializeRuntimeState(admin, ctx!, { persist: true })).state;
    };
    const base = { entityId, campaignId, actorUserId: ownerId };

    expect(await changeConditions(admin, { ...base, add: "À terre" })).toEqual({ conditions: ["À terre"] });
    expect(await changeConditions(admin, { ...base, add: "à terre" })).toEqual({ conditions: ["À terre"] });
    expect(await changeConditions(admin, { ...base, remove: "À TERRE" })).toEqual({ conditions: [] });
    expect((await etat()).conditions).toEqual([]);

    // Guerrier niveau 1 : un d10. Jamais au-dessus du total, jamais sous zéro.
    expect(await changeHitDice(admin, { ...base, die: "d10", delta: 5, locale: "fr" })).toEqual({ remaining: 1 });
    expect(await changeHitDice(admin, { ...base, die: "d10", delta: -3, locale: "fr" })).toEqual({ remaining: 0 });
    expect((await etat()).hit_dice.d10).toBe(0);
    expect(await changeHitDice(admin, { ...base, die: "d12", delta: 1, locale: "fr" })).toEqual({ error: "not_found" });

    // La table : le PJ de la campagne, résolu comme sa fiche.
    await admin.from("campaign_characters").upsert({ campaign_id: campaignId, entity_id: entityId, is_pc: true, user_id: null }, { onConflict: "campaign_id,entity_id" });
    const table = await getTableParty(admin, { worldId, campaignId, locale: "fr" });
    const pc = table.find((p) => p.entityId === entityId);
    expect(pc).toBeDefined();
    expect(pc!.level).toBe(1);
    expect(pc!.hitDiceTotals).toEqual({ d10: 1 });
    expect(pc!.runtimeState.state.hit_dice.d10).toBe(0);
    expect(pc!.sheet.ac.value).toBeGreaterThan(0);

    await takeLongRest(admin, { entityId, campaignId, actorUserId: ownerId, locale: "fr" });
  });

  // V4-169 : contre la base hébergée, ce test dépasse parfois 30 s (suite complète du 12 décembre) ; il a sa propre limite.
  it("V3.1-114 — égaliseur : emplacements et réserve de pacte dépensés ou rendus à la main, bornés", async () => {
    const lanceur = async (slug: string, classKey: string) => {
      const { data, error } = await admin
        .from("entities")
        .insert({ world_id: worldId, slug, name: slug, entity_kind: "character", created_by: ownerId })
        .select("id")
        .single();
      if (error || !data) throw new Error(error?.message ?? "creation entite echouee");
      const { error: blockError } = await admin.from("blocks").insert({
        entity_id: data.id,
        block_type: "character",
        display: { label: "Personnage", layout: "character" },
        data: {
          __v: 1,
          species: { kind: "rule", key: "human" },
          background: null,
          classes: [{ class: { kind: "rule", key: classKey }, level: 1, subclass: null }],
          abilities: { method: "manual", base: { str: 10, dex: 10, con: 12, int: 10, wis: 14, cha: 14 } },
          choices: {},
          hp_method: "fixed",
          portrait_asset_id: null,
        },
        visibility_level: "players",
        created_by: ownerId,
      });
      if (blockError) throw new Error(blockError.message);
      return data.id as string;
    };
    const etat = async (id: string) => {
      const ctx = await resolveCharacterActionContext(admin, id, campaignId, "fr");
      return { sheet: ctx!.sheet, state: (await getOrInitializeRuntimeState(admin, ctx!, { persist: true })).state };
    };

    // Un guerrier n'a rien à dépenser.
    const base = { campaignId, actorUserId: ownerId, locale: "fr" as const };
    expect(await changeSpellSlotUsage(admin, { ...base, entityId, pool: "slots", level: 1, delta: 1 })).toEqual({ error: "no_slot_available" });
    expect(await changeSpellSlotUsage(admin, { ...base, entityId, pool: "pact", level: null, delta: 1 })).toEqual({ error: "no_slot_available" });

    // Clerc 1 : deux emplacements de niveau 1, jamais plus de deux dépensés, jamais moins de zéro.
    const clerc = await lanceur("clerc-egaliseur", "cleric");
    expect((await etat(clerc)).sheet.spellcasting?.slots[1]).toBe(2);
    expect(await changeSpellSlotUsage(admin, { ...base, entityId: clerc, pool: "slots", level: 1, delta: 5 })).toEqual({ ok: true });
    expect((await etat(clerc)).state.spell_slots_used["1"]).toBe(2);
    expect(await changeSpellSlotUsage(admin, { ...base, entityId: clerc, pool: "slots", level: 1, delta: -9 })).toEqual({ ok: true });
    expect((await etat(clerc)).state.spell_slots_used["1"]).toBe(0);
    expect(await changeSpellSlotUsage(admin, { ...base, entityId: clerc, pool: "slots", level: 2, delta: 1 })).toEqual({ error: "no_slot_available" });

    // Occultiste 1 : la réserve de pacte, séparée des emplacements ordinaires.
    const occultiste = await lanceur("occultiste-egaliseur", "warlock");
    const pacte = (await etat(occultiste)).sheet.spellcasting?.pactSlots;
    expect(pacte?.count).toBeGreaterThan(0);
    expect(await changeSpellSlotUsage(admin, { ...base, entityId: occultiste, pool: "pact", level: null, delta: 9 })).toEqual({ ok: true });
    const apres = (await etat(occultiste)).state;
    expect(apres.pact_slots_used).toBe(pacte!.count);
    expect(apres.spell_slots_used).toEqual({});
    await takeLongRest(admin, { entityId: occultiste, campaignId, actorUserId: ownerId, locale: "fr" });
    expect((await etat(occultiste)).state.pact_slots_used).toBe(0);
  }, 120000);

  it("V3.1-119 — Cercle de la Terre : un repos long rouvre le terrain, la réponse le change et la liste de sorts suit", async () => {
    const { data: srd52, error: srdError } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).limit(1).single();
    if (srdError || !srd52) throw new Error(srdError?.message ?? "aucun ruleset SRD 5.2 officiel en base");
    // Une campagne par monde : un monde à part, supprimé à la fin.
    const { data: monde, error: mondeError } = await admin
      .from("worlds")
      .insert({ name: "Monde de test 2024", slug: `integration-test-actions-2024-${Date.now()}`, owner_id: ownerId, default_ruleset_id: srd52.id })
      .select("id")
      .single();
    if (mondeError || !monde) throw new Error(mondeError?.message ?? "creation monde echouee");
    try {
    const { data: camp, error: campError } = await admin
      .from("campaigns")
      .insert({ world_id: monde.id, name: "Campagne 2024", ruleset_id: srd52.id, mode: "solo" })
      .select("id")
      .single();
    if (campError || !camp) throw new Error(campError?.message ?? "creation campagne echouee");
    const { data: druide, error } = await admin
      .from("entities")
      .insert({ world_id: monde.id, slug: "druide-terre", name: "Druide de la Terre", entity_kind: "character", created_by: ownerId })
      .select("id")
      .single();
    if (error || !druide) throw new Error(error?.message ?? "creation entite echouee");
    const personnage = (choices: Record<string, unknown>) => ({
      __v: 1,
      species: { kind: "rule", key: "human" },
      background: null,
      classes: [{ class: { kind: "rule", key: "druid" }, level: 3, subclass: { kind: "rule", key: "circle-of-the-land" } }],
      abilities: { method: "manual", base: { str: 10, dex: 12, con: 12, int: 10, wis: 15, cha: 10 } },
      choices,
      hp_method: "fixed",
      portrait_asset_id: null,
    });
    // Le terrain est d'abord répondu, pour trouver sa clé telle que le moteur la nomme.
    const { data: bloc, error: blockError } = await admin
      .from("blocks")
      .insert({ entity_id: druide.id, block_type: "character", display: { label: "Personnage", layout: "character" }, data: personnage({}), visibility_level: "players", created_by: ownerId })
      .select("id")
      .single();
    if (blockError || !bloc) throw new Error(blockError?.message ?? "creation bloc echouee");
    const contexte = () => resolveCharacterActionContext(admin, druide.id, camp.id, "fr");
    const cleTerrain = (await contexte())!.openChoices.find((c) => c.key.endsWith(".land"))!.key;
    await admin.from("blocks").update({ data: personnage({ [cleTerrain]: ["arid"] }), version: 2 }).eq("id", bloc.id);
    const sorts = async () => (await contexte())!.sheet.grantedSpells.map((g) => g.key);
    expect(await sorts()).toContain("burning-hands");

    // Un choix pas rouvert ne se change pas par cette porte.
    const base = { entityId: druide.id, campaignId: camp.id, actorUserId: ownerId, locale: "fr" as const };
    expect(await refreshCharacterChoice(admin, { ...base, key: cleTerrain, values: ["polar"] })).toEqual({ error: "not_refreshable" });

    await takeLongRest(admin, { entityId: druide.id, campaignId: camp.id, actorUserId: ownerId, locale: "fr" });
    const etatApres = async () => (await getOrInitializeRuntimeState(admin, (await contexte())!, { persist: true })).state;
    // V4-167 : le repos long rouvre aussi les formes connues de la Forme sauvage (« remplacer une forme connue »).
    expect([...(await etatApres()).choices_to_refresh].sort()).toEqual([cleTerrain, "druid-wild-shape.known-forms"].sort());

    // Une réponse hors des options est refusée, rien ne change.
    expect(await refreshCharacterChoice(admin, { ...base, key: cleTerrain, values: ["volcanic"] })).toEqual({ error: "invalid_answer" });
    expect(await sorts()).toContain("burning-hands");

    // Terres polaires : la liste de sorts suit, et le choix quitte la liste des rouverts.
    expect(await refreshCharacterChoice(admin, { ...base, key: cleTerrain, values: ["polar"] })).toEqual({ ok: true });
    const apres = await sorts();
    expect(apres).toContain("ray-of-frost");
    expect(apres).not.toContain("burning-hands");
    // Le terrain quitte la liste ; les formes connues, pas répondues ici, y restent (V4-167).
    expect((await etatApres()).choices_to_refresh).toEqual(["druid-wild-shape.known-forms"]);

    // Un repos court ne rouvre pas un choix « repos long ».
    await takeShortRest(admin, { ...base, hitDiceSpent: {} });
    expect((await etatApres()).choices_to_refresh).toEqual(["druid-wild-shape.known-forms"]);
    } finally {
      await admin.from("worlds").delete().eq("id", monde.id);
    }
    // Six résolutions complètes de la fiche contre la base hébergée : plus de 30 s, déjà sur master (mesuré le 16 nov.).
  }, 120000);
});
