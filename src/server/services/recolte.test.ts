import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import type { SceneState } from "@/src/core/rules/scene";
import type { WeatherContext } from "@/src/core/weather/sceneWeather";
import { climateOf, DEFAULT_WORLD_CLIMATE } from "@/src/core/weather/climate";

const SITE = { id: "s1", name: "Sorbe", stateId: null, cultureId: null, notable: false, settlement: { __v: 1, seed: 7, population: 100, zone: "bourg", wealth: "correcte", biome: "taiga", peoples: [], trades: [] } };
const blocs = { species: [] as unknown[], place_finds: [] as unknown[] };
const createEntity = vi.fn(async (_s: unknown, p: { name: string; entityKind: string }) => ({ id: `page-${p.name}`, name: p.name }));
const createBlockWithData = vi.fn(async (_s: unknown, _p: { entityId: string; blockType: string; data: unknown }) => ({ ok: true }));
const updateBlockContent = vi.fn(async (_s: unknown, _p: { id: string; data: unknown }) => ({ ok: true, block: { id: "b", version: 2 } }));
const discoverEntity = vi.fn(async (..._a: unknown[]) => undefined);
const upsertItemSecret = vi.fn(async (_s: unknown, _p: { itemId: string; secret: unknown }) => undefined);
const sac: { data: InventoryBlockData } = { data: { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } } };

vi.mock("@/src/server/services/marche", () => ({ marchesDe: async () => ({ world: { seed: 3, sites: [SITE] }, commerce: {}, siteDeLaPage: new Map([["ville", "s1"]]) }) }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => ({ world_seed: 42 }) }));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [{ source_entity_id: "bois", target_entity_id: "ville" }, { source_entity_id: "place", target_entity_id: "ville" }] }));
vi.mock("@/src/server/repos/entities", () => ({ getEntityById: async (_s: unknown, id: string) => ({ id, name: id === "bois" ? "Le bois de Sorbe" : id }) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => blocs.place_finds, listBlocksOfTypeForWorld: async () => blocs.species }));
vi.mock("@/src/server/repos/inventoryItemSecrets", () => ({ listItemSecrets: async () => [], upsertItemSecret: (s: unknown, p: { itemId: string; secret: unknown }) => upsertItemSecret(s, p) }));
vi.mock("@/src/server/services/blocks", () => ({ createBlockWithData: (s: unknown, p: never) => createBlockWithData(s, p), updateBlockContent: (s: unknown, p: never) => updateBlockContent(s, p) }));
vi.mock("@/src/server/services/comptoir", () => ({ dateDuJour: () => "12 juillet" }));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: (...a: unknown[]) => discoverEntity(...a) }));
vi.mock("@/src/server/services/entities", () => ({ createEntity: (s: unknown, p: never) => createEntity(s, p) }));
vi.mock("@/src/server/services/sacEcriture", () => ({
  loadInventory: async () => ({ entityId: "pj", id: "inv", version: 1, data: sac.data }),
  writeInventory: async (_s: unknown, _c: unknown, data: InventoryBlockData) => {
    sac.data = data;
    return { block: { id: "inv", version: 2, data } };
  },
}));
// V4-99 : la terre est sans magie, sauf pour les tests du pied altéré.
const terre = vi.hoisted(() => ({ empreinte: { niveau: "none", teinte: null } as { niveau: string; teinte: string | null } }));
const arcanes = { total: 1 };
vi.mock("@/src/core/nature/empreinte", () => ({ empreinteMagique: () => terre.empreinte, faitsMagiques: () => [] }));
const poison = vi.fn(async (..._a: unknown[]) => ["Lia succombe à Poison (grande ciguë)."]);
vi.mock("@/src/server/services/afflictions", () => ({ MOTEUR_DES_AFFLICTIONS: {} }));
vi.mock("@/src/server/services/afflictionsEnBase", () => ({
  porteursDeLaCampagne: async () => ({ porteurs: [{ cle: "pj", nom: "Lia", entityId: "pj", participant: null, estPj: true }], combatId: null }),
  jetsDuPorteur: async () => ({ sauvegarde: () => 1, de: () => 4 }),
  jouerLaConsequence: (...a: unknown[]) => poison(...a),
}));

