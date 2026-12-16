import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { getReusableTestAccount, type ReusableAccount } from "../testUtils/reusableTestAccounts";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { planActivation } from "@/src/core/rules/activation";
import { effectToRow } from "@/src/core/rules/durableEffects";
import { zonesPosees } from "@/src/core/rules/zones";

vi.mock("server-only", () => ({}));
const { advanceCombatTurnWithPcStart } = await import("./debutDeTour");
const { getOrOpenSessionForCampaign } = await import("./sessions");
const { lireZonesDuPlan } = await import("./zonesDuPlan");
const { poserUnMur } = await import("./poserUnMur");
const { faireTomberUnPan } = await import("./pansDeMur");
const { murEntreLesLignes, murQuiDevieEntreLesLignes } = await import("./zonesLecture");
const { lanceurSousSilence } = await import("./silenceAuLancer");
const { castSpell } = await import("./characterActions");
const { listCombatParticipants } = await import("@/src/server/repos/combats");
const { resolveTargetedRoll } = await import("./targetedRoll");
const { lumiereEnPlace } = await import("./combatPerception");
const { apparitionDesZonesDeLObjet, deriveDesZones } = await import("./zonesALaTable");
const { getCombatById } = await import("@/src/server/repos/combats");
const { dirigerLeVent } = await import("./dirigerLeVent");
const { gesteDeLumiere, tournerLaLanterne } = await import("./lumieresPortees");
const { eteindreLesFlammesPortees } = await import("./souffleDuVent");
const { expireFeatureEffects } = await import("./effectExpiry");
const { moveParticipant } = await import("./combatPositions");

