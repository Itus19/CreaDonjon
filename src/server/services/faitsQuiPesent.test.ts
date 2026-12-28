import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { SceneLife } from "@/src/core/rules/sceneLife";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";

/** V4-220 — les faits qu'un tour note dans la scène, avant le pas annuel. */

const calendrier = { ...DEFAULT_CALENDAR, currentDate: { year: 354, month: null, day: null, precision: "year" as const, end: null, label: null } };
let lectures = 0;
let vrais: ActiveDurableEffect[] = [];
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/worlds", () => ({
  getCalendar: async () => {
    lectures += 1;
    return calendrier;
  },
}));
vi.mock("@/src/server/services/afflictionsEnBase", () => ({ effetsDesPorteurs: async () => vrais }));

const { noterLesFaitsDuTour } = await import("./faitsQuiPesent");
const supabase = {} as SupabaseClient<Database>;
const vie = { locationId: "auberge", placeType: "inn", settlement: { ...MONDE_ESSAI.sites[1]!.settlement, siteId: "v-berton" }, workers: [], agenda: [], regime: null, cityId: "page-berton", computed: [], news: [] } as SceneLife;
const scene = (extra: Partial<SceneState> = {}): SceneState => ({ ...emptyScene("auberge", { day: 5, hour: 9, minute: 0 }), life: vie, ...extra });
const noter = (p: Partial<Parameters<typeof noterLesFaitsDuTour>[1]>) =>
  noterLesFaitsDuTour(supabase, { worldId: "w", campaignId: "c", entityId: "pj", entityName: "Ysolde", scene: scene(), jourDuTour: 5, phrase: "Je regarde la salle.", detail: {}, effets: [], ...p });
const mal = (cle: string, plus = {}) => ({ id: "e", bearer: "pj", label: "Un mal inconnu", affliction: { cle, famille: "contagion", ...plus } }) as unknown as ActiveDurableEffect;
const vente = { trade: { direction: "sell", status: "settled", price_cp: 20_000 } };

beforeEach(() => {
  lectures = 0;
  vrais = [];
});

describe("noterLesFaitsDuTour (V4-220)", () => {
  it("un tour ordinaire, ou hors d'une ville de la carte, ne lit ni n'écrit rien", async () => {
    const s = scene();
    expect((await noter({ scene: s })).scene).toBe(s);
    const dehors = scene({ life: undefined });
    expect((await noter({ scene: dehors, detail: vente })).scene).toBe(dehors);
    expect(lectures).toBe(0);
  });

  it("deux ventes s'ajoutent au même fait, et les faits trop vieux s'en vont", async () => {
    const vieux = { id: "richesse_deplacee:352:v-berton", genre: "richesse_deplacee" as const, annee: 352, saison: 1, ville: "v-berton", force: 9, source: "personnage" as const };
    const un = await noter({ scene: scene({ faitsQuiPesent: [vieux] }), detail: vente });
    const deux = await noter({ scene: un.scene, detail: vente });
    expect(deux.scene.faitsQuiPesent).toEqual([{ id: "richesse_deplacee:354:v-berton", genre: "richesse_deplacee", annee: 354, saison: 0, ville: "v-berton", force: -400, source: "personnage" }]);
  });

  it("des greniers brûlés se notent, et le récit l'apprend", async () => {
    const r = await noter({ phrase: "Je mets le feu aux greniers." });
    expect(r.scene.faitsQuiPesent?.map((f) => f.genre)).toEqual(["reserves_detruites"]);
    expect(r.phrases).toHaveLength(1);
  });

  it("une nuit en ville avec un mal contagieux, même inconnu du personnage, y porte un fléau", async () => {
    vrais = [mal("cackle-fever")];
    const effets = [mal("mal")];
    expect((await noter({ effets })).scene.faitsQuiPesent).toBeUndefined();
    const r = await noter({ effets, jourDuTour: 4 });
    expect(r.scene.faitsQuiPesent).toMatchObject([{ genre: "fleau_porte", ville: "v-berton", force: 0.1 }]);
    expect(r.phrases).toEqual([]);
    vrais = [mal("sewer-plague")];
    expect((await noter({ effets, jourDuTour: 4 })).scene.faitsQuiPesent).toBeUndefined();
  });
});
