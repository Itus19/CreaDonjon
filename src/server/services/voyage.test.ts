import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";

/**
 * V3.2-225 — La base est simulée : la carte d'essai (Hornver –60– Berton
 * –85– Pellemont –40– Ostral –70– Gué-Salé), où seule Hornver a sa page.
 */
const base = {
  places: [{ siteId: "v-hornver", entity: { kind: "entity" as const, id: "page-hornver" } }] as GeneratedWorldBlockData["places"],
  roads: [] as NonNullable<GeneratedWorldBlockData["roads"]>,
  creees: [] as string[],
  carte: true,
};

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/entities", () => ({
  listEntitiesByKinds: async () => (base.carte ? [{ id: "frise" }] : []),
  getEntityById: async () => null,
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async () => [
    { id: "carte", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, data: { __v: 1, world: MONDE_ESSAI, places: base.places, factions: [], roads: base.roads } },
  ],
}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("@/src/server/services/entities", () => ({
  createImportedEntities: async (_s: unknown, p: { items: { name: string }[] }) => {
    base.creees.push(...p.items.map((i) => i.name));
    return p.items.map((i) => ({ id: `page-${i.name}`, slug: i.name.toLowerCase(), name: i.name }));
  },
}));
vi.mock("@/src/server/repos/worldExport", () => ({ insertImportedBlocks: async () => undefined, insertImportedRelations: async () => undefined }));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { data: GeneratedWorldBlockData }) => {
    base.places = p.data.places;
    base.roads = p.data.roads ?? [];
    return { ok: true };
  },
}));
vi.mock("@/src/server/repos/sceneStates", () => ({ putSceneState: async () => undefined }));

const { preparerLaRoute } = await import("./voyage");
const supabase = {} as SupabaseClient<Database>;

function aHornver(): SceneState {
  const site = MONDE_ESSAI.sites.find((s) => s.id === "v-hornver")!;
  return {
    ...emptyScene("auberge", { day: 2, hour: 8, minute: 0 }),
    life: { locationId: "auberge", placeType: "inn", settlement: { ...site.settlement, siteId: "v-hornver" }, workers: [], agenda: [], regime: null, computed: [], news: [] } as unknown as SceneState["life"],
  };
}
const p = (scene: SceneState, text: string, de = 20) => ({ scene, text, worldId: "w", userId: "u", jetDeConstitution: () => de });

beforeEach(() => {
  base.places = [{ siteId: "v-hornver", entity: { kind: "entity", id: "page-hornver" } }];
  base.roads = [];
  base.creees = [];
  base.carte = true;
});

describe("preparerLaRoute (V3.2-225)", () => {
  it("ne fait rien sans départ écrit", async () => {
    expect(await preparerLaRoute(supabase, p(aHornver(), "Je commande une bière."))).toBeNull();
  });

  it("« je pars pour Ostral » ouvre le voyage, marche jusqu'au soir et pose la scène sur la route", async () => {
    const tour = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Ostral."));
    expect(tour?.minutes).toBe(8 * 60);
    expect(tour?.voyage?.destinationSiteId).toBe("v-ostral");
    expect(tour?.voyage?.troncons.map((t) => t.to)).toEqual(["v-berton", "v-pellemont", "v-ostral"]);
    expect(tour?.lieu).toBe("page-Route de Berton à Hornver");
    expect(base.roads).toEqual([{ key: "v-berton|v-hornver|road", entity: { kind: "entity", id: "page-Route de Berton à Hornver" } }]);
    expect(tour?.faits[0]).toMatch(/^Le personnage quitte Hornver pour Ostral : 185 km/);
    expect(tour?.faits.some((f) => f.startsWith("Huit heures de marche"))).toBe(true);
  });

  it("reprend la route le lendemain et arrive : la ville d'arrivée naît", async () => {
    let scene = aHornver();
    let tour = await preparerLaRoute(supabase, p(scene, "Je pars pour Ostral."));
    for (let jour = 3; jour < 12 && tour?.voyage; jour++) {
      scene = { ...scene, time: { day: jour, hour: 7, minute: 0 }, voyage: tour.voyage, locationId: tour.lieu ?? scene.locationId };
      tour = await preparerLaRoute(supabase, p(scene, "Je reprends la route."));
    }
    expect(tour?.voyage).toBeUndefined();
    expect(tour?.lieu).toBe("page-Ostral");
    expect(tour?.faits).toContain("Arrivée à Ostral.");
  });

  it("une réplique ne fait partir personne, ni un lieu absent de la carte", async () => {
    expect(await preparerLaRoute(supabase, p(aHornver(), "Je lui dis « je pars pour Ostral »."))).toBeNull();
    expect(await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Atlantis."))).toBeNull();
  });

  it("un monde sans carte le dit, sans avancer l'horloge", async () => {
    base.carte = false;
    const tour = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Ostral."));
    expect(tour?.minutes).toBeNull();
    expect(tour?.faits[0]).toMatch(/pas de carte/);
  });

  it("la marche forcée lance un JS par heure en trop ; un échec fatigue", async () => {
    const tour = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Ostral et je force la marche.", 5));
    expect(tour?.epuisement).toBeGreaterThan(0);
    expect(tour?.faits.some((f) => f.startsWith("Marche forcée, 9e heure : JS de Constitution 5 contre DD 11, raté"))).toBe(true);
  });
});
