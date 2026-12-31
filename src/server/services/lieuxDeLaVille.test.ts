import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { lieuxOrdinaires } from "@/src/core/worldgen/lieuxOrdinaires";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";

/** V4-363 — la base est simulée : une ville née de la carte, ses pages, ses arêtes. */
const deLaCarte: SettlementBlockData = { __v: 1, seed: 42, population: 6_000, zone: "ville", wealth: "correcte", biome: "grassland", peoples: [], trades: [], siteId: "burg-1" };
const base = {
  settlement: deLaCarte,
  admin: true,
  entites: [] as { id: string; name: string; entity_kind: string; created_at: string }[],
  blocs: [] as { entity_id: string; block_type: string; data: unknown; visibility_level: string; visibility_scope_id: null; created_by: string; display_order: number }[],
  aretes: [] as { source_entity_id: string; target_entity_id: string }[],
  vus: new Map<string, string>(),
  lecturesDesDecouvertes: 0,
  ecritures: 0,
  refuse: false,
};
const bloc = (entity_id: string, block_type: string, data: unknown) => ({ entity_id, block_type, data, visibility_level: "public", visibility_scope_id: null, created_by: "u", display_order: 0 });
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [...base.aretes] }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => base.entites.filter((e) => ids.includes(e.id)) }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => base.blocs.filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type)),
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[], type: string) => base.blocs.filter((b) => ids.includes(b.entity_id) && b.block_type === type),
}));
vi.mock("@/src/server/repos/entityDiscoveries", () => ({ listDiscoveriesForUser: async () => (base.lecturesDesDecouvertes++, base.vus) }));
vi.mock("@/src/server/repos/worldExport", () => ({
  insertImportedBlocks: async (_s: unknown, blocs: { entityId: string; blockType: string; data: unknown }[]) => void base.blocs.push(...blocs.map((b) => bloc(b.entityId, b.blockType, b.data))),
  insertImportedRelations: async (_s: unknown, rels: { sourceEntityId: string; targetEntityId: string }[]) => void base.aretes.push(...rels.map((r) => ({ source_entity_id: r.sourceEntityId, target_entity_id: r.targetEntityId }))),
}));
vi.mock("@/src/server/services/entities", () => ({
  createImportedEntities: async (_s: unknown, p: { items: { name: string; entityKind: string }[] }) => {
    const nees = p.items.map((i, k) => ({ id: `page-${base.entites.length + k}`, name: i.name, entity_kind: i.entityKind, created_at: "2026-02-01" }));
    base.entites.push(...nees);
    return nees;
  },
}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => base.admin }));
vi.mock("@/src/server/services/discoveries", () => ({ listDiscoveredEntityIds: async () => new Set(), discoverEntity: async () => undefined }));
vi.mock("@/src/server/services/blocks", () => ({
  filtrerBlocsVisibles: (b: unknown[]) => b,
  updateBlockContent: async (_s: unknown, p: { data: unknown }) => {
    base.ecritures++;
    if (base.refuse) return { ok: false, reason: "conflict" };
    base.blocs.find((b) => b.block_type === "settlement")!.data = p.data;
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/visibility", () => ({ buildViewerForWorld: async () => ({ kind: "user", userId: "u" }) }));
vi.mock("@/src/server/services/narrationScene", () => ({ applyRoomAfterNarration: vi.fn(), moveSceneAfterNarration: vi.fn() }));
vi.mock("@/src/server/services/turnContext", () => ({
  resolveMoveTargetsFromEdges: async (_s: unknown, ici: string, _v: unknown, edges: { source_entity_id: string; target_entity_id: string }[]) => edges.filter((e) => e.target_entity_id === ici).map((e) => ({ id: e.source_entity_id, name: base.entites.find((x) => x.id === e.source_entity_id)!.name })),
}));

const { marcherEnVille } = await import("./ruesDeLaScene");
const { lireLeDeplacementDuTour } = await import("./deplacementDuTour");
const supabase = {} as SupabaseClient<Database>;
const arriver = (scene: SceneState) => marcherEnVille(supabase, { scene, avant: "ailleurs", edges: [...base.aretes], worldId: "monde", userId: "u" });
const dire = (scene: SceneState, text: string) => lireLeDeplacementDuTour(supabase, { scene, text, worldId: "monde", campaignId: "c", callerId: "u" });
const noms = () => base.entites.filter((e) => e.id !== "ville").map((e) => e.name).sort();

beforeEach(() => {
  Object.assign(base, { settlement: deLaCarte, admin: true, aretes: [], vus: new Map(), lecturesDesDecouvertes: 0, ecritures: 0, refuse: false });
  base.entites = [{ id: "ville", name: "Ostral", entity_kind: "location", created_at: "2026-01-01" }];
  base.blocs = [bloc("ville", "settlement", deLaCarte)];
});

describe("les lieux d'une ville née de la carte", () => {
  it("naissent à l'arrivée, avec leur infobox et leur place dans la ville, et une seule fois", async () => {
    const scene = await arriver(emptyScene("ville"));
    const attendus = lieuxOrdinaires(deLaCarte).map((l) => l.name).sort();
    expect(noms()).toEqual(attendus);
    expect(base.aretes).toHaveLength(attendus.length);
    expect(base.blocs.filter((b) => b.block_type === "infobox")).toHaveLength(attendus.length);
    expect(scene.street?.townId).toBe("ville");
    await arriver(emptyScene("ville"));
    expect(noms()).toEqual(attendus);
  });

  it("une auberge écrite à la main n'est pas doublée", async () => {
    base.entites.push({ id: "maud", name: "Chez Maud", entity_kind: "location", created_at: "2026-01-02" });
    base.blocs.push(bloc("maud", "infobox", { __v: 1, entries: [{ label: "Type", value: "Auberge" }] }));
    base.aretes.push({ source_entity_id: "maud", target_entity_id: "ville" });
    await arriver(emptyScene("ville"));
    expect(noms().filter((n) => n.startsWith("Auberge"))).toEqual([]);
    expect(noms().some((n) => n.startsWith("Marché"))).toBe(true);
  });

  it("rien ne naît dans une ville écrite à la main, ni pour qui ne mène pas le monde", async () => {
    base.blocs = [bloc("ville", "settlement", { ...deLaCarte, siteId: undefined })];
    await arriver(emptyScene("ville"));
    expect(noms()).toEqual([]);
    base.blocs = [bloc("ville", "settlement", deLaCarte)];
    base.admin = false;
    await arriver(emptyScene("ville"));
    expect(noms()).toEqual([]);
  });

  it("une partie d'avant, déjà dans la rue d'une ville vide : « je vais au marché » les fait naître et y mène", async () => {
    base.admin = false;
    const dansLaRue = await arriver(emptyScene("ville"));
    base.admin = true;
    const lu = (await dire(dansLaRue, "je vais au marché"))?.lu;
    expect(lu).toMatchObject({ kind: "lieu", name: noms().find((n) => n.startsWith("Marché")) });
  });

  it("deux auberges : le moteur demande laquelle, puis retient celle où l'on est entré", async () => {
    const dansLaRue = await arriver(emptyScene("ville"));
    const auberges = base.entites.filter((e) => e.name.startsWith("Auberge"));
    expect(auberges).toHaveLength(2);
    expect((await dire(dansLaRue, "je vais à l'auberge"))?.lu).toMatchObject({ kind: "ambigu" });
    base.vus = new Map([[auberges[0]!.id, "mentioned"], [auberges[1]!.id, "known"]]);
    expect((await dire(dansLaRue, "je vais à l'auberge"))?.lu).toMatchObject({ kind: "lieu", id: auberges[1]!.id });
    base.lecturesDesDecouvertes = 0;
    expect((await dire(dansLaRue, `je vais à l'${auberges[0]!.name}`))?.lu).toMatchObject({ kind: "lieu", id: auberges[0]!.id });
    expect(base.lecturesDesDecouvertes).toBe(0);
  });
});

/** V5-13 — une page fixe sa place, et la scène emporte le bâtiment où l'on entre. */
describe("la place des lieux d'une ville qui a son site", () => {
  const avecSite: SettlementBlockData = { ...deLaCarte, site: { roads: [90, 200] } };
  const places = () => (base.blocs.find((b) => b.block_type === "settlement")!.data as SettlementBlockData).places;
  const entrer = async () => {
    await arriver({ ...emptyScene("ville") });
    const auberge = base.entites.find((e) => e.name.startsWith("Auberge") || e.name.includes("uberge"))!;
    return { auberge, scene: await marcherEnVille(supabase, { scene: emptyScene(auberge.id), avant: "ville", edges: [...base.aretes], worldId: "monde", userId: "u" }) };
  };
  beforeEach(() => {
    base.blocs = [bloc("ville", "settlement", avecSite)];
  });

  it("dans la rue, rien ne s'écrit ; au premier lieu, chacun a sa place, une fois pour toutes", async () => {
    await arriver(emptyScene("ville"));
    expect(base.ecritures).toBe(0);
    const { auberge, scene } = await entrer();
    expect(base.ecritures).toBe(1);
    expect(Object.keys(places()!).length).toBe(base.aretes.length);
    const { w, d, street } = places()![auberge.id]!;
    expect(scene.batiment).toEqual({ locationId: auberge.id, w, d, street });
    await marcherEnVille(supabase, { scene: emptyScene(auberge.id), avant: "ville", edges: [...base.aretes], worldId: "monde", userId: "u" });
    expect(base.ecritures).toBe(1);
  });

  it("une écriture refusée n'arrête personne ; ressortir oublie le bâtiment", async () => {
    base.refuse = true;
    const { auberge, scene } = await entrer();
    expect(scene.batiment?.locationId).toBe(auberge.id);
    expect(places()).toBeUndefined();
    const dehors = await marcherEnVille(supabase, { scene: { ...scene, locationId: "ville" }, avant: auberge.id, edges: [...base.aretes], worldId: "monde", userId: "u" });
    expect(dehors.batiment).toBeUndefined();
  });

  it("sans site, ni place notée ni bâtiment", async () => {
    base.blocs = [bloc("ville", "settlement", deLaCarte)];
    expect((await entrer()).scene.batiment).toBeUndefined();
    expect(base.ecritures).toBe(0);
  });
});
