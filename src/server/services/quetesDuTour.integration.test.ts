import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { QuestBlockData } from "@/src/core/schemas/blocks/quest";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";

vi.mock("server-only", () => ({}));
const { playTurn } = await import("./turnLoop");
const { jouerApresTour } = await import("./apresTour");
const { cocherALaMain } = await import("./quetesDuTour");
const { undoLastSoloTurn } = await import("./turnUndo");

type Choix = Parameters<typeof playTurn>[1]["choice"];
type Reponse = Parameters<typeof jouerApresTour>[1]["reponseQuete"];

/**
 * V4-24 — Contre la base réelle, sans aucune IA : on parle à Odon, il offre sa
 * quête ; dire qu'on rend l'anneau ne coche rien, le lui donner coche l'étape ;
 * la dernière se coche à la main et la récompense tombe ; « Annuler ce tour »
 * défait les deux. Coût : un monde, quatre tours, tout effacé à la fin.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

describe.skipIf(!hasCreds)("quetesDuTour (integration, base reelle)", () => {
  let admin: SupabaseClient;
  let client: SupabaseClient<Database>;
  let worldId: string;
  let campaignId: string;
  let callerId: string;
  let pj: string;
  let odon: string;
  let quete: string;
  const slug = `integration-test-quetes-${Date.now()}`;

  const cree = async (table: string, ligne: Record<string, unknown>): Promise<string> => {
    const { data, error } = await admin.from(table).insert(ligne).select("id").single();
    if (error || !data) throw new Error(`${table} : ${error?.message ?? "rien"}`);
    return (data as { id: string }).id;
  };

  beforeAll(async () => {
    admin = createSupabaseClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const gm = await getReusableTestAccount(admin, "gm");
    client = gm.client as unknown as SupabaseClient<Database>;
    callerId = gm.id;
    const { data: officiel } = await admin.from("rulesets").select("id").eq("base_system", "dnd_srd_52").eq("is_official_base", true).limit(1).single();
    worldId = await cree("worlds", { name: "Monde de test quêtes", slug, owner_id: gm.id, default_ruleset_id: officiel!.id });
    campaignId = await cree("campaigns", { world_id: worldId, gm_user_id: gm.id, name: "Partie de test", ruleset_id: officiel!.id, mode: "solo" });
    const entite = (s: string, name: string, kind: string) => cree("entities", { world_id: worldId, slug: s, name, entity_kind: kind, created_by: gm.id });
    const bloc = (entity_id: string, block_type: string, data: unknown) => cree("blocks", { entity_id, block_type, display: { label: block_type }, data, visibility_level: "gm", created_by: gm.id, display_order: 1000 });
    const lieu = await entite("place", "La place du puits", "location");
    pj = await entite("perrin", "Perrin", "character");
    odon = await entite("odon", "Odon", "character");
    const page = await entite("quete", "L'anneau perdu", "event");
    await bloc(pj, "character", { __v: 1, species: { kind: "rule", key: "human" }, background: null, classes: [{ class: { kind: "rule", key: "rogue" }, level: 1, subclass: null }], abilities: { method: "manual", base: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, choices: {}, hp_method: "fixed", portrait_asset_id: null });
    await bloc(pj, "inventory", { __v: 1, items: [{ id: "anneau", qty: 1, equipped: false, attuned: false, container: null, label: "Anneau d'argent" }], containers: [], currency: { pp: 0, gp: 1, ep: 0, sp: 0, cp: 0 } });
    await bloc(odon, "statblock", { __v: 1, size: "Medium", creature_type: "Humanoid", alignment: "", ac: { value: 10 }, hp: { value: 4, hit_dice: "1d8" }, speed: "30 ft.", abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, traits: [], actions: [], reactions: [], legendary_actions: [] });
    quete = await bloc(page, "quest", {
      __v: 1,
      state: "not_started",
      giver: { kind: "entity", id: odon },
      objectives: [
        { id: "o1", text: "Rapporter l'anneau à Odon", done: false, check: { kind: "item_given", name: "Anneau d'argent", entity_id: odon } },
        { id: "o2", text: "Convaincre sa sœur de revenir", done: false },
      ],
      rewards: [{ id: "r1", text: "10 po", grant: { kind: "coins", coin: "gp", amount: 10 } }],
      prerequisites: [],
    } satisfies QuestBlockData);
    const { error } = await admin.from("scene_states").insert({
      campaign_id: campaignId,
      state: { __v: 4, locationId: lieu, present: [{ entityId: pj, zone: "engaged" }, { entityId: odon, zone: "near" }], time: { day: 1, hour: 11, minute: 0 }, lighting: "bright", activeCombatId: null, recentEvents: [], budgets: {}, sketches: [], weather: null },
      updated_by: gm.id,
    });
    if (error) throw new Error(error.message);
    const membre = await admin.from("campaign_characters").insert({ campaign_id: campaignId, user_id: gm.id, entity_id: pj });
    if (membre.error) throw new Error(membre.error.message);
  }, 60_000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  const jouer = async (text: string, choice: Choix = { kind: "free" }, reponseQuete: Reponse = null) => {
    const commun = { campaignId, world: { id: worldId, slug }, locale: "fr" as const, callerId, entityId: pj, text };
    const result = await playTurn(client, { ...commun, corrected: false, choice });
    if ("error" in result) throw new Error(`tour attendu : ${JSON.stringify(result)}`);
    const { data: seance } = await admin.from("sessions").select("id").eq("campaign_id", campaignId).single();
    await jouerApresTour(client, { ...commun, sessionId: (seance as { id: string }).id, result, eventId: result.record.eventId!, reponseQuete, aTerre: false, negociation: null, marchandage: null, indicesRemarques: [] });
    return result.record.facts.join("\n");
  };
  const lue = async (): Promise<QuestBlockData> => ((await admin.from("blocks").select("data").eq("id", quete).single()).data as { data: QuestBlockData }).data;
  const faites = async () => (await lue()).objectives.map((o) => o.done);
  const sac = async () => {
    const { data } = await admin.from("blocks").select("data").eq("entity_id", pj).eq("block_type", "inventory").single();
    const d = (data as { data: { items: { label?: string }[]; currency: { gp: number } } }).data;
    return { objets: d.items.map((i) => i.label), po: d.currency.gp };
  };

  it("de l'offre à la récompense, sans aucune IA, et l'annulation défait tout le dernier tour", async () => {
    expect(await jouer("« Bonjour Odon ! Comment vont les affaires ? »")).toMatch(/Odon confie une tâche au personnage, « .*anneau perdu.* »|Odon confie une tâche au personnage, « quest »/);
    await jouer("J'accepte la quête.", { kind: "free" }, { blockId: quete, decision: "accept" });
    expect((await lue()).state).toBe("in_progress");

    await jouer("je dis à Odon que je lui rends son anneau");
    expect(await faites()).toEqual([false, false]);
    expect(await cocherALaMain(client, { campaignId, callerId, blockId: quete, objectiveId: "o1" })).toEqual({ ok: false, raison: "verifiee_par_le_moteur" });

    expect(await jouer("je donne l'anneau à Odon", { kind: "trade", direction: "give", entryId: "anneau", targetId: `entity:${odon}` })).toMatch(/Étape accomplie/);
    expect(await faites()).toEqual([true, false]);
    expect(await sac()).toEqual({ objets: [], po: 1 });

    const autre = await getReusableTestAccount(admin, "player");
    expect(await cocherALaMain(autre.client as unknown as SupabaseClient<Database>, { campaignId, callerId: autre.id, blockId: quete, objectiveId: "o2" })).toMatchObject({ ok: false });
    expect(await cocherALaMain(client, { campaignId, callerId, blockId: quete, objectiveId: "o2" })).toMatchObject({ ok: true, reussie: true });
    expect((await lue()).state).toBe("succeeded");
    expect(await sac()).toEqual({ objets: [], po: 11 });

    expect(await undoLastSoloTurn(client, { campaignId, callerId })).toMatchObject({ ok: true });
    expect((await lue()).state).toBe("in_progress");
    expect(await faites()).toEqual([false, false]);
    expect(await sac()).toEqual({ objets: ["Anneau d'argent"], po: 1 });
  }, 120_000);
});
