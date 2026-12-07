import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";

/**
 * V3.2-167/168 — Câblage de la réputation : qui, dans la pièce, a entendu
 * parler du personnage, et sa réputation qui le précède à l'arrivée. Les
 * calculs (portée, déformation, jugement) sont testés dans `src/core/reputation/`.
 */

const BRAM = "11111111-1111-4111-8111-111111111111";
const ILSE = "22222222-2222-4222-8222-222222222222";
const MIRA = "33333333-3333-4333-8333-333333333333";
const PJ = "99999999-9999-4999-8999-999999999999";
const EDGES = [
  { source_entity_id: "taverne", target_entity_id: "ville" },
  { source_entity_id: "rue", target_entity_id: "ville" },
  { source_entity_id: "route", target_entity_id: "ailleurs" },
];
let admin = true;
let scene: SceneState | null = null;
let deeds: Record<string, unknown>[] = [];
let connus: { knowerId: string; facet: string | null; claim: string | null; source: string }[] = [];
let precede = true;
const savoirs: { facts: { knowerId: string; facet: string; claim: string; source: string }[]; sourceEventId: string | null }[] = [];
const souvenirs: { sourceEntityId: string; origin: string; sessionEventId: string | null }[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => admin }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene }));
vi.mock("@/src/server/repos/pcDeeds", () => ({ listPcDeeds: async () => deeds }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [{ id: PJ, name: "Ash" }] }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 42 }));
vi.mock("@/src/server/repos/relations", () => ({
  listPartOfRelationsForWorld: async () => EDGES,
  listRelationsOfTypeFromSources: async () => [],
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) =>
    types.includes("settlement") ? ids.filter((id) => id === "ville" || id === "ailleurs").map((id) => ({ entity_id: id, block_type: "settlement", data: { population: 5000 } })) : [],
}));
vi.mock("@/src/core/schemas/blocks/settlement", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/src/core/schemas/blocks/settlement")>()),
  zSettlementBlockData: { safeParse: (d: unknown) => ({ success: true, data: d }) },
}));
vi.mock("@/src/core/worldgen/gameSeed", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/src/core/worldgen/gameSeed")>()),
  settlementForGame: (d: { population: number }) => d,
}));
vi.mock("@/src/server/repos/npcKnowledge", () => ({
  listNpcKnowledge: async () => connus,
  insertNpcKnowledge: async (_s: unknown, p: (typeof savoirs)[number]) => {
    savoirs.push(p);
  },
}));
vi.mock("@/src/server/services/psyche", () => ({
  addAttitudeEvent: async (_s: unknown, p: (typeof souvenirs)[number]) => {
    souvenirs.push(p);
    return { ok: true };
  },
}));
// Les tirages à graine fixe sont testés dans le noyau ; ici, tout le monde entend, et la réputation précède quand on le veut.
vi.mock("@/src/core/reputation/rencontre", async (importOriginal) => {
  const vrai = await importOriginal<typeof import("@/src/core/reputation/rencontre")>();
  return {
    ...vrai,
    aEntendu: () => true,
    reputationQuiPrecede: (rumeurs: { deedId: string; version: string }[]) => (precede && rumeurs[0] ? { deedId: rumeurs[0].deedId, phrase: `Ta réputation t'a précédé : « ${rumeurs[0].version} ».` } : null),
  };
});

const { entendreParlerDuPersonnage, laReputationQuiPrecede } = await import("./reputation");
const supabase = {} as SupabaseClient<Database>;

function meurtre(): Record<string, unknown> {
  return {
    id: "d1",
    kind: "meurtre",
    gravity: "marquant",
    placeEntityId: "rue",
    occurredHour: 24 + 8,
    witnessIds: [ILSE],
    anonymousWitnesses: 3,
    victimEntityId: BRAM,
    factionEntityId: null,
    named: false,
    isTrue: true,
    summary: "Ash a tué Bram.",
    origin: "engine",
    sourceEventId: "t0",
  };
}

