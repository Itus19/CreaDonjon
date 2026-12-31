import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { mondeDEssai } from "@/src/core/worldgen/contree/essai";

/**
 * V5-14 — la base est simulée : ses blocs vivent dans `base.blocs`, et chaque
 * geste du MJ se relit par les mêmes services que la carte.
 */
vi.mock("server-only", () => ({}));

const { geo, aIndexer } = mondeDEssai();
const page = (id: string) => ({ kind: "entity" as const, id });
const settlement = { __v: 1, seed: 42, population: 6_000, zone: "ville", wealth: "correcte", biome: "grassland", peoples: [], trades: [], townFeatures: { walls: true, plaza: true } };
interface Ligne {
  id: string;
  entity_id: string;
  block_type: string;
  data: unknown;
  version: number;
}
const base = { numero: 0, blocs: [] as Ligne[], mj: true, noms: {} as Record<string, string>, scene: {} as Record<string, unknown>, decouvertes: new Set<string>() };
const ligne = (b: Ligne) => ({ created_at: "2026-12-31", visibility_level: "gm", visibility_scope_id: null, display: {}, display_order: 0, ...b });
const entite = (id: string) => ({ id, name: base.noms[id]!, world_id: "monde", version: 1, entity_kind: "location", aliases: [], is_public: false, created_at: "2026-01-01" });
const edges = [{ source_entity_id: "forge", target_entity_id: "page-b1" }];

vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => ({ world_id: "monde" }) }));
vi.mock("@/src/server/repos/worlds", () => ({ getWorldById: async () => ({ id: "monde", name: "Anteau" }) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene, getLatestSceneForWorld: async () => null }));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => edges }));
vi.mock("@/src/server/services/discoveries", () => ({ listDiscoveredEntityIds: async () => base.decouvertes }));
vi.mock("@/src/server/services/voyage", () => ({ cleDeRoute: () => "", relaisDuTroncon: () => [] }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => ({}) }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => base.mj, canUserEditEntityById: async () => base.mj }));
vi.mock("@/src/server/services/worldReveal", () => ({
  creerLesPagesDesVilles: async (_s: unknown, p: { siteIds: string[] }) => {
    const [siteId] = p.siteIds;
    base.noms[`page-${siteId}`] = siteId!;
    base.blocs.push({ id: `ville-${siteId}`, entity_id: `page-${siteId}`, block_type: "settlement", data: settlement, version: 1 });
    const pages = base.blocs.find((b) => b.block_type === "world_pages")!;
    pages.data = { ...(pages.data as object), places: [...(pages.data as { places: object[] }).places, { siteId, entity: page(`page-${siteId}`) }] };
    return { ok: true, created: [{ id: `page-${siteId}` }] };
  },
}));
vi.mock("@/src/server/services/entities", () => ({
  updateEntity: async (_s: unknown, p: { id: string; name: string }) => {
    base.noms[p.id] = p.name;
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { id: string; expectedVersion: number; data: unknown }) => {
    const b = base.blocs.find((x) => x.id === p.id)!;
    if (b.version !== p.expectedVersion) return { ok: false, reason: "conflict" };
    Object.assign(b, { data: JSON.parse(JSON.stringify(p.data)), version: b.version + 1 });
    return { ok: true };
  },
  createBlockWithData: async (_s: unknown, p: { entityId: string; blockType: string; visibilityLevel: string; data: unknown }) => {
    expect(p.visibilityLevel).toBe("gm");
    base.blocs.push({ id: `neuf-${base.blocs.length}`, entity_id: p.entityId, block_type: p.blockType, data: JSON.parse(JSON.stringify(p.data)), version: 1 });
    return { ok: true };
  },
}));
vi.mock("@/src/server/repos/entities", () => ({
  listEntitiesByKinds: async (_s: unknown, _w: string, kinds: string[]) => (kinds.includes("location") ? Object.keys(base.noms).map(entite) : [{ id: "frise" }]),
  listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.filter((id) => base.noms[id]).map(entite),
  getEntityById: async (_s: unknown, id: string) => entite(id),
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => base.blocs.filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type)).map(ligne),
}));

const { donnerSaPage, lireLaContreeDuMj, lireLaVilleDuMj, poserUneRetouche, retirerUneRetouche } = await import("./retouchesDeLaCarte");
const { mondeRetoucheDesBlocs } = await import("./carteDuMonde");
const { loadPaliers } = await import("./paliers");
const { loadVilleConnue } = await import("./villeConnue");
const { loadKnownWorldMap } = await import("./worldMap");
const supabase = {} as SupabaseClient<Database>;
const qui = { worldId: "monde", userId: "u" };
const FORGE = "11111111-1111-4111-8111-111111111111";
edges[0]!.source_entity_id = FORGE;

