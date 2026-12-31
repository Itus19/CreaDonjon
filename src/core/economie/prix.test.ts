import { describe, expect, it } from "vitest";
import srd from "../../../data/srd/srd-2024.json";
import { LEXIQUE_DES_PLATS_FR, faitDuPrixFr, ligneDuMarcheFr } from "../../i18n/denreesFr";
import { priceCp, prixMultiplie } from "../rules/priceList";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import type { PriceListOffer } from "../schemas/blocks/priceList";
import type { Biome } from "../worldgen/biomes";
import type { AbstractWorld, WorldLink, WorldSite } from "../worldgen/world";
import { FAMILLES_DE_DENREES } from "./familles";
import { OBJETS_SANS_FAMILLE, familleDeLObjet } from "./objets";
import { familleDuPlat } from "./plats";
import { FACTEUR_MAX, FACTEUR_MIN, appliquerLeMarche, commerceDuMonde, facteurEnBonneMonnaie, facteurPourQuiVend, marchesDuMonde } from "./prix";
import { coursDe, coursDeLaVille, denreeEnGros } from "./negoce";
import { reventeIci } from "./comptoir";
import { GENRES_DE_BANDE } from "../worldgen/bandes";
import { ENCADRE, INTERDIT, LIBRE, TAXE, TENU } from "../worldgen/vice";
import { NATURES_DE_RUINE } from "../worldgen/milieu";

function ville(id: string, biome: Biome, extra: { alt?: number; cote?: boolean; etat?: string; pop?: number } = {}): WorldSite {
  return {
    id,
    name: id,
    stateId: extra.etat ?? "s-a",
    cultureId: null,
    notable: false,
    settlement: { __v: 1, seed: 1, population: extra.pop ?? 3_000, zone: "ville", wealth: "correcte", biome, climate: { coastal: extra.cote ?? false, elevation_m: extra.alt ?? 100 }, peoples: [], trades: [] },
  };
}

const route = (a: string, b: string, km: number): WorldLink => ({ a, b, distanceKm: km, kind: "road" });

/** Une ville minière en montagne, et des villes de prairie (peu de fer) de plus en plus loin ; `port` donne le sel. */
const MONDE: AbstractWorld = {
  __v: 1,
  seed: 42,
  presentYear: 300,
  cultures: [],
  states: [
    { id: "s-a", name: "A", cultureId: null, capitalSiteId: "mine" },
    { id: "s-b", name: "B", cultureId: null, capitalSiteId: "plaine" },
  ],
  sites: [ville("mine", "temperate_deciduous_forest", { alt: 2_600 }), ville("plaine", "grassland", { etat: "s-b" }), ville("port", "marine", { cote: true })],
  links: [route("mine", "plaine", 150), route("plaine", "port", 500)],
  anchors: [],
};

function histoire(p: Partial<NonNullable<HistorySummary["present"]>>): HistorySummary {
  return {
    __v: 1,
    startYear: 0,
    presentYear: 300,
    climate: { globalAnomalyC: 0, centuryTrendC: 0 },
    towns: [
      ["mine", 10, [[10, "s-a"]], 3_000, 100, null, null, [], []],
      ["plaine", 10, [[10, "s-b"]], 3_000, 100, null, null, [], []],
      ["port", 10, [[10, "s-a"]], 3_000, 100, null, null, [], []],
    ],
    states: [],
    ruins: [],
    grudges: [],
    present: { towns: [], states: [], regions: [], ...p },
  };
}

const EPEE: PriceListOffer = { id: "other-1", label: "Épée longue", group: "other", price: { amount: 15, coin: "gp" }, rule_key: "longsword" };
const REPAS: PriceListOffer[] = [
  { id: "lodging-1", label: "Nuit", group: "lodging", price: { amount: 5, coin: "sp" } },
  { id: "mains-1", label: "Ragoût", group: "mains", price: { amount: 3, coin: "cp" }, family: "meat" },
  { id: "mains-2", label: "Rôti", group: "mains", price: { amount: 1, coin: "gp" }, family: "meat" },
];

