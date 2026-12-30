import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { SeededRng } from "@/src/core/dice/rng";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { gensDuLieu } from "@/src/core/rules/sceneLife";
import { langueTiree } from "@/src/core/worldgen/langue";

/** V4-310 — Qui a un accent, vu d'où l'on est. Les règles sont testées dans `src/core/plume/accents.test.ts`. */

vi.mock("server-only", () => ({}));

const AUBERGE = "auberge";
const PORT = "port";
let relations: { source_entity_id: string; target_entity_id: string; relation_type: string }[];
let lectures: string[];
const ville = (peoples: { key: string; share: number }[]) => ({ __v: 1, seed: 5, population: 9000, zone: "capitale", wealth: "correcte", biome: "temperate_deciduous_forest", peoples, trades: [{ key: "forgeron", share: 1 }] });
const NORD = ville([{ key: "nord", share: 90 }, { key: "sud", share: 10 }]);
/** Une ville mêlée, pour croiser assez de voyageurs de l'autre peuple. */
const MELEE = ville([{ key: "nord", share: 60 }, { key: "sud", share: 40 }]);
const SUD = ville([{ key: "sud", share: 100 }]);

vi.mock("@/src/server/repos/relations", () => ({
  listFamilyRelationsForWorld: async () => [],
  listRelationsOfTypesFromSources: async (_s: unknown, p: { sourceIds: string[] }) => (lectures.push("attaches"), relations.filter((r) => p.sourceIds.includes(r.source_entity_id))),
  listPartOfRelationsForWorld: async () => (lectures.push("lieux"), [{ source_entity_id: "quai", target_entity_id: PORT }]),
}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [] }));
vi.mock("@/src/server/services/blocks", () => ({}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async () => (lectures.push("villes"), [{ entity_id: PORT, block_type: "settlement", data: SUD }]),
  getTonguesForWorld: async () => (lectures.push("langues"), { seed: 7, tongues: [["nord", langueTiree(new SeededRng(1))], ["sud", langueTiree(new SeededRng(2))]] }),
}));

const { accentEntendu } = await import("./accents");
const entendre = (scene: SceneState, personneId: string) => accentEntendu({} as SupabaseClient<Database>, { worldId: "w", scene, personneId });
const sceneA = (settlement: unknown, jour = 3) => ({ ...emptyScene(AUBERGE, { day: jour, hour: 20, minute: 0 }), life: { locationId: AUBERGE, placeType: "inn", cityId: "capitale", workers: [], agenda: [], regime: null, computed: [], news: [], settlement } }) as unknown as SceneState;

beforeEach(() => {
  relations = [{ source_entity_id: "Nour", target_entity_id: "quai", relation_type: "works_at" }, { source_entity_id: "Bran", target_entity_id: AUBERGE, relation_type: "works_at" }];
  lectures = [];
});

describe("accentEntendu", () => {
  it("une personne a un accent loin de chez elle, le même partout, et aucun dans son pays", async () => {
    const loin = await entendre(sceneA(NORD), "Nour");
    expect(loin?.regles.length).toBeGreaterThanOrEqual(2);
    expect(await entendre(sceneA(NORD, 40), "Nour")).toEqual(loin);
    expect(await entendre(sceneA(SUD), "Nour")).toBeNull();
    expect(await entendre({ ...sceneA(SUD), locationId: "quai" }, "Nour")).toBeNull();
  });

  it("qui est d'ici, ou d'on ne sait où, n'en a pas, et rien ne se lit du monde", async () => {
    expect(await entendre(sceneA(NORD), "Bran")).toBeNull();
    expect(await entendre(sceneA(NORD), "Inconnue")).toBeNull();
    expect(lectures).toEqual(["attaches", "attaches"]);
  });

  it("parmi les gens calculés, seuls ceux de passage d'un autre peuple en ont un, même une fois ancrés", async () => {
    let trouves = 0;
    for (let jour = 0; jour < 400; jour += 7) {
      const scene = sceneA(MELEE, jour);
      for (const o of gensDuLieu(scene)) {
        const accent = await entendre(scene, `calc-${o.seed}`);
        const etranger = (o.role === "lodger" || o.role === "passing") && o.people === "sud";
        expect(accent !== null).toBe(etranger);
        if (!etranger) continue;
        trouves++;
        const ancree = { ...scene, life: { ...scene.life!, workers: [{ entityId: "Zed", seed: o.seed }] } };
        expect(await entendre(ancree, "Zed")).toEqual(accent);
      }
    }
    expect(trouves).toBeGreaterThan(3);
    expect(lectures).not.toContain("attaches");
  });

  it("en route, ou dans une ville sans peuples, personne n'a d'accent et rien ne se lit", async () => {
    expect(await entendre(emptyScene("route", { day: 1, hour: 1, minute: 0 }), "Nour")).toBeNull();
    expect(await entendre(sceneA(ville([])), "Nour")).toBeNull();
    expect(lectures).toEqual([]);
  });
});
