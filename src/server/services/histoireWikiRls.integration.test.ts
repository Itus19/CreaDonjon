import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import { cleanupCreated } from "../testUtils/cleanupCreated";
import type { Database } from "@/src/types/database";
import { azgaarFileToWorldExport } from "@/src/core/worldgen/azgaar/toWorldExport";
import { petiteCarte } from "@/src/core/worldgen/azgaar/petiteCarte";
import { importWorld } from "./worldExport";
import { listVisibleBlocks } from "./blocks";

/**
 * V3.2-194 — sur la vraie base : la section « Histoire » d'une page de ville
 * importée est réservée au MJ. La personne qui joue ne la reçoit pas du tout
 * (absente de la réponse, pas seulement masquée, règles 5 et 6). Coût : un
 * import de la petite carte d'essai, deux lectures de blocs, puis la
 * suppression du monde (QUOTAS T2).
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

describe.skipIf(!hasCreds)("la section Histoire du wiki (integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: { id: string; client: SupabaseClient };
  let player: { id: string; client: SupabaseClient };
  const mondes: string[] = [];

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    gm = await getReusableTestAccount(admin, "gm");
    player = await getReusableTestAccount(admin, "player");
  });

  afterAll(async () => {
    await cleanupCreated(admin, { worldIds: mondes });
  });

  it("le MJ lit les maîtres successifs d'une ville ; la personne qui joue ne reçoit pas la section", async () => {
    const client = gm.client as SupabaseClient<Database>;
    const carte = azgaarFileToWorldExport(petiteCarte()).data;
    const { world, campaign } = await importWorld(client, { ownerId: gm.id, mode: "campaign", data: carte });
    mondes.push(world.id);
    const { error } = await admin.from("campaign_members").insert({ campaign_id: campaign.id, user_id: player.id, role: "player" });
    if (error) throw new Error(error.message);

    const { data: villes } = await admin.from("entities").select("id, name").eq("world_id", world.id).eq("entity_kind", "location");
    expect((villes ?? []).length).toBeGreaterThan(0);

    let vues = 0;
    for (const ville of villes ?? []) {
      const mj = await listVisibleBlocks(client, world.id, ville.id, gm.id);
      const histoire = mj.find((b) => b.blockType === "text" && b.display.label === "Histoire");
      if (!histoire) continue;
      vues += 1;
      expect(JSON.stringify(histoire.data)).toMatch(/Fondation/);
      const joueur = await listVisibleBlocks(player.client as SupabaseClient<Database>, world.id, ville.id, player.id);
      expect(joueur.some((b) => b.blockType === "text" && b.display.label === "Histoire")).toBe(false);
      expect(JSON.stringify(joueur)).not.toMatch(/Fondation, sous|Passe à /);
    }
    expect(vues).toBeGreaterThan(0);
  });
});
