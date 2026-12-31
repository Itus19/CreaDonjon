import { describe, expect, it } from "vitest";
import type { Biome } from "../worldgen/biomes";
import type { AbstractWorld, WorldLink, WorldSite } from "../worldgen/world";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import { calculerAbondance, presentDuCommerce, CRAN_KM } from "./abondance";
import { DENREES_NOMMEES, FAMILLES_DE_DENREES, NIVEAUX_D_ABONDANCE, corrigerDuRelief, productionDuBiome, reliefDe } from "./familles";
import type { HistorySummary } from "../schemas/blocks/historySummary";

function ville(id: string, biome: Biome, extra: { pop?: number; cote?: boolean; alt?: number; etat?: string | null; wealth?: WorldSite["settlement"]["wealth"] } = {}): WorldSite {
  return {
    id,
    name: id,
    stateId: extra.etat === undefined ? "s-a" : extra.etat,
    cultureId: null,
    notable: false,
    settlement: {
      __v: 1,
      seed: 1,
      population: extra.pop ?? 3_000,
      zone: "ville",
      wealth: extra.wealth ?? "correcte",
      biome,
      climate: { coastal: extra.cote ?? false, elevation_m: extra.alt ?? 100 },
      peoples: [],
      trades: [],
    },
  };
}

function monde(sites: WorldSite[], links: WorldLink[], states = ["s-a", "s-b"]): AbstractWorld {
  return {
    __v: 1,
    seed: 42,
    presentYear: 300,
    cultures: [],
    states: states.map((id) => ({ id, name: id, cultureId: null, capitalSiteId: sites.find((s) => s.stateId === id)?.id ?? sites[0].id })),
    sites,
    links,
    anchors: [],
  };
}

const route = (a: string, b: string, km: number, kind: WorldLink["kind"] = "road"): WorldLink => ({ a, b, distanceKm: km, kind });

/** Un port en prairie, et trois étapes de 130 km jusqu'à une ville de montagne : 390 km, dix jours de marche. */
const CHEMIN_DU_SEL = monde(
  [ville("port", "grassland", { cote: true }), ville("etape1", "grassland"), ville("etape2", "temperate_deciduous_forest"), ville("mont", "temperate_deciduous_forest", { alt: 2_600 })],
  [route("port", "etape1", 130), route("etape1", "etape2", 130), route("etape2", "mont", 130)],
);

describe("ce que la terre d'une ville donne (V4-40)", () => {
  it("une ville minière a du métal à vendre, là où sa plaine n'en donnait pas", () => {
    const nue = ville("a", "grassland");
    const miniere = { ...nue, settlement: { ...nue.settlement, resources: ["metal" as const] } };
    const fer = (s: WorldSite) => NIVEAUX_D_ABONDANCE.indexOf(calculerAbondance(monde([s], [])).niveau("a", "iron"));
    expect(fer(miniere)).toBeGreaterThan(fer(nue));
  });
});

describe("les tables de production", () => {
  it("rend une ligne complète pour chaque biome, de 0 à 4", () => {
    const prod = productionDuBiome("taiga");
    for (const f of FAMILLES_DE_DENREES) expect(prod[f]).toBeGreaterThanOrEqual(0);
    expect(prod.timber).toBe(4);
    expect(prod.drugs).toBe(1);
  });

  it("corrige du relief : le sel et le poisson sur la côte, la pierre et le fer en montagne", () => {
    const base = productionDuBiome("grassland");
    const cote = corrigerDuRelief(base, { relief: "plaine", cotiere: true, fleuve: false, desert: false });
    expect(cote.salt).toBe(3);
    expect(cote.fish).toBe(3);
    const mont = corrigerDuRelief(base, { relief: "montagne", cotiere: false, fleuve: false, desert: false });
    expect(mont.iron).toBe(3);
    expect(mont.grain).toBe(2);
    expect(reliefDe(2_600)).toBe("montagne");
    expect(reliefDe(1_200)).toBe("collines");
    expect(reliefDe(undefined)).toBe("plaine");
  });
});

