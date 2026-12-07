import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";
import { cleanupCreated } from "../testUtils/cleanupCreated";
import type { Database } from "@/src/types/database";
import { azgaarFileToWorldExport } from "@/src/core/worldgen/azgaar/toWorldExport";
import { petiteCarte } from "@/src/core/worldgen/azgaar/petiteCarte";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { ALENTOUR_KM, ruinesAPortee } from "@/src/core/worldgen/reveal";
import { importWorld } from "./worldExport";
import { listVisibleBlocks } from "./blocks";
import { lireLaCarte } from "./lieuxAlentour";
import { creerLesPagesDesVilles } from "./worldReveal";

/**
 * V3.2-194 — sur la vraie base : une ruine à une journée de marche naît au
 * passage du personnage, avec le royaume disparu qu'elle nomme ; leur
 * histoire reste au MJ, et un second passage ne les fait pas renaître. La
 * petite carte d'essai n'a pas de ruine : on lui en donne une, avec son
 * royaume, dans le résumé de l'histoire. Coût : un import de la petite carte,
 * deux passages (quelques écritures), puis la suppression du monde (QUOTAS T2).
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasCreds = Boolean(SUPABASE_URL && SERVICE_ROLE_KEY && ANON_KEY);

function carteAvecUneRuine() {
  const carte = azgaarFileToWorldExport(petiteCarte()).data;
  const bloc = carte.blocks.find((b) => b.blockType === "generated_world")!;
  const data = bloc.data as GeneratedWorldBlockData;
  const hornver = data.world.sites.find((s) => s.name === "Hornver")!;
  const world = {
    ...data.world,
    freeSites: [{ id: "f-ruine", name: "Vieille-Tour", cultureId: null, biome: hornver.settlement.biome, climate: hornver.settlement.climate, link: { siteId: hornver.id, distanceKm: 5 } }],
  };
  const history = data.history!;
  const avec: GeneratedWorldBlockData = {
    ...data,
    world,
    history: {
      ...history,
      towns: [...history.towns, ["f-ruine", history.startYear + 5, [[history.startYear + 5, "x-ancien"]], 800, history.startYear + 60, history.startYear + 150, null, [], []]],
      states: [...history.states, ["x-ancien", "Royaume d'Ancien", history.startYear, history.startYear + 150, "effondrement", [[history.startYear, "f-ruine"]], [history.startYear + 60, 1], ["f-ruine"]]],
      ruins: [...history.ruins, ["f-ruine", "Vieille-Tour", [hornver.id, 5], history.startYear + 5, history.startYear + 150, "famine", "x-ancien"]],
    },
  };
  return { carte: { ...carte, blocks: carte.blocks.map((b) => (b === bloc ? { ...b, data: avec } : b)) }, hornverId: hornver.id };
}

describe.skipIf(!hasCreds)("les ruines et les royaumes disparus du wiki (integration, base reelle)", () => {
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

  it("une ruine proche naît au passage, avec son royaume ; leur histoire reste au MJ ; rien ne renaît", async () => {
    const client = gm.client as SupabaseClient<Database>;
    const { carte, hornverId } = carteAvecUneRuine();
    const { world, campaign } = await importWorld(client, { ownerId: gm.id, mode: "campaign", data: carte });
    mondes.push(world.id);
    const { error } = await admin.from("campaign_members").insert({ campaign_id: campaign.id, user_id: player.id, role: "player" });
    if (error) throw new Error(error.message);

    const passer = async () => {
      const lue = (await lireLaCarte(client, world.id))!;
      const ruinIds = ruinesAPortee(lue.map.world, lue.map.history!, hornverId, { radiusKm: ALENTOUR_KM, placed: new Set((lue.map.ruinPages ?? []).map((r) => r.siteId)), max: 10 });
      return creerLesPagesDesVilles(client, { worldId: world.id, userId: gm.id, timelineId: lue.timelineId, block: lue.block, map: lue.map, siteIds: [], ruinIds });
    };

    const premier = await passer();
    expect(premier.ok && premier.created.map((c) => c.name).sort()).toEqual(["Royaume d'Ancien", "Vieille-Tour"]);
    const ruine = premier.ok ? premier.created.find((c) => c.name === "Vieille-Tour")! : null;

    const mj = await listVisibleBlocks(client, world.id, ruine!.id, gm.id);
    const histoire = mj.find((b) => b.blockType === "text" && b.display.label === "Histoire");
    expect(JSON.stringify(histoire?.data)).toMatch(/désertée/);
    const joueur = await listVisibleBlocks(player.client as SupabaseClient<Database>, world.id, ruine!.id, player.id);
    expect(joueur.some((b) => b.display.label === "Histoire")).toBe(false);

    // Second passage : la ruine et le royaume ont leur page, rien ne naît.
    const second = await passer();
    expect(second.ok && second.created).toEqual([]);
    const lue = (await lireLaCarte(client, world.id))!;
    expect(lue.map.ruinPages?.map((r) => r.siteId)).toEqual(["f-ruine"]);
    expect(lue.map.fallenStates?.map((r) => r.stateId)).toEqual(["x-ancien"]);
  });
});
