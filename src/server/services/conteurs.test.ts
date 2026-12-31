import { mondeBrutDesBlocs } from "@/src/core/worldgen/rangementDuMonde";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import type { HistorySummary } from "@/src/core/schemas/blocks/historySummary";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { simulateHistory } from "@/src/core/worldgen/history/simulate";
import { lieuxDuResume } from "@/src/core/worldgen/history/pagesDesLieux";

/** V4-45 — la base est simulée en mémoire : le monde d'essai, et une guerre écrite à la main entre ses deux États. */
const [a, b] = MONDE_ESSAI.states;
const ANNEE = MONDE_ESSAI.presentYear - 120;
const GUERRE = `war_end:${ANNEE}:${a!.id}+${b!.id}`;
const resume: HistorySummary = {
  ...simulateHistory(MONDE_ESSAI, { years: 300 }).summary!,
  towns: [],
  legends: [],
  artefacts: [],
  places: [[2, "Vieux donjon", a!.capitalSiteId, 7, GUERRE, null, null]],
  accounts: [[GUERRE, [a!.id], [b!.id], 1, [120, 900], null, null]],
  erased: [],
};
type Bloc = { id: string; entity_id: string; block_type: string; version: number; display: object; visibility_level: string; visibility_scope_id: null; data: unknown };
const base = { blocs: [] as Bloc[], scene: null as SceneState | null, pages: 0, connues: [] as string[], admin: true };
const carte = () => base.blocs.find((x) => x.id === "carte")!;

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/blocks", () => {
  const lire = (ids: string[], types: string[]) => base.blocs.filter((x) => ids.includes(x.entity_id) && types.includes(x.block_type));
  return {
    listBlocksByTypeForEntities: async (_s: unknown, ids: string[], type: string) => lire(ids, [type]),
    listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => lire(ids, types),
    // V4-285 : le monde rangé à l'ancienne se range à sa première écriture.
    insertBlock: async (_s: unknown, i: { entityId: string; blockType: string; data: unknown; visibilityLevel: string }) => {
      const b: Bloc = { id: `b-${base.blocs.length}`, entity_id: i.entityId, block_type: i.blockType, version: 1, display: {}, visibility_level: i.visibilityLevel, visibility_scope_id: null, data: i.data };
      base.blocs.push(b);
      return structuredClone(b);
    },
    deleteBlock: async (_s: unknown, id: string) => void (base.blocs = base.blocs.filter((b) => b.id !== id)),
  };
});
vi.mock("@/src/server/repos/entities", () => ({
  listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id === "chien" ? "Rex" : "Bran", entity_kind: id === "chien" ? "creature" : "character" })),
}));
vi.mock("@/src/server/repos/worldExport", () => ({
  insertImportedBlocks: async (_s: unknown, items: { entityId: string; blockType: string; data: unknown; visibilityLevel: string }[]) => {
    for (const i of items) base.blocs.push({ id: `b-${base.blocs.length}`, entity_id: i.entityId, block_type: i.blockType, version: 1, display: {}, visibility_level: i.visibilityLevel, visibility_scope_id: null, data: i.data });
  },
}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { id: string; data: unknown; expectedVersion: number }) => {
    const bloc = base.blocs.find((x) => x.id === p.id)!;
    if (p.expectedVersion !== bloc.version) return { ok: false, reason: "conflict" };
    bloc.data = p.data;
    bloc.version++;
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: async (_s: unknown, p: { entityId: string; level: string }) => void base.connues.push(`${p.entityId}:${p.level}`) }));
vi.mock("@/src/server/services/entities", () => ({ createImportedEntities: async (_s: unknown, p: { items: { name: string }[] }) => p.items.map((i) => ({ id: `page-${++base.pages}`, slug: i.name, name: i.name })) }));
vi.mock("@/src/server/services/lieuxAlentour", () => ({ lireLaCarte: async () => (await import("./carteDuMonde")).carteDesBlocs("frise", structuredClone(base.blocs) as never) }));
vi.mock("@/src/server/services/lieuxAventure", () => ({ faireConnaitreLeLieu: async (_s: unknown, p: { lieu: { name: string } }) => void base.connues.push(`lieu:${p.lieu.name}`) }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => base.admin, canUserEditEntityById: async () => true }));
vi.mock("@/src/server/services/turnContext", () => ({ knownAsByTarget: async () => new Map() }));

const { chansonALArrivee, raconterUneHistoire } = await import("./conteurs");
const { preuveDuLieu } = await import("./pagesDesRecits");
const supabase = {} as SupabaseClient<Database>;

const scene = (siteId: string, presents = ["pj", "hote"], jour = 20): SceneState => {
  const site = MONDE_ESSAI.sites.find((s) => s.id === siteId)!;
  return {
    ...emptyScene("auberge", { day: jour, hour: 18, minute: 0 }),
    present: presents.map((entityId) => ({ entityId, zone: "near" })) as unknown as SceneState["present"],
    life: { locationId: "auberge", placeType: "inn", settlement: { ...site.settlement, siteId }, workers: [], agenda: [], regime: null, computed: [], news: [] } as unknown as SceneState["life"],
  };
};
const demander = (text: string) => raconterUneHistoire(supabase, { worldId: "w", campaignId: "c", callerId: "u", entityId: "pj", text });
const donnees = () => mondeBrutDesBlocs(base.blocs) as GeneratedWorldBlockData;
const lisible = (page: string) => JSON.stringify(base.blocs.filter((x) => x.entity_id === page && x.visibility_level === "public").map((x) => x.data));

