import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { zFilsDeLaScene } from "@/src/core/rules/tamisDuPresent";
import type { IntrigueState } from "@/src/core/intrigues/progress";
import type { IntrigueSideEffect } from "@/src/core/rules/turnUndo";
import type { Wrong } from "@/src/core/intrigues/wrongs";

/**
 * V4-239 — Les querelles de maisons, branchées de bout en bout sur un monde
 * en mémoire à deux villes : Hornver, dont l'État vient de perdre une guerre,
 * rompt son alliance avec la maison de Clairval ; le tort s'écrit dans la
 * mémoire de Clairval, et « Annuler ce tour » le défait. Les règles sont
 * testées dans `src/core/intrigues/querelles.test.ts`.
 */
type Bloc = { id: string; entity_id: string; entity_name: string; block_type: string; data: unknown; version: number; display: unknown; display_order: number; visibility_level: string; visibility_scope_id: null };
type Lien = { id: string; source_entity_id: string; relation_type: string; target_entity_id: string; visibility_level: string; metadata?: { notable?: string } };
const monde = { blocs: [] as Bloc[], liens: [] as Lien[], noms: new Map<string, string>(), releves: [] as IntrigueSideEffect[], n: 0, lecturesDeVilles: 0 };
const uuid = () => `00000000-0000-4000-8000-${String(++monde.n).padStart(12, "0")}`;
const bloc = (entity_id: string, block_type: string, data: unknown, visibility_level = "gm") => monde.blocs.push({ id: uuid(), entity_id, entity_name: monde.noms.get(entity_id) ?? "", block_type, data: structuredClone(data), version: 1, display: {}, display_order: 0, visibility_level, visibility_scope_id: null });
const lien = (source: string, type: string, target: string, metadata?: { notable?: string }, visibility_level = "gm") => monde.liens.push({ id: uuid(), source_entity_id: source, relation_type: type, target_entity_id: target, visibility_level, ...(metadata ? { metadata } : {}) });
const creerFiche = (name: string) => {
  const id = uuid();
  monde.noms.set(id, name);
  return id;
};
const maj = (p: { id: string; data: unknown }) => {
  const b = monde.blocs.find((x) => x.id === p.id)!;
  b.data = structuredClone(p.data);
  b.version++;
  return { ok: true };
};

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/relations", async (orig) => ({
  ...(await orig<object>()),
  listPartOfRelationsForWorld: async () => monde.liens.filter((l) => l.relation_type === "part_of"),
  listAllRelationsForWorld: async () => monde.liens,
  listNotablePagesForCity: async (_s: unknown, _w: string, cityId: string) => new Map(monde.liens.flatMap((l) => (l.relation_type === "located_in" && l.target_entity_id === cityId && l.metadata?.notable ? [[l.metadata.notable, l.source_entity_id] as const] : []))),
  insertRelation: async (_s: unknown, p: { sourceEntityId: string; relationType: string; targetEntityId: string; visibilityLevel: string; metadata?: { notable?: string } }) => {
    lien(p.sourceEntityId, p.relationType, p.targetEntityId, p.metadata, p.visibilityLevel);
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/relations", async (orig) => ({
  ...(await orig<object>()),
  addRelation: async (_s: unknown, p: { sourceEntityId: string; relationType: string; targetEntityId: string }) => {
    lien(p.sourceEntityId, p.relationType, p.targetEntityId);
    return { ok: true };
  },
  removeRelation: async (_s: unknown, id: string) => {
    monde.liens = monde.liens.filter((l) => l.id !== id);
  },
}));
vi.mock("@/src/server/repos/blocks", async (orig) => ({
  ...(await orig<object>()),
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => monde.blocs.filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type)),
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[], type: string) => monde.blocs.filter((b) => ids.includes(b.entity_id) && b.block_type === type),
  listBlocksOfTypeForWorld: async (_s: unknown, _w: string, type: string | string[]) => {
    if (type === "settlement") monde.lecturesDeVilles++;
    return monde.blocs.filter((b) => [type].flat().includes(b.block_type));
  },
  getBlockById: async (_s: unknown, id: string) => monde.blocs.find((b) => b.id === id) ?? null,
  deleteBlock: async (_s: unknown, id: string) => {
    monde.blocs = monde.blocs.filter((b) => b.id !== id);
  },
}));
vi.mock("@/src/server/repos/entities", async (orig) => ({
  ...(await orig<object>()),
  listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.flatMap((id) => (monde.noms.has(id) ? [{ id, name: monde.noms.get(id)! }] : [])),
  softDeleteEntity: async (_s: unknown, id: string) => {
    monde.blocs = monde.blocs.filter((b) => b.entity_id !== id);
    return { deleted: monde.noms.delete(id) };
  },
}));
vi.mock("@/src/server/services/blocks", async (orig) => ({
  ...(await orig<object>()),
  createBlockWithData: async (_s: unknown, p: { entityId: string; blockType: string; data: unknown; visibilityLevel: string }) => {
    bloc(p.entityId, p.blockType, p.data, p.visibilityLevel);
    return { ok: true };
  },
  updateBlockContent: async (_s: unknown, p: { id: string; data: unknown }) => maj(p),
}));
vi.mock("@/src/server/services/entities", async (orig) => ({ ...(await orig<object>()), createEntity: async (_s: unknown, p: { name: string }) => ({ id: creerFiche(p.name) }) }));
vi.mock("@/src/server/services/promotion", async (orig) => ({
  ...(await orig<object>()),
  promoteToEntity: async (_s: unknown, p: { name: string; visibilityLevel: string; personality: { poleDeltas: Record<string, number>; rest: object } }) => {
    const id = creerFiche(p.name);
    bloc(id, "personality", { __v: 1, poles: Object.entries(p.personality.poleDeltas).map(([key, value]) => ({ key, value })), ...p.personality.rest }, p.visibilityLevel);
    return { ok: true, entity: { id } };
  },
}));
vi.mock("@/src/server/services/sceneGeneration", async (orig) => ({ ...(await orig<object>()), generateForScene: async () => ({ error: "hors_test" }) }));
vi.mock("@/src/server/repos/entityTrueNames", async (orig) => ({ ...(await orig<object>()), listTrueNamesForEntities: async () => [], upsertTrueName: async () => undefined }));
vi.mock("@/src/server/services/psyche", async (orig) => ({ ...(await orig<object>()), addAttitudeEvent: async () => ({ ok: true }) }));
vi.mock("@/src/server/repos/psyche", async (orig) => ({ ...(await orig<object>()), getAttitude: async () => null, upsertAttitude: async () => undefined }));
vi.mock("@/src/server/services/timeline", async (orig) => ({ ...(await orig<object>()), addTimelineEvent: async () => ({ ok: true }) }));
vi.mock("@/src/server/services/permissions", async (orig) => ({ ...(await orig<object>()), isWorldAdmin: async () => true }));
vi.mock("@/src/server/ai/resolveProvider", async (orig) => ({ ...(await orig<object>()), resolveProviderAnnexe: async () => null }));
vi.mock("@/src/server/services/tableSettings", async (orig) => {
  const { DEFAULT_TABLE_SETTINGS } = await import("@/src/core/campaigns/tableSettings");
  return { ...(await orig<object>()), readGameSeed: async () => 12, readTableSettings: async () => ({ ...DEFAULT_TABLE_SETTINGS, world_seed: 12 }) };
});
vi.mock("@/src/server/services/worlds", async (orig) => {
  const { DEFAULT_CALENDAR } = await import("@/src/core/calendar/defaultCalendar");
  return { ...(await orig<object>()), getCalendar: async () => ({ ...DEFAULT_CALENDAR, currentDate: { year: 354, month: 3, day: 1, precision: "day", end: null, label: null } }) };
});
vi.mock("@/src/server/repos/sessions", async (orig) => ({
  ...(await orig<object>()),
  nextEventSeq: async () => 1,
  insertSessionEvent: async (_s: unknown, p: { payload: { intrigue_effect?: IntrigueSideEffect } }) => {
    if (p.payload.intrigue_effect) monde.releves.push(structuredClone(p.payload.intrigue_effect));
    return { id: "ev" };
  },
}));

