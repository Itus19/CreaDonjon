import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";

/**
 * V3.2-155 — La base est simulée : la carte d'essai, Pellemont rapproché
 * d'Ostral (Hornver –60– Berton –85– Pellemont –25– Ostral –70– Gué-Salé), où
 * seules Hornver et Ostral ont leur page. On vérifie ce qui naît, et ce qui
 * se lit.
 */
const MONDE = { ...MONDE_ESSAI, links: MONDE_ESSAI.links.map((l) => (l.a === "v-pellemont" && l.b === "v-ostral" ? { ...l, distanceKm: 25 } : l)) };

const base = {
  lectures: 0,
  carte: true,
  places: [] as GeneratedWorldBlockData["places"],
  blocsVille: [] as { siteId: string; visibility: string }[],
  creees: [] as string[],
  scenes: [] as SceneState[],
};

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/entities", () => ({
  listEntitiesByKinds: async () => {
    base.lectures += 1;
    return base.carte ? [{ id: "frise" }] : [];
  },
  getEntityById: async () => null,
}));
vi.mock("@/src/server/repos/blocks", () => ({
  // V4-285 : le monde rangé en trois blocs, lus ensemble.
  listBlocksByTypesForEntities: async () => {
    base.lectures += 1;
    const ligne = (id: string, block_type: string, data: unknown) => ({ id, block_type, created_at: "2026-12-30", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, data });
    return [
      ligne("carte", "generated_world", { __v: 1, world: MONDE, places: [], factions: [] }),
      ligne("pages", "world_pages", { __v: 1, places: base.places, factions: [{ stateId: "s-grania", entity: { kind: "entity", id: "f-grania" } }] }),
      ligne("saison", "world_season", { __v: 1 }),
    ];
  },
}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("@/src/server/services/entities", () => ({
  createImportedEntities: async (_s: unknown, p: { items: { name: string }[] }) => {
    base.creees.push(...p.items.map((i) => i.name));
    return p.items.map((i) => ({ id: `page-${i.name}`, slug: i.name.toLowerCase(), name: i.name }));
  },
}));
vi.mock("@/src/server/repos/worldExport", () => ({
  insertImportedBlocks: async (_s: unknown, rows: { blockType: string; data: { siteId: string }; visibilityLevel: string }[]) => {
    base.blocsVille.push(...rows.filter((r) => r.blockType === "settlement").map((r) => ({ siteId: r.data.siteId, visibility: r.visibilityLevel })));
  },
  insertImportedRelations: async () => undefined,
}));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { data: GeneratedWorldBlockData }) => {
    base.places = p.data.places;
    return { ok: true };
  },
}));
vi.mock("@/src/server/repos/sceneStates", () => ({
  putSceneState: async (_s: unknown, p: { state: SceneState }) => {
    base.scenes.push(p.state);
  },
}));

const { faireNaitreAlentour, lieuxDeLaCarteNommes } = await import("./lieuxAlentour");
const supabase = {} as SupabaseClient<Database>;

/** Une scène dans la ville `siteId`, dont la vie a déjà été lue (son bloc Ville). */
function sceneA(siteId: string | null): SceneState {
  const site = MONDE_ESSAI.sites.find((s) => s.id === siteId);
  const scene = emptyScene("lieu");
  return {
    ...scene,
    life: { locationId: "lieu", placeType: "inn", settlement: { ...(site ?? MONDE_ESSAI.sites[0]!).settlement, ...(siteId ? { siteId } : {}) }, workers: [], agenda: [], regime: null, computed: [], news: [] } as unknown as SceneState["life"],
  };
}

beforeEach(() => {
  base.lectures = 0;
  base.carte = true;
  base.places = [
    { siteId: "v-hornver", entity: { kind: "entity", id: "page-hornver" } },
    { siteId: "v-ostral", entity: { kind: "entity", id: "page-ostral" } },
  ];
  base.blocsVille = [];
  base.creees = [];
  base.scenes = [];
});

