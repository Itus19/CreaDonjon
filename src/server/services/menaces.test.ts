import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { IntrigueSideEffect } from "@/src/core/rules/turnUndo";
import type { ThreatState } from "@/src/core/threats/threats";
import type { RegimeBlockData } from "@/src/core/worldgen/regime";

/**
 * V4-240 — Les menaces, branchées de bout en bout sur un monde en mémoire :
 * Ostral et, à une journée de route, la ruine de Vieille-Tour. Le repaire
 * naît, avance, se défend et se détruit ; « Annuler ce tour » le défait. Les
 * règles sont testées dans `src/core/threats/threats.test.ts`.
 */
type Bloc = { id: string; entity_id: string; entity_name: string; block_type: string; data: unknown; version: number; display: unknown; display_order: number; visibility_level: string; visibility_scope_id: null };
type Lien = { id: string; source_entity_id: string; relation_type: string; target_entity_id: string; visibility_level: string; metadata?: { notable?: string } };
const monde = { blocs: [] as Bloc[], liens: [] as Lien[], noms: new Map<string, string>(), releves: [] as IntrigueSideEffect[], n: 0, scene: null as SceneState | null };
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
  listBlocksOfTypeForWorld: async (_s: unknown, _w: string, type: string | string[]) => monde.blocs.filter((b) => [type].flat().includes(b.block_type)),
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
  return { ...(await orig<object>()), readGameSeed: async () => 12, readTableSettings: async () => ({ ...DEFAULT_TABLE_SETTINGS, world_seed: 12, solo_intrigue_density: "turbulent" }) };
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

const fiche = (key: string, name: string, challengeRating: number, xp: number, type: string) => ({ key, name, challengeRating, xp, type });
const BESTIAIRE = [fiche("owlbear", "Ours-hibou", 3, 700, "monstrosity"), fiche("cockatrice", "Cocatrix", 0.5, 100, "monstrosity"), fiche("wolf", "Loup", 0.25, 50, "beast")];
const jeu = { bestiaire: BESTIAIRE, lecturesDuBestiaire: 0, surgies: [] as { genre: string; menace?: { blockId: string; aLaSource: boolean; creatures: readonly { key: string }[] } }[], offres: [] as { offre: { kind: string } }[] };
vi.mock("@/src/server/repos/campaigns", async (orig) => ({ ...(await orig<object>()), getCampaignById: async () => ({ id: "c", ruleset_id: "rs", world_id: "w" }) }));
vi.mock("@/src/server/services/encounters", async (orig) => ({
  ...(await orig<object>()),
  listMonstersForRuleset: async () => {
    jeu.lecturesDuBestiaire++;
    return jeu.bestiaire;
  },
}));
vi.mock("@/src/server/repos/sceneStates", async (orig) => ({
  ...(await orig<object>()),
  getSceneState: async () => monde.scene,
  putSceneState: async (_s: unknown, p: { state: SceneState }) => {
    monde.scene = p.state;
  },
}));
vi.mock("@/src/server/services/sessions", async (orig) => ({ ...(await orig<object>()), getOrOpenSessionForCampaign: async () => "s" }));
vi.mock("@/src/server/services/embuscade", () => ({
  faireSurgirLaRencontre: async (_s: unknown, p: (typeof jeu.surgies)[number]) => {
    jeu.surgies.push(p);
    return { faits: ["Elles surgissent."], creatures: ["creature-1"], noms: ["Cocatrix"], combat: true };
  },
}));
vi.mock("@/src/server/services/lieuxAlentour", async (orig) => ({
  ...(await orig<object>()),
  lireLaCarte: async () => ({ map: { places: [{ siteId: "v-ostral", entity: { id: OSTRAL } }], ruinPages: [{ siteId: "vieille-tour", entity: { id: "page-ruine" } }], world: { seed: 7, presentYear: 1000, links: [], sites: [{ id: "vieille-tour", settlement: { biome: "taiga" } }] } } }),
}));
vi.mock("@/src/server/services/soloQuests", async (orig) => ({
  ...(await orig<object>()),
  offrirQuete: async (_s: unknown, p: (typeof jeu.offres)[number]) => {
    jeu.offres.push(p);
    return { ok: true, blockId: "00000000-0000-4000-9000-000000000001", title: "Contre ce qui rôde" };
  },
}));

const { faireVivreLesIntrigues, defaireEffetsDIntrigue } = await import("./intrigues");
const { defendreLaSource } = await import("./rencontresDeMenace");
const { apresLeCombatDeLaMenace, demanderDeLAideContreUneMenace, lireLaPrime, detruireMenaceDeQuete, menacesSurLesRoutes } = await import("./menaces");
const supabase = {} as SupabaseClient<Database>;
const OSTRAL = "ville-ostral";
const ruine = ["vieille-tour", "Vieille-Tour", ["v-ostral", 12], 40, 200, null, null];
const generated = (ruins: unknown[]) => ({
  world: { sites: [{ id: "v-ostral", name: "Ostral" }], links: [] },
  history: { __v: 1, startYear: 0, presentYear: 354, climate: { globalAnomalyC: 0, centuryTrendC: 0 }, towns: [["v-ostral", 1, [], 3000, 354, null, null, [], []]], states: [], ruins, grudges: [] },
});

