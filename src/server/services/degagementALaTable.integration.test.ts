import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { getReusableTestAccount, type ReusableAccount } from "../testUtils/reusableTestAccounts";

vi.mock("server-only", () => ({}));
const { seDegagerALaTable } = await import("./degagementALaTable");
const { answerRollWindow, resumeRollWindow } = await import("./rollWindowResume");
const { poserEtatAvecSource } = await import("./etatsPosesAvecSource");
const { createRulesetVariant } = await import("./rules");

/**
 * V4-156 — un monstre se dégage d'une empoignade à la table, contre la base
 * réelle : l'ogre (PNJ du wiki, Athlétisme +30) tenu par Ysolde réussit son
 * test ; la fenêtre offre à la joueuse de Lyra (Barde 7) une réaction sur ce
 * test (la variante la déclare sur Contre-charme : un test réussi d'un ennemi
 * à 18 m, −60, pour une issue certaine) ; elle la joue, le MJ reprend : le
 * test retombe, la prise tient. Monde, variante, combat jetables ; comptes réutilisés.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && process.env.ENGINE_SIGNING_KEY);

describe.skipIf(!hasCreds)("un monstre se dégage à la table (V4-156, integration, base reelle)", () => {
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
    variantId = (await createRulesetVariant(client(gm), { name: "Variante de test dégagement", parentRulesetId: official!.id }))!.id;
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
              id: "mots-de-test",
              label: { fr: "Mots de test" },
              cost: { action: "reaction", resources: [] },
              targets: { kind: "self" },
              effects: [],
              variants: null,
              trigger: { on: "roll", roll: "check", subject: "enemy", when: "succeeded", range: { value: 18, unit: "m" } },
              roll_operations: [{ op: "add_die", count: { op: "num", value: 60 }, faces: { op: "num", value: 1 }, sign: -1 }],
            },
          ],
          durable_effects: [],
        },
      } as unknown as Json,
      p_patch: null as unknown as Json,
      p_note: "test V4-156",
    });
    if (e1) throw new Error(e1.message);
    const { data: world, error } = await admin
      .from("worlds")
      .insert({ name: "Monde de test dégagement", slug: `integration-test-degagement-${Date.now()}`, owner_id: gm.id, default_ruleset_id: variantId })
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
    const { data: ogre } = await admin.from("entities").insert({ world_id: worldId, slug: "ogre", name: "Ogre", entity_kind: "character", created_by: gm.id }).select("id").single();
    ids.ogre = ogre!.id;
    const { error: e2 } = await admin.from("blocks").insert({
      entity_id: ogre!.id,
      block_type: "statblock",
      display: { label: "Profil", layout: "statblock" },
      created_by: gm.id,
      data: {
        __v: 1, size: "Large", creature_type: "giant", ac: { value: 11 }, hp: { value: 59 }, speed: "12 m", legendary_actions: [], reactions: [], traits: [], actions: [],
        abilities: { str: 19, dex: 8, con: 16, int: 5, wis: 7, cha: 7 }, skills: { Athletics: 30 },
      } as unknown as Json,
    });
    if (e2) throw new Error(e2.message);
    const { data: seance } = await admin.from("sessions").insert({ campaign_id: campaignId, started_at: new Date().toISOString() }).select("id").single();
    const { data: combat } = await admin.from("combats").insert({ campaign_id: campaignId, name: "Prise", status: "running", session_id: seance!.id, round: 1, turn_index: 0 }).select("id").single();
    combatId = combat!.id;
    const base = { combat_id: combatId, source_kind: "entity", ac: 12, hp_max: 20, hp_current: 20, temp_hp: 0, is_ally: true, conditions: [] as string[] };
    const { data: rangs } = await admin
      .from("combat_participants")
      .insert([
        { ...base, entity_id: ids.ogre, label: "Ogre", initiative: 20, display_order: 0, pos_x: 0, pos_y: 0, is_ally: false, hp_max: 59, hp_current: 59, conditions: ["grappled"] },
        { ...base, entity_id: ids.ysolde, label: "Ysolde", initiative: 15, display_order: 1, pos_x: 1.5, pos_y: 0 },
        // Six mètres de l'ogre : dans les 18 m.
        { ...base, entity_id: ids.lyra, label: "Lyra", initiative: 10, display_order: 2, pos_x: 6, pos_y: 0 },
      ])
      .select("id, label");
    for (const r of rangs ?? []) lignes[r.label] = r.id;
    await poserEtatAvecSource(client(gm), { campaignId, ligneId: lignes.Ogre!, etat: "grappled", source: { id: lignes.Ysolde!, label: "Ysolde" }, round: 1 });
  }, 120000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
    if (variantId) await admin.from("rulesets").delete().eq("id", variantId);
  });

  it("le test réussi ouvre la fenêtre de Lyra ; sa réaction le fait retomber, la prise tient", async () => {
    const r = await seDegagerALaTable(client(gm), { campaignId, combatId, userId: gm.id, participantId: lignes.Ogre!, locale: "fr" });
    if (!r.ok || !r.enAttente) throw new Error(`fenêtre attendue : ${JSON.stringify(r)}`);
    const { data: fenetre } = await admin.from("roll_windows").select("id, choices").eq("campaign_id", campaignId).order("created_at", { ascending: false }).limit(1).single();
    const choix = fenetre!.choices as { user_id: string; rule_key: string }[];
    const index = choix.findIndex((c) => c.rule_key === "bard-countercharm");
    expect(choix[index]).toMatchObject({ user_id: joueuseB.id });

    const reponse = await answerRollWindow(client(joueuseB), { windowId: fenetre!.id, index, use: true, callerId: joueuseB.id, locale: "fr" });
    if (!reponse.ok || !reponse.closed) throw new Error(`réponse : ${JSON.stringify(reponse)}`);
    const fin = await resumeRollWindow(client(gm), { windowId: fenetre!.id, campaignId, callerId: gm.id, locale: "fr" });
    if (fin.origin !== "table_monster_check") throw new Error(`reprise : ${JSON.stringify(fin)}`);
    expect(fin.result.faits.join(" ")).toContain("la prise tient");
    const { data: ogre } = await admin.from("combat_participants").select("conditions").eq("id", lignes.Ogre!).single();
    expect(ogre!.conditions).toEqual(["grappled"]);
  }, 180000);
});