import { rangerLaRecolte, tenterUneRecolte } from "./recolte";

const supabase = {} as SupabaseClient<Database>;
const calendar = { ...DEFAULT_CALENDAR, currentDate: { year: 10, month: 7, day: 1, precision: "day" as const, end: null, label: null } };
const contexte: WeatherContext = { climate: climateOf({ biome: "taiga" }, DEFAULT_WORLD_CLIMATE), seed: 5, calendar, roomBlocks: [], buildingHint: false, elevationM: null, biome: "taiga" };
const scene = (locationId: string, plus: Partial<SceneState> = {}): SceneState => ({ locationId, time: { day: 1, hour: 10, minute: 0 }, activeCombatId: null, room: null, ...plus }) as unknown as SceneState;
const chercher = (texte: string, s: SceneState, motsDuLieu: string, total = 30, ctx = contexte) =>
  tenterUneRecolte(supabase, { scene: s, texte, worldId: "w", campaignId: "c", contexte: ctx, motsDuLieu, jetDeSurvie: () => total, modSagesse: 2, nature: { jet: () => ({ total: 30, materiel: false }), origine: null }, arcanes: () => arcanes.total });

beforeEach(() => {
  terre.empreinte = { niveau: "none", teinte: null };
  arcanes.total = 1;
  blocs.species = [];
  blocs.place_finds = [];
  sac.data = { ...sac.data, items: [] };
  vi.clearAllMocks();
});