beforeEach(() => {
  Object.assign(monde, { blocs: [], liens: [], noms: new Map(), releves: [], n: 0, scene: null });
  Object.assign(jeu, { bestiaire: BESTIAIRE, lecturesDuBestiaire: 0, surgies: [], offres: [] });
  monde.noms.set(OSTRAL, "Ostral");
  bloc(OSTRAL, "settlement", { __v: 1, seed: 1, population: 3_000, zone: "ville", wealth: "modeste", biome: "temperate_deciduous_forest", siteId: "v-ostral" });
  lien(OSTRAL, "part_of", "region");
  monde.noms.set("monde", "Chronique");
  bloc("monde", "generated_world", generated([ruine]));
});

const menace = () => monde.blocs.find((b) => b.block_type === "threat");
const etat = () => menace()!.data as ThreatState;
const regime = () => monde.blocs.find((b) => b.block_type === "regime")?.data as RegimeBlockData | undefined;
const alaSemaine = (w: number, weeks: Record<string, number>) => ({ ...emptyScene(OSTRAL), time: { day: w * 7 + 1, hour: 10, minute: 0 }, intrigueWeeks: weeks }) as SceneState;
async function vivre(de: number, a: number, jusqua: () => boolean, pas = 4) {
  let weeks: Record<string, number> = { [OSTRAL]: de };
  for (let w = de + pas; w <= a; w += pas) {
    monde.releves = [];
    const avant = structuredClone(monde.blocs);
    monde.scene = alaSemaine(w, weeks);
    const out = await faireVivreLesIntrigues(supabase, { campaignId: "c", worldId: "w", callerId: "u", playerEntityId: null, scene: monde.scene, sessionId: "s" });
    weeks = { ...out.intrigueWeeks };
    if (jusqua()) return { semaine: w, avant };
  }
  return null;
}
/** Une menace posée d'avance, à l'étape voulue. */
function poser(patch: Partial<ThreatState> = {}) {
  const id = creerFiche("Le repaire de Vieille-Tour");
  const state: ThreatState = {
    __v: 1, kind: "lair", siteId: OSTRAL, source: { siteId: "vieille-tour", name: "Vieille-Tour", ruin: true }, cause: { kind: "ruin", id: "ruin:200:vieille-tour", year: 200 },
    seed: 77, stage: 2, peak: 2, status: "active", startedWeek: 1, stageEndsWeek: 90, endedWeek: null, responses: [], victims: [], ...patch,
  } as ThreatState;
  bloc(id, "threat", state);
  return menace()!;
}
const surgir = { worldId: "w", campaignId: "c", callerId: "u", pcEntityId: "pj", locale: "fr" as const, pcLevel: 2, perceptionPassive: 12 };
const offre = { worldId: "w", campaignId: "c", sessionId: "s", sessionEventId: "ev", callerId: "u", playerEntityId: "pj", destiny: "ordinary" as never };

/** À la graine de ce monde, le repaire naît avant cette semaine : les deux contre-épreuves vivent aussi longtemps. */
const NAISSANCE = 60;