beforeEach(() => {
  base.blocs = [{ id: "carte", entity_id: "frise", block_type: "generated_world", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, data: { __v: 1, world: MONDE_ESSAI, places: [], factions: [], history: resume } }];
  Object.assign(base, { scene: scene(a!.capitalSiteId), pages: 0, connues: [], admin: true });
});

describe("demander une histoire (V4-45)", () => {
  it("la version du pays entre au wiki, la vérité reste au MJ, et le lieu où elle mène se fait connaître", async () => {
    const { facts } = await demander("Bran, connais-tu une vieille légende ?");
    expect(facts[0]).toMatch(/^Bran raconte une vieille histoire \(on le raconte ici aux veillées\) : « /);
    expect(facts[0]).toContain("nous l'avons fait plier");
    expect(donnees().storyPages).toEqual([{ storyId: GUERRE, entity: { kind: "entity", id: "page-1" } }]);
    expect(base.connues).toEqual(["page-1:mentioned", "lieu:Vieux donjon"]);
    expect(lisible("page-1")).toContain(`Selon Bran (${a!.name})`);
    expect(lisible("page-1")).not.toContain("Morts : 120");
    expect(base.blocs.find((x) => x.entity_id === "page-1" && x.visibility_level === "gm")).toBeDefined();
  });

  it("le wiki ne montre que les versions entendues : l'autre camp s'ajoute, la même ne se répète pas", async () => {
    await demander("Bran, parle-moi de la guerre");
    await demander("Bran, parle-moi encore de la guerre");
    expect(lisible("page-1").match(/Selon /g)).toHaveLength(1);
    expect(lisible("page-1")).not.toContain(`(${b!.name})`);
    base.scene = scene(b!.capitalSiteId);
    await demander("Bran, parle-moi de la guerre");
    expect(base.pages).toBe(1);
    expect(lisible("page-1").match(/Selon /g)).toHaveLength(2);
    expect(lisible("page-1")).toContain(`(${b!.name})`);
  });

  it("les traces sur place tranchent", async () => {
    await demander("Bran, parle-moi de la guerre");
    const lieu = lieuxDuResume(resume)[0]!;
    const faits = await preuveDuLieu(supabase, { worldId: "w", campaignId: "c", userId: "u", carte: { timelineId: "frise", block: carte() as never, pages: null, saison: null, map: donnees(), tire: donnees(), retouches: { bloc: null, edits: [], orphelines: [], places: new Map(), retirees: new Set() } }, lieu });
    expect(faits[0]).toContain("Morts : 120 d'un côté, 900 de l'autre.");
    expect(lisible("page-1")).toContain("Selon les traces sur place (Vieux donjon)");
  });

  it("sans personne pour raconter, sans question, ou dans un monde d'avant ce ticket : rien", async () => {
    expect((await demander("Je commande une bière")).facts).toEqual([]);
    base.scene = scene(a!.capitalSiteId, ["pj", "chien"]);
    expect((await demander("Connais-tu une légende ?")).facts).toEqual([]);
    base.scene = scene(a!.capitalSiteId);
    carte().data = { ...(carte().data as object), history: { ...resume, accounts: undefined, legends: undefined } };
    expect((await demander("Connais-tu une légende ?")).facts).toEqual([]);
    expect(base.pages).toBe(0);
  });

  it("sans le droit du MJ du monde, l'histoire se dit mais rien ne s'écrit", async () => {
    base.admin = false;
    expect((await demander("Bran, une légende ?")).facts).toHaveLength(1);
    expect(base.pages).toBe(0);
  });
});

describe("une chanson à l'arrivée", () => {
  const arriver = (s: SceneState) => chansonALArrivee(supabase, { worldId: "w", campaignId: "c", callerId: "u", pcEntityId: "pj", scene: s });

  it("s'entend parfois, une fois par jour et par endroit, et tient dans une nouvelle", async () => {
    let entendues = 0;
    for (let jour = 1; jour <= 60; jour++) {
      const s = await arriver(scene(a!.capitalSiteId, ["pj", "hote"], jour));
      const n = s.life!.news;
      entendues += n.length;
      if (n[0]) expect(n[0].name!.length).toBeLessThanOrEqual(300);
    }
    expect(entendues).toBeGreaterThan(5);
    expect(entendues).toBeLessThan(30);
  });

  it("se tait au marché, et quand on vient déjà de parler d'un lieu", async () => {
    for (let jour = 1; jour <= 20; jour++) {
      const s = scene(a!.capitalSiteId, ["pj", "hote"], jour);
      const marche = { ...s, life: { ...s.life!, placeType: "market" as const } };
      expect(await arriver(marche)).toBe(marche);
      const deja = { ...s, life: { ...s.life!, news: [{ id: "x", name: "On raconte…", change: "event" as const, told: false }] } };
      expect(await arriver(deja)).toBe(deja);
    }
  });
});
