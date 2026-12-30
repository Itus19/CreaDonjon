import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { PriceListOffer } from "@/src/core/schemas/blocks/priceList";
import type { CarteDuLieu } from "@/src/core/nature/carteDuPays";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { priceCp } from "@/src/core/rules/priceList";

/**
 * V4-85 — la base est simulée : le monde d'essai, où Hornver devient une ville
 * de montagne et Gué-Salé reste un marais, avec une auberge dans chacune. On
 * vérifie le prix d'ici et ce qui se lit.
 */
const base = { lisible: true, version: 1, tetes: 0, cartes: 0, relations: 0, calendriers: 0, partie: null as unknown, ville: null as object | null };

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/blocks", () => ({
  getBlockVersionsForWorld: async () => {
    base.tetes += 1;
    return base.lisible ? [{ id: "carte", entityId: "frise", blockType: "generated_world", version: base.version }] : [];
  },
  listBlocksByTypeForEntities: async () => (base.ville ? [{ entity_id: "page-v-hornver", data: base.ville }] : []),
  listBlocksByTypesForEntities: async () => {
    base.cartes += 1;
    const sites = MONDE_ESSAI.sites.map((s) => (s.id === "v-hornver" ? { ...s, settlement: { ...s.settlement, climate: { elevation_m: 2_600 } } } : s));
    const links = MONDE_ESSAI.links.map((l) => ({ ...l, distanceKm: l.distanceKm * 5 }));
    const places = ["v-hornver", "v-gue-sale"].map((siteId) => ({ siteId, entity: { kind: "entity", id: `page-${siteId}` } }));
    return [{ id: "carte", entity_id: "frise", block_type: "generated_world", created_at: "2026-12-30", version: base.version, data: { __v: 1, world: { ...MONDE_ESSAI, sites, links }, places, factions: [] } }];
  },
}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getLatestSceneForWorld: async () => base.partie }));
vi.mock("@/src/server/services/worlds", () => ({
  getCalendar: async () => {
    base.calendriers += 1;
    return { ...DEFAULT_CALENDAR, currentDate: { year: 100, month: 1, day: 1, precision: "day", end: null, label: null } };
  },
}));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 5 }));
vi.mock("@/src/server/repos/relations", () => ({
  listPartOfRelationsForWorld: async () => {
    base.relations += 1;
    return [
      { source_entity_id: "auberge-a", target_entity_id: "page-v-hornver" },
      { source_entity_id: "auberge-b", target_entity_id: "page-v-gue-sale" },
    ];
  },
}));

const supabase = {} as SupabaseClient<Database>;
const CARTE: PriceListOffer[] = [
  { id: "lodging-1", label: "Nuit", group: "lodging", price: { amount: 5, coin: "sp" } },
  { id: "mains-1", label: "Truite grillée", group: "mains", price: { amount: 4, coin: "sp" }, family: "fish" },
  { id: "drinks-1", label: "Vin", group: "drinks", price: { amount: 2, coin: "sp" }, family: "drink" },
  { id: "other-1", label: "Épée longue", group: "other", price: { amount: 15, coin: "gp" }, rule_key: "longsword" },
];

const aLaMain = (offers: PriceListOffer[]): CarteDuLieu => ({ seed: null, offers });
/** La scène d'une partie dans une ville de la carte. */
function scene(siteId: string | null, extra: { jour?: number; heure?: number; locationId?: string } = {}): SceneState {
  const locationId = extra.locationId ?? "auberge";
  const site = MONDE_ESSAI.sites.find((s) => s.id === (siteId ?? "v-hornver"))!;
  return {
    ...emptyScene(locationId, { day: extra.jour ?? 1, hour: extra.heure ?? 12, minute: 0 }),
    ...(siteId ? { life: { locationId, placeType: "inn", settlement: { ...site.settlement, siteId }, workers: [], agenda: [], regime: null, computed: [], news: [] } as unknown as SceneState["life"] } : {}),
  };
}

