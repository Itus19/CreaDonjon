import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { mondeDEssai } from "@/src/core/worldgen/contree/essai";
import type { CarteNouvelle } from "@/src/core/worldgen/retouches/reimport";

/** V5-78 — la base est simulée : ses blocs vivent dans `base.blocs`, l'écriture groupée est tout ou rien comme la vraie. */
vi.mock("server-only", () => ({}));
const { geo, aIndexer } = mondeDEssai();
geo.cells.state = geo.cells.state.map(() => null);
const copie = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
interface Ligne {
  id: string;
  entity_id: string;
  block_type: string;
  data: unknown;
  version: number;
}
const base = { numero: 0, blocs: [] as Ligne[], mj: true, mode: "table", noms: {} as Record<string, string>, avantLot: () => {} };
const ligne = (b: Ligne) => ({ created_at: "2026-12-31", visibility_level: "gm", visibility_scope_id: null, display: {}, display_order: 0, ...b });
const entite = (id: string) => ({ id, name: base.noms[id]!, world_id: "monde", version: 1, entity_kind: "location", aliases: [], is_public: false, created_at: "2026-01-01" });
const settlement = { __v: 1, seed: 42, population: 6_000, zone: "ville", wealth: "correcte", biome: "grassland", peoples: [], trades: [], townFeatures: { walls: true, plaza: true }, site: { roads: [10] } };

vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignsForWorld: async () => [{ id: "c", world_id: "monde", mode: base.mode }] }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => null, getLatestSceneForWorld: async () => null }));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [] }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => ({}) }));
vi.mock("@/src/server/services/worldReveal", () => ({ creerLesPagesDesVilles: async () => ({ ok: false }) }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => base.mj, canUserEditEntityById: async () => base.mj }));
vi.mock("@/src/server/services/entities", () => ({
  updateEntity: async (_s: unknown, p: { id: string; name: string }) => {
    base.noms[p.id] = p.name;
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { id: string; expectedVersion: number; data: unknown }) => {
    const b = base.blocs.find((x) => x.id === p.id)!;
    Object.assign(b, { data: copie(p.data), version: b.version + 1 });
    return { ok: true };
  },
}));
vi.mock("@/src/server/repos/entities", () => ({
  listEntitiesByKinds: async () => [{ id: "frise" }],
  listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.filter((id) => base.noms[id]).map(entite),
  getEntityById: async (_s: unknown, id: string) => entite(id),
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => base.blocs.filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type)).map((b) => copie(ligne(b))),
  insertBlock: async (_s: unknown, p: { entityId: string; blockType: string; data: unknown; visibilityLevel: string }) => {
    expect(p.visibilityLevel).toBe("gm");
    const b = { id: `neuf-${p.blockType}`, entity_id: p.entityId, block_type: p.blockType, data: copie(p.data), version: 1 };
    base.blocs.push(b);
    return ligne(b);
  },
  saveEntityBlocksBatch: async (_s: unknown, entityId: string, lot: { id: string; version: number; data: unknown }[]) => {
    base.avantLot();
    const vises = lot.map((c) => ({ c, b: base.blocs.find((x) => x.id === c.id)! }));
    if (vises.some(({ c, b }) => b.version !== c.version || b.entity_id !== entityId)) return null;
    for (const { c, b } of vises) Object.assign(b, { data: copie(c.data), version: b.version + 1 });
    return vises.map(({ b }) => ligne(b));
  },
}));

const { annuler, reimporter } = await import("./reimportDeLaCarte");
const supabase = {} as SupabaseClient<Database>;
const qui = { worldId: "monde", userId: "u" };
const bloc = (type: string, entityId = "frise") => base.blocs.find((b) => b.block_type === type && b.entity_id === entityId)!;
const ville = (n: number) => bloc("settlement", `page-b${n}`).data as { population: number; site?: unknown };
const fichier = (changer: (c: CarteNouvelle) => void = () => {}): CarteNouvelle => {
  const c: CarteNouvelle = copie({ sites: aIndexer.sites, links: [...aIndexer.links], geometrie: geo });
  changer(c);
  return c;
};
const corrigee = fichier((c) => {
  c.sites[0]!.name = "Hornmer";
  Object.assign(c.geometrie.sites[1]!, { x: 250, y: 50 });
  c.sites = c.sites.filter((s) => s.id !== "b-3");
  c.links = c.links.filter((l) => l.a !== "b-3" && l.b !== "b-3");
  c.geometrie.sites = c.geometrie.sites.filter((s) => s.id !== "b-3");
});

