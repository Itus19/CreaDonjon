import { TITRE_DU_ON_DIT } from "@/src/server/services/artefactsJouables";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import { cleanupCreated } from "../testUtils/cleanupCreated";
import type { Database } from "@/src/types/database";
import { azgaarFileToWorldExport } from "@/src/core/worldgen/azgaar/toWorldExport";
import { petiteCarte } from "@/src/core/worldgen/azgaar/petiteCarte";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import type { ResumeArtefact, ResumeFigure } from "@/src/core/schemas/blocks/historySummary";
import { importWorld } from "./worldExport";
import { listVisibleBlocks } from "./blocks";
import { lireLaCarte } from "./lieuxAlentour";
import { creerLesPagesDesVilles } from "./worldReveal";

/**
 * V3.2-200 — sur la vraie base : à l'arrivée dans Hornver, la figure vivante
 * qui y habite naît en page ; son infobox, son « Histoire » et sa fiche
 * allégée restent au MJ, la personne qui joue ne voit pas la page. Un second
 * passage ne la fait pas renaître. Coût : un import de la petite carte, deux
 * passages, puis la suppression du monde (QUOTAS T2).
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

function carteAvecUneFigure() {
  const carte = azgaarFileToWorldExport(petiteCarte()).data;
  const bloc = carte.blocks.find((b) => b.blockType === "generated_world")!;
  const data = bloc.data as GeneratedWorldBlockData;
  const hornver = data.world.sites.find((s) => s.name === "Hornver")!;
  const history = data.history!;
  const figure: ResumeFigure = ["Dalord Dary", 0, 0, null, null, hornver.stateId, hornver.id, history.presentYear - 60, null, [`war_end:${history.presentYear - 10}:x+y`], 8];
  // V3.2-199 — son épée, gardée là où elle vit.
  const epee: ResumeArtefact = [0, "Épée de Dalord Dary", hornver.id, history.presentYear - 10, `figure:war_end:${history.presentYear - 10}:x+y`, hornver.stateId];
  const avec: GeneratedWorldBlockData = { ...data, history: { ...history, figures: [figure], artefacts: [epee] } };
  return { carte: { ...carte, blocks: carte.blocks.map((b) => (b === bloc ? { ...b, data: avec } : b)) }, hornverId: hornver.id };
}

describe.skipIf(!hasCreds)("les figures de l'histoire dans le wiki (integration, base reelle)", () => {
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

  it("la page d'une figure est réservée au MJ et ne renaît pas", async () => {
    const client = gm.client as SupabaseClient<Database>;
    const { carte, hornverId } = carteAvecUneFigure();
    const { world, campaign } = await importWorld(client, { ownerId: gm.id, mode: "campaign", data: carte });
    mondes.push(world.id);
    const { error } = await admin.from("campaign_members").insert({ campaign_id: campaign.id, user_id: player.id, role: "player" });
    if (error) throw new Error(error.message);

    const passer = async () => {
      const lue = (await lireLaCarte(client, world.id))!;
      return creerLesPagesDesVilles(client, { worldId: world.id, userId: gm.id, timelineId: lue.timelineId, block: lue.block, map: lue.map, siteIds: [], figureSiteIds: [hornverId] });
    };

    const premier = await passer();
    expect(premier.ok && premier.created.map((c) => c.name)).toEqual(["Dalord Dary", "Épée de Dalord Dary"]);
    const page = premier.ok ? premier.created[0]! : null;
    const epee = premier.ok ? premier.created[1]! : null;
    // L'artefact : infobox et « Histoire » au MJ, et depuis V4-51 « ce qu'on dit », seul texte lisible une fois la page découverte ; la figure le possède.
    expect((await listVisibleBlocks(client, world.id, epee!.id, gm.id)).map((b) => b.blockType).sort()).toEqual(["infobox", "text", "text"]);
    expect((await listVisibleBlocks(player.client as SupabaseClient<Database>, world.id, epee!.id, player.id)).map((b) => (b.display as { label?: string }).label)).toEqual([TITRE_DU_ON_DIT]);
    const { data: possede } = await client.from("relations").select("relation_type").eq("source_entity_id", page!.id).eq("target_entity_id", epee!.id);
    expect(possede?.map((r) => r.relation_type)).toEqual(["owns"]);

    const mj = await listVisibleBlocks(client, world.id, page!.id, gm.id);
    expect(mj.map((b) => b.blockType).sort()).toEqual(["infobox", "infobox", "inventory", "statblock", "text"]);
    const joueur = await listVisibleBlocks(player.client as SupabaseClient<Database>, world.id, page!.id, player.id);
    expect(joueur).toEqual([]);
    // Ses liens (vers son État, sa ville) restent au MJ, et la page n'est pas publique : absente de la vue publique.
    const { data: liens } = await (player.client as SupabaseClient<Database>).from("relations").select("id").eq("source_entity_id", page!.id);
    expect(liens ?? []).toEqual([]);
    const { data: ligne } = await admin.from("entities").select("is_public").eq("id", page!.id).single();
    expect(ligne?.is_public).toBe(false);
    const { data: ligneDEpee } = await admin.from("entities").select("is_public").eq("id", epee!.id).single();
    expect(ligneDEpee?.is_public).toBe(false);

    const second = await passer();
    expect(second.ok && second.created).toEqual([]);
    const lue = (await lireLaCarte(client, world.id))!;
    expect(lue.map.figurePages?.map((f) => f.figureId)).toEqual([`figure:war_end:${lue.map.history!.presentYear - 10}:x+y`]);
    expect(lue.map.artefactPages?.map((a) => a.artefactId)).toEqual([`artefact:epee:figure:war_end:${lue.map.history!.presentYear - 10}:x+y`]);
  });
});
