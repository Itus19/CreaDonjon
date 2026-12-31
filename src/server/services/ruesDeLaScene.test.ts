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

const settlement = { __v: 1, seed: 42, population: 6_000, zone: "ville" as const, wealth: "correcte" as const, biome: "grassland", townFeatures: { walls: true, plaza: true } };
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

const decouvertes = new Set<string>();
const ecrites: string[] = [];
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => edges }));
vi.mock("@/src/server/services/discoveries", () => ({
  listDiscoveredEntityIds: async () => decouvertes,
  discoverEntity: async (_s: unknown, p: { entityId: string; level: string }) => {
    ecrites.push(`${p.entityId}:${p.level}`);
  },
}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => null, putSceneState: async () => undefined }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => entites.filter((e) => ids.includes(e.id)) }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[]) => (ids.includes("ville") ? [{ entity_id: "ville", block_type: "settlement", data: settlement }] : []),
  listBlocksByTypeForEntities: async () => [],
}));

const { marcherEnVille, flanerDansLaScene } = await import("./ruesDeLaScene");
const supabase = {} as SupabaseClient<Database>;

// Le même tirage que le service : la ville se retire de sa graine.
const plan = planDeVille(settlement);
const graphe = grapheDesRues(plan);
const batiments = batimentsDesLieux(plan, [{ id: "auberge", type: null }, { id: "temple", type: null }], 42);
// Les infobox sont vides dans ce test : le genre vient du nom (« Auberge du Chaudron » : une auberge ; « Temple de l'Aube » : un temple).
const porte = (id: string) => porteDuLieu(plan, graphe, batiments.get(id)!).id;

async function aller(scene: SceneState, vers: string): Promise<SceneState> {
  return marcherEnVille(supabase, { scene: { ...scene, locationId: vers }, avant: scene.locationId, edges, worldId: "monde", userId: "u" });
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

describe("flanerDansLaScene (V3.2-171)", () => {
  const flaner = (scene: SceneState, cible: Parameters<typeof flanerDansLaScene>[1]["cible"], suivent: string[] = ["pj"]) =>
    flanerDansLaScene(supabase, { scene, cible, worldId: "monde", campaignId: "c", userId: "u", suivent });

  it("vers une rue voisine : le tronçon change, l'heure avance, le tronçon est retenu, les places sont oubliées", async () => {
    const dehors = { ...(await aller(emptyScene("auberge"), "ville")), positions: { locationId: "ville", room: null, at: { pj: { x: 1, y: 1 } } } };
    const voisin = dehors.street!.neighbours[0]!;
    const r = await flaner(dehors, { kind: "troncon", id: voisin.id });
    expect(r.bouge).toBe(true);
    expect(r.scene.street?.piece).toBe(voisin.id);
    expect(r.scene.street?.from).toBe(dehors.street!.piece);
    expect(r.scene.streetsWalked?.ville).toContain(voisin.id);
    expect(r.scene.positions).toBeUndefined();
    const avant = dehors.time.hour * 60 + dehors.time.minute;
    expect(r.scene.time.hour * 60 + r.scene.time.minute).toBeGreaterThan(avant);
    expect(r.fait).toMatch(/^Le personnage marche \d+ minutes? par les rues/);
  });

  it("une rue absente est refusée : rien ne bouge, et le récit le dit", async () => {
    const dehors = await aller(emptyScene("auberge"), "ville");
    const r = await flaner(dehors, { kind: "troncon", id: "rue-999-0" });
    expect(r.bouge).toBe(false);
    expect(r.scene).toBe(dehors);
    expect(r.fait).toContain("il n'y en a pas");
  });

  it("ceux qui suivent changent de rue avec lui ; les autres présents et les esquisses restent derrière", async () => {
    const dehors = await aller(emptyScene("auberge"), "ville");
    const avecDuMonde: SceneState = {
      ...dehors,
      present: [
        { entityId: "garde", zone: "engaged" },
        { entityId: "passant", zone: "near" },
      ],
      sketches: [{ id: "s1", name: "Un mendiant", trait: "maigre", zone: "near", timesSpoken: 0, locationId: "ville" }],
    };
    const r = await flaner(avecDuMonde, { kind: "troncon", id: dehors.street!.neighbours[0]!.id }, ["pj", "garde"]);
    expect(r.scene.present.map((p) => p.entityId)).toEqual(["garde"]);
    expect(r.scene.sketches).toEqual([]);
  });

  it("hors de la rue, ou en combat, rien", async () => {
    const dedans = await aller(await aller(emptyScene("auberge"), "ville"), "temple");
    expect((await flaner(dedans, { kind: "place" })).bouge).toBe(false);
    const dehors = await aller(emptyScene("auberge"), "ville");
    expect((await flaner({ ...dehors, activeCombatId: "x" }, { kind: "place" })).bouge).toBe(false);
  });

  it("en passant devant un lieu à enseigne inconnu, il devient connu de nom ; un lieu déjà connu n'est pas réécrit", async () => {
    ecrites.length = 0;
    const devantLeTemple = porte("temple");
    const depart = await aller(emptyScene("temple"), "ville");
    // On s'éloigne d'un tronçon puis on revient devant le temple.
    const loin = await flaner(depart, { kind: "troncon", id: depart.street!.neighbours[0]!.id });
    const retour = await flaner(loin.scene, { kind: "troncon", id: devantLeTemple });
    expect(retour.scene.street?.piece).toBe(devantLeTemple);
    expect(ecrites).toContain("temple:mentioned");
    expect(retour.fait).toContain("Temple de l'Aube");
    decouvertes.add("temple");
    ecrites.length = 0;
    await flaner(loin.scene, { kind: "troncon", id: devantLeTemple });
    expect(ecrites).not.toContain("temple:mentioned");
  });
});
