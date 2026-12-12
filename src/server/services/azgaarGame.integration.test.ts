import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import type { Database } from "@/src/types/database";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { azgaarFileToWorldExport } from "@/src/core/worldgen/azgaar/toWorldExport";
import { petiteCarte } from "@/src/core/worldgen/azgaar/petiteCarte";
import { importWorld } from "./worldExport";
import { loadSceneView, setScene } from "./soloScene";

/**
 * V3.2-92 — sur la vraie base : une carte Azgaar importée devient le monde
 * de cette partie seulement. La partie a sa graine, ses villes notables ont
 * leur page, et la scène peut s'ouvrir dans l'une d'elles. Deux cartes
 * importées font deux mondes qui ne se voient pas. Coût : deux imports de la
 * petite carte d'essai (quelques fiches), puis leur suppression (QUOTAS T2).
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

describe.skipIf(!hasCreds)("partir d'une carte importée (integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: { id: string; client: SupabaseClient };
  const mondes: string[] = [];

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    gm = await getReusableTestAccount(admin, "gm");
  });

  afterAll(async () => {
    for (const id of mondes) {
      const { data: fiches } = await admin.from("entities").select("id").eq("world_id", id);
      if (fiches?.length) await admin.from("blocks").delete().in("entity_id", fiches.map((f) => f.id));
      await admin.from("worlds").delete().eq("id", id);
    }
  });

  // V4-169 : contre la base hébergée, ce test prend environ 90 s (mesuré le 12 décembre) ; il a sa propre limite.
  it("une partie importée a sa graine et démarre dans l'une de ses villes ; une autre carte ne la voit pas", async () => {
    const client = gm.client as SupabaseClient<Database>;
    const carte = azgaarFileToWorldExport(petiteCarte()).data;
    const autre = { ...carte, world: { ...carte.world, name: "Autre carte" } };

    const a = await importWorld(client, { ownerId: gm.id, mode: "solo", data: carte });
    mondes.push(a.world.id);
    const b = await importWorld(client, { ownerId: gm.id, mode: "solo", data: autre });
    mondes.push(b.world.id);

    const { data: reglages } = await admin.from("campaigns").select("table_settings").eq("id", a.campaign.id).single();
    expect(parseTableSettings(reglages?.table_settings).world_seed).toBeGreaterThan(0);

    const { data: villes } = await admin.from("entities").select("id, name").eq("world_id", a.world.id).eq("entity_kind", "location");
    const hornver = (villes ?? []).find((v) => v.name === "Hornver");
    expect(hornver).toBeTruthy();

    await setScene(client, { campaignId: a.campaign.id, worldId: a.world.id, locationId: hornver!.id, present: [], callerId: gm.id });
    const vue = await loadSceneView(client, { campaignId: a.campaign.id, worldId: a.world.id });
    expect(vue?.locationName).toBe("Hornver");

    // La deuxième partie a ses propres fiches : aucune n'est celle de la première.
    const { data: fichesB } = await admin.from("entities").select("id").eq("world_id", b.world.id);
    const idsA = new Set((villes ?? []).map((v) => v.id));
    expect((fichesB ?? []).length).toBeGreaterThan(0);
    expect((fichesB ?? []).some((f) => idsA.has(f.id))).toBe(false);
  }, 180000);
});
