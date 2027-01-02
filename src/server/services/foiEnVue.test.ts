import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { foiEcriteALaMain } from "@/src/core/rules/foi";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { MORES_AXES } from "@/src/core/worldgen/moeurs";
import type { Database } from "@/src/types/database";

/** V5-80 — la foi en vue, la base simulée : ce qu'on ignore ne change rien. */
vi.mock("server-only", () => ({}));
const base = { jet: 20, page: "Autel du Sang", ressentis: [] as { id: string; delta: number }[], delits: [] as string[], scene: null as SceneState | null };
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id })) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/services/foiEnJeu", () => ({ foiDeLaPage: async () => (base.page ? { nom: base.page, ...foiEcriteALaMain(base.page, ["war"]), ways: ["holy_war"] } : null) }));
vi.mock("@/src/server/services/foiDuPersonnage", () => ({ lireLaFoiDeLaPage: async () => base.page }));
vi.mock("@/src/server/services/justice", () => ({ prisDansLOmbre: async (_s: unknown, p: { scene: SceneState; delit: string }) => (base.delits.push(p.delit), { scene: p.scene, poursuivi: true }) }));
vi.mock("@/src/server/services/psyche", () => ({ addAttitudeEvent: async (_s: unknown, p: { sourceEntityId: string; deltas: { friendship_hostility: number } }) => (base.ressentis.push({ id: p.sourceEntityId, delta: p.deltas.friendship_hostility }), { ok: true }) }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));
vi.mock("@/src/server/services/voyage", () => ({ jetDeCompetenceDuServeur: () => () => base.jet }));

const { lireTaFoiEnVue, vivreLaFoiEnVue } = await import("./foiEnVue");
const client = {} as SupabaseClient<Database>;
const ville = (plus: object = {}) =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "modeste", biome: "grassland", climate: { mean_temp_c: 12 },
    history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map((k) => (k === "warlike" ? -8 : 0)), worship: 1, ...plus },
  });
const scene = (settlement = ville(), jour = 100): SceneState =>
  ({ ...emptyScene("place", { day: jour, hour: 8, minute: 0 }), present: [{ entityId: "mira", zone: "near" }, { entityId: "tomas", zone: "near" }], life: { locationId: "place", cityId: "cite", placeType: "market", settlement, workers: [], agenda: [], regime: null, computed: [], news: [] } }) as unknown as SceneState;
const tour = (s: SceneState, texte: string) => vivreLaFoiEnVue(client, { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Ilan", callerId: "u", sessionEventId: "ev", scene: s, texte, fiche: { entityId: "pj", worldId: "w", sheet: { skills: {} } as never } });
beforeEach(() => void Object.assign(base, { jet: 20, page: "Autel du Sang", ressentis: [], delits: [], scene: null }));

describe("la foi du personnage aux yeux des autres (V5-80)", () => {
  it("qui l'ignore ne change pas d'attitude : ni un tour ordinaire, ni une prière cachée et réussie", async () => {
    const s = scene();
    expect(await tour(s, "Je regarde autour de moi.")).toEqual({ scene: s, faits: [] });
    const a = await tour(s, "Je prie en cachette.");
    expect(a.faits.join(" ")).toContain("personne ne s'en aperçoit");
    const b = await tour({ ...a.scene, time: { ...a.scene.time, day: 130 } }, "Je regarde autour de moi.");
    expect(b.faits).toEqual([]);
    expect(base.ressentis).toEqual([]);
  });

  it("dite, elle pèse une fois sur chaque présent, avec sa cause ; la redire ne pèse plus", async () => {
    const a = await tour(scene(), "Je dis quelle est ma foi.");
    expect(a.faits.join(" ")).toMatch(/on la méprise ici, car elle honore .+, que la loi punit/);
    expect(base.ressentis).toEqual([{ id: "mira", delta: -18 }, { id: "tomas", delta: -18 }]);
    expect(zSceneState.shape.foiEnVue.parse(a.scene.foiEnVue)).toEqual(a.scene.foiEnVue);
    await tour(a.scene, "Je dis quelle est ma foi.");
    expect(base.ressentis).toHaveLength(2);
  });

  it("le signe se voit de qui arrive ensuite ; caché, il ne dit plus rien", async () => {
    const seul = { ...scene(), present: [] } as SceneState;
    const a = await tour(seul, "Je porte le signe de ma foi.");
    expect(base.ressentis).toEqual([]);
    await tour({ ...a.scene, present: scene().present }, "J'avance.");
    expect(base.ressentis).toHaveLength(2);
    base.ressentis = [];
    const c = await tour(a.scene, "Je cache le signe de ma foi.");
    await tour({ ...c.scene, present: scene().present }, "J'avance.");
    expect(base.ressentis).toEqual([]);
  });

  it("le rite d'une foi pourchassée est un sacrilège s'il est vu, même raté en cachette", async () => {
    const s = scene(ville({ faiths: [{ id: "a", name: "Table", family: null, share: 9, status: "first", ways: [] }, { id: "b", name: "Autel du Sang", family: null, share: 1, status: "hidden", ways: [] }] }));
    await tour(s, "Je prie en cachette.");
    expect(base.delits).toEqual([]);
    base.jet = 2;
    expect((await tour(s, "Je prie en cachette.")).faits.join(" ")).toContain("la garde en saura quelque chose");
    expect(base.delits).toEqual(["sacrilege"]);
  });

  it("hors du réglage vivant, rien ; le volet ne dit ce qu'on en pense qu'une fois la foi connue ici", async () => {
    const simple = scene(ville({ worship: undefined }));
    expect(await tour(simple, "Je dis quelle est ma foi.")).toEqual({ scene: simple, faits: [] });
    base.scene = simple;
    expect(await lireTaFoiEnVue(client, { campaignId: "c", userId: "u" })).toEqual([]);
    base.scene = scene();
    expect((await lireTaFoiEnVue(client, { campaignId: "c", userId: "u" }))[0]!.texte).toBe("Ta foi : Autel du Sang. Personne ici ne la connaît encore.");
    base.scene = (await tour(scene(), "Je dis quelle est ma foi.")).scene;
    expect((await lireTaFoiEnVue(client, { campaignId: "c", userId: "u" }))[0]!.texte).toContain("On la connaît ici. On la méprise ici");
  });
});
