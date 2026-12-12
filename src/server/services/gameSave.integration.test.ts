import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount, type ReusableAccount } from "../testUtils/reusableTestAccounts";
import { cleanupCreated } from "../testUtils/cleanupCreated";
import type { Database, Json } from "@/src/types/database";
import { defaultBlockData } from "@/src/core/schemas/blocks/registry";
import { readGameSave } from "@/src/core/saves/gameSave";
import { GAME_SAVE_TABLES } from "@/src/core/saves/tables";
import { GameSaveRefusal, exportGameSave, importGameSave } from "./gameSave";
import type { GameSave } from "@/src/core/saves/gameSave";

/**
 * V3.2-238 (ADR 0140) — sur la vraie base : une petite partie solo
 * s'enregistre dans un fichier qui passe le schéma, avec son journal et son
 * état de jeu ; un autre compte est refusé ; le fichier ne porte ni clé, ni
 * jeton, ni valeur dérivée.
 *
 * Coût (docs/QUOTAS.md T2) : un monde de trois fiches et son état (une
 * vingtaine d'écritures), deux exports (environ 50 lectures chacun), puis la
 * suppression du monde.
 *
 * V3.2-239 — reprendre la partie depuis le fichier : aller-retour fidèle
 * dans une base où la partie n'existe plus, fichier plus ancien sans effet,
 * divergence sans effet, fichier plus récent qui remplace, fichier refusé au
 * milieu sans trace, autre compte refusé. Ces tests attendent la fonction
 * `import_game_save` (migration 20261208090000) : sans elle, ils sont sautés,
 * et le compte rendu le dit. Coût : une dizaine d'exports et six reprises
 * (une écriture chacune).
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

async function ok<R extends { data: unknown; error: { message: string } | null }>(p: PromiseLike<R>, quoi: string): Promise<NonNullable<R["data"]>> {
  const { data, error } = await p;
  if (error) throw new Error(`${quoi} : ${error.message}`);
  return data as NonNullable<R["data"]>;
}

describe.skipIf(!hasCreds)("enregistrer une partie solo dans un fichier (integration, base reelle)", () => {
  let admin: SupabaseClient<Database>;
  let owner: ReusableAccount;
  let outsider: ReusableAccount;
  const ids = { world: "", game: "", pj: "", pnj: "", lieu: "", seance: "", events: [] as string[] };

  beforeAll(async () => {
    admin = createSupabaseClient<Database>(SUPABASE_URL!, SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    owner = await getReusableTestAccount(admin, "gm");
    outsider = await getReusableTestAccount(admin, "outsider");
    const officiel = await ok(admin.from("rulesets").select("id").eq("is_official_base", true).limit(1).single(), "ruleset");
    const monde = await ok(
      admin
        .from("worlds")
        .insert({ name: "Sauvegarde (test)", slug: `integration-test-sauvegarde-${Date.now()}`, owner_id: owner.id, default_ruleset_id: officiel.id })
        .select("id")
        .single(),
      "monde"
    );
    ids.world = monde.id;
    const partie = await ok(
      admin.from("campaigns").insert({ world_id: ids.world, name: "Partie sauvegardée", ruleset_id: officiel.id, mode: "solo", gm_user_id: null }).select("id").single(),
      "partie"
    );
    ids.game = partie.id;
    await ok(admin.from("campaign_members").insert({ campaign_id: ids.game, user_id: owner.id, role: "player" }), "membre");

    const fiches = await ok(
      admin
        .from("entities")
        .insert([
          { world_id: ids.world, slug: "1", name: "Ysolde", entity_kind: "character", created_by: owner.id },
          { world_id: ids.world, slug: "2", name: "Borin", entity_kind: "character", created_by: owner.id },
          { world_id: ids.world, slug: "3", name: "Vellmar", entity_kind: "location", created_by: owner.id },
        ])
        .select("id, slug"),
      "fiches"
    );
    const id = (slug: string) => fiches.find((f) => f.slug === slug)!.id;
    [ids.pj, ids.pnj, ids.lieu] = [id("1"), id("2"), id("3")];
    await ok(admin.from("campaign_characters").insert({ campaign_id: ids.game, entity_id: ids.pj, user_id: owner.id, is_pc: true }), "pj");
    const rev = await ok(
      admin.from("entity_mechanical_revisions").insert({ entity_id: ids.pj, revision_number: 1, mechanical_data: { level: 1 }, created_by: owner.id }).select("id").single(),
      "révision"
    );
    await ok(admin.from("entities").update({ current_mechanical_revision_id: rev.id }).eq("id", ids.pj), "révision courante");
    await ok(
      admin.from("blocks").insert([
        { entity_id: ids.pnj, block_type: "text", data: defaultBlockData("text") as Json, display: {}, display_order: 1000, visibility_level: "gm", created_by: owner.id },
        { entity_id: ids.lieu, block_type: "text", data: defaultBlockData("text") as Json, display: {}, display_order: 1000, visibility_level: "campaign", visibility_scope_id: ids.game, created_by: owner.id },
      ]),
      "blocs"
    );
    await ok(
      admin.from("relations").insert({ world_id: ids.world, source_entity_id: ids.pnj, target_entity_id: ids.lieu, relation_type: "located_in", visibility_level: "public", created_by: owner.id }),
      "relation"
    );
    const seance = await ok(admin.from("sessions").insert({ campaign_id: ids.game, title: "Soirée 1" }).select("id").single(), "séance");
    ids.seance = seance.id;
    const events = await ok(
      admin
        .from("session_events")
        .insert([
          { session_id: ids.seance, seq: 1, kind: "player_action", actor: "player", actor_user_id: owner.id, payload: { text: "J'entre." } },
          { session_id: ids.seance, seq: 2, kind: "narration", actor: "ai", payload: { text: "La salle est sombre." } },
          { session_id: ids.seance, seq: 3, kind: "player_action", actor: "player", actor_user_id: owner.id, payload: { text: "Je salue Borin." } },
        ])
        .select("id, seq"),
      "journal"
    );
    ids.events = events.sort((a, b) => a.seq - b.seq).map((e) => e.id);
    await ok(admin.from("session_event_gm_details").insert({ event_id: ids.events[1]!, payload: { secret: false } }), "détail MJ");
    await ok(admin.from("entity_runtime_state").insert({ entity_id: ids.pj, campaign_id: ids.game, state: { hp_current: 7 } }), "état");
    await ok(admin.from("entity_discoveries").insert({ campaign_id: ids.game, entity_id: ids.pnj, user_id: owner.id, detail_level: "known" }), "découverte");
    await ok(admin.from("entity_attitudes").insert({ campaign_id: ids.game, source_entity_id: ids.pnj, target_entity_id: ids.pj, axes: { trust: 1 } }), "attitude");
    await ok(
      admin.from("npc_knowledge").insert({ campaign_id: ids.game, knower_entity_id: ids.pnj, subject_entity_id: ids.pj, claim: "Elle vient du nord.", is_true: true, source: "observation" }),
      "savoir"
    );
    await ok(admin.from("scene_states").insert({ campaign_id: ids.game, state: { place: ids.lieu } }), "scène");
  });

  afterAll(async () => {
    await cleanupCreated(admin as unknown as SupabaseClient, { worldIds: [ids.world] });
  });

  it("le fichier de la personne qui possède la partie passe le schéma et porte le journal et l'état de jeu", async () => {
    const { save } = await exportGameSave(owner.client as SupabaseClient<Database>, { gameId: ids.game, userId: owner.id });
    const relu = readGameSave(JSON.parse(JSON.stringify(save)));
    expect(relu.header).toMatchObject({ gameId: ids.game, worldId: ids.world, turn: 2, head: ids.events[2], basedOn: null });
    expect(relu.tables.entities.map((e) => e.id).sort()).toEqual([ids.pj, ids.pnj, ids.lieu].sort());
    expect(relu.tables.session_events.map((e) => e.id).sort()).toEqual([...ids.events].sort());
    expect(relu.tables.session_event_gm_details).toHaveLength(1);
    expect(relu.tables.blocks.find((b) => b.entity_id === ids.lieu)).toMatchObject({ visibility_level: "campaign", visibility_scope_id: ids.game });
    for (const t of ["entity_runtime_state", "entity_discoveries", "entity_attitudes", "npc_knowledge", "scene_states", "campaign_characters", "entity_mechanical_revisions", "relations"] as const) {
      expect(relu.tables[t], t).toHaveLength(1);
    }
  });

  it("deux exports du même état donnent les mêmes lignes", async () => {
    const client = owner.client as SupabaseClient<Database>;
    const a = await exportGameSave(client, { gameId: ids.game, userId: owner.id });
    const b = await exportGameSave(client, { gameId: ids.game, userId: owner.id });
    expect(b.save.tables).toEqual(a.save.tables);
  });

  it("un compte qui ne possède pas la partie est refusé, avant toute lecture du monde", async () => {
    const tentative = exportGameSave(outsider.client as SupabaseClient<Database>, { gameId: ids.game, userId: outsider.id });
    await expect(tentative).rejects.toBeInstanceOf(GameSaveRefusal);
    await expect(tentative).rejects.toMatchObject({ status: 403 });
  });

  it("le fichier ne porte ni clé, ni jeton, ni table de valeurs dérivées", async () => {
    const { save } = await exportGameSave(owner.client as SupabaseClient<Database>, { gameId: ids.game, userId: owner.id });
    expect(Object.keys(save.tables).sort()).toEqual(GAME_SAVE_TABLES.map((t) => t.name).sort());
    for (const exclue of ["chunks", "embedding_queue", "ai_providers", "ai_usage_log", "share_links", "campaign_invites"]) {
      expect(save.tables).not.toHaveProperty(exclue);
    }
    const colonnes = new Set(Object.values(save.tables).flatMap((lignes) => lignes.flatMap((l) => Object.keys(l))));
    for (const interdite of ["secret", "token", "token_hash", "password_hash", "embedding", "search_fr"]) {
      expect(colonnes.has(interdite), interdite).toBe(false);
    }
  });

  describe("reprendre la partie depuis le fichier (V3.2-239)", () => {
    let fonctionPresente = false;
    const client = () => owner.client as SupabaseClient<Database>;
    const exporter = async () => (await exportGameSave(client(), { gameId: ids.game, userId: owner.id })).save;
    const sansDate = (save: GameSave) => ({ ...save, header: { ...save.header, savedAt: "", machine: "", basedOn: null } });
    /** Un événement de plus au bout du journal du fichier, comme si la partie avait avancé ailleurs. */
    const avancer = (save: GameSave, texte: string): GameSave => {
      const copie = JSON.parse(JSON.stringify(save)) as GameSave;
      const seq = Math.max(...copie.tables.session_events.map((e) => Number(e.seq))) + 1;
      const id = crypto.randomUUID();
      copie.tables.session_events.push({ id, session_id: ids.seance, seq, kind: "player_action", actor: "player", actor_user_id: owner.id, payload: { text: texte }, visible_to: null, created_at: new Date().toISOString() });
      copie.header.turn += 1;
      copie.header.head = id;
      return copie;
    };

    beforeAll(async () => {
      const { error } = await admin.rpc("import_game_save", { p_world_id: crypto.randomUUID(), p_game_id: crypto.randomUUID(), p_tables: {} });
      // Absente, PostgREST répond PGRST202 ; présente, elle refuse la clé de service, qui n'est aucun compte (« Non authentifié. »).
      fonctionPresente = error?.code !== "PGRST202";
    });

    it("exporter, reprendre dans une base où la partie n'est plus, réexporter : le même fichier, hors date", async (ctx) => {
      if (!fonctionPresente) ctx.skip("la fonction import_game_save manque en base (migration non appliquée)");
      const avant = await exporter();
      await ok(admin.from("worlds").delete().eq("id", ids.world), "suppression du monde");
      expect(await importGameSave(client(), { userId: owner.id, raw: JSON.parse(JSON.stringify(avant)) })).toEqual({ status: "reprise", gameId: ids.game });
      const apres = await exporter();
      expect(sansDate(apres)).toEqual(sansDate(avant));
      expect(apres.header.basedOn).toEqual({ turn: avant.header.turn, head: avant.header.head });
    });

    it("un fichier plus ancien que la partie en base ne change rien", async (ctx) => {
      if (!fonctionPresente) ctx.skip("la fonction import_game_save manque en base (migration non appliquée)");
      const ancien = await exporter();
      await ok(
        admin.from("session_events").insert({ session_id: ids.seance, seq: 50, kind: "narration", actor: "ai", payload: { text: "Plus tard." } }),
        "événement de plus"
      );
      const ici = await exporter();
      expect(await importGameSave(client(), { userId: owner.id, raw: ancien })).toMatchObject({ status: "plus_ancienne" });
      expect(sansDate(await exporter())).toEqual(sansDate(ici));
    });

    it("le même état : rien à faire", async (ctx) => {
      if (!fonctionPresente) ctx.skip("la fonction import_game_save manque en base (migration non appliquée)");
      expect(await importGameSave(client(), { userId: owner.id, raw: await exporter() })).toMatchObject({ status: "identiques" });
    });

    // V4-169 : contre la base hébergée, ce test dépasse parfois 30 s (suite complète du 12 décembre) ; il a sa propre limite.
    it("deux versions qui ont avancé chacune de leur côté : rien ne change, l'app demandera", async (ctx) => {
      if (!fonctionPresente) ctx.skip("la fonction import_game_save manque en base (migration non appliquée)");
      const ici = await exporter();
      const ailleurs = avancer(ici, "Ailleurs.");
      await ok(admin.from("session_events").insert({ session_id: ids.seance, seq: 60, kind: "narration", actor: "ai", payload: { text: "Ici." } }), "événement ici");
      const iciApres = await exporter();
      const verdict = await importGameSave(client(), { userId: owner.id, raw: ailleurs });
      expect(verdict).toMatchObject({ status: "divergentes", fichier: { turn: ailleurs.header.turn }, ici: { turn: iciApres.header.turn } });
      // V3.2-240 : l'écran dit les deux dates ; celle d'ici est le dernier événement de la partie.
      expect((verdict as { ici: { date: string | null } }).ici.date).not.toBeNull();
      expect(sansDate(await exporter())).toEqual(sansDate(iciApres));
    }, 120000);

    it("garder le fichier (V3.2-240) : le choix de la personne l'emporte sur la divergence", async (ctx) => {
      if (!fonctionPresente) ctx.skip("la fonction import_game_save manque en base (migration non appliquée)");
      const ici = await exporter();
      const ailleurs = avancer(ici, "Choisi.");
      await ok(admin.from("session_events").insert({ session_id: ids.seance, seq: 70, kind: "narration", actor: "ai", payload: { text: "Perdu." } }), "événement ici");
      expect(await importGameSave(client(), { userId: owner.id, raw: ailleurs })).toMatchObject({ status: "divergentes" });
      expect(await importGameSave(client(), { userId: owner.id, raw: ailleurs, choice: "fichier" })).toMatchObject({ status: "reprise" });
      const relu = await exporter();
      expect(relu.header.head).toBe(ailleurs.header.head);
      expect(relu.tables.session_events.some((e) => (e.payload as { text?: string }).text === "Perdu.")).toBe(false);
    });

    // V4-169 : contre la base hébergée, ce test dépasse parfois 30 s (suite complète du 12 décembre) ; il a sa propre limite.
    it("garder les deux (V3.2-240) : le fichier devient une seconde partie, l'originale ne bouge pas", async (ctx) => {
      if (!fonctionPresente) ctx.skip("la fonction import_game_save manque en base (migration non appliquée)");
      const ici = await exporter();
      const ailleurs = avancer(ici, "Copiée.");
      const resultat = await importGameSave(client(), { userId: owner.id, raw: ailleurs, choice: "copie" });
      expect(resultat.status).toBe("copie");
      expect(resultat.gameId).not.toBe(ids.game);
      const neuve = await exportGameSave(client(), { gameId: resultat.gameId, userId: owner.id });
      try {
        expect(neuve.save.header.gameName).toMatch(/\(copie du /);
        expect(neuve.save.tables.entities.length).toBe(ailleurs.tables.entities.length);
        expect(sansDate(await exporter())).toEqual(sansDate(ici));
      } finally {
        await admin.from("worlds").delete().eq("id", neuve.save.header.worldId);
      }
    }, 120000);

    it("un fichier plus récent remplace la partie", async (ctx) => {
      if (!fonctionPresente) ctx.skip("la fonction import_game_save manque en base (migration non appliquée)");
      const plusLoin = avancer(await exporter(), "Je pars vers le nord.");
      expect(await importGameSave(client(), { userId: owner.id, raw: plusLoin })).toMatchObject({ status: "reprise" });
      const relu = await exporter();
      expect(relu.header.head).toBe(plusLoin.header.head);
      expect(relu.tables.session_events.some((e) => (e.payload as { text?: string }).text === "Je pars vers le nord.")).toBe(true);
    });

    it("un fichier refusé au milieu ne laisse aucune trace", async (ctx) => {
      if (!fonctionPresente) ctx.skip("la fonction import_game_save manque en base (migration non appliquée)");
      const ici = await exporter();
      const casse = avancer(ici, "Encore.");
      // Une ligne tardive dans l'ordre d'écriture que la base refuse : l'état d'une scène ne peut pas être nul.
      casse.tables.scene_states[0]!.state = null;
      await expect(importGameSave(client(), { userId: owner.id, raw: casse })).rejects.toThrow();
      expect(sansDate(await exporter())).toEqual(sansDate(ici));
    });

    it("un autre compte ne reprend pas la partie de quelqu'un d'autre", async (ctx) => {
      if (!fonctionPresente) ctx.skip("la fonction import_game_save manque en base (migration non appliquée)");
      const plusLoin = avancer(await exporter(), "Intrusion.");
      await expect(importGameSave(outsider.client as SupabaseClient<Database>, { userId: outsider.id, raw: plusLoin })).rejects.toMatchObject({ status: 403 });
    });
  });
});