beforeEach(() => {
  base.numero++;
  Object.assign(base, { mj: true, mode: "table", avantLot: () => {} });
  base.noms = { "page-b1": "Hornver", "page-b2": "Ostral", "page-b3": "Gué-Salé" };
  base.blocs = [
    { id: `carte-${base.numero}`, entity_id: "frise", block_type: "generated_world", version: 1, data: { __v: 1, world: { __v: 1, presentYear: 300, cultures: [], states: [], seed: aIndexer.seed, sites: aIndexer.sites, links: aIndexer.links } } },
    { id: "geo", entity_id: "frise", block_type: "map_geometry", version: 1, data: copie(geo) },
    { id: "pages", entity_id: "frise", block_type: "world_pages", version: 1, data: { __v: 1, places: [1, 2, 3].map((n) => ({ siteId: `b-${n}`, entity: { kind: "entity", id: `page-b${n}` } })), factions: [] } },
    { id: "saison", entity_id: "frise", block_type: "world_season", version: 1, data: { __v: 1 } },
    ...[1, 2, 3].map((n) => ({ id: `ville-b${n}`, entity_id: `page-b${n}`, block_type: "settlement", version: 1, data: copie(settlement) })),
  ];
});

describe("réimporter une carte corrigée", () => {
  it("le même fichier n'écrit rien", async () => {
    const avant = JSON.stringify(base.blocs);
    expect(await reimporter(supabase, { ...qui, nouvelle: fichier() })).toMatchObject({ ok: true, identique: true });
    expect(JSON.stringify(base.blocs)).toBe(avant);
  });

  it("écrit la terre ; les pages gardent leurs habitants, une ville effacée n'en a plus, le nom suit", async () => {
    const r = await reimporter(supabase, { ...qui, nouvelle: corrigee });
    expect(r).toMatchObject({ ok: true, identique: false, ecarts: { retirees: [{ id: "b-3" }], deplacees: [{ id: "b-2" }], renommees: [{ nom: "Hornmer" }] } });
    expect((bloc("map_geometry").data as typeof geo).sites[1]).toEqual({ id: "b-2", x: 250, y: 50 });
    expect([ville(1), ville(2), ville(3)].map((v) => v.population)).toEqual([6_000, 6_000, 0]);
    expect(base.noms).toEqual({ "page-b1": "Hornmer", "page-b2": "Ostral", "page-b3": "Gué-Salé" });
    // La ville déplacée change de voies : son site se relit, celui d'une ville effacée reste.
    expect(ville(2).site).not.toEqual(settlement.site);
    expect(ville(3).site).toEqual(settlement.site);
  });

  it("annuler rend tout, une seule fois", async () => {
    const avant = ["generated_world", "map_geometry"].map((t) => JSON.stringify(bloc(t).data));
    await reimporter(supabase, { ...qui, nouvelle: corrigee });
    const r = await annuler(supabase, qui);
    expect(r).toMatchObject({ ok: true, monde: [] });
    expect(bloc("map_geometry").data).toEqual(JSON.parse(avant[1]!));
    expect((bloc("generated_world").data as { world: unknown }).world).toMatchObject((JSON.parse(avant[0]!) as { world: object }).world);
    expect(ville(3).population).toBe(6_000);
    expect(base.noms["page-b1"]).toBe("Hornver");
    expect(await annuler(supabase, qui)).toEqual({ ok: false, reason: "rien_a_annuler" });
  });

  it("une page renommée à la main garde son nom", async () => {
    base.noms["page-b1"] = "La Vieille Cité";
    await reimporter(supabase, { ...qui, nouvelle: corrigee });
    expect(base.noms["page-b1"]).toBe("La Vieille Cité");
  });
});

describe("les refus n'écrivent rien", () => {
  const contenu = () => JSON.stringify(base.blocs.filter((b) => !b.id.startsWith("neuf-")).map((b) => b.data));
  it("une partie solo, une autre carte, une personne qui ne mène pas ce monde", async () => {
    const avant = contenu();
    const etrangere = fichier((c) => {
      for (const s of c.sites) s.id = `x-${s.id}`;
      c.links = [];
      for (const s of c.geometrie.sites) s.id = `x-${s.id}`;
    });
    expect(await reimporter(supabase, { ...qui, nouvelle: etrangere })).toEqual({ ok: false, reason: "autre_carte" });
    base.mode = "solo";
    expect(await reimporter(supabase, { ...qui, nouvelle: corrigee })).toEqual({ ok: false, reason: "solo" });
    base.mj = false;
    expect(await reimporter(supabase, { ...qui, nouvelle: corrigee })).toEqual({ ok: false, reason: "forbidden" });
    expect(contenu()).toBe(avant);
  });
  it("la carte a changé entre-temps : rien n'est écrit, ni les pages", async () => {
    const avant = contenu();
    base.avantLot = () => void bloc("map_geometry").version++;
    expect(await reimporter(supabase, { ...qui, nouvelle: corrigee })).toEqual({ ok: false, reason: "conflict" });
    expect(contenu()).toBe(avant);
    expect(base.noms["page-b1"]).toBe("Hornver");
  });
});