describe("les menaces au serveur — V4-240", () => {
  it("un repaire naît de la ruine voisine, sur une page réservée au MJ ; l'annulation le défait", async () => {
    const nee = await vivre(0, NAISSANCE, () => menace() !== undefined);
    expect(nee).not.toBeNull();
    expect(etat()).toMatchObject({ kind: "lair", siteId: OSTRAL, source: { name: "Vieille-Tour" }, cause: { kind: "ruin" } });
    expect(menace()!.visibility_level).toBe("gm");
    // Le bestiaire ne se lit qu'à une naissance.
    expect(jeu.lecturesDuBestiaire).toBe(1);
    expect(monde.releves).toContainEqual({ kind: "entity_created", entity_id: menace()!.entity_id });
    await defaireEffetsDIntrigue(supabase, { worldId: "w", effets: monde.releves, callerId: "u" });
    expect(menace()).toBeUndefined();
  }, 60_000);

  it("sans ruine ni fléau, ou sans créature dans le ruleset, rien ne naît", async () => {
    const depart = structuredClone({ blocs: monde.blocs, liens: monde.liens });
    jeu.bestiaire = [BESTIAIRE[2]!];
    expect(await vivre(0, NAISSANCE, () => menace() !== undefined)).toBeNull();
    expect(jeu.lecturesDuBestiaire).toBeGreaterThan(0);
    Object.assign(monde, depart);
    monde.blocs.find((b) => b.block_type === "generated_world")!.data = generated([]);
    jeu.bestiaire = BESTIAIRE;
    jeu.lecturesDuBestiaire = 0;
    expect(await vivre(0, NAISSANCE, () => menace() !== undefined)).toBeNull();
    expect(jeu.lecturesDuBestiaire).toBe(0);
  }, 60_000);

  it("une menace avance avec les semaines, pèse sur le régime et s'écrit dans la mémoire des torts", async () => {
    poser({ stageEndsWeek: 6 });
    const fin = await vivre(4, 80, () => etat().status !== "active");
    expect(fin).not.toBeNull();
    expect(regime()).toBeDefined();
    const torts = (monde.blocs.find((b) => b.entity_id === OSTRAL && b.block_type === "wrongs")?.data as { live: { cause: { kind: string; id: string }; authorId: string | null }[] } | undefined)?.live ?? [];
    const lesSiens = torts.filter((t) => t.cause.kind === "threat");
    expect(lesSiens.length).toBeGreaterThan(0);
    expect(lesSiens.every((t) => t.authorId === null && t.cause.id === menace()!.entity_id)).toBe(true);
  });

  it("un combat gagné sur la route la fait reculer ; à sa source, il la détruit ; perdu ou sans mort, rien ne change", async () => {
    const b = poser();
    const scene = (aLaSource: boolean) => (monde.scene = { ...alaSemaine(10, {}), menace: { blockId: b.id, aLaSource, creatures: ["x", "y"] } } as SceneState);
    const p = { campaignId: "c", callerId: "u" };
    expect(await apresLeCombatDeLaMenace(supabase, { ...p, scene: scene(false), gagne: true, morts: new Set(["autre"]) })).toEqual([]);
    expect(await apresLeCombatDeLaMenace(supabase, { ...p, scene: scene(false), gagne: false, morts: new Set(["x"]) })).toEqual([]);
    expect(etat().stage).toBe(2);
    expect(monde.scene!.menace).toBeUndefined();
    expect(await apresLeCombatDeLaMenace(supabase, { ...p, scene: scene(false), gagne: true, morts: new Set(["x"]) })).toHaveLength(1);
    expect(etat()).toMatchObject({ stage: 1, status: "active" });
    expect(monde.releves[0]).toMatchObject({ kind: "block_before", block_id: b.id });
    expect(await apresLeCombatDeLaMenace(supabase, { ...p, scene: scene(true), gagne: true, morts: new Set(["x"]) })).toHaveLength(1);
    expect(etat().status).toBe("destroyed");
    // Annuler rend la menace telle qu'elle était.
    await defaireEffetsDIntrigue(supabase, { worldId: "w", effets: [...monde.releves].reverse(), callerId: "u" });
    expect(etat().status).toBe("active");
  });

  it("ses créatures viennent du ruleset, bornées par l'étape, et défendent la ruine où elle a sa source", async () => {
    const b = poser({ stage: 1, peak: 1 });
    expect((await defendreLaSource(supabase, { ...surgir, locationId: OSTRAL, day: 80 })).creatures).toEqual([]);
    expect((await defendreLaSource(supabase, { ...surgir, locationId: "page-ruine", day: 80 })).combat).toBe(true);
    expect(jeu.surgies).toHaveLength(1);
    expect(jeu.surgies[0]).toMatchObject({ genre: "menace", menace: { blockId: b.id, aLaSource: true } });
    expect(jeu.surgies[0]!.menace!.creatures.map((c) => c.key)).toEqual(["cockatrice"]);
    expect(await menacesSurLesRoutes(supabase, { worldId: "w", places: [{ siteId: "v-ostral", entity: { id: OSTRAL } }] })).toEqual([{ blockId: b.id, stage: 1, siteIds: ["v-ostral", "vieille-tour"] }]);
    (b.data as ThreatState).status = "destroyed";
    expect((await defendreLaSource(supabase, { ...surgir, locationId: "page-ruine", day: 81 })).creatures).toEqual([]);
    expect(await menacesSurLesRoutes(supabase, { worldId: "w", places: [] })).toEqual([]);
  });

  it("la prime de la ville ouvre une seule quête, et la quête réussie détruit la source", async () => {
    poser({ responses: [{ week: 3, stage: 1, response: "bounty", helped: false }] });
    const demande = () => lireLaPrime(supabase, { ...offre, menaces: [etat()], cityId: OSTRAL });
    expect(await demande()).toMatchObject({ donneur: null });
    expect(await demande()).toBeNull();
    // Le proche d'une victime n'a plus de quête à confier non plus : une menace n'en porte qu'une.
    expect(await demanderDeLAideContreUneMenace(supabase, { ...offre, menaces: [{ ...etat(), petitionerId: "proche" }], presents: [{ id: "proche", name: "Odile" }] })).toBeNull();
    expect(jeu.offres).toHaveLength(1);
    expect(jeu.offres[0]!.offre.kind).toBe("annonce");
    monde.scene = alaSemaine(10, {});
    expect(await detruireMenaceDeQuete(supabase, { campaignId: "c", worldId: "w", callerId: "u", questBlockId: etat().questBlockId!, sessionId: "s" })).toBe(true);
    expect(etat().status).toBe("destroyed");
  });
});