/**
 * V4-143 — les murs et le Silence contre la vraie base : le Mur de feu de Mira
 * brûle le gobelin qui finit son tour du côté brûlant, pas le mercenaire de
 * l'autre côté ; le MJ le pose par deux touches ; un Mur de force donne
 * l'abri total ; dans le Silence, un sort à composante verbale ne part pas.
 * Comptes du groupe fixe, monde supprimé à la fin.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;

describe.skipIf(!hasCreds)("murs et Silence (V4-143, integration, base reelle)", () => {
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

  /** Pose l'effet du sort sur Mira, comme l'activation, et son objet de sort au point donné. */
  async function lancer(cle: string, slotLevel: number, objet: { x: number; y: number } | null): Promise<string> {
    if (objet) {
      const { data: o, error: oe } = await admin
        .from("combat_participants")
        .insert({ combat_id: combatId, source_kind: "custom", label: cle, display_order: 9, is_ally: false, conditions: [], temp_hp: 0, pos_x: objet.x, pos_y: objet.y, rule_key: cle, source_rule_key: cle, summoned_by: ligne.Mira })
        .select("id")
        .single();
      if (oe || !o) throw new Error(oe?.message ?? "objet");
    }
    const bloc = zActivationBlockData.parse(PLAYABLE[cle]?.activation);
    const r = planActivation({
      block: bloc, activationId: cle, actorId: mira, targetIds: [mira], resources: [], used: {}, budget: null, currentTurn: mira, round: 1, slotLevel,
      ctx: { actors: { [mira]: { conditions: [], features: [], numbers: { spell_save_dc: 15, level: 9 } } } },
      rng: { nextInt: () => 0 },
    });
    if (!r.ok) throw new Error(r.reason);
    const row = effectToRow(r.plan.applied[0]!, cle);
    const { data: e, error: ee } = await admin
      .from("entity_active_effects")
      .insert({ campaign_id: campaignId, entity_id: mira, source_kind: "feature", source_key: row.source_key, label: row.label, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json })
      .select("id")
      .single();
    if (ee || !e) throw new Error(ee?.message ?? "effet");
    return e.id;
  }

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    [gm, a] = await Promise.all([getReusableTestAccount(admin, "gm"), getReusableTestAccount(admin, "player")]);
    const { data: official } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).single();
    const { data: world, error } = await admin
      .from("worlds")
      .insert({ name: "Monde de test murs", slug: `integration-test-murs-${Date.now()}`, owner_id: gm.id, default_ruleset_id: official!.id })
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
    const { data: combat } = await admin.from("combats").insert({ campaign_id: campaignId, session_id: sessionId, name: "Défilé", status: "running", round: 1, turn_index: 0 }).select("id").single();
    combatId = combat!.id;
    const { data: rows, error: re } = await admin
      .from("combat_participants")
      .insert([
        { combat_id: combatId, source_kind: "entity", entity_id: mira, label: "Mira", initiative: 15, display_order: 1, ac: 16, hp_max: 38, hp_current: 38, temp_hp: 0, is_ally: false, conditions: [], pos_x: 40, pos_y: 40 },
        { combat_id: combatId, source_kind: "custom", label: "Gobelin", initiative: 10, display_order: 2, ac: 13, hp_max: 200, hp_current: 200, temp_hp: 0, is_ally: false, conditions: [], pos_x: 5, pos_y: 7 },
        { combat_id: combatId, source_kind: "custom", label: "Mercenaire", initiative: 5, display_order: 3, ac: 12, hp_max: 200, hp_current: 200, temp_hp: 0, is_ally: false, conditions: [], pos_x: 5, pos_y: 3 },
      ])
      .select("id, label");
    if (re || !rows) throw new Error(re?.message ?? "participants");
    for (const r of rows) ligne[r.label] = r.id;
  }, 120000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  it("Mur de feu : brûle le gobelin qui finit son tour du côté brûlant, pas le mercenaire de l'autre côté", async () => {
    const zoneId = await lancer("wall-of-fire", 4, { x: 5, y: 5 });
    // Le plan reçoit le mur, que le MJ peut poser ; la joueuse aussi (son personnage l'a lancé).
    const mj = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    expect(mj.ok && mj.zones.find((z) => z.id === zoneId)?.mur).toMatchObject({ forme: "ligne", angle: 0, taille: 18, cote: "right", portee: 3, bloqueVue: true, posable: true });
    // Tour du gobelin, puis fin de son tour à 2 m du côté brûlant (vers le bas du plan) : 5d8 feu.
    await advanceCombatTurnWithPcStart(client(gm), { combatId, actorUserId: gm.id });
    await advanceCombatTurnWithPcStart(client(gm), { combatId, actorUserId: gm.id });
    const gobelin = (await pv(ligne.Gobelin))!;
    expect(gobelin).toBeLessThanOrEqual(200 - 5);
    expect(gobelin).toBeGreaterThanOrEqual(200 - 40);
    // Fin du tour du mercenaire, de l'autre côté : rien.
    await advanceCombatTurnWithPcStart(client(gm), { combatId, actorUserId: gm.id });
    expect(await pv(ligne.Mercenaire)).toBe(200);

    // Le MJ le pose par deux touches, vertical, puis retourne son côté : le jeton du sort va au centre.
    const pose = await poserUnMur(client(gm), { campaignId, combatId, userId: gm.id, zoneId, geste: { a: { x: 20, y: 0 }, b: { x: 20, y: 12 } } });
    expect(pose.ok).toBe(true);
    const objet = (await listCombatParticipants(client(gm), combatId)).find((l) => l.rule_key === "wall-of-fire");
    expect({ x: Number(objet?.pos_x), y: Number(objet?.pos_y) }).toEqual({ x: 20, y: 6 });
    expect((await poserUnMur(client(gm), { campaignId, combatId, userId: gm.id, zoneId, geste: { retourner: true } })).ok).toBe(true);
    const apres = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    expect(apres.ok && apres.zones.find((z) => z.id === zoneId)?.mur).toMatchObject({ angle: 90, taille: 12, cote: "left" });
  }, 120000);

  it("Mur de force : abri total derrière lui", async () => {
    await lancer("wall-of-force", 5, { x: 5, y: 20 });
    const lignes = await listCombatParticipants(client(gm), combatId);
    const pcEntityIds = new Set([mira]);
    const base = { campaignId, combatId, lignes, pcEntityIds, callerIsGm: true };
    expect(await murEntreLesLignes(client(gm), { ...base, de: { x: 5, y: 17 }, vers: { x: 5, y: 23 } })).toEqual({ label: "Mur de force", bonus: null });
    expect(await murEntreLesLignes(client(gm), { ...base, de: { x: 5, y: 17 }, vers: { x: 8, y: 17 } })).toBeNull();
  }, 60000);

  it("V4-179 — Mur de force : à sa première pose, le mercenaire pris dans son épaisseur en est repoussé", async () => {
    const zoneId = await lancer("wall-of-force", 5, { x: 40, y: 40 });
    const pose = await poserUnMur(client(gm), { campaignId, combatId, userId: gm.id, zoneId, geste: { a: { x: 0, y: 3.2 }, b: { x: 10, y: 3.2 } } });
    expect(pose.ok && pose.phrases.join(" ")).toContain("repousse Mercenaire hors du mur");
    const mercenaire = (await listCombatParticipants(client(gm), combatId)).find((l) => l.id === ligne.Mercenaire);
    // Il se tenait au-dessus du tracé (y = 3) : il en sort de ce côté.
    expect(Number(mercenaire?.pos_y)).toBeLessThan(2.45);
    // Reposé ensuite, le mur n'apparaît plus : personne n'est repoussé.
    const encore = await poserUnMur(client(gm), { campaignId, combatId, userId: gm.id, zoneId, geste: { a: { x: 0, y: 30 }, b: { x: 10, y: 30 } } });
    expect(encore.ok && encore.phrases).toEqual([]);
  }, 60000);

  it("V4-181 — le lanceur choisit le côté : le mercenaire pris dans le mur est poussé de l'autre côté que le sien", async () => {
    const zoneId = await lancer("wall-of-force", 5, { x: 40, y: 40 });
    const avant = (await listCombatParticipants(client(gm), combatId)).find((l) => l.id === ligne.Mercenaire)!;
    const y = Number(avant.pos_y);
    const pose = await poserUnMur(client(gm), { campaignId, combatId, userId: gm.id, zoneId, geste: { a: { x: 0, y: y + 0.1 }, b: { x: 10, y: y + 0.1 }, retournes: [ligne.Mercenaire!] } });
    expect(pose.ok && pose.phrases.join(" ")).toContain("repousse Mercenaire hors du mur");
    const apres = (await listCombatParticipants(client(gm), combatId)).find((l) => l.id === ligne.Mercenaire);
    // Il se tenait au-dessus du tracé : retourné, il sort en dessous.
    expect(Number(apres?.pos_y)).toBeGreaterThan(y + 0.1);
  }, 60000);

  it("V4-179 — Mur de glace : un pan visé prend le feu double, ignore le froid, et cède en ouvrant une brèche", async () => {
    await lancer("wall-of-ice", 6, { x: 60, y: 80 });
    const objet = (await listCombatParticipants(client(gm), combatId)).find((l) => l.rule_key === "wall-of-ice")!;
    const frapper = (total: number, type: string, pan = 4) =>
      resolveTargetedRoll(client(gm), {
        campaignId, combatId, callerId: gm.id, locale: "fr", callerIsGm: true,
        input: { kind: "damage", actor: { kind: "character", entityId: mira }, action: { kind: "weapon", itemId: "aucune" }, targetId: objet.id, pan, advantage: "normal", critical: false, secret: false },
        preset: { damage: { total, type } },
      });
    const feu = await frapper(12, "fire");
    expect(feu.ok && feu.facts.join(" ")).toContain("24 dégâts, il lui reste 6 PV sur 30");
    const froid = await frapper(20, "cold");
    expect(froid.ok && froid.facts.join(" ")).toContain("0 dégâts, il lui reste 6 PV");
    const cede = await frapper(3, "fire");
    expect(cede.ok && cede.facts.join(" ")).toContain("cède");
    // Le pan 5 (x de 57 à 60) est une brèche : on y voit et on y passe ; à côté, le mur tient.
    const lignes = await listCombatParticipants(client(gm), combatId);
    const base = { campaignId, combatId, lignes, pcEntityIds: new Set([mira]), callerIsGm: true };
    expect(await murEntreLesLignes(client(gm), { ...base, de: { x: 58.5, y: 77 }, vers: { x: 58.5, y: 83 } })).toBeNull();
    expect(await murEntreLesLignes(client(gm), { ...base, de: { x: 50, y: 77 }, vers: { x: 50, y: 83 } })).toEqual({ label: "Mur de glace", bonus: null });
    // Un pan déjà brisé ne se vise plus ; un objet de sort sans pan non plus.
    expect(await frapper(5, "fire")).toEqual({ ok: false, reason: "untargetable" });
    const plan = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    expect(plan.ok && plan.zones.find((z) => z.label === "Mur de glace")?.mur?.pans).toMatchObject({ nombre: 10, ca: 12, pv: 30, breches: [4] });
    // V4-181 : le MJ fait s'effondrer le pan voisin, sans jet ; un pan déjà tombé ne retombe pas.
    expect(await faireTomberUnPan(client(gm), { campaignId, combatId, userId: gm.id, objetId: objet.id, rang: 3 })).toMatchObject({ ok: true, phrase: expect.stringContaining("pan 4 s'effondre") });
    expect(await faireTomberUnPan(client(gm), { campaignId, combatId, userId: gm.id, objetId: objet.id, rang: 4 })).toEqual({ ok: false, reason: "no_panel" });
    const effondre = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    expect(effondre.ok && effondre.zones.find((z) => z.label === "Mur de glace")?.mur?.pans?.breches.sort()).toEqual([3, 4]);
  }, 90000);

  it("V4-181 — Mur prismatique : posé là où se tient une créature, le sort prend fin sans effet", async () => {
    const zoneId = await lancer("prismatic-wall", 9, { x: 90, y: 90 });
    const merc = (await listCombatParticipants(client(gm), combatId)).find((l) => l.id === ligne.Mercenaire)!;
    const y = Number(merc.pos_y);
    const pose = await poserUnMur(client(gm), { campaignId, combatId, userId: gm.id, zoneId, geste: { a: { x: Number(merc.pos_x) - 5, y }, b: { x: Number(merc.pos_x) + 5, y } } });
    expect(pose.ok && pose.phrases.join(" ")).toContain("prend fin sans effet");
    const plan = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    expect(plan.ok && plan.zones.some((z) => z.id === zoneId)).toBe(false);
  }, 60000);

  it("V4-181 (esquisse A) — Mur prismatique : la couche du dessus se vise ; le bon type de dégâts la fait tomber, le MJ défait la suivante", async () => {
    await lancer("prismatic-wall", 9, { x: 150, y: 150 });
    const objet = (await listCombatParticipants(client(gm), combatId)).find((l) => l.rule_key === "prismatic-wall")!;
    const frapper = (total: number, type: string, pan = 0) =>
      resolveTargetedRoll(client(gm), {
        campaignId, combatId, callerId: gm.id, locale: "fr", callerIsGm: true,
        input: { kind: "damage", actor: { kind: "character", entityId: mira }, action: { kind: "weapon", itemId: "aucune" }, targetId: objet.id, pan, advantage: "normal", critical: false, secret: false },
        preset: { damage: { total, type } },
      });
    const feu = await frapper(30, "fire");
    expect(feu.ok && feu.facts.join(" ")).toContain("aucun dégât de froid");
    const froid = await frapper(25, "cold");
    expect(froid.ok && froid.facts.join(" ")).toContain("couche rouge tombe");
    // La rouge tombée, la couche visée est l'orange (rang 1) : la rouge ne se vise plus, et l'orange ne s'attaque pas (seul un sort la défait).
    expect(await frapper(25, "cold", 0)).toEqual({ ok: false, reason: "untargetable" });
    expect(await frapper(25, "cold", 1)).toEqual({ ok: false, reason: "untargetable" });
    expect(await faireTomberUnPan(client(gm), { campaignId, combatId, userId: gm.id, objetId: objet.id, rang: 1 })).toMatchObject({ ok: true, phrase: expect.stringContaining("couche orange tombe") });
    const plan = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    const couches = plan.ok ? plan.zones.find((z) => z.label === "Mur prismatique")?.mur?.couches : undefined;
    expect(couches?.ca).toBe(10);
    expect(couches?.liste.filter((c) => c.tombee).map((c) => c.id)).toEqual(["rouge", "orange"]);
    // V4-181 : dans un combat sombre, le mur éclaire : lumière vive à 30 m de son tracé, faible 30 m plus loin.
    const lignes = await listCombatParticipants(client(gm), combatId);
    const gob = lignes.find((l) => l.id === ligne.Gobelin)!;
    const sombre = { id: combatId, lighting: "dark" };
    const en = (x: number, y: number) => lumiereEnPlace(client(gm), { combat: sombre, rows: lignes, who: { ...gob, pos_x: x, pos_y: y }, campaignId, locale: "fr" });
    expect(await en(150, 170)).toBe("bright");
    expect(await en(150, 200)).toBe("dim");
    expect(await en(150, 260)).toBe("dark");
    await admin.from("combat_participants").delete().eq("id", objet.id);
  }, 90000);

  it("V4-181 (esquisse A) — Mur de vent : posé à coudes, coupé à 15 m ; un mur droit refuse les coudes", async () => {
    const zoneId = await lancer("wind-wall", 3, { x: 200, y: 200 });
    const pose = await poserUnMur(client(gm), { campaignId, combatId, userId: gm.id, zoneId, geste: { points: [{ x: 200, y: 200 }, { x: 206, y: 200 }, { x: 206, y: 206 }, { x: 196, y: 206 }] } });
    expect(pose.ok).toBe(true);
    const plan = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    const mur = plan.ok ? plan.zones.find((z) => z.id === zoneId)?.mur : undefined;
    expect(mur).toMatchObject({ formeLibre: true, taille: 15 });
    expect(mur?.trace).toHaveLength(4);
    const lignes = await listCombatParticipants(client(gm), combatId);
    const objet = lignes.find((l) => l.rule_key === "wind-wall")!;
    expect({ x: Number(objet.pos_x), y: Number(objet.pos_y) }).toEqual({ x: 206, y: 201.5 });
    const base = { campaignId, combatId, lignes, pcEntityIds: new Set([mira]), callerIsGm: true };
    expect(await murQuiDevieEntreLesLignes(client(gm), { ...base, de: { x: 210, y: 203 }, vers: { x: 202, y: 203 } })).not.toBeNull();
    const feu = await lancer("wall-of-fire", 4, { x: 260, y: 260 });
    expect(await poserUnMur(client(gm), { campaignId, combatId, userId: gm.id, zoneId: feu, geste: { points: [{ x: 250, y: 260 }, { x: 255, y: 260 }] } })).toEqual({ ok: false, reason: "not_free" });
  }, 90000);

  it("V4-181 — Brume mortelle : qui s'y trouve à son apparition sauvegarde ; au début du tour de Mira, elle s'éloigne d'elle de 3 m", async () => {
    const { data: cible } = await admin
      .from("combat_participants")
      .insert({ combat_id: combatId, source_kind: "custom", label: "Pris dans la brume", display_order: 8, ac: 10, hp_max: 200, hp_current: 200, temp_hp: 0, is_ally: false, conditions: [], pos_x: 80, pos_y: 80 })
      .select("id")
      .single();
    const zoneId = await lancer("cloudkill", 5, { x: 80, y: 80 });
    const combat = (await getCombatById(client(gm), combatId))!;
    const lignes = await listCombatParticipants(client(gm), combatId);
    const objet = lignes.find((l) => l.rule_key === "cloudkill")!;
    const pcs = new Set([mira]);
    const phrases = await apparitionDesZonesDeLObjet(client(gm), { campaignId, worldId, combat, lignes, pcEntityIds: pcs, objetId: objet.id, callerId: gm.id, callerIsGm: true });
    expect(phrases.length).toBeGreaterThan(0);
    const restant = (await pv(cible!.id))!;
    expect(restant).toBeLessThan(200);
    expect(restant).toBeGreaterThanOrEqual(200 - 40);

    // Mira est en (40 ; 40) : la brume part en diagonale, à l'opposé d'elle.
    const miraLigne = lignes.find((l) => l.id === ligne.Mira)!;
    const derive = await deriveDesZones(client(gm), { campaignId, worldId, combat, lignes, pcEntityIds: pcs, starting: miraLigne, callerId: gm.id, callerIsGm: true });
    expect(derive[0]).toContain("s'éloigne de Mira de 3 m");
    const bouge = (await listCombatParticipants(client(gm), combatId)).find((l) => l.id === objet.id)!;
    expect({ x: Number(bouge.pos_x), y: Number(bouge.pos_y) }).toEqual({ x: 82.12, y: 82.12 });
    await admin.from("entity_active_effects").delete().eq("id", zoneId);
    await admin.from("combat_participants").delete().in("id", [objet.id, cible!.id]);
  }, 120000);

  it("V4-187 — Bourrasque : une touche la dirige depuis Mira ; elle disperse la Nappe de brouillard et ne bouge aucun jeton à la table", async () => {
    await admin.from("combat_participants").update({ pos_x: 40, pos_y: 40 }).eq("id", ligne.Mira);
    const { data: cible } = await admin
      .from("combat_participants")
      .insert({ combat_id: combatId, source_kind: "custom", label: "Dans le vent", display_order: 8, ac: 10, hp_max: 50, hp_current: 50, temp_hp: 0, is_ally: false, conditions: [], pos_x: 46, pos_y: 40 })
      .select("id")
      .single();
    const brume = await lancer("fog-cloud", 1, { x: 52, y: 40 });
    const vent = await lancer("gust-of-wind", 2, null);
    const r = await dirigerLeVent(client(gm), { campaignId, combatId, userId: gm.id, zoneId: vent, vers: { x: 60, y: 40 } });
    if (!r.ok) throw new Error(r.reason);
    expect(r.phrases.join(" ; ")).toContain("disperse");
    const { data: reste } = await admin.from("entity_active_effects").select("id").eq("id", brume);
    expect(reste ?? []).toHaveLength(0);
    const { data: dirige } = await admin.from("entity_active_effects").select("payload").eq("id", vent).single();
    expect(JSON.stringify(dirige?.payload)).toContain('"aim":0');
    // À la table, la poussée s'annonce : le jeton ne bouge pas (V4-147).
    const apres = (await listCombatParticipants(client(gm), combatId)).find((l) => l.id === cible!.id)!;
    expect({ x: Number(apres.pos_x), y: Number(apres.pos_y) }).toEqual({ x: 46, y: 40 });
    await admin.from("entity_active_effects").delete().eq("id", vent);
    await admin.from("combat_participants").delete().in("id", [cible!.id]);
    await admin.from("combat_participants").delete().eq("combat_id", combatId).eq("rule_key", "fog-cloud");
  }, 120000);

  it("V4-187 — le garde qui entre de lui-même dans la Bourrasque de Mira voit sa torche soufflée", async () => {
    await admin.from("combat_participants").update({ pos_x: 40, pos_y: 40 }).eq("id", ligne.Mira);
    const { data: garde } = await admin
      .from("combat_participants")
      .insert({ combat_id: combatId, source_kind: "custom", label: "Garde", display_order: 11, ac: 10, hp_max: 20, hp_current: 20, temp_hp: 0, is_ally: false, conditions: ["lumiere:torch"], pos_x: 46, pos_y: 30 })
      .select("id")
      .single();
    const vent = await lancer("gust-of-wind", 2, null);
    const r = await dirigerLeVent(client(gm), { campaignId, combatId, userId: gm.id, zoneId: vent, vers: { x: 60, y: 40 } });
    if (!r.ok) throw new Error(r.reason);
    const conditions = async () => (await admin.from("combat_participants").select("conditions").eq("id", garde!.id).single()).data?.conditions;
    expect(await conditions()).toEqual(["lumiere:torch"]);
    await moveParticipant(client(gm), { campaignId, combatId, userId: gm.id, participantId: garde!.id, position: { x: 46, y: 40 }, locale: "fr" });
    expect(await conditions()).toEqual(["lumiere:soufflee:torch"]);
    await admin.from("entity_active_effects").delete().eq("id", vent);
    await admin.from("combat_participants").delete().eq("id", garde!.id);
  }, 120000);

  it("V4-187 — Mira allume sa torche (boîte d'allume-feu, action Bonus) ; la Bourrasque qui passe sur elle l'éteint", async () => {
    await admin.from("combat_participants").update({ pos_x: 40, pos_y: 40 }).eq("id", ligne.Mira);
    const { data: sac } = await admin
      .from("blocks")
      .insert({
        entity_id: mira, block_type: "inventory", display: { label: "Inventaire", layout: "inventory" }, visibility_level: "players", created_by: gm.id,
        data: { __v: 1, items: [{ id: "t1", qty: 2, ref: { kind: "rule", key: "torch" } }, { id: "b1", qty: 1, ref: { kind: "rule", key: "tinderbox" } }], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } },
      })
      .select("id")
      .single();
    const r = await gesteDeLumiere(client(a), { campaignId, entityId: mira, userId: a.id, ligneId: "t1", geste: "allumer" });
    if (!r.ok) throw new Error(r.reason);
    expect(r.phrase).toContain("allume une torche");
    expect(await gesteDeLumiere(client(a), { campaignId, entityId: mira, userId: a.id, ligneId: "t1", geste: "allumer" })).toEqual({ ok: false, reason: "already_lit" });
    const flammes = async () => (await admin.from("entity_active_effects").select("id, payload").eq("entity_id", mira)).data?.filter((e) => JSON.stringify(e.payload).includes("open_flame")) ?? [];
    expect(await flammes()).toHaveLength(1);

    // Une Bourrasque qui part de (30 ; 40) vers +x passe sur Mira, en (40 ; 40).
    const PLAYABLE_VENT = zActivationBlockData.parse(PLAYABLE["gust-of-wind"]?.activation);
    const plan = planActivation({ block: PLAYABLE_VENT, activationId: "gust-of-wind", actorId: mira, targetIds: [mira], resources: [], used: {}, budget: null, currentTurn: mira, round: 1, slotLevel: 2, ctx: { actors: { [mira]: { conditions: [], features: [], numbers: { spell_save_dc: 15, level: 9 } } } }, rng: { nextInt: () => 0 } });
    if (!plan.ok) throw new Error(plan.reason);
    const eff = plan.plan.applied[0]!;
    const [vent] = zonesPosees([{ ...eff, zone: { ...eff.zone!, aim: 0 } }], () => ({ x: 30, y: 40 }));
    const lignes = await listCombatParticipants(client(gm), combatId);
    const phrases = await eteindreLesFlammesPortees(client(gm), { campaignId, lignes, vent: vent!, callerIsGm: true });
    expect(phrases.join(" ")).toContain("éteint la torche de Mira");
    expect(await flammes()).toHaveLength(0);
    await admin.from("blocks").delete().eq("id", sac!.id);
  }, 120000);

  it("V4-187 (esquisse A) — la torche d'un PNJ sans fiche éclaire dans le noir ; la Bourrasque la souffle, pas la lanterne à capuchon", async () => {
    const { data: porteurs } = await admin
      .from("combat_participants")
      .insert([
        { combat_id: combatId, source_kind: "custom", label: "Garde à la torche", display_order: 9, ac: 10, hp_max: 20, hp_current: 20, temp_hp: 0, is_ally: false, conditions: ["lumiere:torch"], pos_x: 44, pos_y: 40 },
        { combat_id: combatId, source_kind: "custom", label: "Garde à la lanterne", display_order: 10, ac: 10, hp_max: 20, hp_current: 20, temp_hp: 0, is_ally: false, conditions: ["lumiere:lantern-hooded", "prone"], pos_x: 42, pos_y: 40 },
      ])
      .select("id, label");
    const id = (l: string) => porteurs!.find((p) => p.label === l)!.id;
    const lignes = await listCombatParticipants(client(gm), combatId);
    const torche = lignes.find((l) => l.id === id("Garde à la torche"))!;
    const sombre = { id: combatId, lighting: "dark" };
    const en = (x: number, y: number) => lumiereEnPlace(client(gm), { combat: sombre, rows: lignes, who: { ...torche, pos_x: x, pos_y: y }, campaignId, locale: "fr" });
    expect(await en(46, 40)).toBe("bright");
    expect(await en(80, 80)).toBe("dark");
    // V4-187 (esquisse A du halo) : le plan reçoit le halo des deux gardes avec les zones.
    const auPlan = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    if (!auPlan.ok) throw new Error(auPlan.reason);
    expect(auPlan.zones.find((z) => z.id === `halo:${id("Garde à la torche")}`)?.halo).toEqual({ vive: 6, faible: 6 });
    expect(auPlan.zones.find((z) => z.id === `halo:${id("Garde à la lanterne")}`)?.halo).toEqual({ vive: 9, faible: 9 });

    const PLAYABLE_VENT = zActivationBlockData.parse(PLAYABLE["gust-of-wind"]?.activation);
    const plan = planActivation({ block: PLAYABLE_VENT, activationId: "gust-of-wind", actorId: mira, targetIds: [mira], resources: [], used: {}, budget: null, currentTurn: mira, round: 1, slotLevel: 2, ctx: { actors: { [mira]: { conditions: [], features: [], numbers: { spell_save_dc: 15, level: 9 } } } }, rng: { nextInt: () => 0 } });
    if (!plan.ok) throw new Error(plan.reason);
    const eff = plan.plan.applied[0]!;
    const [vent] = zonesPosees([{ ...eff, zone: { ...eff.zone!, aim: 0 } }], () => ({ x: 30, y: 40 }));
    const phrases = await eteindreLesFlammesPortees(client(gm), { campaignId, lignes, vent: vent!, callerIsGm: true });
    expect(phrases.join(" ")).toContain("éteint la torche de Garde à la torche");
    const apres = await listCombatParticipants(client(gm), combatId);
    expect(apres.find((l) => l.id === id("Garde à la torche"))!.conditions).toEqual(["lumiere:soufflee:torch"]);
    expect(apres.find((l) => l.id === id("Garde à la lanterne"))!.conditions).toEqual(["lumiere:lantern-hooded", "prone"]);
    await admin.from("combat_participants").delete().in("id", porteurs!.map((p) => p.id));
  }, 120000);

  it("V4-187 — éteindre sa torche à la table prend l'interaction gratuite du tour, puis l'action", async () => {
    await admin.from("combat_participants").update({ turn_usage: {} }).eq("id", ligne.Mira);
    await admin.from("combats").update({ turn_index: 0 }).eq("id", combatId);
    const { data: sac } = await admin
      .from("blocks")
      .insert({
        entity_id: mira, block_type: "inventory", display: { label: "Inventaire", layout: "inventory" }, visibility_level: "players", created_by: gm.id,
        data: { __v: 1, items: [{ id: "t1", qty: 2, ref: { kind: "rule", key: "torch" } }, { id: "b1", qty: 1, ref: { kind: "rule", key: "tinderbox" } }], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } },
      })
      .select("id")
      .single();
    const geste = (g: "allumer" | "eteindre", solo: boolean) => gesteDeLumiere(client(a), { campaignId, entityId: mira, userId: a.id, ligneId: "t1", geste: g, solo });
    await geste("allumer", true);
    const premiere = await geste("eteindre", false);
    expect(premiere.ok && premiere.phrase).toBe("éteint une torche (interaction gratuite du tour)");
    await geste("allumer", true);
    const seconde = await geste("eteindre", false);
    expect(seconde.ok && seconde.phrase).toContain("seconde interaction : elle prend l'action");
    await admin.from("blocks").delete().eq("id", sac!.id);
    await admin.from("combat_participants").update({ turn_usage: {} }).eq("id", ligne.Mira);
  }, 120000);

  it("V4-187 — la lampe brûle une flasque d'huile du sac ; la torche au bout de son heure quitte le sac", async () => {
    // L'heure qui passe ici finirait aussi les murs que les tests d'avant ont laissés sur Mira : leur objet de sort,
    // posé par le compte de service sans `controlled_by`, ne se retire pas par un changement signé. On les ôte d'abord.
    await admin.from("entity_active_effects").delete().eq("entity_id", mira);
    const { data: sac } = await admin
      .from("blocks")
      .insert({
        entity_id: mira, block_type: "inventory", display: { label: "Inventaire", layout: "inventory" }, visibility_level: "players", created_by: gm.id,
        data: { __v: 1, items: [{ id: "l1", qty: 1, ref: { kind: "rule", key: "lamp" } }, { id: "h1", qty: 1, ref: { kind: "rule", key: "oil" } }, { id: "t1", qty: 2, ref: { kind: "rule", key: "torch" } }, { id: "b1", qty: 1, ref: { kind: "rule", key: "tinderbox" } }], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } },
      })
      .select("id")
      .single();
    const lu = async () => ((await admin.from("blocks").select("data").eq("id", sac!.id).single()).data?.data as { items: { id: string; qty: number }[] }).items;
    // `solo` : l'action Bonus de Mira est déjà prise ce tour par la torche du test d'avant.
    const lampe = await gesteDeLumiere(client(a), { campaignId, entityId: mira, userId: a.id, ligneId: "l1", geste: "allumer", solo: true });
    if (!lampe.ok) throw new Error(lampe.reason);
    expect(lampe.phrase).toContain("une flasque d'huile brûlée");
    expect((await lu()).some((i) => i.id === "h1")).toBe(false);
    await gesteDeLumiere(client(a), { campaignId, entityId: mira, userId: a.id, ligneId: "l1", geste: "eteindre", solo: true });
    expect(await gesteDeLumiere(client(a), { campaignId, entityId: mira, userId: a.id, ligneId: "l1", geste: "allumer", solo: true })).toEqual({ ok: false, reason: "no_oil" });

    const torche = await gesteDeLumiere(client(a), { campaignId, entityId: mira, userId: a.id, ligneId: "t1", geste: "allumer", solo: true });
    if (!torche.ok) throw new Error(torche.reason);
    const parties = await expireFeatureEffects(client(a), { campaignId, events: [{ kind: "time", minutes: 60 }], callerId: a.id, ownEntityId: mira, onlyBearer: mira });
    expect(parties.map((x) => x.label)).toContain("Torche allumée (consumée)");
    expect((await lu()).find((i) => i.id === "t1")?.qty).toBe(1);
    await admin.from("entity_active_effects").delete().eq("entity_id", mira).eq("source_key", "torch");
    await admin.from("blocks").delete().eq("id", sac!.id);
  }, 120000);

  it("V4-187 — Mira tourne sa lanterne sourde vers le sud : le cône y regarde, rien d'autre n'est dépensé", async () => {
    await admin.from("combat_participants").update({ pos_x: 40, pos_y: 40 }).eq("id", ligne.Mira);
    const { data: sac } = await admin
      .from("blocks")
      .insert({
        entity_id: mira, block_type: "inventory", display: { label: "Inventaire", layout: "inventory" }, visibility_level: "players", created_by: gm.id,
        data: { __v: 1, items: [{ id: "s1", qty: 1, ref: { kind: "rule", key: "lantern-bullseye" } }, { id: "h1", qty: 1, ref: { kind: "rule", key: "oil" } }, { id: "b1", qty: 1, ref: { kind: "rule", key: "tinderbox" } }], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } },
      })
      .select("id")
      .single();
    expect(await tournerLaLanterne(client(a), { campaignId, entityId: mira, userId: a.id, vers: { x: 40, y: 60 } })).toEqual({ ok: false, reason: "not_lit" });
    const r = await gesteDeLumiere(client(a), { campaignId, entityId: mira, userId: a.id, ligneId: "s1", geste: "allumer", solo: true });
    if (!r.ok) throw new Error(r.reason);
    // Le plan de la joueuse reçoit la lanterne (pas encore tournée) avec son bouton ; le MJ aussi.
    const plan = await lireZonesDuPlan(client(a), { campaignId, combatId, userId: a.id });
    if (!plan.ok) throw new Error(plan.reason);
    expect(plan.zones.find((z) => z.faisceau)?.faisceau).toEqual({ angle: null, vive: 18, faible: 18, entityId: mira, tournable: true });
    const planMj = await lireZonesDuPlan(client(gm), { campaignId, combatId, userId: gm.id });
    expect(planMj.ok && planMj.zones.find((z) => z.faisceau)?.faisceau?.tournable).toBe(true);
    const t = await tournerLaLanterne(client(a), { campaignId, entityId: mira, userId: a.id, vers: { x: 40, y: 60 } });
    expect(t).toEqual({ ok: true, phrase: "tourne sa lanterne sourde vers le sud", vers: 90 });
    const { data: lu } = await admin.from("entity_active_effects").select("payload, modifiers").eq("entity_id", mira).eq("source_key", "lantern-bullseye").single();
    expect((lu?.payload as { faisceau?: unknown }).faisceau).toEqual({ bright: 18, dim: 18, vers: 90 });
    expect(lu?.modifiers).toEqual([]);
    // Le MJ glisse Mira vers l'est : sa lanterne regarde dans le sens du glissé.
    const glisse = await moveParticipant(client(gm), { campaignId, combatId, userId: gm.id, participantId: ligne.Mira, position: { x: 46, y: 40 }, locale: "fr" });
    expect(glisse).toMatchObject({ ok: true });
    const { data: apres } = await admin.from("entity_active_effects").select("payload").eq("entity_id", mira).eq("source_key", "lantern-bullseye").single();
    expect((apres?.payload as { faisceau?: { vers?: number } }).faisceau?.vers).toBe(0);
    await admin.from("combat_participants").update({ pos_x: 40, pos_y: 40 }).eq("id", ligne.Mira);
    await admin.from("entity_active_effects").delete().eq("entity_id", mira).eq("source_key", "lantern-bullseye");
    await admin.from("blocks").delete().eq("id", sac!.id);
  }, 120000);

  it("Silence : un sort à composante verbale ne part pas depuis la sphère", async () => {
    await lancer("silence", 2, { x: 40, y: 42 });
    expect(await lanceurSousSilence(client(a), { campaignId, entityId: mira, callerIsGm: false })).toBe(true);
    const r = await castSpell(client(a), { entityId: mira, campaignId, spellKey: "sacred-flame", slotLevel: 0, critical: false, actorUserId: a.id, locale: "fr", free: true });
    expect(r).toEqual({ error: "mouth_not_free" });
    // Sortie de la sphère, la bouche est libre.
    await admin.from("combat_participants").update({ pos_x: 60, pos_y: 60 }).eq("id", ligne.Mira);
    expect(await lanceurSousSilence(client(a), { campaignId, entityId: mira, callerIsGm: false })).toBe(false);
  }, 60000);
});
