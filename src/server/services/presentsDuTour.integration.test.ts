import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import { getLegendsForWorld } from "../repos/blocks";
import { faitsDesPresents, presentsDuTour } from "./presentsDuTour";

/**
 * V4-21 — Contre la base réelle, avec le compte de qui mène sa partie solo : ce
 * que les simulations ne disent pas (la RLS sur la fiche et le journal, le
 * filtre `payload->>du_tour`, le bloc « Personnalité » écrit une seule fois).
 * Coût : un monde, deux tours, tout effacé à la fin.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

describe.skipIf(!hasCreds)("presentsDuTour (integration, base reelle)", () => {
  let admin: SupabaseClient;
  let client: SupabaseClient;
  let worldId: string;
  let base: Omit<Parameters<typeof presentsDuTour>[1], "eventId">;
  let odon: string;

  const cree = async (table: string, ligne: Record<string, unknown>): Promise<string> => {
    const { data, error } = await admin.from(table).insert(ligne).select("id").single();
    if (error || !data) throw new Error(`${table} : ${error?.message ?? "rien"}`);
    return (data as { id: string }).id;
  };
  const tour = (seq: number) => cree("session_events", { session_id: base.sessionId, seq, kind: "player_action", actor: "player", actor_user_id: base.callerId, payload: { __v: 1, facts: [base.text] } });

  beforeAll(async () => {
    admin = createSupabaseClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const gm = await getReusableTestAccount(admin, "gm");
    client = gm.client;
    const { data: officiel } = await admin.from("rulesets").select("id").eq("is_official_base", true).limit(1).single();
    worldId = await cree("worlds", { name: "Monde de test présents", slug: `integration-test-presents-${Date.now()}`, owner_id: gm.id });
    const campaignId = await cree("campaigns", { world_id: worldId, name: "Partie de test", ruleset_id: officiel!.id, mode: "solo" });
    const sessionId = await cree("sessions", { campaign_id: campaignId });
    const entite = (slug: string, name: string, kind: string) => cree("entities", { world_id: worldId, slug: `${slug}-${Date.now()}`, name, entity_kind: kind, created_by: gm.id });
    const lieu = await entite("lieu", "La taverne", "location");
    const pj = await entite("pj", "Perrin", "character");
    odon = await entite("odon", "Odon", "character");
    await cree("blocks", {
      entity_id: odon,
      block_type: "statblock",
      display: { label: "Fiche" },
      data: { __v: 1, size: "Medium", creature_type: "Humanoid", alignment: "", ac: { value: 10 }, hp: { value: 4, hit_dice: "1d8" }, speed: "30 ft.", abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, traits: [], actions: [], reactions: [], legendary_actions: [] },
      visibility_level: "gm",
      created_by: gm.id,
      display_order: 1000,
    });
    const { error } = await admin.from("scene_states").insert({
      campaign_id: campaignId,
      state: { __v: 4, locationId: lieu, present: [{ entityId: pj, zone: "engaged" }, { entityId: odon, zone: "near" }], time: { day: 1, hour: 19, minute: 0 }, lighting: "dim", activeCombatId: null, recentEvents: [], budgets: {}, sketches: [], weather: null },
      updated_by: gm.id,
    });
    if (error) throw new Error(error.message);
    base = { worldId, campaignId, sessionId, playerEntityId: pj, callerId: gm.id, text: "Je demande à Odon ce qu'il sait.", entre: false, sansRecit: false };
  }, 60_000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  it("écrit les faits, l'air et la façon de parler ; le tour raconté autrement redonne les mêmes", async () => {
    const premier = await tour(1);
    const r = await presentsDuTour(client as never, { ...base, eventId: premier });
    expect(r.faits[0]).toMatch(/^Odon .+, l'air .+ Sa façon de parler : /);
    expect(await faitsDesPresents(client as never, base.sessionId, premier)).toEqual(r.faits);

    const { data: scene } = await admin.from("scene_states").select("state").eq("campaign_id", base.campaignId).single();
    expect((scene!.state as { present: { entityId: string; disposition?: string }[] }).present.find((p) => p.entityId === odon)?.disposition).toBeTruthy();
    const { data: blocs } = await admin.from("blocks").select("data, visibility_level").eq("entity_id", odon).eq("block_type", "personality");
    expect(blocs).toHaveLength(1);
    expect(blocs![0]).toMatchObject({ visibility_level: "gm" });

    const second = await presentsDuTour(client as never, { ...base, eventId: await tour(50) });
    expect(second.faits[0]).toMatch(/^Odon /);
    // Déjà entendue : elle est sur la fiche, elle ne se redit pas.
    expect(second.faits[0]).not.toContain("Sa façon de parler");
  }, 60_000);

  it("V4-22 — un rendez-vous demandé s'inscrit à l'agenda ; les légendes se lisent sans la carte", async () => {
    const eventId = await tour(80);
    const r = await presentsDuTour(client as never, { ...base, text: "Odon, retrouvons-nous demain matin ici.", eventId });
    expect(r.faits.at(-1)).toMatch(/^Odon accepte le rendez-vous : La taverne, demain, à 9 heures\.$/);
    const { data: lignes } = await admin.from("life_agenda").select("who_entity_id, starts_at, proposal_id").eq("campaign_id", base.campaignId);
    expect(lignes).toHaveLength(1);
    expect(lignes![0]).toMatchObject({ who_entity_id: odon, starts_at: 2 * 24 + 9 });
    // Liée au tour : « Annuler ce tour » la retire par sa proposition.
    const { data: prop } = await admin.from("ai_proposals").select("session_event_id").eq("id", lignes![0]!.proposal_id).single();
    expect(prop!.session_event_id).toBe(eventId);

    expect(await getLegendsForWorld(client as never, worldId)).toBeNull();
    await cree("blocks", { entity_id: odon, block_type: "generated_world", display: { label: "Monde" }, data: { __v: 1, history: { presentYear: 800, legends: [["epidemic:300:b-1", 3, 0, null, null, 0]] } }, visibility_level: "gm", created_by: base.callerId, display_order: 3000 });
    expect(await getLegendsForWorld(client as never, worldId)).toEqual({ presentYear: 800, legends: [["epidemic:300:b-1", 3, 0, null, null, 0]] });
  }, 60_000);
});
