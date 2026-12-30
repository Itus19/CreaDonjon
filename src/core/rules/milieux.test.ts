import { describe, expect, it } from "vitest";
import { GENRES_D_INTERDIT, type DegreDeLOmbre } from "../worldgen/envers";
import { DELITS } from "../worldgen/loi";
import {
  avecLeMilieu, banNomme, chercheUnMilieu, ddDuMilieu, degreIci, delitDuBan, entrer, EPREUVES, epreuveDe, estMarque, gesteDuMilieu, JOURS_DE_SILENCE, JOURS_POUR_LA_CONFIANCE, milieuDe, milieuxVides, murir, perdreUnCran,
  reussirLEpreuve, risqueDeLaVisite, seTrouve, trahir, yMene, zMilieux, type Milieu,
} from "./milieux";

const ici = { cityId: "kharsel", ban: "substance:drugs" };
const base = (p: Partial<Milieu> = {}): Milieu => ({ ...ici, nom: null, confiance: "introduced", jour: 10, contact: null, ...p });
const avec = (x: Milieu) => avecLeMilieu(milieuxVides(), x);

describe("la confiance d'un milieu — V4-339", () => {
  it("monte cran par cran : trouvé, introduit, éprouvé, puis le temps et une visite", () => {
    let m = entrer(milieuxVides(), { ...ici, nom: null, jour: 1, confiance: "outsider", contact: null });
    expect(milieuDe(m, ici)!.confiance).toBe("outsider");
    m = entrer(m, { ...ici, nom: null, jour: 3, confiance: "introduced", contact: { id: "aldo", nom: "Aldo" } });
    expect(milieuDe(m, ici)).toMatchObject({ confiance: "introduced", jour: 3, contact: { nom: "Aldo" } });
    // Le retrouver par un jet ne fait pas redescendre.
    expect(milieuDe(entrer(m, { ...ici, nom: null, jour: 4, confiance: "outsider", contact: null }), ici)!.confiance).toBe("introduced");
    m = avecLeMilieu(m, reussirLEpreuve(milieuDe(m, ici)!, 5));
    expect(murir(m, 5 + JOURS_POUR_LA_CONFIANCE).suites).toEqual([]);
    m = avecLeMilieu(m, { ...milieuDe(m, ici)!, visite: 12 });
    expect(murir(m, 5 + JOURS_POUR_LA_CONFIANCE - 1).suites).toEqual([]);
    const r = murir(m, 5 + JOURS_POUR_LA_CONFIANCE);
    expect(r.suites.map((s) => s.quoi)).toEqual(["trusted"]);
    expect(milieuDe(r.milieux, ici)!.confiance).toBe("trusted");
    expect(zMilieux.parse(r.milieux)).toEqual(r.milieux);
  });

  it("un silence se tient dix jours ; une promesse oubliée coûte un cran", () => {
    const m = avec(base({ epreuve: { acte: "silence", jour: 10, montantCp: 0 } }));
    expect(murir(m, 10 + JOURS_DE_SILENCE - 1).suites).toEqual([]);
    expect(milieuDe(murir(m, 10 + JOURS_DE_SILENCE).milieux, ici)).toMatchObject({ confiance: "tested" });
    const oubli = murir(avec(base({ epreuve: { acte: "carry", jour: 10, montantCp: 0 } })), 41);
    expect(oubli.suites[0]!.quoi).toBe("promise_broken");
    expect(milieuDe(oubli.milieux, ici)).toMatchObject({ confiance: "outsider" });
    expect(milieuDe(oubli.milieux, ici)!.epreuve).toBeUndefined();
    expect(perdreUnCran(base({ confiance: "outsider" }), 3).confiance).toBe("outsider");
  });

  it("l'épreuve sort de la liste fermée, et reste la même si l'on redemande", () => {
    const vues = new Set(Array.from({ length: 60 }, (_, jour) => epreuveDe({ ...ici, jour }, 7).acte));
    const foi = new Set(Array.from({ length: 60 }, (_, jour) => epreuveDe({ cityId: "c", ban: "faith:b", jour }, 7).acte));
    expect([...vues].sort()).toEqual(["carry", "pay", "silence"]);
    expect([...foi].sort()).toEqual(["carry", "shelter", "silence"]);
    expect([...vues, ...foi].every((a) => EPREUVES.includes(a))).toBe(true);
    expect(epreuveDe({ ...ici, jour: 4 }, 7)).toEqual(epreuveDe({ ...ici, jour: 4 }, 7));
  });
});