describe("l'abondance d'une famille dans une ville", () => {
  it("le sel est abondant dans une ville côtière et rare dans une ville de montagne à dix jours de route", () => {
    const ab = calculerAbondance(CHEMIN_DU_SEL);
    expect(ab.niveau("port", "salt")).toBe("abondant");
    expect(ab.niveau("mont", "salt")).toBe("rare");
    // Le sel de la montagne vient du port, et de loin.
    expect(ab.origine("mont", "salt")).toEqual({ siteId: "port", km: 390 });
    expect(ab.origine("port", "salt")).toBeNull();
    // Ce que la montagne produit elle-même ne dépend de personne.
    expect(ab.niveau("mont", "iron")).toBe("surabondant");
  });

  it("une guerre qui coupe la seule route d'une ville y fait tomber les denrées qu'elle ne produit pas", () => {
    const w = monde([ville("cote", "grassland", { cote: true, etat: "s-a" }), ville("ile", "grassland", { etat: "s-b" })], [route("cote", "ile", 60)]);
    const paix = calculerAbondance(w);
    const guerre = calculerAbondance(w, { present: { guerres: [[["s-a"], ["s-b"]]] } });
    expect(paix.niveau("ile", "salt")).toBe("abondant");
    expect(guerre.niveau("ile", "salt")).toBe("penurie");
    expect(paix.niveau("ile", "fish")).not.toBe("penurie");
    expect(guerre.niveau("ile", "fish")).toBe("rare");
    // Ce qu'elle produit, elle le garde.
    expect(guerre.niveau("ile", "grain")).toBe(paix.niveau("ile", "grain"));
    expect(guerre.origine("ile", "salt")).toBeNull();
  });

  it("une guerre ailleurs, un port abîmé resserrent les routes ; un siège, un embargo les ferment", () => {
    const w = monde([ville("cote", "grassland", { cote: true, etat: "s-a" }), ville("ile", "grassland", { etat: "s-b" })], [route("cote", "ile", 60, "sea")], ["s-a", "s-b", "s-c"]);
    const valeur = (present: Parameters<typeof calculerAbondance>[1]) => calculerAbondance(w, present).valeur("ile", "salt");
    const paix = valeur({});
    expect(valeur({ present: { guerres: [[["s-a"], ["s-c"]]] } })).toBeCloseTo(paix - 1);
    expect(valeur({ present: { portsAbimes: new Set(["cote"]) } })).toBeCloseTo(paix - 1);
    expect(calculerAbondance(w, { present: { embargos: [["s-b", "s-a"]] } }).niveau("ile", "salt")).toBe("penurie");
    expect(calculerAbondance(w, { present: { assiegees: new Set(["ile"]) } }).niveau("ile", "salt")).toBe("penurie");
  });

  it("une bande qui pille coûte un cran au moins sur sa route, et la ville le retrouve quand elle n'est plus là (V4-289)", () => {
    const w = monde([ville("cote", "grassland", { cote: true }), ville("terres", "grassland")], [route("cote", "terres", 60)]);
    const sel = (part?: number, mer = false) => calculerAbondance(w, { present: part === undefined ? {} : { bandes: [{ id: "b", genre: "brigands", chef: "Maud", effectif: 40, mer, origine: "cote", vers: ["terres"], part }] } }).valeur("terres", "salt");
    expect(sel(0)).toBeCloseTo(sel() - 1);
    expect(sel(0.3)).toBeCloseTo(sel() - 1 + Math.log2(0.7));
    // Des pirates ne tiennent pas une route de terre.
    expect(sel(0.3, true)).toBe(sel());
    expect(calculerAbondance(w).chemin("terres", "salt")).toEqual(["terres", "cote"]);
  });

  it("la famine fait tomber les denrées qui se mangent, moins quand elle est finie", () => {
    const w = monde([ville("v", "grassland")], []);
    const avant = calculerAbondance(w).valeur("v", "grain");
    const pendant = calculerAbondance(w, { present: { famines: new Map([["v", { force: 1, finie: false }]]) } }).valeur("v", "grain");
    const apres = calculerAbondance(w, { present: { famines: new Map([["v", { force: 1, finie: true }]]) } }).valeur("v", "grain");
    expect(pendant).toBeCloseTo(avant - 2);
    expect(apres).toBeCloseTo(avant - 1);
    expect(calculerAbondance(w, { present: { famines: new Map([["v", { force: 1, finie: false }]]) } }).valeur("v", "iron")).toBeCloseTo(calculerAbondance(w).valeur("v", "iron"));
  });

  it("une capitale fabrique ce qu'un hameau achète, et une ville riche cherche le luxe", () => {
    const w = monde([ville("capitale", "grassland", { pop: 40_000, wealth: "reputee" }), ville("hameau", "grassland", { pop: 200, wealth: "modeste" })], []);
    const ab = calculerAbondance(w);
    expect(ab.valeur("capitale", "craft")).toBeGreaterThan(ab.valeur("hameau", "craft"));
    expect(ab.valeur("capitale", "luxury")).toBeLessThan(ab.valeur("hameau", "luxury") + 2);
    // Une grande ville mange plus que sa campagne ne produit.
    expect(ab.valeur("capitale", "grain")).toBeLessThan(ab.valeur("hameau", "grain"));
  });

  it("les biens d'Azgaar affinent la table vers le haut, sans jamais la baisser", () => {
    const sans = calculerAbondance(monde([ville("v", "grassland")], []));
    const avec = calculerAbondance({ ...monde([ville("v", "grassland")], []), goodsByBiome: { grassland: { grain: 0, iron: 4 }, taiga: { fish: 4 } } });
    expect(avec.valeur("v", "grain")).toBeCloseTo(sans.valeur("v", "grain"));
    expect(avec.valeur("v", "iron")).toBeCloseTo(sans.valeur("v", "iron") + 1.5);
    expect(avec.valeur("v", "fish")).toBeCloseTo(sans.valeur("v", "fish"));
  });

  it("un monde sans biens d'Azgaar donne un résultat complet", () => {
    const ab = calculerAbondance(MONDE_ESSAI);
    for (const s of MONDE_ESSAI.sites) {
      for (const f of FAMILLES_DE_DENREES) expect(NIVEAUX_D_ABONDANCE).toContain(ab.niveau(s.id, f));
      for (const d of DENREES_NOMMEES) expect(NIVEAUX_D_ABONDANCE).toContain(ab.niveauNommee(s.id, d.cle));
    }
  });

  it("même monde, même date : même abondance", () => {
    const present = { guerres: [[["s-grania"], ["s-vriia"]]] as const };
    const a = calculerAbondance(MONDE_ESSAI, { present });
    const b = calculerAbondance(MONDE_ESSAI, { present });
    for (const s of MONDE_ESSAI.sites) {
      for (const f of FAMILLES_DE_DENREES) expect(a.valeur(s.id, f)).toBe(b.valeur(s.id, f));
      for (const d of DENREES_NOMMEES) expect(a.valeurNommee(s.id, d.cle)).toBe(b.valeurNommee(s.id, d.cle));
    }
    expect(DENREES_NOMMEES.map((d) => a.lieuxTires(d.cle))).toEqual(DENREES_NOMMEES.map((d) => b.lieuxTires(d.cle)));
  });

  it("une ville inconnue ou une denrée inconnue rend null ou « ordinaire » sans lever", () => {
    const ab = calculerAbondance(CHEMIN_DU_SEL);
    expect(ab.niveau("nulle-part", "salt")).toBe("ordinaire");
    expect(ab.niveauNommee("port", "inconnue")).toBe("ordinaire");
    expect(ab.origine("nulle-part", "salt")).toBeNull();
  });
});

