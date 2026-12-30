import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SceneState } from "@/src/core/rules/scene";
import type { Intimates } from "@/src/core/worldgen/intime";

vi.mock("server-only", () => ({}));
let axes: Record<string, number> = {};
let liens: { source_entity_id: string; target_entity_id: string; relation_type: string }[] = [];
let ages: Record<string, number | undefined> = {};
const revele = vi.fn(async (_s: unknown, p: { facets: string[] }) => ({ revealed: p.facets }));
const relie = vi.fn(async (_s: unknown, _p: { relationType: string }) => {
  void _p;
  return { ok: true };
});
const defait = vi.fn(async (_e: unknown) => {
  void _e;
});
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 0 } }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ revealFacets: revele }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => ({ currentDate: null }) }));
vi.mock("@/src/server/services/effetsDIntrigue", () => ({ releveDuTour: () => ({ ecrire: defait }) }));
vi.mock("@/src/server/repos/relations", () => ({ insertRelation: relie, listUnionsOf: async () => liens }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => [{ axes }] }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id === "ilwen" ? "Ilwen" : "Marek" })) }));
vi.mock("@/src/server/repos/events", () => ({ getSessionEventById: async () => ({ session_id: "s" }) }));
vi.mock("@/src/server/repos/sessions", () => ({ getSessionEventById: async () => ({ session_id: "s" }) }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async () => [
    { entity_id: "ilwen", block_type: "character", data: { age: ages.ilwen, pronouns: { sets: ["she"] } } },
    { entity_id: "ilwen", block_type: "personality", data: { __v: 1, poles: [], motive: null, intimacy: { orientation: { romantic: { genders: ["f"] } } } } },
    { entity_id: "pj", block_type: "character", data: { age: ages.pj, pronouns: { sets: ["she"] } } },
  ],
}));

const { fichesIntimes, suivreLIntime } = await import("./intime");

const STRICTE: Intimates = [-8, -8, -8, -8];
const LIBRE: Intimates = [8, 8, 8, 8];
const scene = (intimates: Intimates | null, presents = ["ilwen"]): SceneState =>
  ({
    locationId: "taverne",
    time: { day: 10, hour: 12, minute: 0 },
    present: presents.map((entityId) => ({ entityId, zone: "near" })),
    sketches: [],
    activeCombatId: null,
    life: {
      locationId: "taverne", placeType: "tavern", cityId: "ville", workers: [], agenda: [], regime: null, computed: [], news: [],
      settlement: { __v: 1, seed: 7, population: 5_000, zone: "bourg", wealth: "correcte", biome: "grassland", peoples: [], trades: [], history_present: { stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0, ...(intimates ? { intimates } : {}) } },
    },
  }) as unknown as SceneState;
