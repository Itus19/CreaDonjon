import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import type { Database, Json } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { defaultBlockData } from "@/src/core/schemas/blocks/registry";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { climateOf, DEFAULT_WORLD_CLIMATE } from "@/src/core/weather/climate";
import { rangerLaRecolte, tenterUneRecolte } from "./recolte";

/**
 * V4-76 — sur la vraie base, avec les droits de la personne qui joue : une
 * récolte au bois remplit le sac et fait naître la page de l'espèce ; la
 * seconde n'en crée pas d'autre ; une espèce inconnue ne laisse sa clé que
 * dans le secret. Coût (docs/QUOTAS.md T2) : un monde de deux fiches, une
 * trentaine de requêtes, puis leur suppression.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

describe.skipIf(!hasCreds)("V4-76 — la récolte s'écrit au sac et au wiki (integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let client: SupabaseClient<Database>;
  let userId = "";
  let worldId = "";
  let campaignId = "";
  let pj = "";
  let bois = "";

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const gm = await getReusableTestAccount(admin, "gm");
    client = gm.client as SupabaseClient<Database>;
    userId = gm.id;
    const { data: officiel } = await admin.from("rulesets").select("id").eq("is_official_base", true).limit(1).single();
    const { data: monde, error } = await admin.from("worlds").insert({ name: "Monde de la récolte (test)", slug: `integration-test-recolte-${Date.now()}`, owner_id: gm.id, default_ruleset_id: officiel!.id }).select("id").single();
    if (error || !monde) throw new Error(error?.message ?? "creation monde echouee");
    worldId = monde.id;
    const { data: campagne, error: e2 } = await admin.from("campaigns").insert({ world_id: worldId, name: "Partie de la récolte (test)", mode: "solo", ruleset_id: officiel!.id, table_settings: { world_seed: 42 } }).select("id").single();
    if (e2 || !campagne) throw new Error(e2?.message ?? "creation campagne echouee");
    campaignId = campagne.id;
    await admin.from("campaign_members").upsert({ campaign_id: campaignId, user_id: gm.id, role: "gm" });
    const { data: fiches, error: e3 } = await admin
      .from("entities")
      .insert([
        { world_id: worldId, slug: "lia", name: "Lia", entity_kind: "character", created_by: gm.id },
        { world_id: worldId, slug: "bois-de-sorbe", name: "Le bois de Sorbe", entity_kind: "location", created_by: gm.id },
      ])
      .select("id, slug");
    if (e3 || !fiches) throw new Error(e3?.message ?? "creation fiches echouee");
    pj = fiches.find((f) => f.slug === "lia")!.id;
    bois = fiches.find((f) => f.slug === "bois-de-sorbe")!.id;
    const { error: e4 } = await admin.from("blocks").insert({ entity_id: pj, block_type: "inventory", data: defaultBlockData("inventory") as Json, display: {}, display_order: 0, visibility_level: "public", created_by: gm.id });
    if (e4) throw new Error(e4.message);
  });

  afterAll(async () => {
    if (!worldId) return;
    const { data: fiches } = await admin.from("entities").select("id").eq("world_id", worldId);
    if (fiches?.length) {
      await admin.from("entity_runtime_state").delete().in("entity_id", fiches.map((f) => f.id));
      await admin.from("blocks").delete().in("entity_id", fiches.map((f) => f.id));
    }
    if (campaignId) await admin.from("campaigns").delete().eq("id", campaignId);
    const { error } = await admin.from("worlds").delete().eq("id", worldId);
    if (error) throw new Error(`monde de test ${worldId} non supprimé : ${error.message}`);
  });

  it("une page par espèce, une ligne par trouvaille, et le secret d'une plante inconnue à part", async () => {
    const calendrier = { ...DEFAULT_CALENDAR, currentDate: { year: 10, month: 7, day: 1, precision: "day" as const, end: null, label: null } };
    const scene: SceneState = { ...emptyScene(bois), time: { day: 1, hour: 10, minute: 0 } };
    const contexte = { climate: climateOf({ biome: "taiga" }, DEFAULT_WORLD_CLIMATE), seed: 5, calendar: calendrier, roomBlocks: [], buildingHint: false, elevationM: null, biome: "taiga" as const };
    const recolte = await tenterUneRecolte(client, { scene, texte: "Je cueille des baies", worldId, campaignId, contexte, motsDuLieu: "Le bois de Sorbe", jetDeSurvie: () => 30, modSagesse: 2 });
    const reconnue = recolte!.heure!.trouvailles.find((t) => t.known)!;
    const inconnue = { key: "atropa_belladonna", kind: "plant" as const, family: "fruits" as const, name: "Belladone", signs: "baies noires et luisantes", known: false, edible: false, weight: 1, portions: 2, kg: 0.5, nom: "Baies noires et luisantes" };
    const ranger = (trouvailles: Parameters<typeof rangerLaRecolte>[1]["trouvailles"]) =>
      rangerLaRecolte(client, { worldId, campaignId, entityId: pj, userId, scene, calendrier, trouvailles, mange: new Map() });

    expect(await ranger([reconnue, inconnue])).toEqual([]);
    expect(await ranger([reconnue])).toEqual([]);

    const { data: pages } = await admin.from("entities").select("id, name, blocks(block_type, data)").eq("world_id", worldId).not("id", "in", `(${pj},${bois})`);
    expect(pages!.map((p) => p.name)).toEqual([reconnue.nom]);
    expect(pages![0]!.blocks).toEqual([{ block_type: "species", data: expect.objectContaining({ key: reconnue.key, finds: [expect.objectContaining({ name: "Le bois de Sorbe" })] }) }]);
    const { data: vues } = await admin.from("entity_discoveries").select("detail_level").eq("entity_id", pages![0]!.id).eq("campaign_id", campaignId);
    expect(vues).toEqual([{ detail_level: "known" }]);

    const { data: lieu } = await client.from("blocks").select("data").eq("entity_id", bois).eq("block_type", "place_finds").single();
    expect((lieu!.data as { entries: { name: string; page: unknown }[] }).entries.map((e) => [e.name, e.page !== null])).toEqual([[reconnue.nom, true], [inconnue.nom, false]]);

    const { data: sac } = await client.from("blocks").select("data").eq("entity_id", pj).eq("block_type", "inventory").single();
    const items = (sac!.data as { items: { id: string; qty: number; wild: { known: boolean } }[] }).items;
    expect(items.map((i) => i.qty).sort()).toEqual([2, reconnue.portions * 2].sort());
    expect(JSON.stringify([sac, lieu])).not.toMatch(/bella/i);
    const { data: secret } = await admin.from("inventory_item_secrets").select("secret").eq("entity_id", pj).eq("item_id", items.find((i) => !i.wild.known)!.id).single();
    expect(secret!.secret).toMatchObject({ species: "atropa_belladonna" });
  });
});
