import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { mondeDEssai } from "@/src/core/worldgen/contree/essai";
import { lireLesCases } from "@/src/core/worldgen/contree/vueDeContree";

/**
 * V5-12 — la base est simulée ; on vérifie ce que les routes de la carte
 * enverraient : le fil du personnage, son pays, et rien de ce qu'il ignore.
 */
vi.mock("server-only", () => ({}));

const { geo, aIndexer } = mondeDEssai();
const page = (id: string) => ({ kind: "entity" as const, id });
const base = {
  numero: 0,
  geometrie: true,
  carte: true,
  scene: {} as Record<string, unknown>,
  decouvertes: new Set<string>(),
  pages: {} as Record<string, unknown>,
  pieces: [] as object[],
};
const NOMS: Record<string, string> = { "page-b1": "Hornver", "page-b2": "Ostral", cerf: "Le Cerf d'Or", route: "Route de Hornver", mine: "Mine d'Orsène" };
const edges = [{ source_entity_id: "cerf", target_entity_id: "page-b1" }];

vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => ({ world_id: "monde" }) }));
vi.mock("@/src/server/repos/worlds", () => ({ getWorldById: async () => ({ id: "monde", name: "Anteau" }) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => edges }));
vi.mock("@/src/server/services/discoveries", () => ({ listDiscoveredEntityIds: async () => base.decouvertes }));
vi.mock("@/src/server/services/voyage", () => ({ cleDeRoute: (t: { from: string; to: string; kind: string }) => `${[t.from, t.to].sort().join("|")}|${t.kind}`, relaisDuTroncon: () => [] }));
vi.mock("@/src/server/repos/entities", () => ({
  listEntitiesByKinds: async () => (base.carte ? [{ id: "frise" }] : []),
  listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.filter((id) => NOMS[id]).map((id) => ({ id, name: NOMS[id], world_id: "monde" })),
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => {
    const ligne = (id: string, block_type: string, data: unknown) => ({ id, block_type, created_at: "2026-12-31", version: 1, visibility_level: "gm", display_order: 0, data });
    if (types.includes("settlement")) return ids.includes("page-b1") ? [{ entity_id: "page-b1", block_type: "settlement", data: {} }] : [];
    if (types.includes("rooms")) return base.pieces;
    if (types.includes("map_geometry")) return base.geometrie ? [ligne("geo", "map_geometry", geo)] : [];
    return [
      ligne(`carte-${base.numero}`, "generated_world", { __v: 1, world: { __v: 1, presentYear: 300, cultures: [], states: [], seed: aIndexer.seed, sites: aIndexer.sites, links: aIndexer.links } }),
      ligne("pages", "world_pages", { __v: 1, places: [{ siteId: "b-1", entity: page("page-b1") }, { siteId: "b-2", entity: page("page-b2") }], factions: [], ...base.pages }),
    ];
  },
}));

const { loadPaliers, loadPiecesDuLieu } = await import("./paliers");
const supabase = {} as SupabaseClient<Database>;
const paliers = async (autour?: string) => {
  const r = await loadPaliers(supabase, { campaignId: "c", userId: "u", autour });
  if (!r.ok) throw new Error(r.reason);
  return r;
};

beforeEach(() => {
  base.numero++;
  base.geometrie = true;
  base.carte = true;
  base.scene = { locationId: "cerf", time: { day: 1, hour: 8, minute: 0 } };
  base.decouvertes = new Set(["page-b1"]);
  base.pages = {};
  base.pieces = [];
});