describe("les denrées nommées", () => {
  /** Douze villes de collines en forêt tempérée, une de forêt tropicale. */
  const COLLINES = monde(
    [
      ...Array.from({ length: 12 }, (_, k) => ville(`c${String(k).padStart(2, "0")}`, "temperate_deciduous_forest", { alt: 1_300 })),
      ville("tropique", "tropical_rainforest"),
    ],
    Array.from({ length: 12 }, (_, k) => route(`c${String(k).padStart(2, "0")}`, k === 11 ? "tropique" : `c${String(k + 1).padStart(2, "0")}`, 40)),
  );

  it("le vin réputé se tire dans une à trois villes de collines, à graine fixe, et y est surabondant", () => {
    const ab = calculerAbondance(COLLINES);
    const lieux = ab.lieuxTires("vin_repute");
    expect(lieux.length).toBeGreaterThanOrEqual(1);
    expect(lieux.length).toBeLessThanOrEqual(3);
    for (const id of lieux) expect(ab.niveauNommee(id, "vin_repute")).toBe("surabondant");
    // Une autre graine, d'autres villes (au moins une fois sur quelques graines).
    const autres = [1, 2, 3, 4, 5].map((g) => calculerAbondance(COLLINES, { graine: g }).lieuxTires("vin_repute").join());
    expect(new Set(autres).size).toBeGreaterThan(1);
  });

  it("un monde sans collines tire quand même son vin réputé parmi ses villes tempérées", () => {
    const plat = monde([ville("a", "grassland"), ville("b", "temperate_deciduous_forest"), ville("c", "taiga")], [route("a", "b", 50), route("b", "c", 50)]);
    const lieux = calculerAbondance(plat).lieuxTires("vin_repute");
    expect(lieux.length).toBeGreaterThan(0);
    expect(lieux).not.toContain("c");
  });

  it("le sel et le fer nommés ne manquent jamais là où leur famille est ordinaire", () => {
    const ab = calculerAbondance(CHEMIN_DU_SEL);
    for (const s of CHEMIN_DU_SEL.sites) {
      expect(ab.valeurNommee(s.id, "fer")).toBeGreaterThanOrEqual(ab.valeur(s.id, "iron") - 1e-9);
      expect(ab.valeurNommee(s.id, "sel")).toBeGreaterThanOrEqual(ab.valeur(s.id, "salt") - 1e-9);
    }
  });

  it("une denrée nommée commune dans sa zone, rare loin d'elle", () => {
    const ab = calculerAbondance(COLLINES);
    // L'épice rare vient du seul pays tropical.
    expect(ab.lieuxTires("epice_rare")).toEqual(["tropique"]);
    expect(ab.niveauNommee("tropique", "epice_rare")).toBe("surabondant");
    expect(ab.valeurNommee("c00", "epice_rare")).toBeLessThan(ab.valeurNommee("c10", "epice_rare"));
    // Les fourrures : ni taïga ni toundra, personne n'en produit.
    expect(ab.niveauNommee("c00", "fourrures")).toBe("rare");
  });
});