describe("la famille d'un objet", () => {
  it("couvre tout l'équipement du SRD 2024", () => {
    for (const e of (srd as unknown as { Equipment: { index: string }[] }).Equipment) {
      expect(familleDeLObjet(e.index) !== null || OBJETS_SANS_FAMILLE.has(e.index), e.index).toBe(true);
    }
    expect(familleDeLObjet("longsword")).toBe("iron");
    expect(familleDeLObjet("spell-scroll-level-1")).toBeNull();
  });
});

describe("la famille d'un plat", () => {
  const f = (label: string, group: PriceListOffer["group"] = "mains") => familleDuPlat(label, group, LEXIQUE_DES_PLATS_FR);
  it("prend le premier ingrédient nommé, au pluriel aussi", () => {
    expect(f("Ragoût de mouton aux navets")).toBe("meat");
    expect(f("Soupe de légumes au lard", "starters")).toBe("produce");
    expect(f("Truites grillées")).toBe("fish");
    expect(f("Tourte aux fruits de mer")).toBe("fish");
    expect(f("Bœuf en croûte")).toBe("meat");
    expect(f("Pommes au four", "desserts")).toBe("produce");
  });
  it("à défaut le grain ; une boisson est une boisson ; la nuit n'en a pas", () => {
    expect(f("Le plat du jour")).toBe("grain");
    expect(f("Lait chaud au miel", "drinks")).toBe("drink");
    expect(f("Une nuit à l'auberge", "lodging")).toBeNull();
    expect(f("Corde", "other")).toBeNull();
  });
});

