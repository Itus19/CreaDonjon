import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V3.2-132 — la base est simulée ; on vérifie ce que la route enverrait :
 * la ville de la scène, ses lieux découverts et le lieu où l'on est, jamais
 * un lieu non découvert.
 */

vi.mock("server-only", () => ({}));

const settlement = { __v: 1, seed: 42, population: 6_000, zone: "ville" as const, wealth: "correcte" as const, biome: "grassland", townFeatures: { walls: true, plaza: true } };
let lieu = "rue";
let decouvertes = new Set<string>();
let rueDeLaScene: Record<string, unknown> = {};
const edges = [
  { source_entity_id: "auberge", target_entity_id: "ville" },
  { source_entity_id: "repaire", target_entity_id: "ville" },
  { source_entity_id: "temple", target_entity_id: "ville" },
  { source_entity_id: "ville", target_entity_id: "royaume" },
];
const entites = [
  { id: "ville", name: "Ostral", created_at: "2026-01-01" },
  { id: "auberge", name: "Auberge du Chaudron", created_at: "2026-01-02" },
  { id: "repaire", name: "Repaire des Ombres", created_at: "2026-01-03" },
  { id: "temple", name: "Temple de l'Aube", created_at: "2026-01-04" },
];

vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => ({ world_id: "monde" }) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => ({ locationId: lieu, ...rueDeLaScene }) }));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [...edges, { source_entity_id: "rue", target_entity_id: "ville" }] }));
vi.mock("@/src/server/services/discoveries", () => ({ listDiscoveredEntityIds: async () => decouvertes }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => entites.filter((e) => ids.includes(e.id)) }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[]) => (ids.includes("ville") ? [{ entity_id: "ville", block_type: "settlement", data: settlement }] : []),
  listBlocksByTypeForEntities: async () => [],
}));

const { loadVilleConnue } = await import("./villeConnue");
const { planDeVille } = await import("@/src/core/worldgen/ville/planDeVille");
const { espacesDesRues } = await import("@/src/core/worldgen/ville/lieuxDuPlan");
const supabase = {} as SupabaseClient<Database>;
const charger = () => loadVilleConnue(supabase, { campaignId: "c", userId: "u" });

beforeEach(() => {
  lieu = "rue";
  decouvertes = new Set();
  rueDeLaScene = {};
});

describe("loadVilleConnue", () => {
  it("trouve la ville de la scène et n'envoie que les lieux découverts", async () => {
    decouvertes = new Set(["auberge"]);
    const r = await charger();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.town).toEqual({ id: "ville", name: "Ostral" });
    expect(r.view.buildings.map((b) => b.name)).toEqual(["Auberge du Chaudron"]);
    const texte = JSON.stringify(r);
    expect(texte).not.toContain("Repaire");
    expect(texte).not.toContain("Temple");
    expect(r.view.wall).not.toBeNull();
  });

  it("le lieu où l'on est se voit et se marque, même pas découvert", async () => {
    lieu = "temple";
    const r = await charger();
    expect(r.ok && r.view.buildings).toEqual([expect.objectContaining({ placeId: "temple", here: true })]);
  });

  it("hors d'une ville, aucune vue", async () => {
    lieu = "royaume";
    expect(await charger()).toEqual({ ok: false, reason: "no_town" });
  });

  it("V3.2-163 — dans la rue, les tronçons parcourus se voient et celui où l'on se tient est marqué ; jamais un autre", async () => {
    lieu = "ville";
    const plan = planDeVille(settlement);
    const rues = espacesDesRues(plan).filter((e) => e.template === "rue");
    const [a, b, jamais] = [rues[0]!.id, rues[1]!.id, rues[rues.length - 1]!.id];
    rueDeLaScene = {
      street: { townId: "ville", piece: b, template: "rue", length: 30, neighbours: [], doors: [], from: null },
      streetsWalked: { ville: [a, b], ailleurs: [jamais] },
    };
    const r = await charger();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.view.streets.map((s) => s.id).sort()).toEqual([a, b].sort());
    expect(r.view.streets.find((s) => s.id === b)!.here).toBe(true);
    expect(JSON.stringify(r)).not.toContain(`"${jamais}"`);
  });
});
