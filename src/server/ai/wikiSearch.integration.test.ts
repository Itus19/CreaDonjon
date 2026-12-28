import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount, type ReusableAccount } from "../testUtils/reusableTestAccounts";
import { cleanupCreated } from "../testUtils/cleanupCreated";
import type { Database } from "@/src/types/database";
import { genericPlayerViewer } from "@/src/core/visibility";
import type { AiProvider } from "./provider";
import { EMBEDDING_DIM, indexWorldStepWith, searchWikiPassagesWith } from "./wikiSearch";

/**
 * V3.2-261 (ADR 0143) — sur la vraie base : un bloc MJ n'arrive jamais à un
 * joueur, ni par la recherche, ni par une lecture directe de `chunks` ; et un
 * joueur n'écrit pas l'index.
 *
 * L'encodeur est un faux (sac de mots haché sur 1 024 dimensions) : on vérifie
 * le chemin des permissions, pas la qualité d'un modèle. La vérification avec
 * bge-m3 dans LM Studio est au bloc de fin du backlog V4.
 *
 * Coût (docs/QUOTAS.md T2) : un monde, une fiche et deux blocs (cinq
 * écritures), une indexation (une dizaine de requêtes), trois recherches
 * (quatre requêtes chacune), puis la suppression du monde.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

function vecteur(texte: string): number[] {
  const v = new Array<number>(EMBEDDING_DIM).fill(0);
  for (const mot of texte.toLowerCase().split(/[^a-zà-ÿ]+/).filter(Boolean)) {
    let h = 0;
    for (const c of mot) h = (h * 31 + c.charCodeAt(0)) % EMBEDDING_DIM;
    v[h]! += 1;
  }
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}

const fauxEncodeur: AiProvider = {
  model: "faux-encodeur-test",
  complete: () => Promise.reject(new Error("pas de récit ici")),
  completeEnFlux: () => Promise.reject(new Error("ce test ne diffuse rien")),
  embed: (texts) => Promise.resolve(texts.map(vecteur)),
  capabilities: () => ({ toolCalls: false, contextWindow: 8192, embedDim: EMBEDDING_DIM, isLocal: true }),
};

const para = (id: string, v: string, level: "public" | "gm") => ({ id, blockType: "paragraph", visibility: { level, scopeId: null }, content: [{ t: "text", v }], align: "left" });

async function ok<R extends { data: unknown; error: { message: string } | null }>(p: PromiseLike<R>, quoi: string): Promise<NonNullable<R["data"]>> {
  const { data, error } = await p;
  if (error) throw new Error(`${quoi} : ${error.message}`);
  return data as NonNullable<R["data"]>;
}

describe.skipIf(!hasCreds)("RAG sur le wiki : un bloc MJ n'arrive jamais à un joueur (integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let gm: ReusableAccount;
  let player: ReusableAccount;
  const ids = { world: "", game: "", taverne: "" };
  let migrationPresente = false;

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    // Sans la migration 20261208120000 (ni `match_chunks`, ni déclencheur vers la file), les tests sont sautés
    // et rien n'est écrit. Absente, PostgREST répond PGRST202.
    const sonde = await admin.rpc("match_chunks", { p_world_id: crypto.randomUUID(), p_query: `[${new Array(EMBEDDING_DIM).fill(0).join(",")}]`, p_model: "sonde", p_limit: 1 });
    migrationPresente = sonde.error?.code !== "PGRST202";
    if (!migrationPresente) return;
    gm = await getReusableTestAccount(admin, "gm");
    player = await getReusableTestAccount(admin, "player");
    const officiel = await ok(admin.from("rulesets").select("id").eq("is_official_base", true).limit(1).single(), "ruleset");
    ids.world = (await ok(admin.from("worlds").insert({ name: "RAG (test)", slug: `integration-test-rag-${Date.now()}`, owner_id: gm.id, default_ruleset_id: officiel.id }).select("id").single(), "monde")).id;
    ids.game = (await ok(admin.from("campaigns").insert({ world_id: ids.world, name: "Table RAG", ruleset_id: officiel.id, mode: "campaign", gm_user_id: gm.id }).select("id").single(), "partie")).id;
    await ok(admin.from("campaign_members").insert([{ campaign_id: ids.game, user_id: gm.id, role: "gm" }, { campaign_id: ids.game, user_id: player.id, role: "player" }]), "membres");
    ids.taverne = (await ok(admin.from("entities").insert({ world_id: ids.world, slug: "ancre", name: "L'Ancre Rouillée", entity_kind: "location", created_by: gm.id }).select("id").single(), "fiche")).id;
    await ok(
      admin.from("blocks").insert([
        {
          entity_id: ids.taverne,
          block_type: "text",
          visibility_level: "public",
          created_by: gm.id,
          data: { __v: 1, dropCap: false, segments: [para("s1", "La taverne sent le sel et le rhum du port.", "public"), para("s2", "Le tavernier espionne pour la guilde du rhum.", "gm")] },
        },
        {
          entity_id: ids.taverne,
          block_type: "text",
          visibility_level: "gm",
          created_by: gm.id,
          data: { __v: 1, dropCap: false, segments: [para("s3", "Sous le comptoir du rhum, un passage vers les docks.", "public")] },
        },
      ]),
      "blocs"
    );
    // L'index s'écrit sous l'identité du MJ, comme après un tour.
    const step = await indexWorldStepWith(gm.client as SupabaseClient<Database>, fauxEncodeur, { worldId: ids.world, userId: gm.id, campaignId: ids.game });
    expect(step.embedded).toBe(3);
  });

  afterAll(async () => {
    if (ids.world) await cleanupCreated(admin as unknown as SupabaseClient, { worldIds: [ids.world] });
  });

  // `userId` : le compte qui appelle (journal d'usage) ; `viewer` : le lecteur de la sortie, qui peut être un autre.
  const recherche = (client: SupabaseClient, userId: string, viewer: Parameters<typeof searchWikiPassagesWith>[2]["viewer"]) =>
    searchWikiPassagesWith(client as SupabaseClient<Database>, fauxEncodeur, {
      worldId: ids.world,
      campaignId: ids.game,
      userId,
      viewer,
      query: "le rhum de la taverne",
      knownEntityIds: () => Promise.resolve(null),
      excludeEntityIds: new Set(),
      limit: 10,
    });

  it("le joueur ne reçoit que le paragraphe public d'un bloc public", async (ctx) => {
    if (!migrationPresente) ctx.skip();
    const viewer = { kind: "user" as const, userId: player.id, worldRole: null, campaignRoles: { [ids.game]: "player" as const } };
    const passages = await recherche(player.client, player.id, viewer);
    expect(passages).toEqual(["L'Ancre Rouillée — La taverne sent le sel et le rhum du port."]);
  });

  it("même lu par le MJ, un lecteur joueur ne reçoit aucun passage MJ (le cas du solo)", async (ctx) => {
    if (!migrationPresente) ctx.skip();
    const passages = await recherche(gm.client, gm.id, genericPlayerViewer(ids.game));
    expect(passages.join("\n")).not.toMatch(/espionne|passage vers les docks/);
    expect(passages).toHaveLength(1);
  });

  it("le MJ, lui, retrouve les trois passages", async (ctx) => {
    if (!migrationPresente) ctx.skip();
    const passages = await recherche(gm.client, gm.id, { kind: "user", userId: gm.id, worldRole: "owner", campaignRoles: { [ids.game]: "gm" } });
    expect(passages).toHaveLength(3);
  });

  it("une lecture directe de chunks par le joueur ne rend aucun chunk MJ", async (ctx) => {
    if (!migrationPresente) ctx.skip();
    const { data, error } = await player.client.from("chunks").select("content, visibility_level").eq("world_id", ids.world);
    expect(error).toBeNull();
    expect((data ?? []).map((c) => c.visibility_level)).toEqual(["public"]);
    expect(JSON.stringify(data)).not.toMatch(/espionne|passage vers les docks/);
  });

  it("le joueur ne peut pas glisser un passage dans l'index", async (ctx) => {
    if (!migrationPresente) ctx.skip();
    const { error } = await player.client.from("chunks").insert({ world_id: ids.world, source_kind: "narrative_segment", source_id: ids.taverne, content: "Faux passage", content_hash: "x", visibility_level: "public" });
    expect(error).not.toBeNull();
  });
});
