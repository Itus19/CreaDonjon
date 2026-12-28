import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { especeDeBete } from "@/src/core/nature/betes";
import { sitesDeFossiles } from "@/src/core/nature/fossiles";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import { zInventoryBlockData, type InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { zPlaceFindsBlockData } from "@/src/core/schemas/blocks/nature";
import { climateOf, DEFAULT_WORLD_CLIMATE } from "@/src/core/weather/climate";
import type { WeatherContext } from "@/src/core/weather/sceneWeather";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";

/** V4-101 — la base est simulée : fouiller, demander, comprendre ; le sac, la scène et la page du lieu. */
const SITE = sitesDeFossiles(MONDE_ESSAI)[0]!;
const PAYS = MONDE_ESSAI.sites.find((s) => s.id === SITE.siteId)!.name;
const BETE = especeDeBete(SITE.espece)!.name.toLowerCase();
const VIDE: InventoryBlockData = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
const base = { sac: VIDE, blocs: [] as unknown[], gens: [] as { nom: string; metier: string }[] };

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/marche", () => ({ marchesDe: async () => ({ world: MONDE_ESSAI, commerce: {}, siteDeLaPage: new Map([["ville", SITE.siteId]]) }) }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => ({ world_seed: 42 }) }));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [{ source_entity_id: "bois", target_entity_id: "ville" }] }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => base.blocs, listBlocksOfTypeForWorld: async () => [] }));
vi.mock("@/src/server/services/blocks", () => {
  const bloc = (data: unknown) => (base.blocs = [{ id: "b", entity_id: "bois", version: 1, display: {}, visibility_level: "public", visibility_scope_id: null, data: zPlaceFindsBlockData.parse(data) }]);
  return { createBlockWithData: async (_s: unknown, p: { data: unknown }) => (bloc(p.data), { ok: true }), updateBlockContent: async (_s: unknown, p: { data: unknown }) => (bloc(p.data), { ok: true }) };
});
vi.mock("@/src/server/services/comptoir", () => ({ dateDuJour: () => "12 juillet" }));
vi.mock("@/src/server/services/plantes", () => ({
  nouvelId: () => crypto.randomUUID(),
  gensDIci: async () => base.gens,
  changerLeSac: async (_s: unknown, _p: unknown, changer: (sac: { inv: InventoryBlockData }) => { sac: { inv: InventoryBlockData }; rendu: unknown } | null) => {
    const r = changer({ inv: base.sac });
    if (r) base.sac = zInventoryBlockData.parse(r.sac.inv);
    return r?.rendu ?? null;
  },
}));

import { gesteSurLesOsSolo, signeDesOs } from "./fossiles";

const supabase = {} as SupabaseClient<Database>;
const contexte: WeatherContext = { climate: climateOf({ biome: "grassland" }, DEFAULT_WORLD_CLIMATE), seed: 5, calendar: DEFAULT_CALENDAR, roomBlocks: [], buildingHint: false, elevationM: null, biome: "grassland" };
const depart = (day = 4): SceneState => emptyScene("bois", { day, hour: 10, minute: 0 });
const jouer = async (texte: string, plus: { scene?: SceneState; fouille?: number; nature?: number; placeLb?: number | null; modNature?: number } = {}) => {
  const r = await gesteSurLesOsSolo(supabase, {
    scene: plus.scene ?? depart(), texte, worldId: "w", campaignId: "c", userId: "u", entityId: "pj", nom: "Lia", contexte, motsDuLieu: "Le bois", inventaire: base.sac,
    jetDeFouille: () => plus.fouille ?? 20, jetDeNature: () => plus.nature ?? 5, modNature: plus.modNature ?? 0, placeLb: plus.placeLb ?? null,
  });
  if (r) zSceneState.parse(JSON.parse(JSON.stringify(r.scene)));
  return r;
};
const page = () => zPlaceFindsBlockData.parse((base.blocs[0] as { data: unknown }).data).fossils;

beforeEach(() => Object.assign(base, { sac: VIDE, blocs: [], gens: [] }));

describe("V4-101 — les os de pierre en solo", () => {
  it("fouiller prend deux heures et rend un os dont rien ne dit la bête ; l'étudier finit par la nommer partout", async () => {
    const r = (await jouer("Je cherche des fossiles"))!;
    expect(r.minutes).toBe(120);
    expect(r.scene.fossiles).toEqual([{ contree: SITE.siteId, pris: 1 }]);
    expect(base.sac.items).toHaveLength(1);
    expect(page()).toMatchObject([{ country: PAYS, spot: SITE.lieu, species: null }]);
    expect((JSON.stringify([r, base.sac, base.blocs])).toLowerCase()).not.toMatch(new RegExp(`${SITE.espece}|${BETE}`));

    expect((await jouer("J'étudie l'os de pierre", { modNature: -20 }))!.faits[0]).toContain("sans parvenir");
    const su = (await jouer("J'étudie l'os de pierre", { modNature: 20 }))!;
    expect(su).toMatchObject({ minutes: null });
    expect(su.faits[0]!.toLowerCase()).toContain(BETE);
    expect(base.sac.items[0]).toMatchObject({ remains: { kind: "fossil", species: SITE.espece } });
    expect(page()![0]!.species!.toLowerCase()).toBe(BETE);
    expect(await jouer("J'étudie l'os de pierre", { modNature: 20 })).toBeNull();
  });

  it("un jet raté ne dit rien, n'écrit rien ; en ville il faut sortir", async () => {
    const rate = (await jouer("Je cherche des fossiles", { fouille: 9 }))!;
    expect(rate.faits).toEqual(["Deux heures à retourner la pierre et la terre : tu n'as rien trouvé."]);
    expect(rate.scene.fossiles).toBeUndefined();
    expect(base.blocs).toEqual([]);
    expect(await jouer("Je cherche des fossiles", { scene: { ...depart(), locationId: "ville" } })).toMatchObject({ minutes: null });
    expect(await jouer("Je cherche des fossiles", { scene: { ...depart(), activeCombatId: "x" } })).toBeNull();
    expect(await jouer("Je marche")).toBeNull();
  });

  it("quelqu'un raconte la légende avant qu'on voie les os : la page la garde, et l'on sait où creuser", async () => {
    const phrase = "Je demande s'il y a de vieilles légendes par ici";
    expect((await jouer(phrase))!.faits).toEqual(["Il n'y a personne ici à qui le demander."]);
    base.gens = [{ nom: "Maro", metier: "Maro aubergiste" }];
    const r = (await jouer(phrase))!;
    expect(r.faits[0]).toMatch(/^Maro raconte : des os de pierre/);
    expect(r.scene.fossiles).toContainEqual({ contree: SITE.siteId, pris: 0 });
    expect(page()!.find((o) => o.country === PAYS)).toMatchObject({ from: "Maro", species: null });
    expect((await jouer("Je cherche des fossiles", { scene: r.scene, fouille: 10 }))!.scene.fossiles).toContainEqual({ contree: SITE.siteId, pris: 1 });
    expect(page()!.find((o) => o.country === PAYS)!.legend).not.toBeNull();
  });

  it("montrer l'os à une personne du métier suffit ; trop lourd, il reste là", async () => {
    expect((await jouer("Je cherche des fossiles", { placeLb: 1 }))!.scene.fossiles).toEqual([{ contree: SITE.siteId, pris: 0 }]);
    expect(base.sac.items).toEqual([]);
    await jouer("Je cherche des fossiles");
    base.gens = [{ nom: "Maro", metier: "Maro aubergiste" }];
    expect((await jouer("Je montre l'os de pierre"))!.faits[0]).toMatch(/^Personne ici/);
    base.gens = [{ nom: "Ysolde", metier: "Ysolde sage" }];
    expect((await jouer("Je montre l'os de pierre à Ysolde"))!.faits[0]!.toLowerCase()).toContain(BETE);
  });

  it("battre le pays montre un os, une seule fois", async () => {
    const ici = { worldId: "w", userId: "u", scene: depart(), calendrier: DEFAULT_CALENDAR, contree: SITE.siteId };
    expect(await signeDesOs(supabase, { ...ici, survie: 14 })).toBeNull();
    const s = (await signeDesOs(supabase, { ...ici, survie: 15 }))!;
    expect(s.fait).toContain("un os de pierre");
    expect(await signeDesOs(supabase, { ...ici, scene: { ...depart(), fossiles: s.fossiles }, survie: 20 })).toBeNull();
    const ailleurs = MONDE_ESSAI.sites.find((x) => !sitesDeFossiles(MONDE_ESSAI).some((f) => f.siteId === x.id))!;
    expect(await signeDesOs(supabase, { ...ici, contree: ailleurs.id, survie: 20 })).toBeNull();
  });
});
