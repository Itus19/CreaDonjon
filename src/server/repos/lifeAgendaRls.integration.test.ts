import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import { cleanupCreated } from "../testUtils/cleanupCreated";

/**
 * V3.2-32 — La RLS de l'agenda (`life_agenda`), contre la vraie base, avec le
 * groupe fixe de comptes (docs/TESTS.md §2) : un secret du MJ. Une joueuse ou
 * une personne hors de la partie n'y lit, n'écrit ni ne supprime rien ; le MJ
 * du monde et le MJ de la partie, si. Les contraintes refusent un rendez-vous
 * sans lieu ou de plus d'une journée, et une ligne qui vise deux personnes.
 *
 * Se saute sans clés Supabase. Coût (docs/QUOTAS.md T1) : quatre connexions
 * de comptes réutilisés, une quinzaine de requêtes ; le monde est supprimé.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

describe.skipIf(!hasCreds)("RLS de l'agenda (intégration, base réelle)", () => {
  let admin: SupabaseClient;
  let owner: SupabaseClient;
  let gm: SupabaseClient;
  let player: SupabaseClient;
  let outsider: SupabaseClient;
  const ids: Record<string, string> = {};
  let worldId: string;
  let campaignId: string;
  let npcId: string;
  let placeId: string;

  beforeAll(async () => {
    admin = createSupabaseClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const comptes = await Promise.all((["owner", "gm", "player", "outsider"] as const).map(async (role) => [role, await getReusableTestAccount(admin, role)] as const));
    for (const [role, compte] of comptes) ids[role] = compte.id;
    const client = (role: string) => comptes.find(([r]) => r === role)![1].client;
    owner = client("owner");
    gm = client("gm");
    player = client("player");
    outsider = client("outsider");

    const { data: world, error: e1 } = await admin.from("worlds").insert({ name: "Monde de test agenda", slug: `integration-test-agenda-${Date.now()}`, owner_id: ids.owner }).select("id").single();
    if (e1 || !world) throw new Error(e1?.message ?? "création du monde échouée");
    worldId = world.id;
    const { data: official, error: e2 } = await admin.from("rulesets").select("id").eq("is_official_base", true).limit(1).single();
    if (e2 || !official) throw new Error(e2?.message ?? "aucun ruleset officiel");
    const { data: campaign, error: e3 } = await admin.from("campaigns").insert({ world_id: worldId, name: "Partie de test agenda", ruleset_id: official.id, mode: "campaign" }).select("id").single();
    if (e3 || !campaign) throw new Error(e3?.message ?? "création de la partie échouée");
    campaignId = campaign.id;
    const { error: e4 } = await admin.from("campaign_members").insert([
      { campaign_id: campaignId, user_id: ids.gm, role: "gm" },
      { campaign_id: campaignId, user_id: ids.player, role: "player" },
    ]);
    if (e4) throw new Error(e4.message);
    const { data: entites, error: e5 } = await admin
      .from("entities")
      .insert([
        { world_id: worldId, slug: "mabelle", name: "Mabelle", entity_kind: "character", created_by: ids.owner },
        { world_id: worldId, slug: "marche", name: "Le marché", entity_kind: "location", created_by: ids.owner },
      ])
      .select("id, slug");
    if (e5 || !entites) throw new Error(e5?.message ?? "création des entités échouée");
    npcId = entites.find((e) => e.slug === "mabelle")!.id;
    placeId = entites.find((e) => e.slug === "marche")!.id;
    const { error: e6 } = await admin.from("life_agenda").insert({ campaign_id: campaignId, who_entity_id: npcId, kind: "agenda", place_entity_id: placeId, starts_at: 270, ends_at: 273, reason: "marché", source: "gm" });
    if (e6) throw new Error(e6.message);
  });

  afterAll(async () => {
    if (worldId) await cleanupCreated(admin, { worldIds: [worldId] });
  });

  const lu = async (client: SupabaseClient) => (await client.from("life_agenda").select("id").eq("campaign_id", campaignId)).data ?? [];
  const ligne = (extra: Record<string, unknown> = {}) => ({ campaign_id: campaignId, who_entity_id: npcId, kind: "agenda", place_entity_id: placeId, starts_at: 300, ends_at: 302, reason: "rendez-vous", source: "gm", ...extra });

  it("une joueuse et une personne hors de la partie ne lisent rien ; le MJ du monde et celui de la partie, si", async () => {
    expect(await lu(player)).toEqual([]);
    expect(await lu(outsider)).toEqual([]);
    expect(await lu(owner)).toHaveLength(1);
    expect(await lu(gm)).toHaveLength(1);
  });

  it("une joueuse n'y écrit ni n'y supprime rien", async () => {
    expect((await player.from("life_agenda").insert(ligne())).error).not.toBeNull();
    expect((await player.from("life_agenda").delete().eq("campaign_id", campaignId).select("id")).data ?? []).toEqual([]);
    expect((await admin.from("life_agenda").select("id").eq("campaign_id", campaignId)).data).toHaveLength(1);
  });

  it("le MJ de la partie y note un rendez-vous ; les contraintes refusent les lignes absurdes", async () => {
    expect((await gm.from("life_agenda").insert(ligne())).error).toBeNull();
    expect((await gm.from("life_agenda").insert(ligne({ place_entity_id: null }))).error).not.toBeNull();
    expect((await gm.from("life_agenda").insert(ligne({ ends_at: 340 }))).error).not.toBeNull();
    expect((await gm.from("life_agenda").insert(ligne({ who_seed: 42 }))).error).not.toBeNull();
    expect((await gm.from("life_agenda").insert(ligne({ kind: "prison", place_entity_id: null, ends_at: null, reason: "vol" }))).error).toBeNull();
  });
});
