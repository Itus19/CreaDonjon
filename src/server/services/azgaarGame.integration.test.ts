import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import type { Database } from "@/src/types/database";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { azgaarFileToWorldExport } from "@/src/core/worldgen/azgaar/toWorldExport";
import { petiteCarte } from "@/src/core/worldgen/azgaar/petiteCarte";
import { calendrierDeLaPartie } from "@/lib/solo/nouvellePartie";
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
  const rulesets: string[] = [];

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
    for (const id of rulesets) await admin.from("rulesets").delete().eq("id", id);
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

  // V4-418 et V4-421 : un import de la petite carte de plus, deux rulesets vides, retirés ensuite.
  it("une carte naît avec les règles choisies, son calendrier et ses réglages ; le ruleset d'un autre compte est refusé", async () => {
    const client = gm.client as SupabaseClient<Database>;
    const { data: srd } = await admin.from("rulesets").select("id").eq("is_official_base", true).eq("base_system", "dnd_srd_52").single();
    const autre = await getReusableTestAccount(admin, "outsider");
    const creer = async (createdBy: string) => {
      const { data } = await admin.from("rulesets").insert({ name: "Règles V4-418", base_system: "dnd_srd_52", parent_ruleset_id: srd!.id, content_origin: "user_created", created_by: createdBy }).select("id").single();
      rulesets.unshift(data!.id);
      return data!.id;
    };
    const [aMoi, aUnAutre] = [await creer(gm.id), await creer(autre.id)];
    const carte = azgaarFileToWorldExport(petiteCarte()).data;
    const calendar = calendrierDeLaPartie({ calendrier: "gregorian", depart: { mode: "random" }, annee: 355 }, 7);

    const { world, campaign } = await importWorld(client, { ownerId: gm.id, mode: "solo", data: carte, worldSeed: 7, rulesetChoisi: aMoi, calendar, reglages: { solo_permadeath: true } });
    mondes.push(world.id);
    const { data: monde } = await admin.from("worlds").select("calendar, default_ruleset_id, rulesets:default_ruleset_id(copied_from_ruleset_id)").eq("id", world.id).single();
    rulesets.unshift(monde!.default_ruleset_id!);
    expect(monde!.rulesets).toMatchObject({ copied_from_ruleset_id: aMoi });
    expect(monde!.calendar).toMatchObject({ currentDate: { year: 355, precision: "day" } });
    const { data: partie } = await admin.from("campaigns").select("table_settings").eq("id", campaign.id).single();
    expect(parseTableSettings(partie?.table_settings)).toMatchObject({ solo_permadeath: true, world_seed: 7 });

    await expect(importWorld(client, { ownerId: gm.id, mode: "solo", data: carte, rulesetChoisi: aUnAutre })).rejects.toThrow();
  }, 180000);
});
