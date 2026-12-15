import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { applyResolvedEffects, resolveTargetedRoll } from "./targetedRoll";
import { advanceCombatTurn, undoLastCombatAction } from "./combats";
import { getRuleEntryForWorld } from "./rules";
import { getOrOpenSessionForCampaign } from "./sessions";
import { playTurn } from "./turnLoop";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import { getEntityRuntimeState } from "./runtimeState";
import { corrigerALaMain } from "./correctionsALaMain";
import { putRuntimeState } from "../repos/runtimeState";
import type { TargetedRollInput } from "@/lib/combats/schemas";
import type { Json } from "@/src/types/database";

/**
 * V3.1-105 (ADR 0042) — « Cibler », contre la vraie base, depuis le compte du
 * MJ : touche, dégâts, états (Inconscient, jets contre la mort), soins
 * résolus par le moteur, appliqués et journalisés ; « Annuler » rend l'état
 * d'avant ; une créature à 0 PV sort de l'initiative. Les jets sont
 * aléatoires (serveur) : chaque test vérifie la branche tombée, jamais un
 * résultat supposé. Comptes du groupe fixe, monde supprimé à la fin.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

describe.skipIf(!hasCreds)("cibler : le cœur commun de résolution (integration, base reelle)", () => {
  let admin: SupabaseClient;
  let gm: { id: string; client: SupabaseClient };
  let worldId: string;
  let worldSlug: string;
  let campaignId: string;
  let combatId: string;
  let sessionId: string;
  const pc: Record<string, string> = {};
  const p: Record<string, string> = {};

  async function participant(id: string) {
    const { data } = await admin.from("combat_participants").select("hp_current, conditions").eq("id", id).single();
    return data as { hp_current: number; conditions: string[] };
  }
  async function runtime(entityId: string) {
    const { data } = await admin.from("entity_runtime_state").select("state").eq("entity_id", entityId).eq("campaign_id", campaignId).maybeSingle();
    return (data?.state ?? null) as { hp: { current: number }; conditions: string[]; death_saves: { success: number; fail: number } } | null;
  }
  async function setHp(participantId: string, entityId: string | null, hp: number) {
    await admin.from("combat_participants").update({ hp_current: hp, conditions: [] }).eq("id", participantId);
    if (entityId) {
      // Pas d'upsert direct sur cette table (index sur une expression) : on lit, fusionne, réécrit.
      const state = await getEntityRuntimeState(admin, entityId, campaignId);
      await putRuntimeState(admin, {
        entityId,
        campaignId,
        state: { ...state, hp: { current: hp, temp: 0 }, conditions: [], death_saves: { success: 0, fail: 0 } } as unknown as Json,
      });
    }
  }
  const roll = (input: Omit<TargetedRollInput, "advantage" | "critical" | "secret"> & Partial<TargetedRollInput>) =>
    resolveTargetedRoll(gm.client, {
      campaignId,
      combatId,
      callerId: gm.id,
      locale: "fr",
      input: { advantage: "normal", critical: false, secret: false, ...input },
    });

  beforeAll(async () => {
    admin = createSupabaseClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    gm = await getReusableTestAccount(admin, "gm");

    const { data: world, error: worldError } = await admin
      .from("worlds")
      .insert({ name: "Monde de test cibler", slug: `integration-test-targeted-${Date.now()}`, owner_id: gm.id })
      .select("id, slug")
      .single();
    if (worldError || !world) throw new Error(worldError?.message ?? "creation monde echouee");
    worldId = world.id;
    worldSlug = world.slug;
    const { data: official } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_51").eq("is_official_base", true).limit(1).single();
    if (!official) throw new Error("aucun ruleset SRD 5.1 officiel");
    await admin.from("worlds").update({ default_ruleset_id: official.id }).eq("id", worldId);
    const { data: campaign, error: campaignError } = await admin
      .from("campaigns")
      .insert({ world_id: worldId, name: "Campagne de test cibler", ruleset_id: official.id, mode: "campaign" })
      .select("id")
      .single();
    if (campaignError || !campaign) throw new Error(campaignError?.message ?? "creation campagne echouee");
    campaignId = campaign.id;
    await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: gm.id, role: "gm" });

    // Brunhild, guerrière à l'épée courte ; Mirelle, clerc (Flamme sacrée, Rayon de feu).
    const sheets = [
      { key: "brunhild", name: "Brunhild", cls: "fighter", abilities: { str: 16, dex: 10, con: 12, int: 8, wis: 13, cha: 10 } },
      { key: "mirelle", name: "Mirelle", cls: "cleric", abilities: { str: 10, dex: 12, con: 12, int: 10, wis: 16, cha: 10 } },
    ];
    for (const s of sheets) {
      const { data: entity, error } = await admin
        .from("entities")
        .insert({ world_id: worldId, slug: s.key, name: s.name, entity_kind: "character", created_by: gm.id })
        .select("id")
        .single();
      if (error || !entity) throw new Error(error?.message ?? "creation entite echouee");
      pc[s.key] = entity.id;
      const blocks = [
        {
          entity_id: entity.id,
          block_type: "character",
          display: { label: "Personnage", layout: "character" },
          data: {
            __v: 1,
            species: { kind: "rule", key: "dwarf" },
            background: null,
            classes: [{ class: { kind: "rule", key: s.cls }, level: 1, subclass: null }],
            abilities: { method: "manual", base: s.abilities },
            choices: {},
            hp_method: "fixed",
            portrait_asset_id: null,
          },
          visibility_level: "players",
          created_by: gm.id,
        },
        {
          entity_id: entity.id,
          block_type: "inventory",
          display: { label: "Inventaire", layout: "inventory" },
          data: { __v: 1, items: [{ id: "i1", ref: { kind: "rule", key: "shortsword" }, qty: 1, equipped: true }], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } },
          visibility_level: "players",
          created_by: gm.id,
        },
        ...(s.cls === "cleric"
          ? [
              {
                entity_id: entity.id,
                block_type: "spellcasting",
                display: { label: "Incantation", layout: "spellcasting" },
                data: {
                  __v: 1,
                  sources: [{ class: "cleric", ability: "wis" }],
                  known: [
                    { ref: { kind: "rule", key: "sacred-flame" }, origin: "granted" },
                    { ref: { kind: "rule", key: "fire-bolt" }, origin: "granted" },
                  ],
                  prepared: [],
                  slot_override: null,
                },
                visibility_level: "players",
                created_by: gm.id,
              },
            ]
          : []),
      ];
      const { error: blocksError } = await admin.from("blocks").insert(blocks);
      if (blocksError) throw new Error(blocksError.message);
      await admin.from("campaign_characters").insert({ campaign_id: campaignId, entity_id: entity.id, user_id: null, is_pc: true });
    }

    sessionId = await getOrOpenSessionForCampaign(gm.client, campaignId);
    const { data: combat, error: combatError } = await admin
      .from("combats")
      .insert({ campaign_id: campaignId, session_id: sessionId, name: "Embuscade", status: "running", round: 1, turn_index: 0 })
      .select("id")
      .single();
    if (combatError || !combat) throw new Error(combatError?.message ?? "creation combat echouee");
    combatId = combat.id;

    const base = { combat_id: combatId, temp_hp: 0, is_ally: false, conditions: [] };
    const { data: rows, error: rowsError } = await admin
      .from("combat_participants")
      .insert([
        { ...base, source_kind: "entity", entity_id: pc.brunhild, rule_key: null, label: "Brunhild", initiative: 20, ac: 16, hp_max: 40, hp_current: 40, display_order: 1 },
        { ...base, source_kind: "entity", entity_id: pc.mirelle, rule_key: null, label: "Mirelle", initiative: 15, ac: 14, hp_max: 9, hp_current: 9, display_order: 2 },
        { ...base, source_kind: "statblock", entity_id: null, rule_key: "goblin", label: "Gobelin 1", initiative: 12, ac: 15, hp_max: 7, hp_current: 7, display_order: 3 },
        { ...base, source_kind: "statblock", entity_id: null, rule_key: "goblin", label: "Gobelin 2", initiative: 10, ac: 15, hp_max: 7, hp_current: 7, display_order: 4 },
      ])
      .select("id, label");
    if (rowsError || !rows) throw new Error(rowsError?.message ?? "creation participants echouee");
    for (const r of rows) p[r.label] = r.id;
  });

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  it("attaque à l'arme : verdict contre la CA, et une touche chaîne les dégâts", async () => {
    const result = await roll({ kind: "attack", actor: { kind: "character", entityId: pc.brunhild }, action: { kind: "weapon", itemId: "i1" }, targetId: p["Gobelin 1"] });
    if (!result.ok) throw new Error(result.reason);
    expect(["hit", "miss"]).toContain(result.verdict);
    // V3.1-38 (suite) : les dés de l'attaque, pour l'outil de dés (un d20 gardé, entre 1 et 20).
    expect(result.dice?.naturalD20).toBeGreaterThanOrEqual(1);
    expect(result.dice?.naturalD20).toBeLessThanOrEqual(20);
    expect(result.dice?.trace.length).toBeGreaterThan(0);
    if (result.verdict === "hit") {
      expect(result.chained).toMatchObject({ kind: "damage", targetId: p["Gobelin 1"], action: { kind: "weapon", itemId: "i1" } });
    } else {
      expect(result.chained).toBeNull();
    }
    // L'attaque seule ne blesse personne.
    expect((await participant(p["Gobelin 1"])).hp_current).toBe(7);
    const { data: event } = await admin.from("session_events").select("kind, payload").eq("id", result.rollEventId).single();
    expect(event?.kind).toBe("roll");
  });

  it("V4-159 : le dé de la table — 14 saisi s'ajoute au bonus de la fiche ; 20 est un critique, 1 un échec ; le journal le distingue", async () => {
    const attaque = (value: number) =>
      roll({ kind: "attack", actor: { kind: "character", entityId: pc.brunhild }, action: { kind: "weapon", itemId: "i1" }, targetId: p["Gobelin 1"], tableDice: [{ faces: 20, value }] });
    const quatorze = await attaque(14);
    if (!quatorze.ok) throw new Error(quatorze.reason);
    expect(quatorze.dice?.naturalD20).toBe(14);
    const ligne = quatorze.facts.find((f) => f.includes("(dé de la table)"));
    expect(ligne).toMatch(/: 14 \(dé de la table\) \+ (\d+) = (\d+) contre CA \d+ — (touché|raté)/);
    const [, bonus, total] = /\+ (\d+) = (\d+)/.exec(ligne!)!;
    expect(Number(total)).toBe(14 + Number(bonus));
    expect(quatorze.facts).toContain("Dé de la table : d20 : 14 ; le reste lancé par l'app.");

    const vingt = await attaque(20);
    if (!vingt.ok) throw new Error(vingt.reason);
    expect(vingt.verdict).toBe("hit");
    expect(vingt.chained?.critical).toBe(true);

    const un = await attaque(1);
    if (!un.ok) throw new Error(un.reason);
    expect(un.verdict).toBe("miss");
    expect(un.chained).toBeNull();
  }, 120_000);

  it("V4-159 : des dégâts saisis — le d6 de l'épée courte vaut 4, le moteur ajoute le reste", async () => {
    // Les dégâts saisis : le d6 de l'épée courte vaut 4, le moteur ajoute le reste ; les PV de la cible baissent d'autant.
    const degats = await roll({ kind: "damage", actor: { kind: "character", entityId: pc.brunhild }, action: { kind: "weapon", itemId: "i1" }, targetId: p["Gobelin 1"], tableDice: [{ faces: 6, value: 4 }] });
    if (!degats.ok) throw new Error(degats.reason);
    expect(degats.dice?.trace[0]?.value).toBe(4);
    expect((await participant(p["Gobelin 1"])).hp_current).toBe(Math.max(0, 7 - degats.amount!));
    expect(await undoLastCombatAction(gm.client, combatId, gm.id)).toBe(true);
    expect((await participant(p["Gobelin 1"])).hp_current).toBe(7);
  }, 60_000);

  it("V4-160 : une CA corrigée de +2 change le verdict d'une attaque ; « Annuler » la rend", async () => {
    const attaque = (value: number) =>
      roll({ kind: "attack", actor: { kind: "character", entityId: pc.brunhild }, action: { kind: "weapon", itemId: "i1" }, targetId: p["Gobelin 1"], tableDice: [{ faces: 20, value }] });
    // Le bonus de Brunhild, lu sur une attaque : le d20 qui donne tout juste 15 (la CA du gobelin) touche.
    const lu = await attaque(10);
    if (!lu.ok) throw new Error(lu.reason);
    const bonus = Number(/\+ (\d+) =/.exec(lu.facts.find((f) => f.includes("(dé de la table)"))!)![1]);
    const juste = 15 - bonus;
    expect(await attaque(juste)).toMatchObject({ verdict: "hit" });
    const corrige = await corrigerALaMain(gm.client, { campaignId, combatId, participantId: p["Gobelin 1"], correction: { kind: "ac", value: 17 }, actorUserId: gm.id });
    expect(corrige).toEqual({ ok: true, note: "À la main : CA de Gobelin 1 pour ce combat, 15 → 17." });
    expect(await attaque(juste)).toMatchObject({ verdict: "miss" });
    const { data: journal } = await admin.from("session_events").select("payload").eq("session_id", sessionId).eq("kind", "combat");
    expect(journal?.some((e) => {
      const payload = e.payload as { by_hand?: boolean; note?: string };
      return payload.by_hand === true && payload.note === "À la main : CA de Gobelin 1 pour ce combat, 15 → 17.";
    })).toBe(true);
    expect(await undoLastCombatAction(gm.client, combatId, gm.id)).toBe(true);
    const { data: ligne } = await admin.from("combat_participants").select("ac").eq("id", p["Gobelin 1"]).single();
    expect(ligne?.ac).toBe(15);
  }, 120_000);

  it("V4-160 : baisser les PV d'un PJ concentré à la main ne lance aucun jet de concentration ; rendre l'action la rouvre", async () => {
    const etat = await getEntityRuntimeState(admin, pc.mirelle, campaignId);
    await putRuntimeState(admin, { entityId: pc.mirelle, campaignId, state: { ...etat, hp: { current: 9, temp: 0 }, concentration: { spell_key: "bless", label: "Bénédiction" } } as unknown as Json });
    const r = await corrigerALaMain(gm.client, { campaignId, combatId, participantId: p.Mirelle, correction: { kind: "hp", value: 3 }, actorUserId: gm.id });
    expect(r).toEqual({ ok: true, note: "À la main : PV de Mirelle, 9 → 3." });
    const apres = await getEntityRuntimeState(admin, pc.mirelle, campaignId);
    expect(apres.hp.current).toBe(3);
    expect(apres.concentration?.label).toBe("Bénédiction");
    expect(await undoLastCombatAction(gm.client, combatId, gm.id)).toBe(true);
    expect((await getEntityRuntimeState(admin, pc.mirelle, campaignId)).hp.current).toBe(9);

    // Brunhild a attaqué ce tour : son action Attaque est ouverte ; rendre l'action la remet à neuf.
    const rendu = await corrigerALaMain(gm.client, { campaignId, combatId, participantId: p.Brunhild, correction: { kind: "restore", what: "action" }, actorUserId: gm.id });
    expect(rendu).toEqual({ ok: true, note: "À la main : Brunhild retrouve son action." });
    const { data: ligne } = await admin.from("combat_participants").select("turn_usage").eq("id", p.Brunhild).single();
    expect((ligne?.turn_usage as { budget?: { action: number; attacks: number } }).budget).toMatchObject({ action: 1, attacks: 0 });

    // Un gobelin n'a pas d'inspiration.
    expect(await corrigerALaMain(gm.client, { campaignId, combatId, participantId: p["Gobelin 2"], correction: { kind: "inspiration", value: 1 }, actorUserId: gm.id })).toEqual({ ok: false, reason: "not_a_character" });
    // V4-94 : son Épuisement, lui, se tient sur sa ligne (marque lue par ses jets).
    expect(await corrigerALaMain(gm.client, { campaignId, combatId, participantId: p["Gobelin 2"], correction: { kind: "exhaustion", value: 2 }, actorUserId: gm.id })).toMatchObject({ ok: true });
    const { data: gobelin } = await admin.from("combat_participants").select("conditions").eq("id", p["Gobelin 2"]).single();
    expect(gobelin?.conditions).toContain("epuisement:2");
  }, 120_000);

  it("V4-160 : une joueuse ne corrige pas une ligne de combat (RLS) ; sa fiche passe par Règles actives", async () => {
    const joueuse = await getReusableTestAccount(admin, "player");
    await admin.from("campaign_members").insert({ campaign_id: campaignId, user_id: joueuse.id, role: "player" });
    expect(await corrigerALaMain(joueuse.client, { campaignId, combatId, participantId: p["Gobelin 1"], correction: { kind: "hp", value: 0 }, actorUserId: joueuse.id })).toEqual({ ok: false, reason: "not_found" });
    expect((await participant(p["Gobelin 1"])).hp_current).toBe(7);
  }, 60_000);

  it("dégâts appliqués, journalisés, et « Annuler » rend l'état d'avant", async () => {
    const result = await roll({ kind: "damage", actor: { kind: "character", entityId: pc.brunhild }, action: { kind: "weapon", itemId: "i1" }, targetId: p["Gobelin 1"] });
    if (!result.ok) throw new Error(result.reason);
    expect(result.amount).toBeGreaterThanOrEqual(1);
    // Les dés des dégâts : leur total est le montant appliqué.
    expect(result.dice?.total).toBe(result.amount);
    const after = Math.max(0, 7 - result.amount!);
    expect((await participant(p["Gobelin 1"])).hp_current).toBe(after);
    expect(result.targetOutOfFight).toBe(after === 0);

    const { data: application } = await admin.from("session_events").select("payload").eq("session_id", sessionId).eq("kind", "rule_application");
    expect(application?.some((e) => (e.payload as { from_event?: string }).from_event === result.rollEventId)).toBe(true);

    expect(await undoLastCombatAction(gm.client, combatId, gm.id)).toBe(true);
    expect((await participant(p["Gobelin 1"])).hp_current).toBe(7);
  });

  it("un monstre frappe un PJ : à 0 PV il tombe Inconscient ; un critique à 0 PV coûte deux échecs, et « Annuler » les rend", async () => {
    // PV max 40 : aucun coup de gobelin (au plus 14 sur un critique) ne la tue net
    // (dégâts massifs) — le test ne dépend pas des dés.
    await setHp(p.Brunhild, pc.brunhild, 1);
    const goblin = { kind: "participant", participantId: p["Gobelin 2"] } as const;
    // Le nom d'action tel que l'écran du MJ le lit et l'envoie : traduit (V3.1-106).
    const fiche = await getRuleEntryForWorld(gm.client, worldId, "goblin", "fr");
    const actions = (fiche?.blocks.find((b) => b.blockType === "actions")?.data as { actions?: { name: string; damage?: unknown[] }[] } | undefined)?.actions ?? [];
    const nomCimeterre = actions.find((a) => (a.damage?.length ?? 0) > 0)?.name;
    if (!nomCimeterre) throw new Error("le gobelin n'a pas d'action à dégâts");
    const scimitar = { kind: "monster_action", name: nomCimeterre } as const;

    const first = await roll({ kind: "damage", actor: goblin, action: scimitar, targetId: p.Brunhild });
    if (!first.ok) throw new Error(first.reason);
    expect((await participant(p.Brunhild)).hp_current).toBe(0);
    expect((await participant(p.Brunhild)).conditions).toContain("unconscious");
    expect((await runtime(pc.brunhild))?.death_saves).toEqual({ success: 0, fail: 0 });
    // Un PJ à 0 PV reste dans l'initiative (jets contre la mort).
    expect(first.targetOutOfFight).toBe(false);

    const second = await roll({ kind: "damage", actor: goblin, action: scimitar, targetId: p.Brunhild, critical: true });
    if (!second.ok) throw new Error(second.reason);
    expect((await runtime(pc.brunhild))?.death_saves).toEqual({ success: 0, fail: 2 });

    expect(await undoLastCombatAction(gm.client, combatId, gm.id)).toBe(true);
    expect((await runtime(pc.brunhild))?.death_saves).toEqual({ success: 0, fail: 0 });

    // Le jet d'un monstre est enregistré et attribué (V3.1-89).
    const { data: rolls } = await admin.from("dice_rolls").select("detail").eq("campaign_id", campaignId).eq("rolled_by", "gm");
    expect(rolls?.some((r) => (r.detail as { kind?: string }).kind === "damage")).toBe(true);
  // Une dizaine de jets et d'écritures enchaînés, plus les défenses de la cible depuis V3.1-169 : au-delà des 30 s par défaut sous la charge de toute la suite.
  }, 120000);

  it("soins par le cœur commun : un PJ relevé perd Inconscient et ses jets repartent à zéro", async () => {
    const outcome = await applyResolvedEffects(gm.client, {
      campaignId,
      callerId: gm.id,
      actor: null,
      scene: null,
      spend: null,
      effects: [{ action: "heal", who: `participant:${p.Brunhild}`, amount: 5 }],
      note: "Test — soins",
      fromEventId: null,
      combatId,
    });
    expect(outcome.changes.some((c) => c.includes("Brunhild"))).toBe(true);
    expect((await participant(p.Brunhild)).hp_current).toBe(5);
    expect((await participant(p.Brunhild)).conditions).not.toContain("unconscious");
    expect((await runtime(pc.brunhild))?.death_saves).toEqual({ success: 0, fail: 0 });
  });

  it("sort à sauvegarde : la sauvegarde est DEMANDÉE à la cible (V3.1-111), rien n'est appliqué tant qu'elle n'a pas répondu", async () => {
    await setHp(p["Gobelin 2"], null, 7);
    const result = await roll({ kind: "spell_save", actor: { kind: "character", entityId: pc.mirelle }, action: { kind: "spell", spellKey: "sacred-flame", slotLevel: 0 }, targetId: p["Gobelin 2"] });
    if (!result.ok) throw new Error(result.reason);
    expect(result.saveRequestId).not.toBeNull();
    expect(result.changes).toEqual([]);
    expect((await participant(p["Gobelin 2"])).hp_current).toBe(7);
    const { data: request } = await admin.from("save_requests").select("ability, dc, status, target_user_id, origin_roll_id").eq("id", result.saveRequestId!).single();
    // Clerc niveau 1, Sagesse 16 : DD 8 + 2 + 3. Un monstre : c'est le MJ qui répond.
    expect(request).toEqual({ ability: "dex", dc: 13, status: "pending", target_user_id: null, origin_roll_id: result.rollEventId });
  });

  it("attaque de sort : sur un échec, aucun dégât lancé ni appliqué", async () => {
    await setHp(p["Gobelin 2"], null, 7);
    const result = await roll({ kind: "spell_attack", actor: { kind: "character", entityId: pc.mirelle }, action: { kind: "spell", spellKey: "fire-bolt", slotLevel: 0 }, targetId: p["Gobelin 2"] });
    if (!result.ok) throw new Error(result.reason);
    if (result.verdict === "miss") {
      expect(result.amount).toBeNull();
      expect((await participant(p["Gobelin 2"])).hp_current).toBe(7);
    } else {
      expect(result.amount).toBeGreaterThanOrEqual(1);
      expect((await participant(p["Gobelin 2"])).hp_current).toBe(Math.max(0, 7 - result.amount!));
    }
    expect(result.chained).toBeNull();
  });

  it("une créature à 0 PV sort de l'initiative : le tour la saute", async () => {
    await setHp(p["Gobelin 1"], null, 0);
    await setHp(p["Gobelin 2"], null, 7);
    await admin.from("combats").update({ turn_index: 1, round: 1 }).eq("id", combatId);
    // Ordre : Brunhild (20), Mirelle (15), Gobelin 1 (12, à 0 PV), Gobelin 2 (10).
    const next = await advanceCombatTurn(gm.client, { combatId, actorUserId: gm.id });
    expect(next.turn_index).toBe(3);
  });

  it("le tour solo passe par le même cœur : une attaque qui touche blesse sa cible et journalise l'application", async () => {
    await setHp(p["Gobelin 2"], null, 7);
    const outcome = await playTurn(gm.client, {
      entityId: pc.brunhild,
      campaignId,
      callerId: gm.id,
      world: { id: worldId, slug: worldSlug },
      locale: "fr",
      text: "J'attaque le gobelin 2",
      corrected: false,
      choice: { kind: "weapon_attack", actionId: "i1", targetId: `participant:${p["Gobelin 2"]}`, advantage: "normal" },
    });
    if ("error" in outcome) throw new Error(outcome.error);
    const damage = outcome.record.detail.damage as { total: number } | null;
    const hpAfter = (await participant(p["Gobelin 2"])).hp_current;
    if (damage) {
      expect(hpAfter).toBe(Math.max(0, 7 - damage.total));
      expect(outcome.changes.some((line) => line.startsWith("Gobelin 2"))).toBe(true);
      const { data: application } = await admin.from("session_events").select("payload").eq("session_id", sessionId).eq("kind", "rule_application");
      expect(application?.some((e) => (e.payload as { from_event?: string }).from_event === outcome.record.eventId)).toBe(true);
    } else {
      expect(hpAfter).toBe(7);
    }
  });

  it("bottes (V3.1-148) : l'épée longue maîtrisée pose Sapé ; l'attaque suivante de la cible a le désavantage et consomme la marque ; une arme non maîtrisée n'applique rien", async () => {
    await setHp(p["Gobelin 1"], null, 7);
    await setHp(p.Brunhild, pc.brunhild, 40);
    // CA 1 : seul un 1 naturel rate ; avec l'avantage, presque jamais.
    await admin.from("combat_participants").update({ ac: 1 }).eq("id", p["Gobelin 1"]);
    const { data: blocs } = await admin.from("blocks").select("id, block_type, data").eq("entity_id", pc.brunhild);
    const perso = blocs!.find((b) => b.block_type === "character")!;
    const inventaire = blocs!.find((b) => b.block_type === "inventory")!;
    await admin.from("blocks").update({ data: { ...(perso.data as object), choices: { "fighter.weapon_mastery": ["longsword", "greataxe", "light-crossbow"] } } }).eq("id", perso.id);
    const inv = inventaire.data as { items: unknown[] };
    await admin.from("blocks").update({ data: { ...inv, items: [...inv.items, { id: "i2", ref: { kind: "rule", key: "longsword" }, qty: 1, equipped: true }] } }).eq("id", inventaire.id);

    // Les bottes sont des règles 2024 : le monde passe en SRD 5.2.1 le temps des attaques de Brunhild.
    const { data: srd52 } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).limit(1).single();
    const { data: monde } = await admin.from("worlds").select("default_ruleset_id").eq("id", worldId).single();
    const { data: campagne } = await admin.from("campaigns").select("ruleset_id").eq("id", campaignId).single();
    const regles = async (worldRuleset: string, campaignRuleset: string) => {
      await admin.from("worlds").update({ default_ruleset_id: worldRuleset }).eq("id", worldId);
      await admin.from("campaigns").update({ ruleset_id: campaignRuleset }).eq("id", campaignId);
    };
    const toucher = async (itemId: string) => {
      await regles(srd52!.id, srd52!.id);
      for (let i = 0; i < 5; i++) {
        const r = await roll({ kind: "attack", actor: { kind: "character", entityId: pc.brunhild }, action: { kind: "weapon", itemId }, targetId: p["Gobelin 1"], advantage: "advantage" });
        if (!r.ok) throw new Error(r.reason);
        if (r.verdict === "hit") {
          await regles(monde!.default_ruleset_id!, campagne!.ruleset_id);
          return r;
        }
      }
      await regles(monde!.default_ruleset_id!, campagne!.ruleset_id);
      throw new Error("cinq attaques ratées contre CA 1");
    };

    const touche = await toucher("i2");
    expect((await participant(p["Gobelin 1"])).conditions).toEqual([expect.stringMatching(new RegExp(`^botte:sap:${p.Brunhild}:\\d+$`))]);
    expect(touche.changes.join(" ")).toMatch(/Gobelin 1 subit : Sapé/);

    const fiche = await getRuleEntryForWorld(gm.client, worldId, "goblin", "fr");
    const actions = (fiche?.blocks.find((b) => b.blockType === "actions")?.data as { actions?: { name: string; attack_bonus?: number }[] } | undefined)?.actions ?? [];
    const nom = actions.find((a) => a.attack_bonus !== undefined)?.name;
    if (!nom) throw new Error("le gobelin n'a pas d'attaque");
    const riposte = await roll({ kind: "attack", actor: { kind: "participant", participantId: p["Gobelin 1"] }, action: { kind: "monster_action", name: nom }, targetId: p.Brunhild });
    if (!riposte.ok) throw new Error(riposte.reason);
    expect(riposte.hints).toContain("Sapé : désavantage à ce jet.");
    expect((await participant(p["Gobelin 1"])).conditions).toEqual([]);

    // L'épée courte n'est pas maîtrisée : pas de Vexation.
    await toucher("i1");
    expect((await participant(p["Gobelin 1"])).conditions).toEqual([]);
    await admin.from("combat_participants").update({ ac: 15 }).eq("id", p["Gobelin 1"]);
    // Plusieurs attaques contre la base hébergée : 27 à 37 s, avant comme après V3.1-181 (mesuré le 16 nov.).
  }, 120000);

  it("bottes (V3.1-148) : Sapé tombe au début du tour suivant de son auteur ; Vexé à la fin de son prochain tour", async () => {
    await setHp(p["Gobelin 1"], null, 7);
    await setHp(p["Gobelin 2"], null, 7);
    const sape = `botte:sap:${p.Brunhild}:1`;
    const vexe = `botte:vex:${p.Brunhild}:1`;
    await admin.from("combat_participants").update({ conditions: [sape, vexe] }).eq("id", p["Gobelin 2"]);
    // Ordre : Brunhild (20), Mirelle (15), Gobelin 1 (12), Gobelin 2 (10) ; fin du tour de Gobelin 2, round 1.
    await admin.from("combats").update({ turn_index: 3, round: 1 }).eq("id", combatId);
    await advanceCombatTurn(gm.client, { combatId, actorUserId: gm.id });
    expect((await participant(p["Gobelin 2"])).conditions).toEqual([vexe]);
    await advanceCombatTurn(gm.client, { combatId, actorUserId: gm.id });
    expect((await participant(p["Gobelin 2"])).conditions).toEqual([]);
  // Une dizaine de jets et d'écritures enchaînés, plus les défenses de la cible depuis V3.1-169 : au-delà des 30 s par défaut sous la charge de toute la suite.
  }, 120000);

  it("hors d'un combat en cours : refusé", async () => {
    await admin.from("combats").update({ status: "draft" }).eq("id", combatId);
    const result = await roll({ kind: "attack", actor: { kind: "character", entityId: pc.brunhild }, action: { kind: "weapon", itemId: "i1" }, targetId: p["Gobelin 2"] });
    expect(result).toEqual({ ok: false, reason: "not_running" });
  });
});
