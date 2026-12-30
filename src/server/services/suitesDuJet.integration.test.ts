import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";

vi.mock("server-only", () => ({}));
const { proposeIntentRequest } = await import("./turnIntent");
const { playEncashedTurn } = await import("./turnLoop");
const { jouerLesSuitesDuJet } = await import("./suitesDuJet");
const { faitsDesSuites } = await import("./suitesAuJournal");
const { faitsDesPresents } = await import("./presentsDuTour");
const { undoLastSoloTurn } = await import("./turnUndo");
const { listFacetDiscoveries } = await import("../repos/entityFacetDiscoveries");
const { listSessionEvents } = await import("../repos/sessions");

/**
 * V4-242 — Contre la base réelle : une fouille au dé, de la demande posée au
 * jet encaissé, révèle le piège de la pièce ; le journal garde ce fait et ce
 * que la personne présente a fait, une fois chacun ; « Annuler ce tour » retire
 * la découverte. Coût : un monde, un tour, tout effacé à la fin.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

describe.skipIf(!hasCreds)("suitesDuJet (integration, base reelle)", () => {
  let admin: SupabaseClient;
  let client: SupabaseClient<Database>;
  let worldId: string;
  let campaignId: string;
  let callerId: string;
  let lieu: string;
  let pj: string;
  const slug = `integration-test-suites-${Date.now()}`;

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
    worldId = await cree("worlds", { name: "Monde de test suites", slug, owner_id: gm.id, default_ruleset_id: officiel!.id });
    campaignId = await cree("campaigns", { world_id: worldId, gm_user_id: gm.id, name: "Partie de test", ruleset_id: officiel!.id, mode: "solo" });
    const entite = (s: string, name: string, kind: string) => cree("entities", { world_id: worldId, slug: s, name, entity_kind: kind, created_by: gm.id });
    const bloc = (entity_id: string, block_type: string, data: unknown) => cree("blocks", { entity_id, block_type, display: { label: block_type }, data, visibility_level: "gm", created_by: gm.id, display_order: 1000 });
    lieu = await entite("salle", "La salle du trésor", "location");
    pj = await entite("perrin", "Perrin", "character");
    const odon = await entite("odon", "Odon", "character");
    await bloc(lieu, "traps", { __v: 1, traps: [{ id: "fosse", cle: "hidden-pit", palier: 1, piece: null, objet: null, etat: "arme", declenchements: 0 }] });
    await bloc(pj, "character", { __v: 1, species: { kind: "rule", key: "human" }, background: null, classes: [{ class: { kind: "rule", key: "rogue" }, level: 1, subclass: null }], abilities: { method: "manual", base: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, choices: {}, hp_method: "fixed", portrait_asset_id: null });
    await bloc(odon, "statblock", { __v: 1, size: "Medium", creature_type: "Humanoid", alignment: "", ac: { value: 10 }, hp: { value: 4, hit_dice: "1d8" }, speed: "30 ft.", abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, traits: [], actions: [], reactions: [], legendary_actions: [] });
    const { error } = await admin.from("scene_states").insert({
      campaign_id: campaignId,
      state: { __v: 4, locationId: lieu, present: [{ entityId: pj, zone: "engaged" }, { entityId: odon, zone: "near" }], time: { day: 1, hour: 11, minute: 0 }, lighting: "bright", activeCombatId: null, recentEvents: [], budgets: {}, sketches: [], weather: null },
      updated_by: gm.id,
    });
    if (error) throw new Error(error.message);
  }, 60_000);

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  const connues = async () => [...((await listFacetDiscoveries(client, { campaignId, entityIds: [lieu], userId: callerId })).get(lieu) ?? [])].filter((f) => f.startsWith("trap:"));

  it("une fouille réussie au dé révèle le piège, une seule fois au journal, et l'annulation l'oublie", async () => {
    const commun = { entityId: pj, campaignId, callerId, world: { id: worldId, slug }, locale: "fr" as const };
    const pose = await proposeIntentRequest(client, { ...commun, text: "je fouille toute la pièce", corrected: false, choice: { kind: "skill_check", actionId: "perception", targetId: null, advantage: "normal", dc: 12 } });
    if ("error" in pose || pose.kind !== "pending") throw new Error(`demande attendue : ${JSON.stringify(pose)}`);
    expect(await connues()).toEqual([]);

    const encaisse = await playEncashedTurn(client, { ...commun, natural: 19, origin: "a_la_main" });
    if ("error" in encaisse || "window" in encaisse) throw new Error(`tour attendu : ${JSON.stringify(encaisse)}`);
    expect(await connues()).toEqual([]);

    const tour = await jouerLesSuitesDuJet(client, encaisse, { campaignId, world: commun.world, locale: "fr", callerId, entityId: pj, sansRecit: false });
    expect(tour.record.facts.join("\n")).toMatch(/Indices découverts sur La salle du trésor : piège/);
    expect((await connues()).length).toBeGreaterThan(0);

    // Le récit demandé après le dé relit les mêmes faits.
    const { data: seance } = await admin.from("sessions").select("id").eq("campaign_id", campaignId).single();
    const sessionId = (seance as { id: string }).id;
    const eventId = tour.record.eventId!;
    const suites = await faitsDesSuites(client, sessionId, eventId);
    expect(suites.join("\n")).toMatch(/piège/);
    const presents = await faitsDesPresents(client, sessionId, eventId);
    // V4-303 : ce que le monde a fait du tour (le temps passé) se garde avec elles ; la réponse le porte dans ses changements.
    const [duMonde, ...desSuites] = suites;
    expect(duMonde).toMatch(/^Le personnage fouille toute la pièce : \d+ minutes?\.$/);
    expect(tour.changes).toContain(duMonde);
    expect(tour.record.facts.slice(-presents.length - desSuites.length)).toEqual([...desSuites, ...presents]);
    const applications = (await listSessionEvents(client, sessionId)).filter((e) => ["suites", "presents"].includes(String((e.payload as { source?: unknown } | null)?.source)));
    expect(applications.filter((e) => (e.payload as { source?: unknown }).source === "suites")).toHaveLength(1);

    expect(await undoLastSoloTurn(client, { campaignId, callerId })).toMatchObject({ ok: true });
    expect(await connues()).toEqual([]);
  }, 60_000);
});
