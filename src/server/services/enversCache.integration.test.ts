import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { listVisibleBlocks } from "./blocks";
import { getPlayerEntityDetail } from "./playerEntityDetail";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";

/**
 * V4-339 (règle 5) — la page d'une ville que le MJ a rendue visible : une
 * joueuse y lit la loi, et aucun octet de ce qui se cache. Le bloc naît
 * réservé au MJ ; ceci prouve la seconde barrière.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

const VILLE = {
  __v: 1, seed: 7, population: 5_000, zone: "bourg", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [],
  history_present: {
    stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0,
    shadow: { graft: 6, raided: ["vice:gambling"] },
    vice: { users: 0.11, weight: 0.07, laws: [4, 4, 4, 2] },
    faiths: [{ id: "a", name: "La Flamme", family: null, share: 8, status: "first", ways: [] }, { id: "b", name: "FOI_SECRETE_339", family: null, share: 2, status: "hidden", ways: [] }],
    traces: [{ key: "hidden_resistance", since: 900, crisis: "revolt", borrowed: false }],
  },
};
const SECRETS = ["FOI_SECRETE_339", "hidden_resistance", "graft", "raided", "vice:gambling"];

describe.skipIf(!hasCreds)("la page d'une ville : l'envers ne part pas (integration, base reelle)", () => {
  let admin: SupabaseClient;
  let joueuse: SupabaseClient<Database>;
  let ownerId: string;
  let joueuseId: string;
  let worldId: string;
  let villeId: string;

  beforeAll(async () => {
    admin = createSupabaseClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const [owner, player] = await Promise.all([getReusableTestAccount(admin, "owner"), getReusableTestAccount(admin, "player")]);
    ownerId = owner.id;
    joueuseId = player.id;
    joueuse = player.client as SupabaseClient<Database>;
    const { data: world, error } = await admin.from("worlds").insert({ name: "Monde de test envers", slug: `integration-test-envers-${Date.now()}`, owner_id: ownerId }).select("id").single();
    if (error || !world) throw new Error(error?.message ?? "creation monde echouee");
    worldId = world.id;
    const { data: official } = await admin.from("rulesets").select("id").eq("is_official_base", true).limit(1).single();
    if (!official) throw new Error("aucun ruleset officiel en base");
    const { data: campaign, error: e2 } = await admin.from("campaigns").insert({ world_id: worldId, name: "Campagne de test", ruleset_id: official.id, mode: "campaign" }).select("id").single();
    if (e2 || !campaign) throw new Error(e2?.message ?? "creation campagne echouee");
    const membre = await admin.from("campaign_members").insert({ campaign_id: campaign.id, user_id: joueuseId, role: "player" });
    if (membre.error) throw new Error(membre.error.message);
    const { data: ville, error: e3 } = await admin.from("entities").insert({ world_id: worldId, slug: "corvelune", name: "Corvelune", entity_kind: "location", created_by: ownerId }).select("id").single();
    if (e3 || !ville) throw new Error(e3?.message ?? "creation ville echouee");
    villeId = ville.id;
    const bloc = await admin.from("blocks").insert({ entity_id: villeId, block_type: "settlement", display: { label: "Ville", layout: "prose" }, visibility_level: "players", display_order: 0, created_by: ownerId, data: VILLE });
    if (bloc.error) throw new Error(bloc.error.message);
  });

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  it("une joueuse lit la loi de la ville, et rien de ce qui s'y cache", async () => {
    const [blocs, detail] = await Promise.all([listVisibleBlocks(joueuse, worldId, villeId, joueuseId), getPlayerEntityDetail(joueuse, { worldId, entitySlug: "corvelune", userId: joueuseId })]);
    for (const envoye of [JSON.stringify(blocs), JSON.stringify(detail)]) {
      expect(envoye).toContain("La Flamme");
      expect(envoye).toContain("[4,4,4,2]");
      for (const secret of SECRETS) expect(envoye, secret).not.toContain(secret);
    }
  });

  it("le MJ, lui, la lit entière", async () => {
    const blocs = JSON.stringify(await listVisibleBlocks(admin as SupabaseClient<Database>, worldId, villeId, ownerId));
    for (const secret of SECRETS) expect(blocs, secret).toContain(secret);
  });
});