describe("carteAuMarche", () => {
  beforeEach(() => {
    vi.resetModules();
    Object.assign(base, { lisible: true, version: 1, tetes: 0, cartes: 0, relations: 0, calendriers: 0, partie: null, ville: null });
  });
  const charger = async () => (await import("./marche")).carteAuMarche;
  const prix = (offers: readonly PriceListOffer[]) => Object.fromEntries(offers.map((o) => [o.id, priceCp(o.price)]));

  it("la même carte n'a pas les mêmes prix dans deux villes, et la nuit ne bouge pas", async () => {
    const carteAuMarche = await charger();
    const a = prix((await carteAuMarche(supabase, { worldId: "m", carte: aLaMain(CARTE), locationId: "auberge-a" })).offers);
    const b = prix((await carteAuMarche(supabase, { worldId: "m", carte: aLaMain(CARTE), locationId: "auberge-b" })).offers);
    expect(a["other-1"]).toBe(750);
    expect(a["other-1"]).not.toBe(b["other-1"]);
    expect(b["mains-1"]).toBeLessThan(a["mains-1"]!);
    expect(a["lodging-1"]).toBe(50);
    expect(b["lodging-1"]).toBe(50);
  });

  it("la ville de la scène donne les mêmes prix que la page du lieu, sans lire les relations", async () => {
    const carteAuMarche = await charger();
    const enJeu = await carteAuMarche(supabase, { worldId: "m", carte: aLaMain(CARTE), locationId: "auberge", scene: scene("v-hornver") });
    expect(base.relations).toBe(0);
    expect(enJeu).toEqual(await carteAuMarche(supabase, { worldId: "m", carte: aLaMain(CARTE), locationId: "auberge-a" }));
  });

  it("V4-87 : le MJ interdit le poisson sur la page de la ville : la carte de l'auberge n'en a plus", async () => {
    const carteAuMarche = await charger();
    base.ville = { ...MONDE_ESSAI.sites.find((s) => s.id === "v-hornver")!.settlement, policies: [{ policy: "ban", family: "fish" }] };
    const { offers, ecarts } = await carteAuMarche(supabase, { worldId: "m", carte: aLaMain(CARTE), locationId: "auberge-a" });
    expect(offers.map((o) => o.id)).not.toContain("mains-1");
    expect(ecarts).toContainEqual({ famille: "fish", raison: "interdit", absente: true });
  });

  it("ne relit la carte du monde que si sa version a changé", async () => {
    const carteAuMarche = await charger();
    await carteAuMarche(supabase, { worldId: "m", carte: aLaMain(CARTE), locationId: "auberge", scene: scene("v-hornver") });
    await carteAuMarche(supabase, { worldId: "m", carte: aLaMain(CARTE), locationId: "auberge", scene: scene("v-gue-sale") });
    expect(base).toMatchObject({ tetes: 2, cartes: 1 });
    base.version = 2;
    await carteAuMarche(supabase, { worldId: "m", carte: aLaMain(CARTE), locationId: "auberge", scene: scene("v-hornver") });
    expect(base.cartes).toBe(2);
  });

  it("qui ne peut pas lire la carte du monde voit les prix de base, même si un autre compte l'a déjà fait calculer", async () => {
    const carteAuMarche = await charger();
    await carteAuMarche(supabase, { worldId: "m", carte: aLaMain(CARTE), locationId: "auberge", scene: scene("v-hornver") });
    base.lisible = false;
    expect(await carteAuMarche(supabase, { worldId: "m", carte: aLaMain(CARTE), locationId: "auberge", scene: scene("v-hornver") })).toEqual({ offers: CARTE, ecarts: [] });
  });

  it("ne lit rien pour une carte aux prix écrits à la main, ni hors d'une ville de la carte", async () => {
    const carteAuMarche = await charger();
    await carteAuMarche(supabase, { worldId: "m", carte: aLaMain([CARTE[0]]), locationId: "auberge-a" });
    await carteAuMarche(supabase, { worldId: "m", carte: aLaMain(CARTE), locationId: "auberge", scene: scene(null) });
    expect(base).toMatchObject({ tetes: 0, cartes: 0, relations: 0, calendriers: 0 });
  });

  describe("une carte qui suit le pays (V4-80)", () => {
    const TIREE: CarteDuLieu = { seed: 9, offers: [...CARTE, { id: "desserts-1", label: "Coupe de fraises", group: "desserts", price: { amount: 2, coin: "sp" }, family: "produce" }] };
    const lire = async (p: { carte?: CarteDuLieu; scene?: SceneState; locationId?: string }) => (await charger())(supabase, { worldId: "m", locationId: p.locationId ?? "auberge-b", carte: p.carte ?? TIREE, ...(p.scene ? { scene: p.scene, campaignId: "c" } : {}) });

    it("au cœur de l'hiver, les fraises cèdent la place à un plat du pays ; la nuit et l'épée restent", async () => {
      const c = await lire({ scene: scene("v-gue-sale") });
      const labels = c.offers.map((o) => o.label);
      expect(labels).not.toContain("Coupe de fraises");
      expect(labels).toEqual(expect.arrayContaining(["Nuit", "Épée longue"]));
      expect(c.offers.some((o) => o.local)).toBe(true);
      expect(c.nature?.horsSaison).toContain("fruits");
    });

    it("la page du wiki et la scène de la partie disent la même carte, le même jour", async () => {
      base.partie = { scene: scene("v-gue-sale", { jour: 190, locationId: "auberge-b" }), tableSettings: { world_seed: 5 } };
      const enJeu = await lire({ scene: scene("v-gue-sale", { jour: 190, locationId: "auberge-b" }) });
      expect((await lire({})).offers).toEqual(enJeu.offers);
    });

    it("sans carte du monde, le pays est celui de la ville de la scène, au prix de base", async () => {
      base.lisible = false;
      const c = await lire({ locationId: "auberge", scene: scene("v-gue-sale") });
      expect(c.offers.some((o) => o.local)).toBe(true);
      expect(c.offers.find((o) => o.id === "other-1")).toEqual(CARTE[3]);
    });

    it("un marché vend le jour, et ferme la nuit sans perdre ce que l'auteur y a mis", async () => {
      const { carteDeLaScene } = await import("./marche");
      const etal: CarteDuLieu = { seed: 9, shop: "market", offers: [CARTE[0]!] };
      const a = async (heure: number) => (await carteDeLaScene(supabase, { worldId: "m", campaignId: "c", carte: etal, scene: scene("v-gue-sale", { jour: 190, heure }) })).offers;
      expect((await a(10)).length).toBeGreaterThan(8);
      expect(await a(23)).toEqual([CARTE[0]]);
    });
  });
});

