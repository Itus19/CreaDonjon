import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { especeDeBete } from "@/src/core/nature/betes";
import { depecer } from "@/src/core/nature/traque";
import type { SecretDObjet } from "@/src/core/rules/identification";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { climateOf, DEFAULT_WORLD_CLIMATE } from "@/src/core/weather/climate";
import type { WeatherContext } from "@/src/core/weather/sceneWeather";

/** V4-78 — la base est simulée : la piste, l'approche, le combat ouvert, la carcasse. */
const SITE = { id: "s1", name: "Sorbe", stateId: null, cultureId: null, notable: false, settlement: { __v: 1, seed: 7, population: 100, zone: "bourg", wealth: "correcte", biome: "taiga", peoples: [], trades: [] } };
const VIDE: InventoryBlockData = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
const base = { scene: emptyScene("bois") as SceneState, sac: VIDE, combats: [] as Record<string, unknown>[], fiches: [] as string[], pages: [] as unknown[] };

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/marche", () => ({ marchesDe: async () => ({ world: { seed: 3, sites: [SITE], links: [], volcanoes: [], presentYear: 100 }, commerce: {}, siteDeLaPage: new Map([["ville", "s1"]]) }) }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => ({ world_seed: 42 }) }));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [{ source_entity_id: "bois", target_entity_id: "ville" }] }));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => ({ rulesetId: "rs" }) }));
vi.mock("@/src/server/services/encounters", () => ({ getEncounterBudgetTableForRuleset: async () => ({ rows: [{ level: 1, low: 50, moderate: 75, high: 100 }] }) }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene, putSceneState: async (_s: unknown, p: { state: SceneState }) => void (base.scene = zSceneState.parse(JSON.parse(JSON.stringify(p.state)))) }));
vi.mock("@/src/server/services/embuscade", () => ({
  ficheDuSrd: async (_s: unknown, _w: string, cle: string) => (base.fiches.push(cle), { abilities: { wis: 14 }, skills: { perception: 4 } }),
  prendreCorps: async (_s: unknown, p: { creatures: { label: string }[]; changer: (s: SceneState, ids: string[]) => SceneState }) => {
    const ids = p.creatures.map((c) => `page-${c.label}`);
    base.scene = zSceneState.parse(JSON.parse(JSON.stringify(p.changer(base.scene, ids))));
    return ids;
  },
  ouvrirLeCombat: async (_s: unknown, p: Record<string, unknown>) => (base.combats.push(p), { faits: ["Le combat commence."], combat: true }),
}));
vi.mock("@/src/server/services/pagesDeLaNature", () => ({ blocsDEspece: async () => [], especesConnues: () => new Set(), ecrireLesPages: async (_s: unknown, p: { trouvailles: { nom: string }[] }) => void base.pages.push(...p.trouvailles.map((t) => t.nom)) }));
vi.mock("@/src/server/services/plantes", () => ({
  nouvelId: () => crypto.randomUUID(),
  changerLeSac: async (_s: unknown, _p: unknown, changer: (sac: { inv: InventoryBlockData; secrets: Map<string, SecretDObjet> }, secrets: Map<string, SecretDObjet>) => { sac: { inv: InventoryBlockData }; rendu: unknown } | null) => {
    const r = changer({ inv: base.sac, secrets: new Map() }, new Map());
    if (r) base.sac = r.sac.inv;
    return r?.rendu ?? null;
  },
}));

import { apresLeCombatDesBetes, approcherLaBete, jeterLesViandes, rangerLaCarcasse, tenterUneTraque } from "./traque";

const supabase = {} as SupabaseClient<Database>;
const calendar = { ...DEFAULT_CALENDAR, currentDate: { year: 10, month: 7, day: 1, precision: "day" as const, end: null, label: null } };
const contexte: WeatherContext = { climate: climateOf({ biome: "taiga" }, DEFAULT_WORLD_CLIMATE), seed: 5, calendar, roomBlocks: [], buildingHint: false, elevationM: null, biome: "taiga" };
const traquer = (texte: string, total = 30, lieu = "bois") =>
  tenterUneTraque(supabase, { scene: { ...base.scene, locationId: lieu }, texte, worldId: "w", campaignId: "c", contexte, motsDuLieu: lieu === "bois" ? "Le bois de Sorbe" : "Sorbe", jetDeSurvie: () => total, niveau: 1 });
const qui = { worldId: "w", campaignId: "c", callerId: "u", pcEntityId: "pj", locale: "fr" as const };
const piste = (cle: string) => ({ bete: especeDeBete(cle)!, contree: "s1", joursParAn: 365 });

beforeEach(() => {
  base.scene = emptyScene("bois", { day: 4, hour: 10, minute: 0 });
  base.sac = VIDE;
  base.combats = [];
  base.fiches = [];
  base.pages = [];
});