function sceneA(locationId: string, day: number, presents: string[] = []): SceneState {
  const base = emptyScene(locationId, { day, hour: 8, minute: 0 });
  return {
    ...base,
    present: presents.map((entityId) => ({ entityId, zone: "near" })),
    life: { locationId, news: [] },
  } as unknown as SceneState;
}

beforeEach(() => {
  admin = true;
  deeds = [meurtre()];
  connus = [];
  precede = true;
  scene = sceneA("taverne", 3, [PJ, ILSE, MIRA, BRAM]);
  savoirs.length = 0;
  souvenirs.length = 0;
});

describe("entendreParlerDuPersonnage — V3.2-168", () => {
  it("Mira a entendu la rumeur ; Ilse l'a vu de ses yeux et Bram en est la victime : eux ne l'apprennent pas par ouï-dire", async () => {
    connus = [{ knowerId: ILSE, facet: null, claim: "Ash a tué Bram.", source: "observation" }];
    expect(await entendreParlerDuPersonnage(supabase, { worldId: "w", campaignId: "c", pcEntityId: PJ, callerId: "u" })).toBe(1);
    expect(savoirs).toHaveLength(1);
    expect(savoirs[0]!.sourceEventId).toBeNull();
    expect(savoirs[0]!.facts).toMatchObject([{ knowerId: MIRA, facet: "rumour:d1", source: "rumour" }]);
    for (const s of souvenirs) expect(s).toMatchObject({ sourceEntityId: MIRA, origin: "system", sessionEventId: null });
  });

  it("une rumeur déjà entendue ne s'entend pas deux fois", async () => {
    connus = [
      { knowerId: ILSE, facet: null, claim: "Ash a tué Bram.", source: "observation" },
      { knowerId: MIRA, facet: "rumour:d1", claim: "…", source: "rumour" },
    ];
    expect(await entendreParlerDuPersonnage(supabase, { worldId: "w", campaignId: "c", pcEntityId: PJ, callerId: "u" })).toBe(0);
    expect(savoirs).toEqual([]);
    expect(souvenirs).toEqual([]);
  });

  it("sans haut fait, rien n'est tiré ni écrit", async () => {
    deeds = [];
    expect(await entendreParlerDuPersonnage(supabase, { worldId: "w", campaignId: "c", pcEntityId: PJ, callerId: "u" })).toBe(0);
    expect(savoirs).toEqual([]);
  });

  it("sans droit de MJ sur le monde, rien", async () => {
    admin = false;
    expect(await entendreParlerDuPersonnage(supabase, { worldId: "w", campaignId: "c", pcEntityId: PJ, callerId: "u" })).toBe(0);
    expect(savoirs).toEqual([]);
  });
});

describe("laReputationQuiPrecede — V3.2-168 §4.1", () => {
  const appel = (s: SceneState, avant: string | null) => laReputationQuiPrecede(supabase, { worldId: "w", campaignId: "c", pcEntityId: PJ, scene: s, avant, edges: EDGES });

  it("en arrivant d'une autre ville, la rumeur entre dans les nouvelles du lieu", async () => {
    const apres = await appel(sceneA("taverne", 3), "route");
    expect(apres.life?.news).toMatchObject([{ id: "reputation-ville-3", change: "event", told: false }]);
    expect(apres.life?.news[0]?.name).toMatch(/^Ta réputation t'a précédé/);
  });

  it("passer de la rue à la taverne de la même ville n'est pas arriver", async () => {
    const s = sceneA("taverne", 3);
    expect(await appel(s, "rue")).toBe(s);
  });

  it("une fois par jour d'arrivée, jamais en double", async () => {
    const une = await appel(sceneA("taverne", 3), "route");
    expect(await appel(une, "route")).toBe(une);
  });

  it("le tirage ne la fait pas précéder : la scène ne change pas", async () => {
    precede = false;
    const s = sceneA("taverne", 3);
    expect(await appel(s, "route")).toBe(s);
  });
});