describe("les prix suivent la rareté", () => {
  const prixDe = (siteId: string, h?: HistorySummary) => {
    const o = appliquerLeMarche([EPEE], marchesDuMonde(MONDE, h)(siteId)).offers[0];
    return o ? priceCp(o.price) : null;
  };

  it("la même épée coûte plus cher dans une ville sans fer que dans une ville minière", () => {
    const mine = prixDe("mine")!;
    const port = prixDe("port")!;
    expect(mine).toBeLessThan(1_500);
    expect(port).toBeGreaterThan(1_500);
  });

  it("V4-417 : au prix des règles, tout est ordinaire partout ; seule une politique y change quelque chose", () => {
    const regles = commerceDuMonde({ ...MONDE, denrees: "rules" }, undefined);
    for (const id of ["mine", "port"]) for (const f of FAMILLES_DE_DENREES) expect(regles.marche(id)![f], `${id} ${f}`).toMatchObject({ niveau: "ordinaire", facteur: 1, raison: null });
    expect(regles.marche("port", [{ policy: "ban", family: "iron" }])!.iron).toMatchObject({ politique: "ban" });
    expect(commerceDuMonde({ ...MONDE, denrees: "scarcity" }, undefined).marche("port")).toEqual(commerceDuMonde(MONDE, undefined).marche("port"));
  });

  it("dit pourquoi quand l'écart est net", () => {
    const m = marchesDuMonde(MONDE, undefined);
    expect(m("port")!.iron.raison).toBe("loin");
    expect(m("mine")!.iron.raison).toBe("abonde");
    expect(faitDuPrixFr("iron", "loin")).toBe("C'est cher ici : l'essentiel du fer vient de loin.");
  });

  it("la guerre qui coupe la route renchérit ou fait manquer ce qui venait d'ailleurs, et la raison le dit", () => {
    const h = histoire({ states: [["s-a", 0.5, "w"], ["s-b", 0.5, "w"]], wars: [[["s-a"], ["s-b"], []]] });
    const paix = marchesDuMonde(MONDE, histoire({}))("plaine")!;
    const guerre = marchesDuMonde(MONDE, h)("plaine")!;
    expect(guerre.iron.facteur).toBeGreaterThan(paix.iron.facteur);
    expect(guerre.iron.raison).toBe("guerre");
    // Ce que la ville produit elle-même ne bouge pas.
    expect(guerre.grain).toEqual(paix.grain);
  });

  // V4-289 : la ville minière n'est reliée à la plaine que par cette route.
  const BRIGANDS: NonNullable<NonNullable<HistorySummary["present"]>["bands"]>[number] = ["b-1", GENRES_DE_BANDE.indexOf("brigands"), 40, "mine", 0, ["Maud", "Odon"], [["plaine", "mine – plaine"]], "une grotte"];
  const RETENUE = histoire({ bands: [BRIGANDS], tolls: [["b-1", 30]] });

  it("une bande qui tient la seule route renchérit ce qui venait d'ailleurs, et la raison la nomme", () => {
    const libre = marchesDuMonde(MONDE, histoire({}))("plaine")!;
    const tenue = marchesDuMonde(MONDE, RETENUE)("plaine")!;
    expect(tenue.iron.facteur).toBeGreaterThan(libre.iron.facteur);
    expect(tenue.grain).toEqual(libre.grain);
    expect(tenue.precious).toMatchObject({ niveau: "penurie", raison: "bande", coupure: { genre: "bande", bande: "brigands", chef: "Maud", de: "plaine", a: "mine", ici: true } });
    expect(faitDuPrixFr("iron", "bande", tenue.precious.coupure)).toBe("C'est cher ici : la route de mine est tenue par la bande de brigands de Maud, et l'arrivée du fer en souffre.");
    // Plus loin sur le chemin, la raison dit entre quelles villes la route est tenue.
    const auPort = marchesDuMonde(MONDE, RETENUE)("port")!.iron;
    expect(faitDuPrixFr("iron", auPort.raison!, auPort.coupure)).toContain("la route entre plaine et mine est tenue");
    // Un résumé d'avant ce ticket ne dit pas ce que prend la bande : rien ne change.
    expect(marchesDuMonde(MONDE, histoire({ bands: [BRIGANDS] }))("plaine")).toEqual(libre);
  });

  it("la bande dispersée par le personnage rouvre la route aussitôt ; seulement blessée, elle la tient encore", () => {
    const commerce = commerceDuMonde(MONDE, RETENUE);
    const touchee = (force: number) => [{ genre: "bande_touchee" as const, bande: "b-1", force }];
    expect(commerce.apresLesFaits(touchee(40)).marche("plaine")).toEqual(marchesDuMonde(MONDE, histoire({}))("plaine"));
    expect(commerce.apresLesFaits(touchee(5)).marche("plaine")).toEqual(commerce.marche("plaine"));
    expect(commerce.apresLesFaits([])).toBe(commerce);
  });

  it("un embargo ferme la route sans guerre, et la raison nomme les deux pays", () => {
    const m = marchesDuMonde(MONDE, histoire({ embargoes: [["s-a", "s-b"]] }))("plaine")!;
    expect(m.iron).toMatchObject({ niveau: "rare", raison: "embargo", coupure: { genre: "embargo", qui: "A", aQui: "B" } });
    expect(ligneDuMarcheFr({ famille: "iron", raison: m.iron.raison!, absente: true, coupure: m.iron.coupure })).toBe("Il n'y a plus rien à vendre ici du côté du fer : « A » ne laisse plus rien passer vers « B », et l'arrivée du fer en souffre.");
  });

  it("V4-279 : un convoi promis garnit l'étal ; rompu, il le vide, et les gens disent pourquoi", () => {
    // La mine ne fournit plus la plaine d'elle-même : la route est trop longue, seul un convoi y va.
    const loin = { ...MONDE, links: [route("mine", "plaine", 1_000)] };
    const fer = (p: Parameters<typeof histoire>[0]) => marchesDuMonde(loin, histoire(p))("plaine")!.iron;
    const accord = ["iron", "s-b", "s-a", ["plaine", "mine"]] as const;
    const rompu = (raison: "band" | "bad_harvest" | "unpaid", lien: number, bande: string | null = null) => ({ brokenSupplies: [[...accord, 299, raison, lien, bande]] as unknown as NonNullable<NonNullable<HistorySummary["present"]>["brokenSupplies"]> });
    const supplies = [[...accord, 280]] as unknown as NonNullable<NonNullable<HistorySummary["present"]>["supplies"]>;
    expect(fer({})).toMatchObject({ niveau: "rare", raison: "manque" });
    expect(fer({ supplies })).toMatchObject({ niveau: "ordinaire", raison: null });
    // La route se ferme : le convoi n'arrive pas, même si l'accord tient encore sur le papier.
    expect(fer({ supplies, embargoes: [["s-a", "s-b"]] })).toMatchObject({ niveau: "rare", raison: "embargo" });
    const coupe = fer(rompu("band", 0, "b-1"));
    expect(coupe).toMatchObject({ niveau: "rare", raison: "accord", coupure: { genre: "accord", vendeur: "A", raison: "band", lieux: ["plaine", "mine"] } });
    expect(ligneDuMarcheFr({ famille: "iron", raison: "accord", absente: true, coupure: coupe.coupure })).toBe("Il n'y a plus rien à vendre ici du côté du fer : « A » ne livre plus du fer : une bande tient la route entre plaine et mine.");
    expect(fer(rompu("unpaid", -1)).coupure).toMatchObject({ raison: "unpaid", lieux: null });
    // La bande dispersée par le personnage, le convoi repart.
    const commerce = commerceDuMonde(loin, histoire({ ...rompu("band", 0, "b-1"), bands: [BRIGANDS], tolls: [["b-1", 20]] }));
    expect(commerce.marche("plaine")!.iron.raison).toBe("accord");
    expect(commerce.apresLesFaits([{ genre: "bande_touchee", bande: "b-1", force: 40 }]).marche("plaine")!.iron).toMatchObject({ niveau: "ordinaire", raison: null });
  });

  it("V4-279 : un traité de commerce garde la route ouverte malgré les guerres des autres, et lève la taxe sur ce qui vient de l'autre pays", () => {
    const enGuerre = { wars: [[["s-a"], ["s-c"], []]] } as Parameters<typeof histoire>[0];
    const pacte = (genre: "trade" | "passage" | "truce") => ({ pacts: [[genre, ["s-a", "s-b"], null, 280]] }) as Parameters<typeof histoire>[0];
    const fer = (p: Parameters<typeof histoire>[0], taxe = false) => commerceDuMonde(MONDE, histoire(p)).marche("plaine", taxe ? [["tax", "iron", 290] as never] : undefined)!.iron;
    expect(fer(enGuerre)).not.toEqual(fer({}));
    for (const g of ["trade", "passage"] as const) expect(fer({ ...enGuerre, ...pacte(g) })).toEqual(fer({}));
    expect(fer({ ...enGuerre, ...pacte("truce") })).toEqual(fer(enGuerre));
    const politiques = [{ policy: "tax", family: "iron", since: 290 }] as unknown as Parameters<ReturnType<typeof commerceDuMonde>["marche"]>[1];
    const taxee = (p: Parameters<typeof histoire>[0]) => commerceDuMonde(MONDE, histoire(p)).marche("plaine", politiques)!.iron.politique;
    expect([taxee({}), taxee(pacte("passage")), taxee(pacte("trade"))]).toEqual(["tax", "tax", undefined]);
  });

  it("V4-279 : dans une ville d'une ligue marchande, le prix se rapproche de celui de la ville de la ligue où la denrée abonde", () => {
    // Trop loin pour que le fer de la mine arrive de lui-même.
    const loin = { ...MONDE, links: [route("mine", "plaine", 1_000)] };
    const fer = (villes: string[], plus: Parameters<typeof histoire>[0] = {}) => marchesDuMonde(loin, histoire({ ...plus, ...(villes.length > 0 ? { bodies: [["merchant_league", "mine", villes, 250, null, [], "mine"]] } : {}) }))("plaine")!.iron;
    const seule = fer([]);
    const ligue = fer(["mine", "plaine"]);
    expect(ligue.facteur).toBeLessThan(seule.facteur);
    expect(ligue).toMatchObject({ niveau: seule.niveau, raison: "ligue", coupure: { genre: "ligue", ligue: "Ligue marchande de mine", ville: "mine" } });
    expect(faitDuPrixFr("iron", "ligue", ligue.coupure)).toBe("C'est moins cher ici qu'à côté : les villes de la « Ligue marchande de mine » se font entre elles un meilleur prix, et mine ne manque pas de fer.");
    // Qui n'en est pas paie comme avant.
    expect(fer(["mine", "port"])).toEqual(seule);
  });

  it("reste entre 0,5 et 3, famine et guerre comprises", () => {
    const h = histoire({ towns: [["plaine", [299, null, 1, "f"], null, 0], ["mine", [299, null, 0, "f"], null, 0]], states: [["s-a", 0.5, "w"], ["s-b", 0.5, "w"]], wars: [[["s-a"], ["s-b"], ["port"]]] });
    for (const histo of [undefined, h]) {
      for (const s of MONDE.sites) {
        const m = marchesDuMonde(MONDE, histo)(s.id)!;
        for (const f of FAMILLES_DE_DENREES) {
          expect(m[f].facteur).toBeGreaterThanOrEqual(FACTEUR_MIN);
          expect(m[f].facteur).toBeLessThanOrEqual(FACTEUR_MAX);
        }
      }
    }
  });

  it("une famine ne laisse jamais la nourriture au rabais, même là où elle abondait", () => {
    const h = histoire({ towns: [["plaine", [299, null, 0.5, "f"], null, 0]] });
    const avant = marchesDuMonde(MONDE, undefined)("plaine")!;
    const apres = marchesDuMonde(MONDE, h)("plaine")!;
    expect(avant.grain.facteur).toBeLessThan(1);
    expect(apres.grain).toMatchObject({ facteur: 1.5, raison: "famine" });
    expect(apres.drink.facteur).toBeGreaterThanOrEqual(1.5);
    expect(apres.timber).toEqual(avant.timber);
    // Les prix des anciens tests de `present.ts` : 3 pc → 5 pc, 1 po → 15 pa, la nuit ne bouge pas.
    const out = appliquerLeMarche(REPAS, apres).offers;
    expect(out.map((o) => o.price)).toEqual([{ amount: 5, coin: "sp" }, { amount: 5, coin: "cp" }, { amount: 15, coin: "sp" }]);
  });

  it("ce qui est en pénurie quitte la carte, et la raison reste", () => {
    const marche = { ...marchesDuMonde(MONDE, undefined)("plaine")!, meat: { niveau: "penurie", facteur: 3, raison: "manque" } as const };
    const carte = appliquerLeMarche(REPAS, marche);
    expect(carte.offers.map((o) => o.id)).toEqual(["lodging-1"]);
    expect(carte.ecarts).toEqual([{ famille: "meat", raison: "manque", absente: true }]);
    expect(ligneDuMarcheFr(carte.ecarts[0])).toBe("Il n'y a plus rien à vendre ici du côté de la viande : la région manque de viande.");
  });

  it("sans marché connu, ou pour un prix écrit à la main, rien ne change", () => {
    expect(appliquerLeMarche(REPAS, null).offers).toEqual(REPAS);
    const main: PriceListOffer = { id: "mains-9", label: "Ragoût", group: "mains", price: { amount: 3, coin: "cp" } };
    expect(appliquerLeMarche([main], marchesDuMonde(MONDE, undefined)("mine")).offers).toEqual([main]);
    expect(marchesDuMonde(MONDE, undefined)("inconnue")).toBeNull();
  });
});

