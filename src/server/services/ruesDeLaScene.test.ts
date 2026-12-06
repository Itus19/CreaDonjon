import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { batimentsDesLieux } from "@/src/core/worldgen/ville/lieuxDuPlan";
import { planDeVille } from "@/src/core/worldgen/ville/planDeVille";
import { cheminDesRues, grapheDesRues, minutesDeMarche, porteDuLieu } from "@/src/core/worldgen/ville/ruesDeVille";

/**
 * V3.2-163 — la base est simulée ; on vérifie ce que `setScene` écrirait en
 * changeant de lieu dans une ville : le tronçon devant la porte, l'heure qui
 * avance du temps de marche, les tronçons retenus.
 */

vi.mock("server-only", () => ({}));

const settlement = { __v: 1, seed: 42, population: 6_000, zone: "ville", wealth: "correcte", biome: "grassland", townFeatures: { walls: true, plaza: true } };
const edges = [
  { source_entity_id: "auberge", target_entity_id: "ville" },
  { source_entity_id: "temple", target_entity_id: "ville" },
  { source_entity_id: "cave", target_entity_id: "auberge" },
  { source_entity_id: "ville", target_entity_id: "royaume" },
];
const entites = [
  { id: "ville", name: "Ostral", created_at: "2026-01-01" },
  { id: "auberge", name: "Auberge du Chaudron", created_at: "2026-01-02" },
  { id: "temple", name: "Temple de l'Aube", created_at: "2026-01-04" },
];

vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => entites.filter((e) => ids.includes(e.id)) }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[]) => (ids.includes("ville") ? [{ entity_id: "ville", block_type: "settlement", data: settlement }] : []),
  listBlocksByTypeForEntities: async () => [],
}));

const { marcherEnVille } = await import("./ruesDeLaScene");
const supabase = {} as SupabaseClient<Database>;

// Le même tirage que le service : la ville se retire de sa graine.
const plan = planDeVille(settlement);
const graphe = grapheDesRues(plan);
const batiments = batimentsDesLieux(plan, [{ id: "auberge", type: null }, { id: "temple", type: null }], 42);
const porte = (id: string) => porteDuLieu(plan, graphe, batiments.get(id)!).id;

async function aller(scene: SceneState, vers: string): Promise<SceneState> {
  return marcherEnVille(supabase, { scene: { ...scene, locationId: vers }, avant: scene.locationId, edges });
}

describe("marcherEnVille", () => {
  it("sortir d'un lieu pose le personnage sur le tronçon devant sa porte, sans faire passer le temps", async () => {
    const dedans = emptyScene("auberge");
    const dehors = await aller(dedans, "ville");
    expect(dehors.street).toEqual(expect.objectContaining({ townId: "ville", piece: porte("auberge"), from: "auberge" }));
    expect(dehors.time).toEqual(dedans.time);
    expect(dehors.streetsWalked).toEqual({ ville: [porte("auberge")] });
  });

  it("sortir de la cave d'un lieu, c'est sortir de ce lieu", async () => {
    const dehors = await aller(emptyScene("cave"), "ville");
    expect(dehors.street?.piece).toBe(porte("auberge"));
  });

  it("aller d'un lieu connu à un autre suit les rues et l'heure avance du temps de marche", async () => {
    const dehors = await aller(emptyScene("auberge"), "ville");
    const arrive = await aller(dehors, "temple");
    const chemin = cheminDesRues(graphe, porte("auberge"), porte("temple"))!;
    expect(chemin.troncons.length).toBeGreaterThan(1);
    expect(arrive.street?.piece).toBe(porte("temple"));
    expect(arrive.streetsWalked?.ville).toEqual([...new Set(chemin.troncons)]);
    const minutes = arrive.time.hour * 60 + arrive.time.minute - (dehors.time.hour * 60 + dehors.time.minute);
    expect(minutes).toBe(minutesDeMarche(chemin.metres));
    expect(minutes).toBeGreaterThan(0);
  });

  it("revenir dans la rue oublie les places d'un passage d'avant : on sort de la porte", async () => {
    const dehors = await aller(emptyScene("temple"), "ville");
    const avecPlaces: SceneState = { ...dehors, positions: { locationId: "ville", room: null, at: { pj: { x: 1, y: 1 } } } };
    const dansLAuberge = await aller(avecPlaces, "auberge");
    const ressorti = await aller({ ...dansLAuberge, positions: avecPlaces.positions }, "ville");
    expect(ressorti.street?.piece).toBe(porte("auberge"));
    expect(ressorti.positions).toBeUndefined();
  });

  it("hors d'une ville, la rue est oubliée mais les tronçons parcourus restent", async () => {
    const dehors = await aller(emptyScene("auberge"), "ville");
    const loin = await aller(dehors, "royaume");
    expect(loin.street).toBeUndefined();
    expect(loin.streetsWalked).toEqual(dehors.streetsWalked);
  });
});
