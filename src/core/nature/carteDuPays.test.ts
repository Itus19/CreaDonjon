import { describe, expect, it } from "vitest";
import { DEFAULT_CALENDAR } from "../calendar/defaultCalendar";
import type { CalendarConfig } from "../calendar/types";
import { appliquerLeMarche, type DenreeAuMarche, type Marche } from "../economie/prix";
import { FAMILLES_DE_DENREES } from "../economie/familles";
import { priceCp, suitLePays } from "../rules/priceList";
import { zPriceListOffer, type PriceListOffer } from "../schemas/blocks/priceList";
import type { SettlementClimate } from "../weather/climate";
import { BIOMES, type Biome } from "../worldgen/biomes";
import type { WorldSite } from "../worldgen/world";
import { ANIMALS, PLANTS } from "./catalogue";
import { carteDuPays, paysDeLaSemaine, type CarteDuLieu, type SuitUneReserve } from "./carteDuPays";
import type { PrelevementGarde } from "./memoire";
import { contreeDuSite } from "./reserve";
import { LEXIQUE_DU_PAYS_FR as lexique } from "@/src/i18n/platsDuPaysFr";

/** Le premier jour de jeu tombe au premier jour de l'année ; le mois le plus froid est le premier. */
const calendrier: CalendarConfig = { ...DEFAULT_CALENDAR, currentDate: { year: 100, month: 1, day: 1, precision: "day", end: null, label: null } };
const HIVER = 8;
const ETE = 200;
const AUTOMNE = 275;

function contree(biome: Biome, extra: { climate?: SettlementClimate; river?: boolean; pop?: number; seed?: number } = {}) {
  const site: Pick<WorldSite, "id" | "settlement" | "river"> = {
    id: "v",
    ...(extra.river ? { river: true } : {}),
    settlement: { __v: 1, seed: extra.seed ?? 7, population: extra.pop ?? 150, zone: "bourg", wealth: "correcte", biome, ...(extra.climate ? { climate: extra.climate } : {}), peoples: [], trades: [] },
  };
  return contreeDuSite(site);
}
const pays = (biome: Biome, jour: number, extra: Parameters<typeof contree>[1] & { prelevements?: PrelevementGarde[] } = {}) =>
  paysDeLaSemaine({ contree: contree(biome, extra), jour, calendrier, prelevements: extra.prelevements ?? [] });

const plat = (id: string, label: string, group: PriceListOffer["group"], amount: number, family?: PriceListOffer["family"]): PriceListOffer => ({ id, label, group, price: { amount, coin: "cp" }, ...(family ? { family } : {}) });
const AUBERGE: CarteDuLieu = {
  seed: 12,
  offers: [
    plat("lodging-1", "Une nuit à l'auberge", "lodging", 50),
    plat("starters-1", "Salade du jardin", "starters", 10, "produce"),
    plat("starters-2", "Potage aux champignons", "starters", 12, "produce"),
    plat("mains-1", "Ragoût de mouton", "mains", 30, "meat"),
    plat("mains-2", "Civet de lièvre au vin", "mains", 40, "meat"),
    plat("desserts-1", "Tarte aux pommes", "desserts", 15, "produce"),
    plat("desserts-2", "Coupe de fraises", "desserts", 20, "produce"),
    plat("desserts-3", "Compote de fruits secs", "desserts", 8, "produce"),
    plat("drinks-1", "Bière brune", "drinks", 4, "drink"),
    plat("other-1", "Tarte aux fraises de Mamie", "other", 99),
  ],
};
const servir = (p: ReturnType<typeof pays>, carte: CarteDuLieu = AUBERGE, lieu = "auberge") => carteDuPays({ carte, lieu, pays: p, lexique });
const noms = (c: { offers: readonly PriceListOffer[] }) => c.offers.map((o) => o.label);
const semaines = (biome: Biome, jour: number, extra = {}) => Array.from({ length: 6 }, (_, i) => servir(pays(biome, jour, extra), AUBERGE, `lieu-${i}`));