describe("offresAuCatalogue", () => {
  it("dit qu'une réserve maigre fait le prix, avant la raison de la denrée (V4-80)", async () => {
    const { offresAuCatalogue } = await import("./marche");
    const offres = offresAuCatalogue({ offers: [CARTE[1]!], ecarts: [{ famille: "fish", raison: "famine", absente: false }], nature: { raretes: new Map([["mains-1", "fish"]]), horsSaison: [] } });
    expect(offres[0]!.raisonDuPrix).toBe("C'est cher ici : le poisson d'ici est rare en ce moment.");
  });

  it("donne la raison d'un prix net, sauf un bon marché qui se compte en cuivre", async () => {
    const { offresAuCatalogue } = await import("./marche");
    const offres = offresAuCatalogue({
      offers: CARTE,
      ecarts: [
        { famille: "iron", raison: "loin", absente: false },
        { famille: "drink", raison: "abonde", absente: false },
        { famille: "fish", raison: "famine", absente: false },
      ],
    });
    expect(offres.map((o) => o.raisonDuPrix)).toEqual([undefined, "C'est cher ici : la famine fait monter le prix du poisson.", undefined, "C'est cher ici : l'essentiel du fer vient de loin."]);
    expect(offresAuCatalogue(null)).toEqual([]);
  });
});