describe("V4-78 — la traque", () => {
  it("réussie, ouvre un combat avec surprise contre la fiche du SRD, puis rend une carcasse à dépecer", async () => {
    const t = await traquer("Je traque un cerf");
    expect(t).toMatchObject({ minutes: 240, fait: "Quatre heures de traque : Survie 30, réussi. La piste de cerf mène jusqu'à la bête.", piste: { bete: { key: "deer" }, contree: "s1" } });
    const a = await approcherLaBete(supabase, { ...qui, piste: t!.piste!, jetDeDiscretion: () => 18 });
    expect(a.combat).toBe(true);
    expect(base.fiches).toEqual(["deer"]);
    expect(base.combats[0]).toMatchObject({ creatures: ["page-Cerf"], creaturesSurprises: true, surpris: false, proies: true, but: "survivre" });

    expect(await apresLeCombatDesBetes(supabase, { campaignId: "c", callerId: "u", gagne: true, morts: new Set(["page-Cerf"]) })).toEqual(["À dépecer sur place, une heure de travail : cerf."]);
    expect(base.scene.betes).toBeUndefined();
    expect(base.scene.prelevements).toEqual([{ contree: "s1", famille: "big_game", crans: 0.25, jour: 4 }]);
    expect(base.scene.carcasses).toEqual([{ espece: "deer", locationId: "bois", jour: 4, kg: 35, peau: true }]);

    const depecage = depecer(base.scene.carcasses!, { locationId: "bois", jour: 4, placeLb: null, phrase: "Je dépèce le cerf" })!;
    const r = await rangerLaCarcasse(supabase, { worldId: "w", campaignId: "c", entityId: "pj", userId: "u", scene: base.scene, calendrier: calendar, depecage });
    expect(r).toEqual({ fait: "Une heure à dépecer la carcasse de cerf : 35 kg de viande et la peau.", carcasses: [] });
    expect(base.sac.items.map((i) => ["label" in i ? i.label : "", i.qty, i.wild?.fresh_until])).toEqual([["Viande de cerf", 140, 7], ["Peau de cerf", 1, undefined]]);
    expect(base.pages).toEqual(["Cerf"]);

    const jeter = (jour: number) => jeterLesViandes(supabase, { inventaire: base.sac, entityId: "pj", userId: "u", jour });
    expect(await jeter(7)).toEqual([]);
    expect(await jeter(8)).toEqual(["Trop vieux pour se manger, jeté : Viande de cerf."]);
    expect(base.sac.items).toHaveLength(1);
  });

  it("manquée, une proie détale sans combat ; une bête qui charge fait face", async () => {
    expect(await approcherLaBete(supabase, { ...qui, piste: piste("deer"), jetDeDiscretion: () => 5 })).toEqual({ faits: ["L'approche est manquée (Discrétion 5 contre une Perception passive de 14) : la bête lève la tête et détale."], combat: false });
    expect(base.combats).toEqual([]);
    expect((await approcherLaBete(supabase, { ...qui, piste: piste("boar"), jetDeDiscretion: () => 5 })).combat).toBe(true);
    expect(base.combats[0]).toMatchObject({ creaturesSurprises: false, but: "vaincre" });
    expect(base.combats[0]).not.toHaveProperty("proies");
  });

  it("un jet raté et une bête absente du pays donnent la même réponse ; en ville, rien ne se traque", async () => {
    const rate = await traquer("Je traque un cerf", 1);
    expect(rate).toEqual(await traquer("Je traque un lion", 30));
    expect(rate).toEqual({ minutes: 240, contree: "s1", fait: "Quatre heures à chercher une piste : tu n'as rien trouvé.", piste: null });
    expect(await traquer("Je traque un cerf", 30, "ville")).toMatchObject({ minutes: null, piste: null });
    expect(await traquer("Je traque le voleur")).toBeNull();
  });

  it("V4-100 : une bête altérée dit ce qui la distingue ; son butin entre au sac, à part de la viande", async () => {
    const a = await approcherLaBete(supabase, { ...qui, piste: { ...piste("winter-wolf"), signe: "du givre sur l'échine" }, jetDeDiscretion: () => 30 });
    expect(a.faits).toContain("La magie l'a changée : du givre sur l'échine.");
    await apresLeCombatDesBetes(supabase, { campaignId: "c", callerId: "u", gagne: true, morts: new Set(["page-Loup arctique"]) });
    expect(base.scene.prelevements).toMatchObject([{ famille: "predators" }]);
    const depecage = depecer(base.scene.carcasses!, { locationId: "bois", jour: 4, placeLb: null, phrase: "Je dépèce le loup arctique" })!;
    const r = await rangerLaCarcasse(supabase, { worldId: "w", campaignId: "c", entityId: "pj", userId: "u", scene: base.scene, calendrier: calendar, depecage });
    expect(r).toEqual({ fait: "Une heure à dépecer la carcasse de loup arctique : peau givrée de loup arctique.", carcasses: [] });
    expect(base.sac.items).toMatchObject([{ label: "Peau givrée de loup arctique", qty: 1, remains: { kind: "hide", species: "winter-wolf" } }]);
  });

  it("une espèce sans fiche emprunte celle de son modèle", async () => {
    await approcherLaBete(supabase, { ...qui, piste: piste("reindeer"), jetDeDiscretion: () => 30 });
    expect(base.fiches).toEqual(["elk"]);
    expect(base.scene.betes?.creatures).toEqual([{ entityId: "page-Renne", espece: "reindeer" }]);
  });
});