describe("prixMultiplie", () => {
  it("arrondit vers le haut à la pièce qu'on dirait au comptoir", () => {
    expect(prixMultiplie({ amount: 15, coin: "gp" }, 1.5)).toEqual({ amount: 23, coin: "gp" });
    expect(prixMultiplie({ amount: 5, coin: "gp" }, 0.75)).toEqual({ amount: 38, coin: "sp" });
    expect(prixMultiplie({ amount: 4, coin: "cp" }, 0.75)).toEqual({ amount: 3, coin: "cp" });
    expect(prixMultiplie({ amount: 0, coin: "cp" }, 3)).toEqual({ amount: 0, coin: "cp" });
  });
});

describe("V4-48 — une monnaie affaiblie", () => {
  const crise = histoire({ money: [["s-b", 1.8, "debasement:280:s-b"]] });
  const carte = (siteId: string) => appliquerLeMarche([EPEE], marchesDuMonde(MONDE, crise)(siteId));

  it("les prix d'une ville en crise diffèrent de ceux d'une ville prospère, et des siens en temps ordinaire", () => {
    const calme = marchesDuMonde(MONDE, histoire({}));
    const trouble = marchesDuMonde(MONDE, crise);
    for (const f of FAMILLES_DE_DENREES) {
      expect(trouble("plaine")![f].facteur).toBeCloseTo(calme("plaine")![f].facteur * 1.8);
      expect(trouble("mine")![f]).toEqual(calme("mine")![f]);
    }
    expect(priceCp(carte("plaine").offers[0].price)).toBeGreaterThan(priceCp(carte("mine").offers[0].price));
    // Le prix des règles n'a pas bougé.
    expect(EPEE.price).toEqual({ amount: 15, coin: "gp" });
  });

  it("dit pourquoi : la monnaie quand la rareté n'y est pour rien, la rareté sinon", () => {
    const m = marchesDuMonde(MONDE, crise)("plaine")!;
    const ordinaires = FAMILLES_DE_DENREES.filter((f) => m[f].niveau === "ordinaire");
    expect(ordinaires.length).toBeGreaterThan(0);
    for (const f of ordinaires) expect(m[f].raison).toBe("monnaie");
    for (const f of FAMILLES_DE_DENREES) if (m[f].niveau === "rare") expect(m[f].raison).not.toBe("monnaie");
    expect(faitDuPrixFr("iron", "monnaie")).toBe("C'est cher ici : la monnaie du pays a perdu de sa valeur, tout y coûte plus de pièces.");
  });

  it("ne fait pas fortune en changeant de ville : la revente se compte en bonne monnaie", () => {
    const calme = marchesDuMonde(MONDE, histoire({}))("plaine")!;
    const trouble = marchesDuMonde(MONDE, crise)("plaine")!;
    for (const f of FAMILLES_DE_DENREES) expect(facteurEnBonneMonnaie(trouble[f])).toBeCloseTo(calme[f].facteur);
  });
});