describe("V4-76 — la récolte du tour solo", () => {
  it("se joue dehors, hors de la ville, même sans voyage", async () => {
    const r = await chercher("Je cueille des baies", scene("bois"), "Le bois de Sorbe");
    expect(r?.heure?.trouvailles.length).toBeGreaterThan(0);
    expect(r?.heure?.prelevements).toEqual([{ contree: "s1", famille: "fruits", crans: expect.any(Number), jour: 1 }]);
    expect(r?.fait).toMatch(/^Une heure à chercher des fruits : Survie 30, réussi\. Trouvé : /);
  });

  it("en pleine ville, ne rend rien et ne prend pas de temps, sauf si la phrase sort de la ville", async () => {
    for (const lieu of ["ville", "place"]) {
      const r = await chercher("Je cueille des baies", scene(lieu), "Grand-Place");
      expect(r).toEqual({ heure: null, fait: expect.stringContaining("sortir dans la nature") });
      // Chercher des herbes à l'étal, ou de quoi manger à l'auberge, n'est pas une cueillette.
      expect(await chercher("Je cherche des herbes à l'étal", scene(lieu), "Grand-Place")).toBeNull();
      expect(await chercher("Je cherche de quoi manger", scene(lieu), "Grand-Place")).toBeNull();
    }
    expect((await chercher("Je vais cueillir des baies dans la campagne", scene("ville"), "Sorbe"))?.heure?.trouvailles.length).toBeGreaterThan(0);
  });

  it("en route, prend le terrain du tronçon et la contrée la plus proche ; en mer, rien", async () => {
    const troncon = (kind: string, terrain: string | null) => ({ from: "s0", to: "s1", toName: "Sorbe", kind, km: 30, terrain, rythme: "normal", kmh: 4.8 });
    const voyage = (kind: string, terrain: string | null, kmFaits: number) => scene("route", { voyage: { troncons: [troncon(kind, terrain)], index: 0, kmFaits } as unknown as SceneState["voyage"] });
    expect((await chercher("Je cueille des baies", voyage("road", "forest", 20), "Route"))?.heure?.prelevements?.[0]?.contree).toBe("s1");
    expect((await chercher("Je cueille des baies", voyage("road", "forest", 3), "Route"))?.heure?.prelevements?.[0]?.contree).toBe("s0");
    expect(await chercher("Je pêche", voyage("sea", null, 3), "Traversée")).toBeNull();
  });

  it("un jet raté et un pays vide donnent la même réponse, et ne pèsent pas sur la réserve", async () => {
    const hiver = { ...contexte, calendar: { ...calendar, currentDate: { ...calendar.currentDate, month: 1 } } };
    const rate = await chercher("Je cueille des baies", scene("bois"), "Le bois de Sorbe", 1);
    const vide = await chercher("Je cueille des baies", scene("bois"), "Le bois de Sorbe", 30, hiver);
    expect(rate?.fait).toBe(vide?.fait);
    expect(rate?.heure?.prelevements).toBeNull();
    expect(vide?.heure?.prelevements).toBeNull();
  });

  const ranger = async (r: Awaited<ReturnType<typeof chercher>>, mange = new Map<string, number>()) =>
    rangerLaRecolte(supabase, { worldId: "w", campaignId: "c", entityId: "pj", userId: "u", scene: scene("bois"), calendrier: calendar, trouvailles: r!.heure!.trouvailles, especes: blocs.species as never, mange });

  it("la première cueillette fait naître la page de l'espèce et les trouvailles du lieu ; la suivante les complète", async () => {
    const r = await chercher("Je cueille des baies", scene("bois"), "Le bois de Sorbe");
    const t = r!.heure!.trouvailles.find((x) => x.known)!;
    await ranger(r);
    expect(createEntity).toHaveBeenCalledWith(supabase, expect.objectContaining({ name: t.name, entityKind: "item" }));
    const page = createBlockWithData.mock.calls.find(([, p]) => p.blockType === "species")![1];
    expect(page.data).toMatchObject({ key: t.key, real_name: t.name, signs: t.signs, finds: [{ name: "Le bois de Sorbe", day: 1, date: "12 juillet" }] });
    expect(discoverEntity).toHaveBeenCalledWith(supabase, expect.objectContaining({ entityId: `page-${t.name}`, level: "known" }));
    expect(createBlockWithData.mock.calls.find(([, p]) => p.blockType === "place_finds")![1].entityId).toBe("bois");

    const portions = sac.data.items.find((i) => i.wild?.species === t.key)!.qty;
    blocs.species = r!.heure!.trouvailles.filter((x) => x.known).map((x) => ({ id: `b-${x.key}`, entity_id: `page-${x.name}`, version: 1, display: {}, visibility_level: "public", visibility_scope_id: null, data: { ...(page.data as object), key: x.key } }));
    createEntity.mockClear();
    await ranger(r);
    expect(createEntity).not.toHaveBeenCalled();
    expect(sac.data.items.find((i) => i.wild?.species === t.key)!.qty).toBe(portions * 2);
  });

  it("une espèce inconnue n'entre au sac que sous ses signes, sa clé rangée à part, et n'a pas de page", async () => {
    const inconnue = { key: "atropa_belladonna", kind: "plant" as const, family: "fruits" as const, name: "Belladone", signs: "baies noires et luisantes", known: false, rarity: "uncommon" as const, uses: [], vraie: { species: "atropa_belladonna", label: "Belladone" }, edible: false, weight: 1, portions: 2, kg: 0.5, nom: "Baies noires et luisantes" };
    await rangerLaRecolte(supabase, { worldId: "w", campaignId: "c", entityId: "pj", userId: "u", scene: scene("bois"), calendrier: calendar, trouvailles: [inconnue], especes: [], mange: new Map() });
    const [ligne] = sac.data.items;
    expect(JSON.stringify(ligne)).not.toMatch(/bella/i);
    expect(ligne!.wild).toEqual({ family: "fruits", known: false });
    expect(upsertItemSecret).toHaveBeenCalledWith(supabase, { entityId: "pj", itemId: ligne!.id, secret: { label: "Belladone", species: "atropa_belladonna" } });
    expect(createEntity).not.toHaveBeenCalled();
    expect(JSON.stringify(createBlockWithData.mock.calls)).not.toMatch(/bella/i);
  });

  it("ce qu'on mange sur place n'entre pas au sac", async () => {
    const r = await chercher("Je cueille des baies", scene("bois"), "Le bois de Sorbe");
    const t = r!.heure!.trouvailles[0]!;
    expect(await ranger(r, new Map([[t.key, 2]]))).toEqual(["2 portions sont mangées sur place."]);
    expect(sac.data.items.find((i) => i.wild?.species === t.key)?.qty ?? 0).toBe(t.portions - 2);
  });

  it("V4-77 — un sosie toxique mangé sur place empoisonne, dit son nom et corrige les pages", async () => {
    const vue = { key: "daucus_carota", kind: "plant" as const, family: "roots" as const, name: "Carotte sauvage", signs: "ombelle", rarity: "common" as const, uses: ["edible" as const], edible: true, weight: 1, portions: 4, kg: 1, known: true, nom: "Carotte sauvage", fausses: { species: "conium_maculatum", label: "Grande ciguë", portions: 4 } };
    const faits = await rangerLaRecolte(supabase, { worldId: "w", campaignId: "c", entityId: "pj", userId: "u", scene: scene("bois"), calendrier: calendar, trouvailles: [vue], especes: [], mange: new Map([["daucus_carota", 2]]) });
    expect(faits).toEqual(["2 portions sont mangées sur place.", "Lia succombe à Poison (grande ciguë).", "Ce n'était pas « Carotte sauvage » mais « Grande ciguë »."]);
    const [, coup] = poison.mock.calls[0]! as unknown as [unknown, { consequence: { degats: { montant: number }[]; poser: { conditions: string[] }[] } }];
    expect(coup.consequence).toMatchObject({ degats: [{ montant: 4, type: "poison" }], poser: [{ conditions: ["poisoned"] }] });
    expect(sac.data.items.map((i) => [(i as { label: string }).label, i.qty])).toEqual([["Grande ciguë", 2]]);
    expect(createEntity.mock.calls.map(([, p]) => p.name)).toEqual(["Carotte sauvage", "Grande ciguë"]);
  });

  describe("V4-99 — un pied altéré", () => {
    /** Le premier jour où ce bois en donne un. */
    const trouver = async () => {
      terre.empreinte = { niveau: "strong", teinte: "fire" };
      for (let day = 1; day < 400; day++) {
        const r = await chercher("Je cueille des baies", scene("bois", { time: { day, hour: 10, minute: 0 } } as Partial<SceneState>), "Le bois de Sorbe");
        const pied = r?.heure?.trouvailles.find((t) => t.sign || t.altered);
        if (pied) return { r: r!, pied, day };
      }
      throw new Error("aucun pied altéré en 400 jours");
    };

    it("non reconnu, ni le sac, ni les pages, ni la phrase ne disent ce qu'il est ; son secret le garde", async () => {
      const { r, pied } = await trouver();
      const { altered, label } = pied.cachee!;
      expect(r.fait).toContain(`étrange (${pied.sign})`);
      await ranger(r);
      const ligne = sac.data.items.find((i) => i.wild?.sign)!;
      expect(ligne).toMatchObject({ label: `${pied.espece} étrange`, qty: 1, wild: { known: true, species: pied.key, sign: pied.sign } });
      const visible = JSON.stringify([r.fait, sac.data, createEntity.mock.calls, createBlockWithData.mock.calls, updateBlockContent.mock.calls]);
      expect(visible).not.toContain(altered);
      expect(visible).not.toContain(label);
      expect(upsertItemSecret).toHaveBeenCalledWith(supabase, { entityId: "pj", itemId: ligne.id, secret: { label, altered } });
      expect(createEntity.mock.calls.map(([, p]) => p.name)).not.toContain(ligne && (ligne as { label: string }).label);
    });

    it("reconnu, il entre sous son nom et la page de l'espèce le garde ; ensuite on le reconnaît d'office", async () => {
      arcanes.total = 20;
      const { r, pied, day } = await trouver();
      expect(pied.sign).toBeUndefined();
      await ranger(r);
      expect(sac.data.items.find((i) => i.wild?.altered)).toMatchObject({ label: pied.nom, qty: 1 });
      const page = createBlockWithData.mock.calls.map(([, p]) => p).find((p) => p.blockType === "species" && (p.data as { key: string }).key === pied.key)!;
      expect(page.data).toMatchObject({ altered: { property: pied.altered, name: pied.nom } });
      blocs.species = [{ id: "b", entity_id: page.entityId, version: 1, display: {}, visibility_level: "public", visibility_scope_id: null, data: page.data }];
      arcanes.total = 1;
      expect((await trouver()).pied.altered).toBe(pied.altered);
      // La contrée retient la prise, sans dire de quoi : pas d'autre pied avant des années.
      expect(r.heure!.pieds).toEqual([{ contree: "s1", jour: day }]);
    });
  });
});