const poser = async (demande: Parameters<typeof poserUneRetouche>[1]["demande"], remplace?: Parameters<typeof poserUneRetouche>[1]["remplace"]) => {
  const r = await poserUneRetouche(supabase, { ...qui, demande, remplace });
  if (!r.ok) throw new Error(r.reason);
  return r.monde;
};
const contree = async (siteId = "b-1") => {
  const r = await lireLaContreeDuMj(supabase, { ...qui, siteId });
  if (!r.ok) throw new Error(r.reason);
  return r.contree;
};
const ville = async () => {
  const r = await lireLaVilleDuMj(supabase, { ...qui, siteId: "b-1" });
  if (!r.ok) throw new Error(r.reason);
  return r.ville;
};
const population = (id: string) => (base.blocs.find((b) => b.entity_id === id && b.block_type === "settlement")!.data as { population: number }).population;
const LA = { x: 250, y: 250 };

beforeEach(() => {
  base.numero++;
  base.mj = true;
  base.scene = { locationId: "page-b1", time: { day: 1, hour: 8, minute: 0 } };
  base.decouvertes = new Set(["page-b1"]);
  base.noms = { "page-b1": "Hornver", [FORGE]: "La Forge" };
  base.blocs = [
    { id: `carte-${base.numero}`, entity_id: "frise", block_type: "generated_world", version: 1, data: { __v: 1, world: { __v: 1, presentYear: 300, cultures: [], states: [], seed: aIndexer.seed, sites: aIndexer.sites, links: aIndexer.links } } },
    { id: "geo", entity_id: "frise", block_type: "map_geometry", version: 1, data: geo },
    { id: "pages", entity_id: "frise", block_type: "world_pages", version: 1, data: { __v: 1, places: [{ siteId: "b-1", entity: page("page-b1") }], factions: [] } },
    { id: "ville-b1", entity_id: "page-b1", block_type: "settlement", version: 1, data: settlement },
  ];
});

describe("retoucher le monde", () => {
  it("une ville ajoutée est sur la carte du MJ, et la personne qui joue n'en apprend rien", async () => {
    const [r] = await poser({ palier: "monde", op: "ville-ajouter", point: LA, nom: "Valneuve", population: 900 });
    expect(r).toMatchObject({ op: "ville-ajouter", annee: 300 });
    expect((await contree(`aj-${r!.id}`)).view.villes.map((v) => v.nom)).toContain("Valneuve");
    const vues = [await loadPaliers(supabase, { campaignId: "c", userId: "u" }), await loadKnownWorldMap(supabase, { campaignId: "c", userId: "u" })];
    expect(vues.every((v) => v.ok)).toBe(true);
    expect(JSON.stringify(vues)).not.toMatch(/Valneuve|aj-|edits|orphelines/);
  });

  it("n'écrit jamais dans le tirage, et tout retirer le rend", async () => {
    const avant = JSON.stringify(base.blocs[0]);
    const vue = JSON.stringify((await contree()).view);
    const [r] = await poser({ palier: "monde", op: "lien-retirer", a: "b-1", b: "b-2" });
    expect(JSON.stringify((await contree()).view)).not.toBe(vue);
    const retiree = await retirerUneRetouche(supabase, { ...qui, adresse: { id: r!.id, siteId: null } });
    expect(retiree).toEqual({ ok: true, monde: [] });
    expect([JSON.stringify(base.blocs[0]), JSON.stringify((await contree()).view)]).toEqual([avant, vue]);
  });

  it("les rancunes et les menaces nomment la ville comme le MJ, sans lire les retouches d'une contrée", async () => {
    const noms = () => (mondeRetoucheDesBlocs(base.blocs.map((b) => ({ ...ligne(b), created_by: null, updated_at: "2026-12-31" })) as Parameters<typeof mondeRetoucheDesBlocs>[0]) as { world: { sites: { name: string }[] } }).world.sites.map((x) => x.name);
    const tires = noms();
    base.blocs.unshift({ id: "r", entity_id: "page-b1", block_type: "map_edits", version: 1, data: { __v: 1, edits: [] } });
    expect(noms()).toEqual(tires);
    await poser({ palier: "monde", op: "ville-renommer", siteId: "b-1", nom: "Valgris" });
    expect(noms()).toContain("Valgris");
  });

  it("renommer ou retirer une ville suit sur sa page ; l'annuler l'y remet", async () => {
    const [nom] = await poser({ palier: "monde", op: "ville-renommer", siteId: "b-1", nom: "Valgris" });
    const [, retrait] = await poser({ palier: "monde", op: "ville-retirer", siteId: "b-1" });
    expect([base.noms["page-b1"], population("page-b1")]).toEqual(["Valgris", 0]);
    for (const r of [nom!, retrait!]) await retirerUneRetouche(supabase, { ...qui, adresse: { id: r.id, siteId: null } });
    expect([base.noms["page-b1"], population("page-b1")]).toEqual(["Hornver", 6_000]);
  });

  it("refuse la mer, une ville inconnue, et qui n'est pas MJ", async () => {
    const essai = (demande: Parameters<typeof poserUneRetouche>[1]["demande"]) => poserUneRetouche(supabase, { ...qui, demande });
    expect(await essai({ palier: "monde", op: "ville-ajouter", point: { x: 50, y: 50 }, nom: "X", population: 100 })).toEqual({ ok: false, reason: "impossible" });
    expect(await essai({ palier: "monde", op: "ville-retirer", siteId: "b-99" })).toEqual({ ok: false, reason: "impossible" });
    expect(await essai({ palier: "monde", op: "biome-peindre", cellules: [0, 9_999], biome: "taiga" })).toEqual({ ok: false, reason: "impossible" });
    base.mj = false;
    expect(await essai({ palier: "monde", op: "lien-retirer", a: "b-1", b: "b-2" })).toEqual({ ok: false, reason: "forbidden" });
    expect(await lireLaContreeDuMj(supabase, { ...qui, siteId: "b-1" })).toEqual({ ok: false, reason: "forbidden" });
    expect(await lireLaVilleDuMj(supabase, { ...qui, siteId: "b-1" })).toEqual({ ok: false, reason: "forbidden" });
    expect(await donnerSaPage(supabase, { ...qui, siteId: "b-2" })).toEqual({ ok: false, reason: "forbidden" });
    expect(await retirerUneRetouche(supabase, { ...qui, adresse: { id: "abcd", siteId: null } })).toEqual({ ok: false, reason: "forbidden" });
    expect(base.blocs.some((b) => b.block_type === "map_edits")).toBe(false);
  });
});

