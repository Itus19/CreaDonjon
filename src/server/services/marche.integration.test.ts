import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { petiteCarte } from "@/src/core/worldgen/azgaar/petiteCarte";
import { azgaarFileToWorldExport } from "@/src/core/worldgen/azgaar/toWorldExport";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import type { PriceListBlockData } from "@/src/core/schemas/blocks/priceList";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import { cleanupCreated } from "../testUtils/cleanupCreated";
import { getPlayerEntityDetail } from "./playerEntityDetail";
import { carteDuLieuPourLecteur, getPublicEntityDetail } from "./publicShare";
import { importWorld } from "./worldExport";

/**
 * V4-85 — sur la vraie base : la même carte d'auberge, dans une ville minière
 * de montagne et dans une ville de marais. La personne qui possède le monde
 * lit deux prix ; une joueuse, à qui la carte du monde est fermée, lit les
 * prix de base, même après que le calcul a été gardé en mémoire.
 *
 * Coût (docs/QUOTAS.md T1-T2) : un import de la petite carte, deux fiches,
 * huit lectures de page, puis la suppression du monde.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

const CARTE: PriceListBlockData = {
  __v: 1,
  wealth: null,
  seed: null,
  offers: [
    { id: "lodging-1", label: "Une nuit", group: "lodging", price: { amount: 5, coin: "sp" } },
    { id: "mains-1", label: "Truite grillée", group: "mains", price: { amount: 4, coin: "sp" }, family: "fish" },
    { id: "other-1", label: "Épée longue", group: "other", price: { amount: 15, coin: "gp" }, rule_key: "longsword" },
  ],
};

describe.skipIf(!hasCreds)("la carte d'un lieu au prix de sa ville (integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: { id: string; client: SupabaseClient };
  let player: { id: string; client: SupabaseClient };
  let outsider: { id: string; client: SupabaseClient };
  let worldId: string;

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    gm = await getReusableTestAccount(admin, "gm");
    player = await getReusableTestAccount(admin, "player");
    outsider = await getReusableTestAccount(admin, "outsider");

    const carte = azgaarFileToWorldExport(petiteCarte()).data;
    const bloc = carte.blocks.find((b) => b.blockType === "generated_world")!;
    const data = bloc.data as GeneratedWorldBlockData;
    // V4-285 : les pages des villes vivent dans leur bloc, à côté de la carte.
    const [mine, marais] = (carte.blocks.find((b) => b.blockType === "world_pages")!.data as GeneratedWorldBlockData).places.map((p) => p.siteId);
    const sites = data.world.sites.map((s) => {
      if (s.id === mine) return { ...s, settlement: { ...s.settlement, biome: "temperate_deciduous_forest" as const, climate: { elevation_m: 2_600 } } };
      if (s.id === marais) return { ...s, settlement: { ...s.settlement, biome: "wetland" as const, climate: { elevation_m: 50 } } };
      return { ...s, settlement: { ...s.settlement, biome: "wetland" as const, climate: { elevation_m: 50 } } };
    });
    const links = data.world.links.map((l) => ({ ...l, distanceKm: 400 }));
    const avec = { ...data, world: { ...data.world, sites, links } };
    const { world, campaign } = await importWorld(gm.client as SupabaseClient<Database>, { ownerId: gm.id, mode: "campaign", data: { ...carte, blocks: carte.blocks.map((b) => (b === bloc ? { ...b, data: avec } : b)) } });
    worldId = world.id;
    const { error } = await admin.from("campaign_members").insert({ campaign_id: campaign.id, user_id: player.id, role: "player" });
    if (error) throw new Error(error.message);

    // Les pages des villes, telles que l'import les a remappées.
    const { data: ligne, error: lecture } = await admin.from("blocks").select("data, entities!inner(world_id)").eq("block_type", "world_pages").eq("entities.world_id", worldId).single();
    if (lecture) throw new Error(lecture.message);
    const places = (ligne.data as unknown as GeneratedWorldBlockData).places;
    for (const [slug, siteId] of [["auberge-mine", mine], ["auberge-marais", marais]] as const) {
      const ville = places.find((p) => p.siteId === siteId)!.entity.id;
      const { data: fiche, error: e1 } = await admin.from("entities").insert({ world_id: worldId, slug, name: slug, entity_kind: "location", created_by: gm.id }).select("id").single();
      if (e1) throw new Error(e1.message);
      const { error: e2 } = await admin.from("relations").insert({ world_id: worldId, source_entity_id: fiche.id, target_entity_id: ville, relation_type: "part_of" });
      if (e2) throw new Error(e2.message);
      const { error: e3 } = await admin.from("blocks").insert({ entity_id: fiche.id, block_type: "price_list", display: { label: "Carte et tarifs", layout: "table" }, visibility_level: "public", created_by: gm.id, data: CARTE as unknown as Json });
      if (e3) throw new Error(e3.message);
    }
  }, 60_000);

  afterAll(async () => {
    if (worldId) await cleanupCreated(admin, { worldIds: [worldId] });
  });

  const offres = async (qui: { id: string; client: SupabaseClient }, entitySlug: string) => {
    const detail = await getPlayerEntityDetail(qui.client as SupabaseClient<Database>, { worldId, entitySlug, userId: qui.id });
    return (detail!.blocks.find((b) => b.blockType === "price_list")!.data as unknown as PriceListBlockData).offers;
  };

  it("la même épée coûte plus cher loin de la mine, et la nuit le même prix", async () => {
    const mine = await offres(gm, "auberge-mine");
    const marais = await offres(gm, "auberge-marais");
    expect(mine.find((o) => o.id === "other-1")?.price).toEqual({ amount: 75, coin: "sp" });
    expect(marais.find((o) => o.id === "other-1")?.price).toEqual({ amount: 23, coin: "gp" });
    expect(marais.find((o) => o.id === "mains-1")?.price).toEqual({ amount: 2, coin: "sp" });
    for (const c of [mine, marais]) expect(c.find((o) => o.id === "lodging-1")?.price).toEqual({ amount: 5, coin: "sp" });
  });

  it("une joueuse lit les mêmes prix que le MJ, sans que la carte du monde lui soit ouverte", async () => {
    for (const slug of ["auberge-mine", "auberge-marais"]) expect(await offres(player, slug)).toEqual(await offres(gm, slug));
    const { data } = await player.client.from("blocks").select("id, entities!inner(world_id)").eq("block_type", "generated_world").eq("entities.world_id", worldId);
    expect(data).toEqual([]);
  });

  it("un lien de partage montre les mêmes prix", async () => {
    const { error } = await admin.from("entities").update({ is_public: true }).eq("world_id", worldId).eq("slug", "auberge-marais");
    if (error) throw new Error(error.message);
    const detail = await getPublicEntityDetail(worldId, "auberge-marais");
    expect((detail!.blocks.find((b) => b.blockType === "price_list")!.data as unknown as PriceListBlockData).offers).toEqual(await offres(gm, "auberge-marais"));
  });

  it("un compte d'un autre monde ne tire aucun prix de ce lieu", async () => {
    const { data: lieu, error } = await admin.from("entities").select("id").eq("world_id", worldId).eq("slug", "auberge-mine").single();
    if (error) throw new Error(error.message);
    const carte = CARTE as unknown as Json;
    expect(await carteDuLieuPourLecteur(outsider.client as SupabaseClient<Database>, lieu.id, carte)).toEqual(CARTE);
    expect(await carteDuLieuPourLecteur(player.client as SupabaseClient<Database>, lieu.id, carte)).not.toEqual(CARTE);
  });
});