describe("la carte d'une auberge", () => {
  it("en taïga l'hiver, aucun fruit frais, ni salade ni champignons", () => {
    const fruitsFrais = /pomme(?!s de terre)|fraise|framboise|myrtille|airelle|plaquebière|mûre|canneberge/i;
    for (const c of semaines("taiga", HIVER)) {
      expect(noms(c).filter((n) => fruitsFrais.test(n) && n !== "Tarte aux fraises de Mamie")).toEqual([]);
      expect(noms(c)).not.toContain("Salade du jardin");
      expect(noms(c)).not.toContain("Potage aux champignons");
      expect(c.horsSaison).toEqual(expect.arrayContaining(["fruits", "mushrooms"]));
    }
  });

  it("le même lieu la même semaine rend la même carte ; une autre semaine ou un autre lieu, une autre", () => {
    const lundi = servir(pays("temperate_deciduous_forest", 274));
    expect(servir(pays("temperate_deciduous_forest", 280))).toEqual(lundi);
    const autres = [281, 288, 295].map((j) => noms(servir(pays("temperate_deciduous_forest", j))).join());
    expect(autres.some((a) => a !== noms(lundi).join())).toBe(true);
    expect(["b", "c", "d"].some((lieu) => noms(servir(pays("temperate_deciduous_forest", 274), AUBERGE, lieu)).join() !== noms(lundi).join())).toBe(true);
  });

  it("garde la nuit, le mouton, les conserves et ce qui est écrit à la main, à leur place et à leur prix", () => {
    const c = servir(pays("taiga", HIVER));
    for (const id of ["lodging-1", "mains-1", "desserts-3", "drinks-1", "other-1"]) expect(c.offers.find((o) => o.id === id)).toEqual(AUBERGE.offers.find((o) => o.id === id));
  });

  it("un plat du pays prend la place et le prix de celui qui n'est pas de saison", () => {
    const c = servir(pays("temperate_deciduous_forest", HIVER));
    expect(noms(c)).toContain("Tarte aux pommes");
    expect(noms(c)).not.toContain("Coupe de fraises");
    const remplacant = c.offers.filter((o) => o.group === "desserts")[1]!;
    expect(remplacant).toMatchObject({ local: true, price: { amount: 20, coin: "cp" } });
  });

  it("sert le grain de la région : riz des tropiques, seigle, orge ou pomme de terre du nord", () => {
    for (const c of semaines("tropical_rainforest", ETE)) expect(noms(c).join()).toMatch(/riz|igname|manioc|patates|taro/i);
    for (const c of semaines("taiga", ETE)) {
      expect(noms(c).join()).toMatch(/seigle|orge|sarrasin|pommes de terre|chou/i);
      expect(noms(c).join()).not.toMatch(/riz|igname|manioc/i);
    }
  });

  it("sert du poisson de mer sur la côte, jamais loin d'elle", () => {
    const mer = /hareng|morue|dorade|thon|moules|huîtres|coques|crabe|pieuvre/i;
    const cote = semaines("taiga", ETE, { climate: { coastal: true } }).map((c) => noms(c).join());
    expect(cote.some((n) => mer.test(n))).toBe(true);
    for (const c of semaines("taiga", ETE)) expect(noms(c).join()).not.toMatch(mer);
  });

  it("une carte saisie à la main ne bouge pas, sauf si on le lui demande ; et l'inverse", () => {
    const aLaMain = { ...AUBERGE, seed: null };
    expect(servir(pays("taiga", HIVER), aLaMain)).toEqual({ offers: AUBERGE.offers, reserves: new Map(), horsSaison: [] });
    expect(noms(servir(pays("taiga", HIVER), { ...aLaMain, follow_country: true }))).not.toContain("Coupe de fraises");
    expect(suitLePays({ ...AUBERGE, follow_country: false })).toBe(false);
  });

  it("n'écrit que des offres valides, sans deux fois le même identifiant ni le même plat, dans les treize biomes", () => {
    for (const biome of BIOMES) {
      for (const jour of [HIVER, 95, ETE, AUTOMNE]) {
        for (const shop of [undefined, "market", "herbalist"] as const) {
          const c = servir(pays(biome, jour, { river: true }), shop ? { seed: null, shop, offers: [] } : AUBERGE);
          for (const o of c.offers) expect(zPriceListOffer.safeParse(o).success, o.id).toBe(true);
          expect(new Set(c.offers.map((o) => o.id)).size, `${biome} ${jour} ${shop}`).toBe(c.offers.length);
          expect(new Set(noms(c)).size, `${biome} ${jour} ${shop} ${noms(c).join()}`).toBe(c.offers.length);
        }
      }
    }
  });
});

