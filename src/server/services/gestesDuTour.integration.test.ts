import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import { getSceneState } from "../repos/sceneStates";
import { listAttitudeEvents } from "../repos/psyche";
import { souvenirsVusParLui } from "@/src/core/psyche/aveux";
import { retenirLesGestes } from "./gestesDuTour";
import { undoLastSoloTurn } from "./turnUndo";

/**
 * V4-23 — Contre la base réelle, avec le compte de qui mène sa partie solo : le
 * souvenir et le haut fait passent la RLS, « Ce qui a changé son attitude » les
 * montre, et « Annuler ce tour » les retire. Coût : un monde, deux tours, tout
 * effacé à la fin.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

describe.skipIf(!hasCreds)("gestesDuTour (integration, base reelle)", () => {
  let admin: SupabaseClient;
  let client: SupabaseClient;
  let worldId: string;
  let base: { campaignId: string; sessionId: string; callerId: string; worldId: string; pcEntityId: string };
  let odon: string;

  const cree = async (table: string, ligne: Record<string, unknown>): Promise<string> => {
    const { data, error } = await admin.from(table).insert(ligne).select("id").single();
    if (error || !data) throw new Error(`${table} : ${error?.message ?? "rien"}`);
    return (data as { id: string }).id;
  };
  const tour = (seq: number, text: string) => cree("session_events", { session_id: base.sessionId, seq, kind: "player_action", actor: "player", actor_user_id: base.callerId, payload: { __v: 1, intent: { text } } });

  beforeAll(async () => {
    admin = createSupabaseClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const gm = await getReusableTestAccount(admin, "gm");
    client = gm.client;
    const { data: officiel } = await admin.from("rulesets").select("id").eq("is_official_base", true).limit(1).single();
    worldId = await cree("worlds", { name: "Monde de test gestes", slug: `integration-test-gestes-${Date.now()}`, owner_id: gm.id });
    const campaignId = await cree("campaigns", { world_id: worldId, gm_user_id: gm.id, name: "Partie de test", ruleset_id: officiel!.id, mode: "solo" });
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
    base = { worldId, campaignId, sessionId, pcEntityId: pj, callerId: gm.id };
  }, 60_000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  const jouer = async (seq: number, phrase: string) => {
    const scene = (await getSceneState(client as never, base.campaignId))!;
    const { sessionId: _s, ...reste } = base;
    void _s;
    return (await retenirLesGestes(client as never, { ...reste, sessionEventId: await tour(seq, phrase), pcName: "Perrin", scene, phrase, detail: {}, soins: [] })).gestes;
  };
  const causes = async () => souvenirsVusParLui(await listAttitudeEvents(client as never, { campaignId: base.campaignId, sourceEntityId: odon, targetEntityId: base.pcEntityId })).map((x) => x.texte);

  it("« je lui rends sa bourse », puis « je lui fais honte » : chacun sa cause, que l'annulation retire", async () => {
    expect(await jouer(1, "je lui rends sa bourse")).toBe(1);
    expect(await jouer(50, "j'humilie Odon")).toBe(1);
    expect((await causes()).sort()).toEqual(["Tu lui as fait honte devant tout le monde.", "Tu lui as rendu sa bourse."]);
    const { data: actes } = await admin.from("pc_deeds").select("kind, origin, witness_ids").eq("campaign_id", base.campaignId);
    expect(actes).toEqual([{ kind: "humiliation", origin: "engine", witness_ids: [odon] }]);

    expect(await undoLastSoloTurn(client as never, { campaignId: base.campaignId, callerId: base.callerId })).toMatchObject({ ok: true, reverted: { deeds: 1 } });
    expect(await causes()).toEqual(["Tu lui as rendu sa bourse."]);
    const { data: reste } = await admin.from("pc_deeds").select("id").eq("campaign_id", base.campaignId);
    expect(reste).toEqual([]);
  }, 60_000);
});
