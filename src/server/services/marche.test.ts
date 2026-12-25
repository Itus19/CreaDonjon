import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { PriceListOffer } from "@/src/core/schemas/blocks/priceList";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { priceCp } from "@/src/core/rules/priceList";

/**
 * V4-85 — la base est simulée : le monde d'essai, où Hornver devient une ville
 * de montagne et Gué-Salé reste un marais, avec une auberge dans chacune. On
 * vérifie le prix d'ici et ce qui se lit.
 */
const base = { lisible: true, version: 1, tetes: 0, cartes: 0, relations: 0 };

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/blocks", () => ({
  getBlockVersionForWorld: async () => {
    base.tetes += 1;
    return base.lisible ? { id: "carte", version: base.version } : null;
  },
  getBlockById: async () => {
    base.cartes += 1;
    const sites = MONDE_ESSAI.sites.map((s) => (s.id === "v-hornver" ? { ...s, settlement: { ...s.settlement, climate: { elevation_m: 2_600 } } } : s));
    const links = MONDE_ESSAI.links.map((l) => ({ ...l, distanceKm: l.distanceKm * 5 }));
    const places = ["v-hornver", "v-gue-sale"].map((siteId) => ({ siteId, entity: { kind: "entity", id: `page-${siteId}` } }));
    return { id: "carte", version: base.version, data: { __v: 1, world: { ...MONDE_ESSAI, sites, links }, places, factions: [] } };
  },
}));
vi.mock("@/src/server/repos/relations", () => ({
  listPartOfRelationsForWorld: async () => {
    base.relations += 1;
    return [
      { source_entity_id: "auberge-a", target_entity_id: "page-v-hornver" },
      { source_entity_id: "auberge-b", target_entity_id: "page-v-gue-sale" },
    ];
  },
}));
vi.mock("@/src/server/services/sceneGeneration", () => ({
  placeChain: (id: string, edges: { source_entity_id: string; target_entity_id: string }[]) => [id, ...edges.filter((e) => e.source_entity_id === id).map((e) => e.target_entity_id)],
}));

const supabase = {} as SupabaseClient<Database>;
const CARTE: PriceListOffer[] = [
  { id: "lodging-1", label: "Nuit", group: "lodging", price: { amount: 5, coin: "sp" } },
  { id: "mains-1", label: "Truite grillée", group: "mains", price: { amount: 4, coin: "sp" }, family: "fish" },
  { id: "drinks-1", label: "Vin", group: "drinks", price: { amount: 2, coin: "sp" }, family: "drink" },
  { id: "other-1", label: "Épée longue", group: "other", price: { amount: 15, coin: "gp" }, rule_key: "longsword" },
];

describe("carteAuMarche", () => {
  beforeEach(() => {
    vi.resetModules();
    Object.assign(base, { lisible: true, version: 1, tetes: 0, cartes: 0, relations: 0 });
  });
  const charger = async () => (await import("./marche")).carteAuMarche;
  const prix = (offers: readonly PriceListOffer[]) => Object.fromEntries(offers.map((o) => [o.id, priceCp(o.price)]));

  it("la même carte n'a pas les mêmes prix dans deux villes, et la nuit ne bouge pas", async () => {
    const carteAuMarche = await charger();
    const a = prix((await carteAuMarche(supabase, { worldId: "m", offers: CARTE, locationId: "auberge-a" })).offers);
    const b = prix((await carteAuMarche(supabase, { worldId: "m", offers: CARTE, locationId: "auberge-b" })).offers);
    expect(a["other-1"]).toBe(750);
    expect(a["other-1"]).not.toBe(b["other-1"]);
    expect(b["mains-1"]).toBeLessThan(a["mains-1"]!);
    expect(a["lodging-1"]).toBe(50);
    expect(b["lodging-1"]).toBe(50);
  });

  it("la ville de la scène donne les mêmes prix que la page du lieu, sans lire les relations", async () => {
    const carteAuMarche = await charger();
    const scene = await carteAuMarche(supabase, { worldId: "m", offers: CARTE, siteId: "v-hornver" });
    expect(base.relations).toBe(0);
    expect(scene).toEqual(await carteAuMarche(supabase, { worldId: "m", offers: CARTE, locationId: "auberge-a" }));
  });

  it("ne relit la carte du monde que si sa version a changé", async () => {
    const carteAuMarche = await charger();
    await carteAuMarche(supabase, { worldId: "m", offers: CARTE, siteId: "v-hornver" });
    await carteAuMarche(supabase, { worldId: "m", offers: CARTE, siteId: "v-gue-sale" });
    expect(base).toMatchObject({ tetes: 2, cartes: 1 });
    base.version = 2;
    await carteAuMarche(supabase, { worldId: "m", offers: CARTE, siteId: "v-hornver" });
    expect(base.cartes).toBe(2);
  });

  it("qui ne peut pas lire la carte du monde voit les prix de base, même si un autre compte l'a déjà fait calculer", async () => {
    const carteAuMarche = await charger();
    await carteAuMarche(supabase, { worldId: "m", offers: CARTE, siteId: "v-hornver" });
    base.lisible = false;
    expect(await carteAuMarche(supabase, { worldId: "m", offers: CARTE, siteId: "v-hornver" })).toEqual({ offers: CARTE, ecarts: [] });
  });

  it("ne lit rien pour une carte aux prix écrits à la main, ni hors d'une ville de la carte", async () => {
    const carteAuMarche = await charger();
    await carteAuMarche(supabase, { worldId: "m", offers: [CARTE[0]], locationId: "auberge-a" });
    await carteAuMarche(supabase, { worldId: "m", offers: CARTE, siteId: null });
    expect(base).toMatchObject({ tetes: 0, cartes: 0, relations: 0 });
  });
});

describe("offresAuCatalogue", () => {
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
