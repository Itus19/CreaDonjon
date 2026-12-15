import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import { cleanupCreated } from "../testUtils/cleanupCreated";

/**
 * V4-94 (choix A) — la RLS du secret d'un mal pris « à son insu »
 * (`affliction_secrets`), contre la vraie base, avec le groupe fixe de
 * comptes (docs/TESTS.md §2). La joueuse dont le PJ porte le mal, ni une
 * personne hors de la partie, n'y lit ni n'écrit rien ; le MJ du monde et le
 * MJ de la partie, si. Un secret ne se pose que sur un effet de sa partie.
 *
 * Se saute sans clés Supabase, et tant que la migration
 * `20261214120000_secrets_des_afflictions` n'est pas appliquée. Coût
 * (docs/QUOTAS.md T1) : quatre connexions de comptes réutilisés, une
 * quinzaine de requêtes ; le monde est supprimé.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

describe.skipIf(!hasCreds)("RLS du secret des afflictions (intégration, base réelle)", () => {
  let admin: SupabaseClient;
  let owner: SupabaseClient;
  let gm: SupabaseClient;
  let player: SupabaseClient;
  let outsider: SupabaseClient;
  const ids: Record<string, string> = {};
  let worldId: string;
  let campaignId: string;
  let effectId: string;
  let secondEffectId: string;
  let migrationAppliquee = false;

  beforeAll(async () => {
    admin = createSupabaseClient(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    migrationAppliquee = !(await admin.from("affliction_secrets").select("effect_id").limit(1)).error;
    if (!migrationAppliquee) return;
    const comptes = await Promise.all((["owner", "gm", "player", "outsider"] as const).map(async (role) => [role, await getReusableTestAccount(admin, role)] as const));
    for (const [role, compte] of comptes) ids[role] = compte.id;
    const client = (role: string) => comptes.find(([r]) => r === role)![1].client;
    owner = client("owner");
    gm = client("gm");
    player = client("player");
    outsider = client("outsider");

    const { data: world, error: e1 } = await admin.from("worlds").insert({ name: "Monde de test afflictions", slug: `integration-test-afflictions-${Date.now()}`, owner_id: ids.owner }).select("id").single();
    if (e1 || !world) throw new Error(e1?.message ?? "création du monde échouée");
    worldId = world.id;
    const { data: official, error: e2 } = await admin.from("rulesets").select("id").eq("is_official_base", true).limit(1).single();
    if (e2 || !official) throw new Error(e2?.message ?? "aucun ruleset officiel");
    const { data: campaign, error: e3 } = await admin.from("campaigns").insert({ world_id: worldId, name: "Partie de test afflictions", ruleset_id: official.id, mode: "campaign" }).select("id").single();
    if (e3 || !campaign) throw new Error(e3?.message ?? "création de la partie échouée");
    campaignId = campaign.id;
    const { error: e4 } = await admin.from("campaign_members").insert([
      { campaign_id: campaignId, user_id: ids.gm, role: "gm" },
      { campaign_id: campaignId, user_id: ids.player, role: "player" },
    ]);
    if (e4) throw new Error(e4.message);
    const { data: pj, error: e5 } = await admin.from("entities").insert({ world_id: worldId, slug: "aube", name: "Aube", entity_kind: "character", created_by: ids.player }).select("id").single();
    if (e5 || !pj) throw new Error(e5?.message ?? "création du PJ échouée");
    const effet = (n: number) => ({ entity_id: pj.id, campaign_id: campaignId, source_kind: "feature", source_key: "affliction:mal", label: "Un mal inconnu", payload: { affliction: { cle: "mal", famille: "poison", ignore: true, n } } });
    const { data: effets, error: e6 } = await admin.from("entity_active_effects").insert([effet(1), effet(2)]).select("id");
    if (e6 || !effets) throw new Error(e6?.message ?? "création des effets échouée");
    effectId = effets[0]!.id;
    secondEffectId = effets[1]!.id;
    const { error: e7 } = await admin.from("affliction_secrets").insert({ effect_id: effectId, campaign_id: campaignId, label: "Sérum de vérité", affliction: { cle: "truth-serum", famille: "poison", ignore: true } });
    if (e7) throw new Error(e7.message);
  });

  afterAll(async () => {
    if (worldId) await cleanupCreated(admin, { worldIds: [worldId] });
  });

  const lu = async (client: SupabaseClient) => (await client.from("affliction_secrets").select("effect_id, label").eq("campaign_id", campaignId)).data ?? [];
  const secret = (effect: string) => ({ effect_id: effect, campaign_id: campaignId, label: "Larmes de minuit", affliction: { cle: "midnight-tears", famille: "poison", ignore: true } });

  it("la joueuse qui porte le mal et une personne hors de la partie ne lisent rien ; le MJ du monde et celui de la partie, si", async (ctx) => {
    if (!migrationAppliquee) ctx.skip();
    expect(await lu(player)).toEqual([]);
    expect(await lu(outsider)).toEqual([]);
    expect(await lu(owner)).toEqual([{ effect_id: effectId, label: "Sérum de vérité" }]);
    expect(await lu(gm)).toEqual([{ effect_id: effectId, label: "Sérum de vérité" }]);
  });

  it("la joueuse n'écrit pas de secret ; le MJ de la partie, si", async (ctx) => {
    if (!migrationAppliquee) ctx.skip();
    expect((await player.from("affliction_secrets").insert(secret(secondEffectId))).error).not.toBeNull();
    expect((await outsider.from("affliction_secrets").insert(secret(secondEffectId))).error).not.toBeNull();
    expect((await gm.from("affliction_secrets").insert(secret(secondEffectId))).error).toBeNull();
    await player.from("affliction_secrets").delete().eq("effect_id", effectId);
    expect(await lu(gm)).toHaveLength(2);
  });

  it("effacer l'effet efface son secret", async (ctx) => {
    if (!migrationAppliquee) ctx.skip();
    await admin.from("entity_active_effects").delete().eq("id", secondEffectId);
    expect((await lu(gm)).map((s) => s.effect_id)).toEqual([effectId]);
  });
});
