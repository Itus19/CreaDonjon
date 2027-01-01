import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { advanceSceneTime, emptyScene, villeDeLaScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import { poserLaVie } from "@/src/core/rules/sceneLife";
import type { Database } from "@/src/types/database";

/** V5-65 — la base est simulée : une ville, sa taverne, un hameau sans ville, et qui travaille « dans la ville ». */
const ville = { __v: 1, seed: 7, siteId: "s1", population: 4_000, zone: "ville", wealth: "correcte", biome: "grassland" };
const noms: Record<string, string> = { cite: "Brumeval", taverne: "La taverne du Port", clairiere: "La clairière" };
let travailleurs: { entityId: string; metadata: unknown }[] = [];
let lectures = 0;
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: noms[id] })) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: async (_s: unknown, ids: string[]) => (ids.includes("cite") ? [{ entity_id: "cite", block_type: "settlement", display_order: 0, data: ville }] : []) }));
vi.mock("@/src/server/repos/relations", () => ({ listWorksAtForPlace: async () => travailleurs, listPartOfRelationsForWorld: async () => (lectures++, []) }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 1 }));
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
vi.mock("@/src/server/services/sceneGeneration", () => ({ placeChain: (id: string) => (id === "taverne" ? ["taverne", "cite"] : [id]) }));
vi.mock("@/src/server/services/villeConnue", () => ({ lireLaVille: async () => null }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => ({}) }));

const { avecSaVille, lireLaVieDuLieu } = await import("./sceneLife");
const lire = (locationId: string) => lireLaVieDuLieu({} as SupabaseClient<Database>, { worldId: "w", campaignId: "c", locationId, edges: [], gameSeed: 1, now: 30 });

beforeEach(() => void (travailleurs = [{ entityId: "bourgmestre", metadata: {} }]));

describe("la vie d'un lieu, et celle des rues (V5-65)", () => {
  it("la page d'une ville, ce sont ses rues : la scène porte la ville, et le moteur n'y tire personne", async () => {
    const vie = await lire("cite");
    expect(vie).toMatchObject({ placeType: "street", cityId: "cite", workers: [], settlement: { population: 4_000 } });
    const scene = poserLaVie(emptyScene("cite", { day: 2, hour: 9, minute: 0 }), vie);
    expect(villeDeLaScene(scene)).toBe("s1");
    expect(zSceneState.parse(scene).life?.placeType).toBe("street");
    // Une journée passe : personne n'apparaît, ni ne reste de la veille.
    for (const s of [scene, advanceSceneTime(scene, 10 * 60)]) expect([s.present, s.sketches]).toEqual([[], []]);
  });

  it("un lieu de la ville garde sa vie, et un endroit sans ville n'en a pas", async () => {
    expect(await lire("taverne")).toMatchObject({ placeType: "tavern", cityId: "cite", workers: [{ entityId: "bourgmestre" }] });
    expect(await lire("clairiere")).toBeNull();
  });

  it("une partie déjà dans la rue y retrouve sa ville au premier tour, une seule fois ; en route ou ailleurs, rien n'est lu", async () => {
    const hydrater = (scene: SceneState) => avecSaVille({} as SupabaseClient<Database>, { scene, worldId: "w", campaignId: "c" });
    const street = { townId: "cite" } as unknown as SceneState["street"];
    const avant = { ...emptyScene("cite"), street };
    const apres = await hydrater(avant);
    expect(apres.life).toMatchObject({ locationId: "cite", cityId: "cite", placeType: "street" });
    lectures = 0;
    for (const s of [apres, { ...avant, voyage: {} as SceneState["voyage"] }, { ...emptyScene("clairiere"), street }]) expect(await hydrater(s)).toBe(s);
    expect(lectures).toBe(0);
  });
});