const suivre = async (s: SceneState, texte: string) => (await suivreLIntime({} as never, { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Ada", callerId: "u", sessionEventId: "tour", scene: s, texte })).faits;

beforeEach(() => {
  axes = { friendship_hostility: 60, attraction_repulsion: 60 };
  liens = [];
  ages = { ilwen: 30, pj: 30 };
  for (const f of [revele, relie, defait]) f.mockClear();
});

describe("les usages demandés (V4-49)", () => {
  it("demander les coutumes les apprend toutes et les dit", async () => {
    const [fait] = await suivre(scene(STRICTE), "Quelles sont vos coutumes ?");
    expect(fait).toContain("Les familles arrangent les unions.");
    expect(revele.mock.calls[0]![1].facets).toContain("custom:arranged_by");
  });

  it("V4-326 — les coutumes disent la foi du lieu et celles qu'on y admet, même sans usages connus", async () => {
    const s = scene(null);
    s.life!.settlement.history_present!.faiths = [
      { id: "a", name: "Ordre du Soleil", family: null, share: 6, status: "first", ways: [] },
      { id: "b", name: "Culte de la Lune", family: null, share: 2, status: "hidden", ways: [] },
    ];
    const faits = await suivre(s, "Quelles sont vos coutumes ?");
    expect(faits).toHaveLength(1);
    expect(faits[0]).toContain("Ordre du Soleil");
    expect(faits[0]).not.toContain("Lune");
  });

  it("une autre phrase, ou un monde sans usages connus, ne coûte rien", async () => {
    expect(await suivre(scene(STRICTE), "Je commande une bière.")).toEqual([]);
    expect(await suivre(scene(null), "Quelles sont vos coutumes ?")).toEqual([]);
    expect(await suivre(scene(null), "Ilwen, épouse-moi")).toEqual([]);
    expect(revele).not.toHaveBeenCalled();
  });
});

describe("la demande en mariage (V4-49)", () => {
  it("la même demande est acceptée ici, refusée là par l'usage", async () => {
    expect((await suivre(scene(LIBRE), "Ilwen, veux-tu m'épouser ?"))[0]).toContain("promises l'une à l'autre");
    expect(relie.mock.calls[0]![1]).toMatchObject({ relationType: "partner_of", sourceEntityId: "pj", targetEntityId: "ilwen" });
    // « Annuler ce tour » saura défaire l'union.
    expect(defait).toHaveBeenCalledWith({ kind: "relation_added", source: "pj", type: "partner_of", target: "ilwen" });
    relie.mockClear();
    // Promises ailleurs, elles ne peuvent pas se marier dans cette ville-ci.
    liens = [{ source_entity_id: "pj", target_entity_id: "ilwen", relation_type: "partner_of" }];
    expect((await suivre(scene(STRICTE), "Ilwen, veux-tu m'épouser ?"))[0]).toContain("les usages d'ici refusent cette union");
    expect(relie).not.toHaveBeenCalled();
  });

  it("déjà promises, elles se marient", async () => {
    liens = [{ source_entity_id: "ilwen", target_entity_id: "pj", relation_type: "partner_of" }];
    expect((await suivre(scene(LIBRE), "Ilwen, célébrons nos noces !"))[0]).toContain("sont mariées");
    expect(relie.mock.calls[0]![1].relationType).toBe("married_to");
  });

  it("jamais avec une personne qui n'est pas adulte, ou dont l'âge n'est pas connu, ni venant d'une telle personne", async () => {
    for (const a of [{ ilwen: 17, pj: 30 }, { ilwen: undefined, pj: 30 }, { ilwen: 30, pj: 17 }, { ilwen: 30, pj: undefined }]) {
      ages = a;
      expect((await suivre(scene(LIBRE), "Ilwen, veux-tu m'épouser ?"))[0]).toContain("Aucune romance");
    }
    expect(relie).not.toHaveBeenCalled();
  });

  it("à plusieurs dans la pièce et sans nom dit, on ne devine pas à qui le personnage parle", async () => {
    expect(await suivre(scene(LIBRE, ["ilwen", "marek"]), "Veux-tu m'épouser ?")).toEqual([]);
  });

  it("sans lien assez fort, c'est non", async () => {
    axes = { friendship_hostility: 60 };
    expect((await suivre(scene(LIBRE), "Ilwen, veux-tu m'épouser ?"))[0]).toContain("pas assez fort");
  });
});

describe("fichesIntimes", () => {
  it("un mariage écrit l'emporte sur un couple, et l'intrigue garde son secret", () => {
    const l = [{ source_entity_id: "a", target_entity_id: "x", relation_type: "partner_of" }, { source_entity_id: "y", target_entity_id: "a", relation_type: "married_to" }];
    const [a, b] = fichesIntimes([{ entityId: "a", age: 40 }, { entityId: "b", age: null }], [], l, new Map([["b", { amourCache: true }]]));
    expect(a!.unionEcrite).toBe("married");
    expect(b).toMatchObject({ unionEcrite: null, amourCache: true, age: null });
  });
});
