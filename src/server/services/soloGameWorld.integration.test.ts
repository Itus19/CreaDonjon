import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import type { Database, Json } from "@/src/types/database";
import { defaultBlockData } from "@/src/core/schemas/blocks/registry";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { startSoloGameWorld } from "./worldExport";

/**
 * V3.2-89 (ADR 0126) — sur la vraie base : deux parties lancées depuis le
 * même monde source ont chacune leur monde. Ce qui arrive à un PNJ dans
 * l'une ne touche ni l'autre ni la source ; les fiches de PJ de la source ne
 * suivent pas ; chaque partie retient sa graine et sa source. Coût : deux
 * copies d'un monde de trois fiches, puis leur suppression (docs/QUOTAS.md T2).
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

describe.skipIf(!hasCreds)("un monde à soi pour chaque partie solo (integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: { id: string; client: SupabaseClient };
  let sourceId = "";
  const copies: string[] = [];

  async function nettoyerMonde(worldId: string) {
    const { data: fiches } = await admin.from("entities").select("id").eq("world_id", worldId);
    if (fiches?.length) await admin.from("blocks").delete().in("entity_id", fiches.map((f) => f.id));
    await admin.from("worlds").delete().eq("id", worldId);
  }

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    gm = await getReusableTestAccount(admin, "gm");
    const { data: officiel } = await admin.from("rulesets").select("id").eq("is_official_base", true).limit(1).single();
    const { data: monde, error } = await admin
      .from("worlds")
      .insert({ name: "Monde source (test)", slug: `integration-test-partie-${Date.now()}`, owner_id: gm.id, default_ruleset_id: officiel!.id })
      .select("id")
      .single();
    if (error || !monde) throw new Error(error?.message ?? "creation monde echouee");
    sourceId = monde.id;
    const { data: campagne } = await admin
      .from("campaigns")
      .insert({ world_id: sourceId, name: "Partie source", ruleset_id: officiel!.id, mode: "solo", gm_user_id: null })
      .select("id")
      .single();
    await admin.from("campaign_members").insert({ campaign_id: campagne!.id, user_id: gm.id, role: "player" });

    const { data: fiches } = await admin
      .from("entities")
      .insert([
        { world_id: sourceId, slug: "ysolde", name: "Ysolde", entity_kind: "character", created_by: gm.id },
        { world_id: sourceId, slug: "borin", name: "Borin", entity_kind: "character", created_by: gm.id },
        { world_id: sourceId, slug: "vellmar", name: "Vellmar", entity_kind: "location", created_by: gm.id },
      ])
      .select("id, slug");
    const id = (slug: string) => fiches!.find((f) => f.slug === slug)!.id;
    await admin.from("campaign_characters").insert({ campaign_id: campagne!.id, entity_id: id("ysolde"), user_id: gm.id, is_pc: true });
    await admin.from("blocks").insert([
      { entity_id: id("borin"), block_type: "text", data: defaultBlockData("text") as Json, display: {}, display_order: 1000, visibility_level: "gm", created_by: gm.id },
      { entity_id: id("ysolde"), block_type: "text", data: defaultBlockData("text") as Json, display: {}, display_order: 1000, visibility_level: "public", created_by: gm.id },
    ]);
    await admin.from("relations").insert({ world_id: sourceId, source_entity_id: id("borin"), target_entity_id: id("vellmar"), relation_type: "located_in", visibility_level: "public", created_by: gm.id });
  });

  afterAll(async () => {
    for (const c of copies) await nettoyerMonde(c);
    if (sourceId) await nettoyerMonde(sourceId);
  });

  it("deux parties depuis la même source : un PNJ tué dans l'une vit toujours dans l'autre", async () => {
    const client = gm.client as SupabaseClient<Database>;
    const a = await startSoloGameWorld(client, { sourceWorldId: sourceId, ownerId: gm.id, name: "Partie A", worldSeed: 11 });
    copies.push(a.world.id);
    const b = await startSoloGameWorld(client, { sourceWorldId: sourceId, ownerId: gm.id, name: "Partie B" });
    copies.push(b.world.id);

    expect(a.world.name).toBe("Partie A");
    expect(a.campaign.mode).toBe("solo");

    // Le wiki suit, la fiche du PJ de la source non.
    for (const copie of [a, b]) {
      const { data: noms } = await admin.from("entities").select("name").eq("world_id", copie.world.id);
      expect((noms ?? []).map((n) => n.name).sort()).toEqual(["Borin", "Groupe — " + copie.world.name, "Vellmar"].sort());
    }

    // La graine et la source, retenues par chaque partie.
    const reglages = async (campaignId: string) =>
      parseTableSettings((await admin.from("campaigns").select("table_settings").eq("id", campaignId).single()).data?.table_settings);
    const ra = await reglages(a.campaign.id);
    const rb = await reglages(b.campaign.id);
    expect(ra.world_seed).toBe(11);
    expect(rb.world_seed).toBeGreaterThan(0);
    expect(ra.source_world_id).toBe(sourceId);
    expect(rb.source_world_id).toBe(sourceId);

    // V3.2-202 : le monde copié a son ruleset actif, celui de sa campagne (sans lui, aucune espèce à choisir).
    for (const copie of [a, b]) {
      const { data: monde } = await admin.from("worlds").select("default_ruleset_id").eq("id", copie.world.id).single();
      const { data: campagne } = await admin.from("campaigns").select("ruleset_id").eq("id", copie.campaign.id).single();
      expect(monde?.default_ruleset_id).toBeTruthy();
      expect(monde?.default_ruleset_id).toBe(campagne?.ruleset_id);
    }

    // Borin meurt dans la partie A : sa fiche y disparaît.
    const { data: borinA } = await admin.from("entities").select("id").eq("world_id", a.world.id).eq("name", "Borin").single();
    await admin.from("blocks").delete().eq("entity_id", borinA!.id);
    const { error } = await admin.from("entities").delete().eq("id", borinA!.id);
    expect(error).toBeNull();

    // Il vit toujours dans la partie B et dans la source, avec son bloc et sa relation.
    for (const worldId of [b.world.id, sourceId]) {
      const { data: borin } = await admin.from("entities").select("id").eq("world_id", worldId).eq("name", "Borin").single();
      expect(borin).toBeTruthy();
      const { data: blocs } = await admin.from("blocks").select("visibility_level").eq("entity_id", borin!.id);
      expect(blocs).toEqual([{ visibility_level: "gm" }]);
      const { data: rel } = await admin.from("relations").select("relation_type").eq("source_entity_id", borin!.id);
      expect(rel).toEqual([{ relation_type: "located_in" }]);
    }
  });

  it("une partie finie se supprime sans toucher à la source ni à l'autre partie", async () => {
    const [a, b] = copies;
    const { error } = await admin.from("worlds").delete().eq("id", a);
    expect(error).toBeNull();
    const { count: fichesA } = await admin.from("entities").select("id", { count: "exact", head: true }).eq("world_id", a);
    expect(fichesA).toBe(0);
    const { count: fichesB } = await admin.from("entities").select("id", { count: "exact", head: true }).eq("world_id", b);
    expect(fichesB).toBeGreaterThan(0);
  });
});
