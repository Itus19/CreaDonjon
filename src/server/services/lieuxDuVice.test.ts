import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { advanceSceneTime } from "@/src/core/rules/scene";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { lieuxDuVice } from "@/src/core/worldgen/lieuxDuVice";
import type { OccupantPlaceType } from "@/src/core/worldgen/occupants";
import { placeTypeOf } from "@/src/core/worldgen/placePresence";
import { INTERDIT } from "@/src/core/worldgen/vice";

/** V4-217 — la base est simulée : une ville, ses lieux, ce que le personnage connaît. */
const ville = (laws: number[], users = 0.2): SettlementBlockData => ({
  __v: 1, seed: 11, population: 12_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [],
  history_present: { stability: 0.8, famine: null, epidemic: null, refugees: 0, war: null, vice: { users, weight: 0.2, laws } },
});
const base = {
  scene: null as SceneState | null,
  settlement: ville([0, 0, 0, 0]),
  lieux: [] as { id: string; name: string; type: OccupantPlaceType | null }[],
  connus: new Set<string>(),
  liens: [] as string[],
  admin: true,
};
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [] }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/services/villeConnue", () => ({ lireLaVille: async () => ({ townId: "hornver", townName: "Hornver", settlement: base.settlement, lieux: base.lieux }) }));
vi.mock("@/src/server/services/discoveries", () => ({
  listDiscoveredEntityIds: async () => base.connus,
  discoverEntity: async (_s: unknown, p: { entityId: string }) => void base.connus.add(p.entityId),
}));
vi.mock("@/src/server/services/entities", () => ({
  createImportedEntities: async (_s: unknown, p: { items: { name: string }[] }) => {
    const id = `page-${base.lieux.length}`;
    base.lieux.push({ id, name: p.items[0]!.name, type: null });
    return [{ id }];
  },
}));
vi.mock("@/src/server/repos/worldExport", () => ({
  insertImportedBlocks: async (_s: unknown, blocs: { entityId: string; data: unknown }[]) => {
    for (const b of blocs) base.lieux.find((l) => l.id === b.entityId)!.type = placeTypeOf("", zInfoboxBlockData.parse(b.data).entries);
  },
}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => base.admin }));
vi.mock("@/src/server/services/relations", () => ({ addRelation: async (_s: unknown, p: { sourceEntityId: string; targetEntityId: string }) => (base.liens.push(`${p.sourceEntityId}>${p.targetEntityId}`), { ok: true }) }));

const { repondreSurLeVice } = await import("./lieuxDuVice");
const demander = (text: string) => repondreSurLeVice({} as SupabaseClient<Database>, { worldId: "w", campaignId: "c", callerId: "u", entityId: "pj", text });

/** Une taverne de la ville à 21 h, sa vie calculée ; `lieu` choisit laquelle, donc ses habitués. */
function taverne(lieu: string): SceneState {
  const vide = { ...emptyScene(lieu, { day: 20, hour: 20, minute: 0 }), life: { locationId: lieu, placeType: "tavern", settlement: base.settlement, workers: [], agenda: [], regime: null, computed: [], news: [] } } as unknown as SceneState;
  return advanceSceneTime(vide, 60);
}

beforeEach(() => {
  Object.assign(base, { scene: emptyScene("hornver", { day: 20, hour: 12, minute: 0 }), settlement: ville([0, 0, 0, 0]), lieux: [], connus: new Set(), liens: [], admin: true });
});

describe("repondreSurLeVice", () => {
  it("dans la rue, un lieu ouvert se trouve seul : sa page naît dans la ville, une seule fois par lieu", async () => {
    const attendus = lieuxDuVice(base.settlement).filter((l) => l.type === "gambling_house").map((l) => l.name);
    expect(attendus.length).toBeGreaterThan(0);
    const dit = await demander("Je cherche un tripot");
    expect(dit.sceneARelire).toBe(true);
    expect(dit.facts[0]).toContain(attendus[0]);
    expect(base.lieux).toEqual([{ id: "page-0", name: attendus[0], type: "gambling_house" }]);
    expect(base.liens).toEqual(["page-0>hornver"]);
    expect(base.connus.has("page-0")).toBe(true);
    for (let i = 0; i < 6; i++) await demander("Je cherche un tripot");
    expect(base.lieux.map((l) => l.name)).toEqual(attendus);
  });

  it("un lieu que le wiki écrit passe d'abord", async () => {
    base.lieux = [{ id: "ecrit", name: "Le Tripot de Maud", type: "gambling_house" }];
    expect((await demander("Où est le tripot ?")).facts[0]).toContain("Le Tripot de Maud");
    expect(base.lieux).toHaveLength(1);
    expect(base.connus.has("ecrit")).toBe(true);
  });

  it("sous un interdit, la rue ne dit rien ; à la taverne, quelqu'un du milieu l'indique", async () => {
    base.settlement = ville([INTERDIT, 0, 0, 0]);
    expect((await demander("Où trouver une fumerie ?")).facts[0]).toContain("La loi interdit les fumeries ici");
    expect(base.lieux).toEqual([]);
    const reponses: string[] = [];
    for (let i = 0; i < 12; i++) {
      base.scene = taverne(`taverne-${i}`);
      reponses.push(...(await demander("Où trouver une fumerie ?")).facts);
    }
    expect(reponses.some((f) => f.includes("À voix basse"))).toBe(true);
    expect(base.lieux.length).toBeGreaterThan(0);
  });

  it("V4-337 : là où la garde ferme les yeux, la rue indique le tripot interdit", async () => {
    const libre = { ...ville([0, INTERDIT, 0, 0]), seed: 2 };
    base.settlement = { ...libre, history_present: { ...libre.history_present!, mores: [5, 10, 5, -5, 0, 0], traces: [{ key: "charter", since: 900, crisis: "revolt", borrowed: false }, { key: "council", since: 900, crisis: "revolt", borrowed: false }], shadow: {} } };
    expect((await demander("Je cherche un tripot")).facts[0]).toContain("la garde ferme les yeux");
    expect(base.lieux).toHaveLength(1);
  });

  it("ne dit rien pour une autre phrase, en combat, ou sans personne à qui parler", async () => {
    expect((await demander("Je regarde la rue")).facts).toEqual([]);
    base.scene = emptyScene("grenier", { day: 20, hour: 12, minute: 0 });
    expect((await demander("Je cherche un tripot")).facts).toEqual([]);
    base.scene = { ...emptyScene("hornver", { day: 20, hour: 12, minute: 0 }), activeCombatId: "x" };
    expect((await demander("Je cherche un tripot")).facts).toEqual([]);
  });

  it("une personne qui n'écrit pas dans ce monde n'y fait rien naître", async () => {
    base.admin = false;
    await demander("Je cherche un tripot");
    expect(base.lieux).toEqual([]);
  });
});
