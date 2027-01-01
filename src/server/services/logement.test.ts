import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SceneState } from "@/src/core/rules/scene";
import type { Database } from "@/src/types/database";

/** V4-351 — le logis en jeu, base simulée : la phrase, la bourse, la scène, et ce que l'écran reçoit. */
let bourse = 0;
let loi: unknown = null;
let enBase: SceneState | null = null;
const mouvements: number[] = [];
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => enBase }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({
  lireLaBourse: async () => bourse,
  bouger: async (_s: unknown, _p: unknown, cp: number) => {
    if (cp !== 0) mouvements.push(cp);
    return true;
  },
}));
vi.mock("@/src/server/services/biens", () => ({ loiDeLAchat: async () => loi }));
const { lireTonLogis, repondrePourLeLogis } = await import("./logement");
const supabase = {} as SupabaseClient<Database>;
const scene = (services: boolean): SceneState =>
  ({
    locationId: "l", time: { day: 3, hour: 10, minute: 0 }, present: [], sketches: [], room: null,
    life: {
      locationId: "l", cityId: "cite", placeType: "inn", workers: [], agenda: [], regime: null, computed: [], news: [], quartiers: { ici: "gate", ville: ["castle", "gate", "market"] },
      settlement: { __v: 1, seed: 7, siteId: "port", population: 8_000, zone: "ville", wealth: "correcte", biome: "grassland", peoples: [], trades: [], history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, ...(services ? { services: { wealth: 1, food: 1, labour: 1, skilled: 1 } } : {}) } },
    },
  }) as unknown as SceneState;
const qui = { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Ilda", callerId: "u", sessionEventId: null };

describe("le logis en jeu", () => {
  beforeEach(() => {
    bourse = 100_000;
    loi = null;
    mouvements.length = 0;
  });

  it("l'écran propose des phrases que le tour comprend ; la chambre se paie d'avance et se garde dans la scène", async () => {
    enBase = scene(true);
    const vue = (await lireTonLogis(supabase, { campaignId: "c", userId: "u" }))!;
    expect(vue.quartiers.map((q) => q.nom)).toEqual(["Portes", "Marché"]);
    const chambre = vue.quartiers[1]!.cases.find((x) => x.toit === "lodger")!;
    const r = await repondrePourLeLogis(supabase, { ...qui, scene: enBase, texte: chambre.phrase });
    expect(r.scene.logis!.pj).toMatchObject({ toit: "lodger", quartier: "market" });
    expect(mouvements).toEqual([-r.scene.logis!.pj!.parMoisCp]);
    expect(r.faits[0]).toContain("chambre chez l'habitant");
    enBase = r.scene;
    expect((await lireTonLogis(supabase, { campaignId: "c", userId: "u" }))!.actuel).toContain("quartier du marché");
  });

  it("V5-65 : dans la rue, on trouve une chambre comme à l'auberge", async () => {
    const auberge = scene(true);
    const rue: SceneState = { ...auberge, life: { ...auberge.life!, placeType: "street", quartiers: { ici: null, ville: ["castle", "gate", "market"] } } };
    enBase = rue;
    const vue = (await lireTonLogis(supabase, { campaignId: "c", userId: "u" }))!;
    const r = await repondrePourLeLogis(supabase, { ...qui, scene: rue, texte: vue.quartiers[1]!.cases.find((x) => x.toit === "lodger")!.phrase });
    expect(r.scene.logis!.pj).toMatchObject({ toit: "lodger", quartier: "market" });
  });

  it("le logis se garde à la ville, pas au site de la carte ; une partie d'avant y revient (V4-294)", async () => {
    const r = await repondrePourLeLogis(supabase, { ...qui, scene: scene(true), texte: "Je m'installe chez l'habitant, quartier du marché." });
    expect(r.scene.logis!.pj!.cityId).toBe("cite");
    enBase = { ...r.scene, logis: { pj: { ...r.scene.logis!.pj!, cityId: "port" } } };
    expect((await lireTonLogis(supabase, { campaignId: "c", userId: "u" }))!.actuel).toContain("quartier du marché");
  });

  it("une maison ne se vend pas à qui la loi écarte ; ni deux fois la même (V4-294)", async () => {
    bourse = 100_000_000;
    loi = { quoi: "rang", rang: "resident" };
    const texte = "J'achète une maison, quartier du marché.";
    expect((await repondrePourLeLogis(supabase, { ...qui, scene: scene(true), texte })).faits[0]).toContain("depuis une saison");
    enBase = scene(true);
    expect((await lireTonLogis(supabase, { campaignId: "c", userId: "u" }))!.quartiers[1]!.cases.map((x) => x.toit)).not.toContain("own");
    loi = null;
    expect((await repondrePourLeLogis(supabase, { ...qui, scene: scene(true), texte })).scene.logis!.pj!.toit).toBe("own");
    expect(mouvements).toHaveLength(1);
    // « Pour la louer » parle d'un bien, pas d'un toit.
    expect((await repondrePourLeLogis(supabase, { ...qui, scene: scene(true), texte: "J'achète une maison pour la louer." })).faits).toEqual([]);
  });

  it("au réglage simple, ni carte ni logis ; et une phrase ordinaire ne lit rien", async () => {
    enBase = scene(false);
    expect(await lireTonLogis(supabase, { campaignId: "c", userId: "u" })).toBeNull();
    for (const [s, texte] of [[scene(false), "Je m'installe chez l'habitant."], [scene(true), "Je bois une bière."]] as const) expect(await repondrePourLeLogis(supabase, { ...qui, scene: s, texte })).toEqual({ scene: s, faits: [] });
    expect(mouvements).toEqual([]);
  });
});