describe("entrer (§6.7)", () => {
  const degre: DegreDeLOmbre = "network";
  const inconnu = { marque: false, enEst: false, humeur: null } as const;
  const mefiante = Array.from({ length: 50 }, (_, graine) => graine).find((graine) => !yMene(inconnu, { graine, estime: false }, { ban: "faith:b", degre }))!;

  it("quelqu'un du groupe entre autrement qu'un étranger", () => {
    const elle = { graine: mefiante, estime: false };
    expect(yMene(inconnu, elle, { ban: "faith:b", degre })).toBe(false);
    expect(yMene({ ...inconnu, enEst: true }, elle, { ban: "faith:b", degre })).toBe(true);
    // Le renom : le mauvais ouvre un trafic, le bon ouvre une foi.
    expect(yMene({ ...inconnu, humeur: "craint" }, elle, { ban: "vice:gambling", degre })).toBe(true);
    expect(yMene({ ...inconnu, humeur: "craint" }, elle, { ban: "faith:b", degre })).toBe(false);
    expect(yMene({ ...inconnu, humeur: "admire" }, elle, { ban: "faith:b", degre })).toBe(true);
  });

  it("le dernier degré ne se trouve pas, il se confie à qui l'on aime ou aux siens", () => {
    expect(seTrouve("inward")).toBe(false);
    for (let graine = 0; graine < 50; graine++) expect(yMene({ ...inconnu, humeur: "admire" }, { graine, estime: false }, { ban: "faith:b", degre: "inward" })).toBe(false);
    expect(yMene(inconnu, { graine: 1, estime: true }, { ban: "faith:b", degre: "inward" })).toBe(true);
    // Le DD ne le trahit pas plus que le plus haut des autres.
    expect(["open_secret", "district", "front", "network", "inward"].map((d) => ddDuMilieu({ degre: d as DegreDeLOmbre, population: 5_000, quelquUnIci: false }))).toEqual([10, 12, 15, 18, 25]);
  });

  it("la trahison marque : sur place aussitôt, ailleurs quand la route a porté le mot, et jamais pour un autre interdit", () => {
    const m = trahir(avec(base()), ici, 20);
    expect(m.rencontres).toEqual([]);
    const delai = (heures: number | null | undefined) => () => heures;
    expect(estMarque(m, ici, 20, delai(undefined))).toBe(true);
    const ailleurs = { ...ici, cityId: "ostral" };
    expect([24, 25].map((j) => estMarque(m, ailleurs, j, delai(120)))).toEqual([false, true]);
    expect(estMarque(m, ailleurs, 500, delai(null))).toBe(false);
    expect([49, 50].map((j) => estMarque(m, ailleurs, j, delai(undefined)))).toEqual([false, true]);
    expect(estMarque(m, { cityId: "kharsel", ban: "vice:gambling" }, 500, delai(1))).toBe(false);
    for (const enEst of [true, false]) expect(yMene({ marque: true, enEst, humeur: "admire" }, { graine: 0, estime: true }, { ban: "faith:b", degre })).toBe(false);
    // La descente du soir même a fait descendre l'envers d'ici d'un degré, pour dix ans.
    const p = { population: 5_000, joursParAn: 365 };
    expect(degreIci(m, ici, { degre: "front" }, { ...p, jour: 21 })).toBe("network");
    expect(degreIci(m, ici, { degre: "front" }, { ...p, jour: 20 + 3_650 })).toBe("front");
    expect(degreIci(m, ailleurs, { degre: "front" }, { ...p, jour: 21 })).toBe("front");
  });
});

describe("le risque et la peine", () => {
  it("nul là où la garde ferme les yeux ; il suit la pression, et baisse avec la confiance ou une garde payée", () => {
    const r = (p: Partial<Parameters<typeof risqueDeLaVisite>[0]>) => risqueDeLaVisite({ degre: "front", pression: 0.5, confiance: "introduced", couvert: false, ...p });
    expect(r({ degre: "open_secret" })).toBe(0);
    expect(r({ pression: 0.8 })).toBeGreaterThan(r({}));
    expect(r({ confiance: "outsider" })).toBeGreaterThan(r({}));
    expect(r({ confiance: "trusted" })).toBeLessThan(r({ confiance: "tested" }));
    expect(r({ couvert: true })).toBeCloseTo(r({}) / 2);
  });

  it("chaque genre d'interdit a un délit que la loi connaît", () => {
    for (const g of GENRES_D_INTERDIT) expect(DELITS, g).toContain(delitDuBan(`${g}:x`));
    expect(delitDuBan("custom:trade_salt")).toBe("smuggling");
    expect(delitDuBan("custom:disturb_dead")).toBe("outrage_to_dead");
  });
});

describe("la phrase", () => {
  const bans = [{ ban: "substance:drugs", nom: null }, { ban: "vice:gambling", nom: null }, { ban: "current:b", nom: "Les Veilleurs" }, { ban: "dissent:power", nom: null }, { ban: "magic:practice", nom: null }, { ban: "people:Rive", nom: "Rive" }];
  it.each([
    ["Je cherche la résistance", "dissent:power"],
    ["Je me renseigne sur Les Veilleurs", "current:b"],
    ["Je cherche les gens de la Rive", "people:Rive"],
    ["Je cherche un tripot", "vice:gambling"],
    ["Je cherche des mages qui se cachent en secret", "magic:practice"],
    ["Je cherche un mage pour identifier cet anneau", null],
    ["Je cherche mon épée", null],
  ])("« %s »", (phrase, ban) => {
    expect(chercheUnMilieu(phrase)).not.toBeNull();
    expect(banNomme(phrase, bans)).toBe(ban);
  });

  it.each([
    ["Je dénonce les Veilleurs à la garde", "betray"],
    ["Je livre les opposants à la garde", "betray"],
    ["Je livre le paquet au bout du quai", "carry"],
    ["Je soudoie le sergent pour qu'il regarde ailleurs", "bribe"],
    ["Je soudoie la garde pour eux", "bribe"],
    ["Je mens à la garde", "lie"],
    ["Je cache la famille dans la cave", "shelter"],
    ["Je demande comment gagner leur confiance", "prove"],
    ["Présente-moi à tes amis", "introduce"],
    ["Je verse la somme qu'on me demande", "pay"],
    ["Je vais voir la résistance", "visit"],
    ["J'attaque le garde", null],
  ])("« %s » : %s", (phrase, geste) => expect(gesteDuMilieu(phrase)).toBe(geste));
});