const { faireVivreLesIntrigues, defaireEffetsDIntrigue } = await import("./intrigues");
const supabase = {} as SupabaseClient<Database>;
const FICHE = { __v: 1, species: null, background: null, classes: [], abilities: { method: "standard_array", base: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, choices: {}, hp_method: "fixed", portrait_asset_id: null };
const HORNVER = "ville-hornver";
const CLAIRVAL = "ville-clairval";
const ville = (id: string, nom: string, seed: number, siteId: string) => {
  monde.noms.set(id, nom);
  bloc(id, "settlement", { __v: 1, seed, population: 3_000, zone: "ville", wealth: "modeste", biome: "temperate_deciduous_forest", siteId });
  lien(id, "part_of", "region");
};

beforeEach(() => {
  Object.assign(monde, { blocs: [], liens: [], noms: new Map(), releves: [], n: 0, lecturesDeVilles: 0 });
  ville(HORNVER, "Hornver", 1, "v-hornver");
  ville(CLAIRVAL, "Clairval", 2, "v-clairval");
  monde.noms.set("monde", "Chronique");
  bloc("monde", "timeline", { __v: 1, groupBy: "none", entries: [{ id: "history:war_end:352:s-clairval+s-hornver", date: { year: 352, month: null, day: null, precision: "year", end: null, label: null }, kind: "war", title: "Paix : victoire de Vriia sur Grania", summary: "", visibility: { level: "public", scopeId: null } }] });
  bloc("monde", "generated_world", {
    history: {
      __v: 1,
      startYear: 0,
      presentYear: 354,
      climate: { globalAnomalyC: 0, centuryTrendC: 0 },
      towns: [["v-hornver", 1, [[1, "s-hornver"]], 3000, 354, null, null, [], []], ["v-clairval", 1, [[1, "s-clairval"]], 3000, 354, null, null, [], []]],
      states: [["s-hornver", "Grania", 1, null, null, [], [354, 1], []], ["s-clairval", "Vriia", 1, null, null, [], [354, 1], []]],
      ruins: [],
      grudges: [],
    },
  });
});

const scene = (locationId: string, semaine: number, intrigueWeeks: Record<string, number>) => ({ __v: 4, locationId, present: [], time: { day: semaine * 7 + 1, hour: 10, minute: 0 }, recentEvents: [], intrigueWeeks }) as unknown as SceneState;
const intrigues = () => monde.blocs.filter((b) => b.block_type === "intrigue").map((b) => ({ id: b.entity_id, ...(b.data as IntrigueState) }));
const torts = (ville: string) => (monde.blocs.find((b) => b.entity_id === ville && b.block_type === "wrongs")?.data as { live: Wrong[] } | undefined)?.live ?? [];
async function vivre(ville: string, de: number, a: number, jusqua: () => boolean) {
  let weeks: Record<string, number> = { [ville]: de };
  for (let w = de + 2; w <= a; w += 2) {
    const avant = structuredClone({ blocs: monde.blocs, liens: monde.liens });
    monde.releves = [];
    const out = await faireVivreLesIntrigues(supabase, { campaignId: "c", worldId: "w", callerId: "u", playerEntityId: null, scene: scene(ville, w, weeks), sessionId: "s" });
    weeks = { ...out.intrigueWeeks };
    if (jusqua()) return { semaine: w, avant };
  }
  return null;
}

describe("les querelles de maisons au serveur — V4-239", () => {
  it("une alliance rompue entre deux villes écrit son tort dans la ville de la maison lésée ; l'annulation le défait ; il s'y lit ensuite", async () => {
    const fin = await vivre(HORNVER, 0, 60, () => torts(CLAIRVAL).length > 0);
    expect(fin).not.toBeNull();
    const querelle = intrigues().find((i) => i.templateKey === "alliance_rompue")!;
    expect(querelle.status).toBe("succeeded");
    const { chef, lese } = querelle.roles as { chef: string; lese: string };

    // Le tort est à Clairval, entre deux pages, avec l'intrigue pour cause ; Hornver ne le garde pas.
    expect(torts(CLAIRVAL)).toMatchObject([{ kind: "broken_oath", siteId: CLAIRVAL, victimId: lese, authorId: chef, cause: { kind: "intrigue", id: querelle.id } }]);
    expect(torts(HORNVER).some((t) => t.kind === "broken_oath")).toBe(false);
    // Chacun a sa page dans sa ville, réservée au MJ.
    const chezLui = (id: string) => monde.liens.find((l) => l.source_entity_id === id && l.relation_type === "located_in")!;
    expect(chezLui(chef)).toMatchObject({ target_entity_id: HORNVER, visibility_level: "gm" });
    expect(chezLui(lese)).toMatchObject({ target_entity_id: CLAIRVAL, visibility_level: "gm" });
    expect(monde.blocs.filter((b) => ["wrongs", "intrigue", "personality"].includes(b.block_type)).every((b) => b.visibility_level === "gm")).toBe(true);

    // « Annuler ce tour » : le bloc de Clairval est relevé et repart.
    expect(monde.releves).toContainEqual({ kind: "block_created", entity_id: CLAIRVAL, block_type: "wrongs" });
    const garde = structuredClone(monde.blocs);
    await defaireEffetsDIntrigue(supabase, { worldId: "w", effets: monde.releves, callerId: "u" });
    expect(torts(CLAIRVAL)).toEqual([]);
    monde.blocs = garde;

    // À Clairval, le tort trouve sa suite : l'auteur, qui vit ailleurs, est au vivier.
    const suite = await vivre(CLAIRVAL, fin!.semaine, fin!.semaine + 40, () => intrigues().some((i) => i.siteId === CLAIRVAL && i.wrongId?.includes("broken_oath")));
    expect(suite).not.toBeNull();
    expect(Object.values(intrigues().find((i) => i.siteId === CLAIRVAL && i.wrongId?.includes("broken_oath"))!.roles)).toContain(chef);
  });

  it("la date de mort écrite sur la fiche d'un chef ouvre la querelle, et un fait ne l'ouvre qu'une fois", async () => {
    // Le premier noble de Hornver a une page, et meurt la quatrième semaine.
    const { notablesOfCity } = await import("@/src/core/intrigues/notables");
    const { settlementForGame } = await import("@/src/core/worldgen/gameSeed");
    const { zSettlementBlockData } = await import("@/src/core/schemas/blocks/settlement");
    const { zCharacterBlockData } = await import("@/src/core/schemas/blocks/character");
    expect(zCharacterBlockData.safeParse(FICHE).success).toBe(true);
    const vues = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const settlement = monde.blocs.find((b) => b.entity_id === HORNVER && b.block_type === "settlement")!;
      settlement.data = { ...(settlement.data as object), seed };
      monde.blocs = monde.blocs.filter((b) => !["intrigue", "wrongs", "regime", "personality", "character", "text"].includes(b.block_type));
      monde.liens = monde.liens.filter((l) => l.relation_type === "part_of");
      const chef = notablesOfCity(settlementForGame(zSettlementBlockData.parse(settlement.data), 12), HORNVER).people.filter((n) => n.archetype === "noble").sort((a, b) => a.id.localeCompare(b.id))[0]!;
      const page = creerFiche("Orso");
      lien(page, "located_in", HORNVER, { notable: chef.id });
      bloc(page, "personality", { __v: 1, poles: [], motive: "duty", routine: "noble" });
      bloc(page, "character", { ...FICHE, death: { year: 354, month: 3, day: 22, precision: "day", end: null, label: null } });
      await vivre(HORNVER, 0, 12, () => false);
      const nees = intrigues().filter((i) => i.houseTrigger?.about === page);
      for (const i of nees) vues.add(i.templateKey);
      expect(new Set(nees.map((i) => i.templateKey)).size).toBe(nees.length);
      expect(nees.every((i) => i.startedWeek >= 3)).toBe(true);
      // V4-26 : sans fournisseur, une intrigue naît avec un nom et ses indices.
      expect(nees.every((i) => i.dressing && Object.keys(i.dressing.clues).length > 0)).toBe(true);
    }
    expect([...vues].some((k) => k === "succession_disputee" || k === "tutelle_d_un_heritier")).toBe(true);
  });
});