describe("le prix suit la réserve", () => {
  const cote = (facteur: number): DenreeAuMarche => ({ niveau: "ordinaire", facteur, raison: facteur === 3 ? "famine" : null });
  const marche = (facteur: number) => Object.fromEntries(FAMILLES_DE_DENREES.map((f) => [f, cote(facteur)])) as Marche;
  const civet = [plat("mains-2", "Civet de lièvre", "mains", 40, "meat")];
  const reserve = (niveau: SuitUneReserve["niveau"]) => new Map<string, SuitUneReserve>([["mains-2", { famille: "small_game", niveau }]]);
  const prix = (niveau: SuitUneReserve["niveau"], facteur = 1) => appliquerLeMarche(civet, marche(facteur), reserve(niveau)).offers.map((o) => priceCp(o.price))[0];

  it("à « rare », le gibier est plus cher qu'à « ordinaire » ; à « rien », il disparaît", () => {
    expect(prix("rare")).toBeGreaterThan(prix("ordinaire")!);
    expect(prix("rien")).toBeUndefined();
    expect(appliquerLeMarche(civet, null, reserve("rare")).raretes).toEqual(new Map([["mains-2", "small_game"]]));
  });

  it("la rareté ne se compte pas deux fois : le plus rare de la réserve et de la denrée", () => {
    expect(prix("rare", 1.5)).toBe(60);
    expect(prix("ordinaire", 1.5)).toBe(60);
    expect(prix("abondant", 3)).toBe(120);
    expect(prix("abondant", 0.5)).toBe(30);
  });

  it("à force de prélever, le gibier renchérit puis quitte la carte, sans que le reste change", () => {
    const vide: PrelevementGarde[] = [{ contree: "v", famille: "small_game", crans: 4, jour: ETE }];
    const avant = servir(pays("temperate_deciduous_forest", ETE));
    const apres = servir(pays("temperate_deciduous_forest", ETE, { prelevements: vide }));
    expect(noms(apres)).toEqual(noms(avant));
    expect(avant.reserves.get("mains-2")!.niveau).not.toBe("rien");
    expect(apres.reserves.get("mains-2")).toEqual({ famille: "small_game", niveau: "rien" });
    expect(appliquerLeMarche(apres.offers, null, apres.reserves).offers.map((o) => o.id)).not.toContain("mains-2");
  });
});

describe("les étals", () => {
  const herbes: CarteDuLieu = { seed: 3, shop: "herbalist", offers: [] };
  const etal: CarteDuLieu = { seed: 3, shop: "market", offers: [] };

  it("une herboristerie ne vend que les plantes médicinales et aromatiques du pays, sous leur nom", () => {
    const c = servir(pays("temperate_deciduous_forest", ETE), herbes);
    expect(c.offers.length).toBeGreaterThan(5);
    for (const o of c.offers) {
      const plante = PLANTS.find((p) => p.key === o.wild?.species)!;
      expect(plante.name).toBe(o.label);
      expect(plante.wild!.biomes).toContain("temperate_deciduous_forest");
      expect(plante.wild!.uses.some((u) => u === "medicinal" || u === "aromatic")).toBe(true);
      // V4-77 : achetée, elle sert comme cueillie (le matériel d'herboriste lit `uses` sur la ligne du sac).
      expect(o.wild?.uses).toEqual(plante.wild!.uses);
      expect(o.group).toBe("herbs");
    }
  });

  it("hors saison, une herbe reste en bouquet sec, plus chère", () => {
    const hiver = servir(pays("temperate_deciduous_forest", HIVER), herbes);
    expect(hiver.offers.length).toBeGreaterThan(0);
    const consoude = hiver.offers.find((o) => o.wild?.species === "symphytum_officinale") ?? hiver.offers[0]!;
    expect(hiver.reserves.get(consoude.id)!.niveau).toBe("rare");
  });

  it("un marché ne vend que ce que le pays donne : des mûres à l'automne, jamais en hiver", () => {
    const vendus = (jour: number) => Array.from({ length: 12 }, (_, i) => noms(servir(pays("temperate_deciduous_forest", jour), etal, `m${i}`))).flat();
    expect(vendus(AUTOMNE)).toContain("Mûres");
    expect(vendus(HIVER)).not.toContain("Mûres");
    expect(vendus(ETE).length).toBeGreaterThan(40);
  });

  it("garde les offres que l'auteur a ajoutées à la main", () => {
    const o = plat("other-1", "Panier d'osier", "other", 30);
    expect(servir(pays("taiga", ETE), { ...etal, offers: [o] }).offers[0]).toEqual(o);
  });
});

describe("le lexique du pays", () => {
  const plantes = new Map(PLANTS.map((p) => [p.key, p]));
  const betes = new Map(ANIMALS.map((a) => [a.key, a]));

  it("ne nomme que des espèces du catalogue, et ne sert rien de toxique", () => {
    const cles = [...Object.keys(lexique.plats), ...Object.keys(lexique.produits), ...lexique.ingredients.flatMap((i) => i.especes ?? [])];
    for (const cle of cles) expect(plantes.has(cle) || betes.has(cle), cle).toBe(true);
    for (const cle of Object.keys(lexique.plats)) expect(plantes.get(cle)?.wild?.uses ?? [], cle).not.toContain("toxic");
  });

  it("n'écrit pas deux fois le même plat", () => {
    const plats = Object.values(lexique.plats).flatMap((p) => Object.values(p));
    expect(new Set(plats).size).toBe(plats.length);
  });

  it("donne au moins un plat principal du pays à chaque biome et à chaque saison", () => {
    for (const biome of BIOMES) {
      for (const jour of [HIVER, 95, ETE, AUTOMNE]) {
        const c = servir(pays(biome, jour, { river: true, climate: { coastal: biome === "marine" || biome === "glacier" } }));
        expect(c.offers.some((o) => o.local && o.group === "mains"), `${biome} ${jour}`).toBe(true);
      }
    }
  });
});