describe("le présent de l'histoire", () => {
  const RESUME: HistorySummary = {
    __v: 1,
    startYear: 0,
    presentYear: 300,
    climate: { globalAnomalyC: 0, centuryTrendC: 0 },
    towns: [["port", 10, [[10, "s-a"], [250, "s-b"]], 1000, 200, null, null, [], []]],
    states: [],
    ruins: [],
    grudges: [],
    present: {
      towns: [["port", [298, null, 0.5, "famine:298:port"], null, 0]],
      states: [
        ["s-a", 0.5, "war:290:s-a+s-b"],
        ["s-b", 0.5, "war:290:s-a+s-b"],
      ],
      regions: [],
      wars: [[["s-a"], ["s-b"], ["etape1"]]],
    },
  };

  it("lit les famines, les guerres et leurs camps, les sièges et les maîtres du présent", () => {
    const p = presentDuCommerce(RESUME);
    expect(p.famines?.get("port")).toEqual({ force: 0.5, finie: false });
    expect(p.guerres).toEqual([[["s-a"], ["s-b"]]]);
    expect(p.assiegees?.has("etape1")).toBe(true);
    expect(p.maitres?.get("port")).toBe("s-b");
  });

  it("sans les camps (résumé d'avant V4-84), une guerre ne fait que resserrer les routes de qui la mène", () => {
    const ancien: HistorySummary = { ...RESUME, present: { ...RESUME.present!, wars: undefined } };
    const p = presentDuCommerce(ancien);
    expect(p.guerres).toEqual([]);
    expect([...(p.enGuerre ?? [])].sort()).toEqual(["s-a", "s-b"]);
  });

  it("V4-360 — la ville qui vit d'un grand donjon vend ce qu'on en remonte ; les autres, rien de plus", () => {
    const present = presentDuCommerce({ ...RESUME, present: { ...RESUME.present!, powers: [["mont", 0, 0, 200, "Vharzul", [], "port"], ["mont", 0, 0, 200, "Oru", []]] } });
    expect([...present.donjons!]).toEqual(["port"]);
    const [sans, avec] = [calculerAbondance(CHEMIN_DU_SEL), calculerAbondance(CHEMIN_DU_SEL, { present: { donjons: present.donjons! } })];
    for (const f of ["iron", "precious", "remedies"] as const) expect(avec.valeur("port", f), f).toBeGreaterThan(sans.valeur("port", f));
    for (const f of ["grain", "salt"] as const) expect(avec.valeur("port", f)).toBe(sans.valeur("port", f));
    expect(avec.valeur("mont", "iron")).toBe(sans.valeur("mont", "iron"));
  });
  it("un monde sans histoire n'a pas de présent", () => {
    expect(presentDuCommerce(undefined)).toEqual({});
  });

  it("le pas d'un cran : cinq jours de route", () => {
    expect(CRAN_KM).toBeGreaterThan(190);
    expect(CRAN_KM).toBeLessThan(195);
  });
});
