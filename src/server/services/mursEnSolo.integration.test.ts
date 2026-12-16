import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Database, Json } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { planActivation } from "@/src/core/rules/activation";
import { effectToRow } from "@/src/core/rules/durableEffects";
import { allumer, lumiereDeLObjet } from "@/src/core/rules/lumieres";
import { getReusableTestAccount, type ReusableAccount } from "../testUtils/reusableTestAccounts";

vi.mock("server-only", () => ({}));
const { getOrOpenSessionForCampaign } = await import("./sessions");
const { resolveCharacterActionContext } = await import("./characterActions");
const { poserLaZoneEnSolo } = await import("./zonesDeSortEnSolo");
const { finDuRoundSolo } = await import("./soloNpcTurns");
const { lireZonesDuPlan } = await import("./zonesDuPlan");
const { listCombatParticipants } = await import("@/src/server/repos/combats");
const { buildIntentBarData } = await import("./turnIntent");
const { dirigerLeVentEnSolo, tournerLeVentSolo } = await import("./dirigerLeVent");
const { lumiereSolo } = await import("./lumieresPortees");
const { lanterneSuitLePas } = await import("./lanterneAuPas");
const { ouvrirCombatSolo } = await import("./soloCombatOpening");
const { jouerTourDesPnj } = await import("./soloNpcTurns");
const { putSceneState } = await import("../repos/sceneStates");
const { emptyScene, enterScene } = await import("@/src/core/rules/scene");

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

  it("V4-179 (esquisse A) — « je frappe le mur » : la barre propose le pan de Mur de pierre le plus proche de Mira, avec sa CA", async () => {
    // L'effet vient du fichier local (la base n'a pas encore les pans tant que les sorts ne sont pas réingérés).
    const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
    const { data: o } = await admin
      .from("combat_participants")
      .insert({ combat_id: combatId, source_kind: "custom", label: "Mur de pierre", display_order: 9, is_ally: true, conditions: ["pan:4:20"], temp_hp: 0, pos_x: 0, pos_y: 6, rule_key: "wall-of-stone", source_rule_key: "wall-of-stone", summoned_by: ligne.Mira })
      .select("id")
      .single();
    const r = planActivation({
      block: zActivationBlockData.parse(PLAYABLE["wall-of-stone"]?.activation), activationId: "wall-of-stone", actorId: mira, targetIds: [mira], resources: [], used: {}, budget: null, currentTurn: mira, round: 1, slotLevel: 5,
      ctx: { actors: { [mira]: { conditions: [], features: [], numbers: { spell_save_dc: 15, level: 9 } } } },
      rng: { nextInt: () => 0 },
    });
    if (!r.ok) throw new Error(r.reason);
    const row = effectToRow(r.plan.applied[0]!, "wall-of-stone");
    await admin.from("entity_active_effects").insert({ campaign_id: campaignId, entity_id: mira, source_kind: "feature", source_key: row.source_key, label: row.label, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
    const ctx = await resolveCharacterActionContext(client(), mira, campaignId, "fr");
    if (!ctx) throw new Error("fiche");
    const { data: monde } = await admin.from("worlds").select("id, slug").eq("id", worldId).single();
    const barre = await buildIntentBarData(client(), { entityId: mira, campaignId, world: monde!, locale: "fr", callerId: gm.id, ctx });
    const pan = barre?.targetDetails.find((t) => t.id === `participant:${o!.id}`);
    // Le mur va de x = -15 à 15 en y = 6 ; Mira est en (0, 0) : le pan 5 (x de -3 à 0), qui a déjà pris 20 dégâts.
    expect(pan).toMatchObject({ label: "Mur de pierre, pan 5", ac: 15, hpCurrent: 160 });
    expect(barre?.catalog.targets.find((t) => t.id === `participant:${o!.id}`)?.terms).toContain("mur");
  }, 90000);

  it("V4-187 — Bourrasque : dirigée vers le gobelin au lancer, « je tourne le vent vers le mercenaire » la retourne pour l'action Bonus", async () => {
    const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
    const r = planActivation({
      block: zActivationBlockData.parse(PLAYABLE["gust-of-wind"]?.activation), activationId: "gust-of-wind", actorId: mira, targetIds: [mira], resources: [], used: {}, budget: null, currentTurn: mira, round: 1, slotLevel: 2,
      ctx: { actors: { [mira]: { conditions: [], features: [], numbers: { spell_save_dc: 15, level: 9 } } } },
      rng: { nextInt: () => 0 },
    });
    if (!r.ok) throw new Error(r.reason);
    const row = effectToRow(r.plan.applied[0]!, "gust-of-wind");
    const { data: e } = await admin
      .from("entity_active_effects")
      .insert({ campaign_id: campaignId, entity_id: mira, source_kind: "feature", source_key: row.source_key, label: "Bourrasque", modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json })
      .select("id")
      .single();
    const aim = async () => ((await admin.from("entity_active_effects").select("payload").eq("id", e!.id).single()).data?.payload as { zone?: { aim?: number } } | null)?.zone?.aim;
    const lancer = await dirigerLeVentEnSolo(client(), { campaignId, callerId: gm.id, pjEntityId: mira, zoneId: e!.id, cibleId: `participant:${ligne.Gobelin}`, label: "Bourrasque" });
    expect(lancer.join(" ")).toContain("souffle depuis Mira");
    expect(await aim()).toBe(0);

    const ctx = await resolveCharacterActionContext(client(), mira, campaignId, "fr");
    if (!ctx) throw new Error("fiche");
    const scene = { activeCombatId: combatId } as unknown as SceneState;
    const tour = await tournerLeVentSolo(client(), { ctx, campaignId, callerId: gm.id, text: "Je tourne le vent vers le mercenaire", scene });
    expect(tour?.fait).toContain("tourne Bourrasque (action Bonus)");
    expect(tour?.geste?.budget.bonus).toBe(0);
    expect(Math.abs((await aim()) ?? 0)).toBe(180);
    // L'action Bonus est prise : une seconde fois, le vent garde sa direction.
    const encore = await tournerLeVentSolo(client(), { ctx, campaignId, callerId: gm.id, text: "je tourne le vent vers le gobelin", scene });
    expect(encore?.fait).toContain("garde sa direction");
    expect(Math.abs((await aim()) ?? 0)).toBe(180);
    await admin.from("entity_active_effects").delete().eq("id", e!.id);
  }, 90000);

  it("V4-187 (esquisse A) — « je tourne ma lanterne vers le mercenaire », vers le nord, derrière moi ; puis elle suit le pas", async () => {
    const e0 = allumer(lumiereDeLObjet("lantern-bullseye")!, { ligneId: "s1", porteur: mira, round: 1 });
    const row = effectToRow(e0, "lantern-bullseye");
    const { data: e } = await admin
      .from("entity_active_effects")
      .insert({ campaign_id: campaignId, entity_id: mira, source_kind: "feature", source_key: row.source_key, label: e0.label, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json })
      .select("id")
      .single();
    const vers = async () => ((await admin.from("entity_active_effects").select("payload").eq("id", e!.id).single()).data?.payload as { faisceau?: { vers?: number } } | null)?.faisceau?.vers;
    const scene = { activeCombatId: combatId } as unknown as SceneState;
    const dire = async (text: string) => {
      const ctx = await resolveCharacterActionContext(client(), mira, campaignId, "fr");
      if (!ctx) throw new Error("fiche");
      return lumiereSolo(client(), { ctx, campaignId, callerId: gm.id, text, scene });
    };
    const r1 = await dire("Je tourne ma lanterne vers le mercenaire");
    expect(r1).toEqual({ geste: null, fait: "Mira tourne sa lanterne sourde vers l'ouest." });
    expect(Math.abs((await vers()) ?? 0)).toBe(180);
    expect((await dire("je tourne ma lanterne vers le nord"))?.fait).toContain("vers le nord");
    expect(await vers()).toBe(-90);
    expect((await dire("je tourne ma lanterne derrière moi"))?.fait).toContain("vers le sud");
    expect(await vers()).toBe(90);
    await lanterneSuitLePas(client(), { campaignId, entityId: mira, de: { x: 0, y: 0 }, a: { x: 3, y: 0 } });
    expect(await vers()).toBe(0);
    await admin.from("entity_active_effects").delete().eq("id", e!.id);
  }, 90000);

  it("V4-187 (esquisse A) — le combat s'ouvre de jour dans une pièce intérieure (pénombre) : le garde qui a une torche dans son inventaire l'allume, puis la rallume une fois soufflée", async () => {
    // Une partie par monde : celle-ci a le sien.
    const { data: official } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).single();
    const { data: monde, error: me } = await admin.from("worlds").insert({ name: "Monde de nuit", slug: `integration-test-nuit-${Date.now()}`, owner_id: gm.id, default_ruleset_id: official!.id }).select("id").single();
    if (me || !monde) throw new Error(me?.message ?? "monde");
    try {
      const { data: partie, error: pe } = await admin.from("campaigns").insert({ world_id: monde.id, name: "Partie de nuit", ruleset_id: official!.id, mode: "solo", gm_user_id: gm.id }).select("id").single();
      if (pe || !partie) throw new Error(pe?.message ?? "partie");
      await admin.from("campaign_members").insert([{ campaign_id: partie.id, user_id: gm.id, role: "gm" }]);
      const entite = async (name: string, kind: "character" | "location") => (await admin.from("entities").insert({ world_id: monde.id, slug: `${name.toLowerCase()}-${Date.now()}`, name, entity_kind: kind, created_by: gm.id }).select("id").single()).data!.id;
      const [nox, garde, lieu] = [await entite("Nox", "character"), await entite("Garde", "character"), await entite("Ruelle", "location")];
      const fiche = (id: string, cls: string) => ({
        entity_id: id, block_type: "character", display: { label: "Personnage", layout: "character" }, visibility_level: "players", created_by: gm.id,
        data: { __v: 1, species: { kind: "rule", key: "human" }, background: null, classes: [{ class: { kind: "rule", key: cls }, level: 1, subclass: null }], abilities: { method: "manual", base: { str: 14, dex: 12, con: 12, int: 10, wis: 10, cha: 10 } }, choices: {}, hp_method: "fixed", portrait_asset_id: null },
      });
      const { error: be } = await admin.from("blocks").insert([
        { entity_id: lieu, block_type: "rooms", display: { label: "Pièces", layout: "rooms" }, visibility_level: "players", created_by: gm.id, data: { __v: 1, rooms: [], main_exposure: "indoor" } },
        fiche(nox, "rogue"),
        fiche(garde, "fighter"),
        {
          entity_id: garde, block_type: "inventory", display: { label: "Inventaire", layout: "inventory" }, visibility_level: "players", created_by: gm.id,
          data: { __v: 1, items: [{ id: "c1", qty: 1, ref: { kind: "rule", key: "rope-hempen" } }, { id: "t1", qty: 3, ref: { kind: "rule", key: "torch" } }, { id: "b1", qty: 1, ref: { kind: "rule", key: "tinderbox" } }], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } },
        },
      ]);
      if (be) throw new Error(be.message);
      await admin.from("campaign_characters").insert({ campaign_id: partie.id, entity_id: nox, user_id: gm.id, is_pc: true });
      const scene = enterScene(enterScene(emptyScene(lieu), { entityId: nox, zone: "engaged" }), { entityId: garde, zone: "engaged" });
      await putSceneState(client(), { campaignId: partie.id, state: { ...scene, lighting: "bright" }, updatedBy: gm.id });
      const ouvert = await ouvrirCombatSolo(client(), { campaignId: partie.id, worldId: monde.id, actorEntityId: nox, targetEntityId: garde, callerId: gm.id, locale: "fr" });
      if (!ouvert) throw new Error("combat non ouvert");
      expect(ouvert.fait).toContain("Garde allume une torche.");
      const lignes = await listCombatParticipants(client(), ouvert.combatId);
      expect(lignes.find((l) => l.entity_id === garde)?.conditions).toEqual(["lumiere:torch"]);
      expect(lignes.find((l) => l.entity_id === nox)?.conditions).toEqual([]);
      // La Bourrasque la souffle ; à son tour, le garde la rallume (boîte d'allume-feu, action Bonus).
      const ligneGarde = lignes.find((l) => l.entity_id === garde)!;
      await admin.from("combat_participants").update({ conditions: ["lumiere:soufflee:torch"] }).eq("id", ligneGarde.id);
      const tour = await jouerTourDesPnj(client(), { campaignId: partie.id, callerId: gm.id, pcEntityId: nox, locale: "fr" });
      expect(JSON.stringify(tour)).toContain("Garde rallume la torche (boîte d'allume-feu, action bonus).");
      const apres = (await listCombatParticipants(client(), ouvert.combatId)).find((l) => l.id === ligneGarde.id)!;
      expect(apres.conditions).toContain("lumiere:torch");
      expect(apres.conditions).not.toContain("lumiere:soufflee:torch");
    } finally {
      await admin.from("worlds").delete().eq("id", monde.id);
    }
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
