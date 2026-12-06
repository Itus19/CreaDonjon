import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import type { Database, Json } from "@/src/types/database";
import { defaultBlockData } from "@/src/core/schemas/blocks/registry";
import { emptyScene } from "@/src/core/rules/scene";
import { startSoloGameWorld } from "./worldExport";
import { laisserPasserLesAnnees } from "./soloAnnees";

/**
 * V3.2-158 (ADR 0135) — sur la vraie base : vingt-cinq ans passent dans la
 * partie A. Le très vieux Borin (400 ans, humain : quarante chances sur cent
 * de mourir chaque année) y meurt ; dans la partie B, lancée depuis la même
 * source, et dans la source elle-même, il vit toujours et sa page n'a pas
 * changé. Coût (docs/QUOTAS.md T2) : deux copies d'un monde de deux fiches,
 * une absence (une trentaine de requêtes), puis leur suppression.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

describe.skipIf(!hasCreds)("les années qui passent ne touchent que le monde de leur partie (integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: { id: string; client: SupabaseClient };
  let sourceId = "";
  const copies: string[] = [];

  async function nettoyerMonde(worldId: string) {
    const { data: fiches } = await admin.from("entities").select("id").eq("world_id", worldId);
    if (fiches?.length) {
      await admin.from("entity_runtime_state").delete().in("entity_id", fiches.map((f) => f.id));
      await admin.from("blocks").delete().in("entity_id", fiches.map((f) => f.id));
    }
    await admin.from("worlds").delete().eq("id", worldId);
  }

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    gm = await getReusableTestAccount(admin, "gm");
    const { data: officiel } = await admin.from("rulesets").select("id").eq("is_official_base", true).limit(1).single();
    const { data: monde, error } = await admin
      .from("worlds")
      .insert({ name: "Monde source (test des années)", slug: `integration-test-annees-${Date.now()}`, owner_id: gm.id, default_ruleset_id: officiel!.id })
      .select("id")
      .single();
    if (error || !monde) throw new Error(error?.message ?? "creation monde echouee");
    sourceId = monde.id;
    const { data: fiches } = await admin
      .from("entities")
      .insert([
        { world_id: sourceId, slug: "borin", name: "Borin", entity_kind: "character", created_by: gm.id },
        { world_id: sourceId, slug: "vellmar", name: "Vellmar", entity_kind: "location", created_by: gm.id },
      ])
      .select("id, slug");
    const borin = fiches!.find((f) => f.slug === "borin")!.id;
    await admin.from("blocks").insert([
      { entity_id: borin, block_type: "character", data: { ...(defaultBlockData("character") as Record<string, unknown>), age: 400 } as Json, display: {}, display_order: 0, visibility_level: "public", created_by: gm.id },
      { entity_id: borin, block_type: "text", data: defaultBlockData("text") as Json, display: {}, display_order: 1000, visibility_level: "public", created_by: gm.id },
    ]);
  });

  afterAll(async () => {
    for (const c of copies) await nettoyerMonde(c);
    if (sourceId) await nettoyerMonde(sourceId);
  });

  it("Borin meurt dans la partie A, et vit toujours dans la partie B et dans la source", async () => {
    const client = gm.client as SupabaseClient<Database>;
    const a = await startSoloGameWorld(client, { sourceWorldId: sourceId, ownerId: gm.id, name: "Partie A (années)", worldSeed: 3 });
    copies.push(a.world.id);
    const b = await startSoloGameWorld(client, { sourceWorldId: sourceId, ownerId: gm.id, name: "Partie B (années)", worldSeed: 3 });
    copies.push(b.world.id);
    const borinDe = async (worldId: string) => (await admin.from("entities").select("id").eq("world_id", worldId).eq("name", "Borin").single()).data!.id;
    const segments = async (entityId: string) => JSON.stringify((await admin.from("blocks").select("data").eq("entity_id", entityId).eq("block_type", "text").single()).data?.data);
    const [borinA, borinB, borinSource] = await Promise.all([borinDe(a.world.id), borinDe(b.world.id), borinDe(sourceId)]);
    const avantB = await segments(borinB);
    const avantSource = await segments(borinSource);

    const scene = { ...emptyScene((await admin.from("entities").select("id").eq("world_id", a.world.id).eq("name", "Vellmar").single()).data!.id), releve: true as const };
    const apres = await laisserPasserLesAnnees(client, { campaignId: a.campaign.id, worldId: a.world.id, userId: gm.id, defuntId: "00000000-0000-0000-0000-000000000000", mois: 300, scene, epargnes: [] });
    expect(apres.time.day).toBeGreaterThan(scene.time.day);

    // Partie A : mort dans la partie, et dit sur sa page.
    const { data: etatA } = await admin.from("entity_runtime_state").select("state").eq("entity_id", borinA).eq("campaign_id", a.campaign.id).single();
    expect((etatA?.state as { death_saves: { fail: number } }).death_saves.fail).toBe(3);
    expect(await segments(borinA)).toContain("Est décédé·e");

    // Partie B et source : rien n'a bougé.
    const { count: etatsB } = await admin.from("entity_runtime_state").select("id", { count: "exact", head: true }).in("entity_id", [borinB, borinSource]);
    expect(etatsB).toBe(0);
    expect(await segments(borinB)).toBe(avantB);
    expect(await segments(borinSource)).toBe(avantSource);
  });
});