describe("faireNaitreAlentour (V3.2-155)", () => {
  it("à l'ouverture à Ostral, fait naître Pellemont (25 km) avec son bloc Ville réservé au MJ et son siteId, pas Gué-Salé (70 km)", async () => {
    const scene = await faireNaitreAlentour(supabase, { worldId: "w", userId: "u", scene: sceneA("v-ostral") });
    expect(base.creees).toEqual(["Pellemont"]);
    expect(base.blocsVille).toEqual([{ siteId: "v-pellemont", visibility: "gm" }]);
    expect(base.places.map((p) => p.siteId)).toContain("v-pellemont");
    // La carte proche (100 km) : Pellemont avec sa page neuve, Gué-Salé ; Berton (110 km) est hors de portée.
    expect(scene.alentour?.siteId).toBe("v-ostral");
    expect(scene.alentour?.carte).toEqual([
      { siteId: "v-pellemont", name: "Pellemont", entityId: "page-Pellemont" },
      { siteId: "v-gue-sale", name: "Gué-Salé" },
    ]);
  });

  it("revenir dans la même ville ne lit ni ne crée rien ; une autre visite d'une ville déjà faite ne crée rien", async () => {
    const premiere = await faireNaitreAlentour(supabase, { worldId: "w", userId: "u", scene: sceneA("v-ostral") });
    base.lectures = 0;
    base.creees = [];
    const encore = await faireNaitreAlentour(supabase, { worldId: "w", userId: "u", scene: { ...sceneA("v-ostral"), alentour: premiere.alentour } });
    expect(base.lectures).toBe(0);
    expect(encore).toEqual({ ...sceneA("v-ostral"), alentour: premiere.alentour });
    // Une scène qui a oublié l'alentour (autre ville entre-temps) : la carte retient Pellemont, rien ne naît.
    await faireNaitreAlentour(supabase, { worldId: "w", userId: "u", scene: sceneA("v-ostral") });
    expect(base.creees).toEqual([]);
  });

  it("une ville sans siteId (monde fait à la main) ne lit rien de plus", async () => {
    const scene = sceneA(null);
    expect(await faireNaitreAlentour(supabase, { worldId: "w", userId: "u", scene })).toBe(scene);
    expect(base.lectures).toBe(0);
  });

  it("un monde sans carte ne fait rien, sans erreur", async () => {
    base.carte = false;
    const scene = sceneA("v-ostral");
    expect(await faireNaitreAlentour(supabase, { worldId: "w", userId: "u", scene })).toBe(scene);
    expect(base.creees).toEqual([]);
  });
});

describe("lieuxDeLaCarteNommes (V3.2-155)", () => {
  it("un lieu de la carte nommé naît depuis la carte, avec son bloc Ville et son siteId, et devient un lieu où aller", async () => {
    const scene = { ...sceneA("v-ostral"), alentour: { siteId: "v-ostral", carte: [{ siteId: "v-gue-sale", name: "Gué-Salé" }] } };
    const lieux = await lieuxDeLaCarteNommes(supabase, { worldId: "w", userId: "u", campaignId: "c", scene, playerAction: "Je prends le sentier vers Gué-Salé." });
    expect(lieux).toEqual([{ id: "page-Gué-Salé", name: "Gué-Salé" }]);
    expect(base.blocsVille).toEqual([{ siteId: "v-gue-sale", visibility: "gm" }]);
    expect(base.scenes.at(-1)?.alentour?.carte).toEqual([{ siteId: "v-gue-sale", name: "Gué-Salé", entityId: "page-Gué-Salé" }]);
  });

  it("aucun nom de la carte cité, ou un lieu qui a déjà sa page : aucune lecture", async () => {
    const scene = { ...sceneA("v-ostral"), alentour: { siteId: "v-ostral", carte: [{ siteId: "v-pellemont", name: "Pellemont", entityId: "page-pellemont" }] } };
    expect(await lieuxDeLaCarteNommes(supabase, { worldId: "w", userId: "u", campaignId: "c", scene, playerAction: "Je commande une bière." })).toEqual([]);
    expect(await lieuxDeLaCarteNommes(supabase, { worldId: "w", userId: "u", campaignId: "c", scene, playerAction: "On va à Pellemont ?" })).toEqual([{ id: "page-pellemont", name: "Pellemont" }]);
    expect(base.lectures).toBe(0);
    expect(base.creees).toEqual([]);
  });
});
