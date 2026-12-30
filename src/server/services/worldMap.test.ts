import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { petiteCarteDessinable } from "@/src/core/worldgen/azgaar/petiteCarte";
import { azgaarFileToWorldExport } from "@/src/core/worldgen/azgaar/toWorldExport";

/**
 * V3.2-142 — La base est simulée ; on vérifie ce que la route enverrait :
 * seulement les villes dont la page est découverte, et un refus net quand la
 * carte manque ou date d'avant la géométrie.
 */

vi.mock("server-only", () => ({}));

const exp = azgaarFileToWorldExport(petiteCarteDessinable()).data;
const bloc = (type: string) => exp.blocks.find((b) => b.blockType === type)?.data;
// Les pages créées à l'import gardent leur référence (« site:b-1 ») : elle tient lieu d'identifiant ici.
let blocs: Record<string, unknown> = {};
let decouvertes = new Set<string>();
let campagne: { world_id: string } | null = { world_id: "monde" };
let frise = true;

vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => campagne }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByKinds: async () => (frise ? [{ id: "frise" }] : []) }));
vi.mock("@/src/server/services/discoveries", () => ({ listDiscoveredEntityIds: async () => decouvertes }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, _ids: string[], types: string[]) => types.filter((t) => blocs[t]).map((t) => ({ block_type: t, data: blocs[t] })),
}));

const { loadKnownWorldMap } = await import("./worldMap");
const supabase = {} as SupabaseClient<Database>;
const charger = () => loadKnownWorldMap(supabase, { campaignId: "c", userId: "u" });

beforeEach(() => {
  blocs = { generated_world: bloc("generated_world"), world_pages: bloc("world_pages"), map_geometry: bloc("map_geometry") };
  decouvertes = new Set();
  campagne = { world_id: "monde" };
  frise = true;
});

describe("loadKnownWorldMap", () => {
  it("n'envoie que les villes dont la page est découverte, jamais les autres", async () => {
    decouvertes = new Set(["site:b-1"]);
    const r = await charger();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.view.whole).toBe(false);
    expect(r.view.sites.map((s) => s.name)).toEqual(["Hornver"]);
    expect(JSON.stringify(r.view)).not.toContain("Ostral");
  });

  it("ne nomme un État que si sa faction est découverte", async () => {
    decouvertes = new Set(["site:b-1", "state:s-1"]);
    const r = await charger();
    expect(r.ok && r.view.states).toEqual([{ id: "s-1", name: "Grania" }]);
  });

  it("sans découverte, n'envoie aucune ville", async () => {
    const r = await charger();
    expect(r.ok && r.view.sites).toEqual([]);
  });

  it("refuse net quand la carte manque, ou date d'avant la géométrie", async () => {
    campagne = null;
    expect(await charger()).toEqual({ ok: false, reason: "not_found" });
    campagne = { world_id: "monde" };
    frise = false;
    expect(await charger()).toEqual({ ok: false, reason: "no_map" });
    frise = true;
    blocs = { generated_world: bloc("generated_world") };
    expect(await charger()).toEqual({ ok: false, reason: "no_geometry" });
    blocs = {};
    expect(await charger()).toEqual({ ok: false, reason: "no_map" });
  });
});