describe("la réserve du tamis du présent — V4-222", () => {
  it("un passage de la semaine y laisse ses faits, une fois chacun, avec ce qui les rattache à la ville", async () => {
    let s = scene(HORNVER, 2, {});
    const ids: string[] = [];
    for (let w = 2; w <= 40; w += 1) {
      s = await faireVivreLesIntrigues(supabase, { campaignId: "c", worldId: "w", callerId: "u", playerEntityId: null, scene: { ...s, time: { ...s.time, day: w * 7 + 1 } }, sessionId: "s" });
      const faits = s.fils!.faits;
      expect(new Set(faits.map((f) => f.id)).size).toBe(faits.length);
      ids.push(...faits.map((f) => f.id));
      expect(zFilsDeLaScene.safeParse(s.fils).success).toBe(true);
      expect(faits.every((f) => f.villeId === HORNVER)).toBe(true);
      // Un secret n'a jamais de phrase ; tout le reste en a une.
      expect(faits.every((f) => (f.phrase === undefined) === (f.affaire !== undefined))).toBe(true);
      // Rien n'arrive plus d'un bloc dans les nouvelles à dire.
      expect(s.life?.news ?? []).toEqual([]);
    }
    expect(ids.some((id) => id.startsWith("ev-"))).toBe(true);
    expect(ids.some((id) => id.startsWith("rumeur-"))).toBe(true);
  });
});