describe("V4-217 — les drogues et la loi", () => {
  /** Le pavot pousse dans la plaine ; la mine, à 600 km, n'en a pas. */
  const loin: AbstractWorld = { ...MONDE, links: [route("mine", "plaine", 600)] };
  const lois = (a: number, b: number) => histoire({ states: [["s-a", 0.8, null], ["s-b", 0.8, null]], vice: { states: [["s-a", [a, 0, 0, 0]], ["s-b", [b, 0, 0, 0]]], towns: [] } });
  const opium = denreeEnGros("opium")!;

  it("l'opium pousse là où pousse le pavot, et se vend loin de là, plus cher", () => {
    const commerce = commerceDuMonde(loin, undefined);
    const ici = coursDe(commerce, "plaine", opium)!;
    const la = coursDe(commerce, "mine", opium)!;
    expect(ici.niveau).toBe("abondant");
    expect(la.niveau).not.toBe("penurie");
    expect(priceCp(la.prix)).toBeGreaterThan(priceCp(ici.prix) * 1.5);
    expect(coursDeLaVille(commerce, "mine").map((c) => c.denree.cle)).toContain("opium");
  });

  it("une taxe, un permis ou une régie montent le prix, sans que l'on vende plus cher soi-même", () => {
    const dixJours: AbstractWorld = { ...MONDE, links: [route("mine", "plaine", 400)] };
    const [libre, taxe, encadre, tenu] = [LIBRE, TAXE, ENCADRE, TENU].map((s) => commerceDuMonde(dixJours, lois(s, 0)).nommee("mine", "opium")!);
    expect(taxe.facteur).toBeCloseTo(libre.facteur * 1.3);
    expect(encadre.facteur).toBeCloseTo(libre.facteur * 1.2);
    expect(tenu.facteur).toBeCloseTo(libre.facteur * 1.5);
    expect(tenu.raison).toBe("regie");
    expect(taxe.raison).toBe("taxe");
    expect(facteurPourQuiVend(tenu)).toBeCloseTo(facteurPourQuiVend(libre));
    // La loi d'un pays ne passe pas la frontière, et ne touche que les drogues.
    expect(commerceDuMonde(MONDE, lois(TENU, 0)).nommee("plaine", "opium")!.raison).toBeNull();
    expect(commerceDuMonde(MONDE, lois(TENU, 0)).marche("mine")!.iron.facteur).toBe(commerceDuMonde(MONDE, lois(0, 0)).marche("mine")!.iron.facteur);
  });

  it("sous un interdit, rien ne s'achète ni ne se vend au grand jour ; le marché noir en veut bien plus", () => {
    const commerce = commerceDuMonde(MONDE, lois(INTERDIT, 0));
    const cote = commerce.nommee("mine", "opium")!;
    expect(cote).toMatchObject({ politique: "ban", raison: "interdit" });
    expect(cote.facteur).toBeGreaterThanOrEqual(commerceDuMonde(MONDE, lois(0, 0)).nommee("mine", "opium")!.facteur * 1.5);
    expect(coursDeLaVille(commerce, "mine").filter((c) => c.denree.famille === "drugs")).toEqual([]);
    const chique: PriceListOffer = { id: "other-9", label: "Chique de khat", group: "other", price: { amount: 2, coin: "sp" }, family: "drugs" };
    const { offers, ecarts } = appliquerLeMarche([chique], commerce.marche("mine"));
    expect(offers).toEqual([]);
    expect(ligneDuMarcheFr(ecarts[0])).toBe("Il n'y a plus rien à vendre ici du côté des drogues : la loi du pays interdit la vente des drogues.");
    const vente = { scene: null, commerce, siteId: "mine", ouvert: true };
    expect(reventeIci({ ...vente, objet: { ruleKey: null, prixCp: 100, lot: null, famille: "drugs" } }).resaleCp).toBeNull();
    expect(reventeIci({ ...vente, siteId: "plaine", objet: { ruleKey: null, prixCp: 100, lot: null, famille: "drugs" } }).resaleCp).toBeGreaterThan(0);
  });
});