describe("loadPaliers", () => {
  it("nomme chaque lieu, du monde à la pièce", async () => {
    base.scene = { ...base.scene, room: { locationId: "cerf", name: "Salle commune", description: "", anchored: true } };
    const { fil } = await paliers();
    expect(fil).toEqual([
      { palier: "monde", nom: "Anteau" },
      { palier: "contree", id: "b-1", nom: "Pays d'Hornver" },
      { palier: "ville", id: "page-b1", nom: "Hornver" },
      { palier: "lieu", id: "cerf", nom: "Le Cerf d'Or", donjon: false },
      { palier: "piece", genre: "piece", nom: "Salle commune" },
    ]);
  });

  it("dans la rue, pas de lieu ; dans un donjon, son niveau", async () => {
    base.scene = { ...base.scene, locationId: "page-b1" };
    expect((await paliers()).fil.slice(-2)).toEqual([{ palier: "ville", id: "page-b1", nom: "Hornver" }, { palier: "piece", genre: "rue", nom: null }]);
    base.scene = { ...base.scene, locationId: "mine", niveau: { locationId: "mine", lieuId: "lieu:1:b-1", rang: 2 } };
    expect((await paliers()).fil).toContainEqual({ palier: "lieu", id: "mine", nom: "Mine d'Orsène, niveau 2", donjon: true });
  });

  it("n'envoie du pays que les alentours du personnage, et tait les villes ignorées", async () => {
    const { contree } = await paliers();
    expect(contree?.ici).toEqual({ i: 60, j: 60 });
    const connues = lireLesCases(contree!.view.cases).filter((c) => c !== null).length;
    expect(connues).toBeGreaterThan(20);
    expect(connues).toBeLessThan(40);
    expect(contree?.view.villes.map((v) => v.id)).toEqual(["b-1"]);
    expect(contree?.pages).toEqual({ "b-1": "page-b1" });
    expect(JSON.stringify(contree)).not.toContain(aIndexer.sites[1]!.name);
  });

  it("montre la route parcourue et le relais où l'on s'est arrêté, sans celle qu'on ignore", async () => {
    base.pages = { roads: [{ key: "b-1|b-2|road", entity: page("route"), relais: [{ rang: 1, nom: "Relais du Chêne", entity: page("relais") }] }] };
    const connues = lireLesCases((await paliers()).contree!.view.cases).filter((c) => c !== null).length;
    expect(connues).toBeGreaterThan(100);
    base.scene = { ...base.scene, locationId: "route", voyage: { originSiteId: "b-1", destinationSiteId: "b-2", index: 0, kmFaits: 10, troncons: [{ from: "b-1", to: "b-2", km: 80, kind: "road" }] } };
    const { fil, contree } = await paliers();
    expect(fil.at(-1)).toEqual({ palier: "piece", genre: "route", nom: null });
    expect(fil.some((c) => c.palier === "ville" || c.palier === "lieu")).toBe(false);
    expect(contree!.ici!.i).toBeGreaterThan(62);
    expect(JSON.stringify(contree)).not.toContain("Relais du Chêne");
  });

  it("n'ouvre le pays d'une autre ville que si elle est découverte", async () => {
    expect(await loadPaliers(supabase, { campaignId: "c", userId: "u", autour: "b-2" })).toEqual({ ok: false, reason: "inconnu" });
    base.decouvertes = new Set(["page-b1", "page-b2"]);
    const { fil, contree } = await paliers("b-2");
    expect(fil.map((c) => c.palier)).toEqual(["monde", "contree"]);
    expect(contree?.pages).toHaveProperty("b-2");
  });

  it("sans géométrie, le pays n'a pas de cran ; sans carte, le monde non plus", async () => {
    base.geometrie = false;
    expect((await paliers()).fil.map((c) => c.palier)).toEqual(["monde", "ville", "lieu", "piece"]);
    base.carte = false;
    const sans = await paliers();
    expect(sans.fil.map((c) => c.palier)).toEqual(["ville", "lieu", "piece"]);
    expect(sans.contree).toBeNull();
  });
});

describe("loadPiecesDuLieu", () => {
  const bloc = (niveau: string, noms: string[]) => ({ id: niveau, block_type: "rooms", visibility_level: niveau, visibility_scope_id: null, display_order: 0, data: { __v: 1, rooms: noms.map((name) => ({ id: name.toLowerCase().replace(/[^a-z]/g, "-"), name, description: "" })) } });

  it("tait les pièces réservées au MJ, sauf celles où l'on est passé", async () => {
    base.pieces = [bloc("players", ["Salle commune", "Cuisine"]), bloc("gm", ["Cache", "Cave"])];
    base.scene = { ...base.scene, room: { locationId: "cerf", name: "Cave", description: "", anchored: true } };
    const r = await loadPiecesDuLieu(supabase, { campaignId: "c", userId: "u", lieu: "cerf" });
    expect(r).toEqual({ ok: true, lieu: { id: "cerf", nom: "Le Cerf d'Or", pieces: [{ nom: "Salle commune", ici: false }, { nom: "Cuisine", ici: false }, { nom: "Cave", ici: true }] } });
    expect(JSON.stringify(r)).not.toContain("Cache");
  });

  it("V5-13 : dit l'étage de chaque pièce connue, d'après le bâtiment", async () => {
    base.pieces = [bloc("players", ["Cuisine", "Chambre", "Cave"])];
    base.scene = { ...base.scene, batiment: { locationId: "cerf", w: 18, d: 14, street: "south" } };
    const r = await loadPiecesDuLieu(supabase, { campaignId: "c", userId: "u", lieu: "cerf" });
    expect(r.ok && r.lieu.pieces.map((p) => [p.nom, p.etage])).toEqual([["Cuisine", 0], ["Chambre", 1], ["Cave", -1]]);
  });

  it("un lieu inconnu ne dit même pas son nom", async () => {
    expect(await loadPiecesDuLieu(supabase, { campaignId: "c", userId: "u", lieu: "page-b2" })).toEqual({ ok: false, reason: "inconnu" });
  });
});