describe("retoucher la contrée", () => {
  it("range la retouche sur la page de la ville du pays, qui naît s'il le faut", async () => {
    const libre = { i: 137, j: 66 };
    await poser({ palier: "contree", op: "sol-peindre", cases: [libre], sol: "marais" });
    expect(base.blocs.find((b) => b.block_type === "map_edits")!.entity_id).toBe("page-b-2");
    expect((await contree("b-2")).retouches).toMatchObject([{ siteId: "b-2", retouche: { op: "sol-peindre", cible: { cases: [libre] } } }]);
  });

  it("un lieu épinglé ne se montre qu'à qui l'a découvert", async () => {
    await poser({ palier: "contree", op: "lieu-epingler", case: { i: 62, j: 58 }, entityId: FORGE });
    expect((await contree()).view.lieux).toMatchObject([{ id: FORGE, nom: "La Forge", i: 62, j: 58 }]);
    const pays = async () => {
      const r = await loadPaliers(supabase, { campaignId: "c", userId: "u" });
      return r.ok ? r.contree!.view.lieux.map((l) => l.nom) : [];
    };
    expect(await pays()).toEqual([]);
    base.decouvertes = new Set(["page-b1", FORGE]);
    expect(await pays()).toEqual(["La Forge"]);
  });

  it("une retouche reposée remplace l'ancienne", async () => {
    await poser({ palier: "contree", op: "lieu-epingler", case: { i: 62, j: 58 }, entityId: FORGE });
    const [avant] = (await contree()).retouches;
    await poser({ palier: "contree", op: "lieu-epingler", case: { i: 64, j: 58 }, entityId: FORGE }, { id: avant!.retouche.id, siteId: avant!.siteId });
    expect((await contree()).retouches).toMatchObject([{ retouche: { cible: { i: 64, j: 58 } } }]);
  });
});

describe("retoucher la ville", () => {
  it("demande d'abord sa page, puis montre tout le plan", async () => {
    expect(await lireLaVilleDuMj(supabase, { ...qui, siteId: "b-2" })).toEqual({ ok: false, reason: "sans_page" });
    expect(await donnerSaPage(supabase, { ...qui, siteId: "b-2" })).toEqual({ ok: true });
    expect((await lireLaVilleDuMj(supabase, { ...qui, siteId: "b-2" })).ok).toBe(true);
  });

  it("épingle un lieu dans un bâtiment : la personne qui le connaît l'y voit", async () => {
    const forme = (await ville()).view.others![5]!;
    const point = { x: forme.reduce((s, p) => s + p.x, 0) / forme.length, y: forme.reduce((s, p) => s + p.y, 0) / forme.length };
    await poser({ palier: "ville", siteId: "b-1", op: "lieu-epingler", point, entityId: FORGE });
    expect((await ville()).view.buildings.map((b) => b.shape)).toEqual([forme]);
    const vue = async () => {
      const r = await loadVilleConnue(supabase, { campaignId: "c", userId: "u" });
      return r.ok ? r.view : null;
    };
    expect((await vue())!.buildings).toEqual([]);
    base.decouvertes = new Set(["page-b1", FORGE]);
    expect((await vue())!.buildings.map((b) => b.shape)).toEqual([forme]);
    expect(JSON.stringify(await vue())).not.toContain("others");
  });

  it("refuse un lieu d'ailleurs, et un point où il n'y a rien", async () => {
    const essai = (demande: Parameters<typeof poserUneRetouche>[1]["demande"]) => poserUneRetouche(supabase, { ...qui, demande });
    expect(await essai({ palier: "ville", siteId: "b-1", op: "lieu-epingler", point: { x: 0, y: 0 }, entityId: "22222222-2222-4222-8222-222222222222" })).toEqual({ ok: false, reason: "impossible" });
    expect(await essai({ palier: "ville", siteId: "b-1", op: "batiment-raser", point: { x: 4_900, y: 0 } })).toEqual({ ok: false, reason: "impossible" });
  });
});
