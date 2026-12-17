import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import { honorerLaFinDeTour } from "./finDeTourJoueuse";
import { getOrOpenSessionForCampaign } from "./sessions";

/**
 * V4-170 (ADR 0177) — « Finir mon tour », contre la vraie base (migration
 * `20261217180000_finir_son_tour`) : une joueuse ne dépose une demande que pour
 * SA ligne, au round et au tour en cours, si la table le permet ; elle n'écrit
 * jamais `combats` elle-même ; toute bascule efface la demande ; l'écran du MJ
 * la passe une seule fois. Comptes du groupe fixe (docs/TESTS.md §2), monde
 * supprimé à la fin. Coût (QUOTAS T2) : une trentaine de requêtes.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

describe.skipIf(!hasCreds)("finir son tour depuis son téléphone (integration, base reelle)", () => {
  let admin: SupabaseClient;
  const users: Record<string, { id: string; client: SupabaseClient }> = {};
  let worldId: string;
  let campaignId: string;
  let combatId: string;
  const ligne: Record<string, string> = {};

  async function demande(): Promise<unknown> {
    const { data } = await admin.from("combats").select("turn_end_request").eq("id", combatId).single();
    return data?.turn_end_request ?? null;
  }
  async function placer(round: number, turnIndex: number) {
    await admin.from("combats").update({ round, turn_index: turnIndex, status: "running" }).eq("id", combatId);
  }
  const finir = (qui: "a" | "b", participant: string, round: number, turnIndex: number) =>
    users[qui]!.client.rpc("end_own_turn", { p_participant: participant, p_round: round, p_turn_index: turnIndex });

  beforeAll(async () => {
    admin = createSupabaseClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const [gm, a, b] = await Promise.all([getReusableTestAccount(admin, "gm"), getReusableTestAccount(admin, "player"), getReusableTestAccount(admin, "playerB")]);
    Object.assign(users, { gm, a, b });

    const { data: world, error: worldError } = await admin
      .from("worlds")
      .insert({ name: "Monde de test fin de tour", slug: `integration-test-fin-de-tour-${Date.now()}`, owner_id: gm.id })
      .select("id")
      .single();
    if (worldError || !world) throw new Error(worldError?.message ?? "creation monde echouee");
    worldId = world.id;
    const { data: official } = await admin.from("rulesets").select("id").eq("is_official_base", true).limit(1).single();
    if (!official) throw new Error("aucun ruleset officiel en base");
    const { data: campaign, error: campaignError } = await admin
      .from("campaigns")
      .insert({ world_id: worldId, name: "Campagne de test fin de tour", ruleset_id: official.id, mode: "campaign" })
      .select("id")
      .single();
    if (campaignError || !campaign) throw new Error(campaignError?.message ?? "creation campagne echouee");
    campaignId = campaign.id;
    await admin.from("campaign_members").insert([
      { campaign_id: campaignId, user_id: gm.id, role: "gm" },
      { campaign_id: campaignId, user_id: a.id, role: "player" },
      { campaign_id: campaignId, user_id: b.id, role: "player" },
    ]);

    const sessionId = await getOrOpenSessionForCampaign(gm.client, campaignId);
    const { data: combat, error: combatError } = await admin.from("combats").insert({ campaign_id: campaignId, session_id: sessionId, name: "Embuscade", status: "running", round: 1, turn_index: 0 }).select("id").single();
    if (combatError || !combat) throw new Error(combatError?.message ?? "creation combat echouee");
    combatId = combat.id;

    // Deux PJ (A joue en premier, initiative 15), une créature que A pilote, un gobelin.
    for (const [cle, nom, proprio, init] of [["a", "Naivara", a.id, 15], ["b", "Brunhild", b.id, 10]] as const) {
      const { data: e } = await admin.from("entities").insert({ world_id: worldId, slug: `${cle}-${Date.now()}`, name: nom, entity_kind: "character", created_by: gm.id }).select("id").single();
      await admin.from("campaign_characters").insert({ campaign_id: campaignId, entity_id: e!.id, user_id: proprio, is_pc: true });
      const { data: l } = await admin
        .from("combat_participants")
        .insert({ combat_id: combatId, source_kind: "entity", entity_id: e!.id, label: nom, initiative: init, ac: 15, hp_max: 12, hp_current: 12, is_ally: true, display_order: 0, turn_usage: {} })
        .select("id")
        .single();
      ligne[cle] = l!.id;
    }
    const { data: loup } = await admin
      .from("combat_participants")
      .insert({ combat_id: combatId, source_kind: "custom", label: "Loup de Naivara", initiative: 5, ac: 13, hp_max: 11, hp_current: 11, is_ally: true, controlled_by: a.id, display_order: 1, turn_usage: {} })
      .select("id")
      .single();
    ligne.loup = loup!.id;
    const { data: gobelin } = await admin
      .from("combat_participants")
      .insert({ combat_id: combatId, source_kind: "custom", label: "Gobelin", initiative: 1, ac: 15, hp_max: 7, hp_current: 7, display_order: 2, turn_usage: {} })
      .select("id")
      .single();
    ligne.gobelin = gobelin!.id;
  });

  afterAll(async () => {
    if (worldId) await admin.from("worlds").delete().eq("id", worldId);
  });

  it("une joueuse dépose une demande pour SA ligne, au round et au tour en cours", async () => {
    await placer(1, 0);
    expect((await finir("a", ligne.a!, 1, 0)).data).toBe(true);
    expect(await demande()).toMatchObject({ participant: ligne.a, round: 1, turn_index: 0, user_id: users.a!.id });
    // Une créature qu'elle pilote, aussi.
    expect((await finir("a", ligne.loup!, 1, 0)).data).toBe(true);
  });

  it("jamais pour la ligne d'une autre, ni pour un round ou un tour qui n'est pas le bon", async () => {
    await placer(1, 0);
    expect((await finir("b", ligne.a!, 1, 0)).data).toBe(false);
    expect((await finir("b", ligne.loup!, 1, 0)).data).toBe(false);
    // Une ligne sans fiche ni pilote (un gobelin du MJ) : jamais.
    expect((await finir("a", ligne.gobelin!, 1, 0)).data).toBe(false);
    expect((await finir("a", ligne.a!, 1, 1)).data).toBe(false);
    expect((await finir("a", ligne.a!, 2, 0)).data).toBe(false);
  });

  it("une joueuse n'écrit jamais la colonne elle-même (RLS)", async () => {
    await placer(1, 0);
    // La demande laissée par les cas d'avant est effacée d'abord.
    await admin.from("combats").update({ turn_end_request: null }).eq("id", combatId);
    const { data } = await users.a!.client.from("combats").update({ turn_end_request: { participant: ligne.a } }).eq("id", combatId).select("id");
    expect(data ?? []).toEqual([]);
    expect(await demande()).toBeNull();
  });

  it("toute bascule du tour efface la demande (Annuler compris)", async () => {
    await placer(1, 0);
    await finir("a", ligne.a!, 1, 0);
    await placer(1, 1);
    expect(await demande()).toBeNull();
  });

  it("le MJ coupe le droit : la demande est refusée", async () => {
    await placer(1, 0);
    await admin.from("campaigns").update({ table_settings: { player_can_end_turn: false } }).eq("id", campaignId);
    expect((await finir("a", ligne.a!, 1, 0)).data).toBe(false);
    await admin.from("campaigns").update({ table_settings: {} }).eq("id", campaignId);
  });

  it("l'écran du MJ passe le tour une fois, et une demande hors de son tour ne passe rien", async () => {
    const mj = users.gm!.client as SupabaseClient<Database>;
    await placer(1, 0);
    await finir("a", ligne.a!, 1, 0);
    const r = await honorerLaFinDeTour(mj, { combatId, actorUserId: users.gm!.id });
    expect(r.kind).toBe("passee");
    const { data: apres } = await admin.from("combats").select("round, turn_index").eq("id", combatId).single();
    expect(apres).toEqual({ round: 1, turn_index: 1 });
    // Rien à reprendre une seconde fois.
    expect((await honorerLaFinDeTour(mj, { combatId, actorUserId: users.gm!.id })).kind).toBe("aucune");

    // Au tour de Brunhild, le loup de Naivara (à elle) demande : la base l'accepte, le MJ ne passe rien.
    await finir("a", ligne.loup!, 1, 1);
    expect((await honorerLaFinDeTour(mj, { combatId, actorUserId: users.gm!.id })).kind).toBe("perimee");
    const { data: inchange } = await admin.from("combats").select("round, turn_index, turn_end_request").eq("id", combatId).single();
    expect(inchange).toEqual({ round: 1, turn_index: 1, turn_end_request: null });
  });
});