describe("V4-327 — la terre à bout", () => {
  const rasee = histoire({ land: [["mine", NATURES_DE_RUINE.indexOf("deforestation"), 280]] });
  it("dans une ville dont la forêt a cédé, le bois n'est plus abondant, et la raison nomme la terre", () => {
    const avant = commerceDuMonde(MONDE, histoire({})).marche("mine")!.timber;
    expect(["abondant", "surabondant"]).toContain(avant.niveau);
    const apres = commerceDuMonde(MONDE, rasee).marche("mine")!.timber;
    expect(["abondant", "surabondant"]).not.toContain(apres.niveau);
    expect(apres.raison).toBe("terre");
    expect(apres.coupure).toEqual({ genre: "terre", nature: "deforestation", depuis: 280 });
    expect(faitDuPrixFr("timber", apres.raison!, apres.coupure)).toMatch(/280/);
    // Le fer de la mine ne doit rien à la forêt.
    expect(commerceDuMonde(MONDE, rasee).marche("mine")!.iron).toEqual(commerceDuMonde(MONDE, histoire({})).marche("mine")!.iron);
  });

  it("un monde sans terre à bout se comporte comme avant", () => {
    expect(commerceDuMonde(MONDE, histoire({ land: [] })).marche("mine")).toEqual(commerceDuMonde(MONDE, histoire({})).marche("mine"));
  });
});
