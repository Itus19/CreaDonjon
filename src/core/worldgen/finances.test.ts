import { describe, expect, it } from "vitest";
import { coutDeLArmee, COMMANDS, LEVIES, REGLES_DE_LEVEE, regimeDesArmes } from "./armes";
import { assietteDuGroupe, COLLECTORS, paieLImpot, PERCEPTEURS, portesDuSoin, regimeFiscal, soinsOuverts, TAX_BASES, TAX_FORMS, type EtatDesFinances, type PersonneDevantLImpot, type VilleQuiSoigne } from "./finances";
import { groupesDe, type VilleDesGroupes } from "./groupes";
import { ARMEE_GUERRE, ARMEE_PAIX } from "./history/sim/economie";
import { cleDeLoi, effetsSur, loiDeLaCle, type Loi } from "./lois";
import { zRegimeBlockData } from "./regime";
import { droitsDe, regimeDeDepart, type Regime } from "./regimeAxes";
import { avecLesReglages, zReglagesDuMonde } from "./reglagesDuMonde";
import type { CleDeTrace } from "./reponses";
import { ADMISE, FORMES_DE_SERVITUDE, INTERDITE, type FormeDeServitude } from "./servitude";
import { VALEURS, type Valeur } from "./valeurs";
import type { AbstractWorld } from "./world";

const enValeurs = (v: Partial<Record<Valeur, number>>) => VALEURS.map((k) => v[k] ?? 0);
const admises = (...f: FormeDeServitude[]) => FORMES_DE_SERVITUDE.map((x) => (f.includes(x) ? ADMISE : INTERDITE));

/** Un royaume ordinaire : chaque valeur à zéro, aucune institution, aucune trace, rien de particulier. */
function etat(p: Omit<Partial<EtatDesFinances>, "regime"> & { val?: Partial<Record<Valeur, number>>; regime?: Partial<Regime>; traces_?: CleDeTrace[] } = {}): EtatDesFinances {
  const { val = {}, regime = {}, traces_ = [], ...reste } = p;
  const forme = p.forme ?? "orders";
  return {
    forme,
    regime: { ...regimeDeDepart(forme, enValeurs(val), 0), ...regime },
    valeurs: enValeurs(val),
    emprise: 0.2,
    institutions: [],
    traces: new Set(traces_),
    passage: false,
    terre: { owner: "self", bond: "own_account" },
    servitude: null,
    asservis: 0,
    monnaie: 1,
    tresor: 1,
    puissanceRegne: false,
    leveLesMorts: false,
    ...reste,
  };
}

describe("les quatre États du §7.9", () => {
  it("Marenque, une cité de citoyennes et citoyens en armes", () => {
    const e = etat({ regime: { lawmaker: "assembly", voice: "adults", selection: "lot" }, val: { freedom: 0.6 }, passage: true });
    expect(regimeFiscal(e)).toEqual({ base: "gates", form: "coin", collector: "communes" });
    expect(regimeDesArmes(e)).toEqual({ levy: "all_adults", command: "captains" });
    expect(coutDeLArmee("all_adults", false)).toBe(0.3);
  });

  it("le Brannois, un royaume à soldats payés et à fermiers d'impôt", () => {
    const e = etat({ traces_: ["standing_army"], emprise: 0.3 });
    expect(regimeFiscal(e)).toEqual({ base: "heads", form: "coin", collector: "farmed" });
    expect(regimeDesArmes(e)).toEqual({ levy: "paid", command: "ruler" });
  });

  it("Brumeval, une cité marchande à mercenaires", () => {
    const e = etat({ forme: "merchant", val: { commerce: 0.7 }, passage: true, emprise: 0.5 });
    expect(regimeFiscal(e)).toEqual({ base: "gates", form: "coin", collector: "agents" });
    expect(regimeDesArmes(e)).toEqual({ levy: "mercenaries", command: "paymaster" });
  });

  it("la marche d'Orsène, un pays de maisons jurées", () => {
    const e = etat({ regime: { powers: "scattered" }, val: { rank: 0.5 }, terre: { owner: "house", bond: "tenancy" }, monnaie: 0.6 });
    expect(regimeFiscal(e)).toEqual({ base: "land", form: "kind", collector: "houses" });
    expect(regimeDesArmes(e)).toEqual({ levy: "sworn", command: "houses" });
  });
});

describe("chaque cran s'atteint, et la première ligne vraie l'emporte", () => {
  it("les six assiettes, les trois formes, les quatre percepteurs", () => {
    const cas = [
      etat(), etat({ passage: true }), etat({ forme: "temple" }), etat({ terre: { owner: "house", bond: "bonded" }, servitude: admises("corvee") }),
      etat({ institutions: [{ cle: "craft_guilds", force: 0.5 }] }), etat({ val: { commerce: 0.5 }, emprise: 0.5 }), etat({ forme: "lineages" }), etat({ regime: { powers: "scattered" } }),
    ].map(regimeFiscal);
    expect(new Set(cas.map((r) => r.base))).toEqual(new Set(TAX_BASES));
    expect(new Set(cas.map((r) => r.form))).toEqual(new Set(TAX_FORMS));
    expect(new Set(cas.map((r) => r.collector))).toEqual(new Set(COLLECTORS));
  });

  it("les huit levées et les cinq commandements", () => {
    const cas = [
      etat({ puissanceRegne: true }), etat({ forme: "slave" }), etat({ asservis: 0.2, regime: { voice: "none" } }), etat({ val: { rank: 0.4, warlike: 0.4 } }), etat({ regime: { powers: "scattered" } }),
      etat({ val: { warlike: -0.4 }, tresor: 4 }), etat({ emprise: 0.5 }), etat({ val: { freedom: 0.5 } }), etat({ institutions: [{ cle: "military_order", force: 0.4 }] }), etat({ regime: { selection: "election" } }),
    ].map(regimeDesArmes);
    expect(new Set(cas.map((r) => r.levy))).toEqual(new Set(LEVIES));
    expect(new Set(cas.map((r) => r.command))).toEqual(new Set(COMMANDS));
    expect(regimeDesArmes(etat({ val: { warlike: -0.4 }, tresor: 3 })).levy).toBe("all_free");
  });

  it("des lignages n'ont pas de maisons jurées : la commune lève et tout le monde se bat", () => {
    const e = etat({ forme: "lineages" });
    expect(e.regime.powers).toBe("scattered");
    expect(regimeFiscal(e).collector).toBe("communes");
    expect(regimeDesArmes(e).levy).toBe("all_free");
  });

  it("là où les maisons tiennent la terre et se tiennent entre elles sous un pouvoir faible, elles se sont partagé les pouvoirs", () => {
    const e = etat({ terre: { owner: "house", bond: "tenancy" }, val: { rank: 0.5, kinship: 0.5 }, emprise: -0.1 });
    expect(regimeDesArmes(e)).toEqual({ levy: "sworn", command: "houses" });
    expect(regimeFiscal(e).collector).toBe("houses");
    expect(regimeDesArmes({ ...e, emprise: 0.2 }).levy).toBe("all_free");
  });

  it("là où les charges vont à un seul genre, tout adulte n'est pas appelé", () => {
    expect(regimeDesArmes(etat({ val: { freedom: 0.6, kinship: 0.5, union_choice: -0.5 } })).levy).toBe("all_free");
  });

  it("ce que le MJ écrit l'emporte, et le reste s'en déduit", () => {
    expect(regimeFiscal({ ...etat(), fiscalEcrit: { base: "trades" } })).toEqual({ base: "trades", form: "coin", collector: "farmed" });
    expect(regimeDesArmes({ ...etat(), armesEcrites: { levy: "mercenaries" } })).toEqual({ levy: "mercenaries", command: "paymaster" });
    const bloc = { __v: 1, fiscal: { collector: "agents" }, arms: { command: "order" } };
    expect(zRegimeBlockData.parse(bloc)).toMatchObject(bloc);
    expect(zRegimeBlockData.safeParse({ __v: 1, fiscal: { rate: 0.3 } }).success).toBe(false);
  });
});

describe("ce que chaque levée coûte", () => {
  it("les constantes de l'histoire d'aujourd'hui sont celles des soldats payés", () => {
    expect([coutDeLArmee("paid", false), coutDeLArmee("paid", true)]).toEqual([ARMEE_PAIX, ARMEE_GUERRE]);
    for (const l of LEVIES) expect(coutDeLArmee(l, true), l).toBeGreaterThan(coutDeLArmee(l, false));
    // Une levée de gens libres coûte moins qu'une armée de métier, et se lasse.
    expect(REGLES_DE_LEVEE.all_free.forceLasse).toBeLessThan(REGLES_DE_LEVEE.all_free.force);
  });
});

const VILLE: VilleDesGroupes = {
  population: 6_000, richesse: 0, emprise: 0.2, valeurs: enValeurs({}), classes: [0.1, 0.6, 0.1, 0.1, 0.1], institutions: [{ cle: "merchant_guild", force: 0.5 }, { cle: "craft_guilds", force: 0.5 }],
  metiers: [{ cle: "Fermier·ère", part: 0.5 }, { cle: "Marchand·e", part: 0.3 }, { cle: "Tisserand·e", part: 0.2 }], fois: [], peuples: [], asservis: 0, servitudeAdmise: false, traces: new Set(), bandes: [], maisons: [],
};
const paient = (l: Loi) => groupesDe(VILLE, "orders").filter((g) => effetsSur(l, g).purse < 0).map((g) => `${g.genre}:${g.cle}`);

describe("sur qui l'impôt pèse", () => {
  it("chaque assiette a ses groupes ; le clergé échappe aux têtes et à la terre", () => {
    const de = (base: (typeof TAX_BASES)[number], bond: "tenancy" | "own_account" = "own_account") => paient({ sorte: "fiscal", assiette: assietteDuGroupe(base, bond) });
    expect(de("heads")).toEqual(expect.arrayContaining(["class:workers", "class:outcasts"]));
    expect(de("heads")).not.toEqual(expect.arrayContaining(["class:owners"]));
    expect(de("land")).toEqual(["class:owners"]);
    expect(de("land", "tenancy")).toContain("class:workers");
    expect(de("land", "tenancy")).not.toContain("class:owners");
    expect(de("harvest")).toContain("trade:Fermier·ère");
    expect(de("gates").sort()).toEqual(["institution:merchant_guild", "trade:Marchand·e"]);
    expect(de("sales")).toEqual(expect.arrayContaining(["class:owners", "class:workers", "class:clergy"]));
    expect(de("trades")).toEqual(expect.arrayContaining(["institution:craft_guilds", "trade:Tisserand·e"]));
    expect(de("trades")).not.toContain("trade:Fermier·ère");
    for (const b of ["heads", "land", "gates", "trades"] as const) expect(de(b), b).not.toContain("class:clergy");
  });

  it("la clé d'un impôt se relit", () => {
    for (const b of TAX_BASES) for (const bond of ["tenancy", "wage"] as const) {
      const l: Loi = { sorte: "fiscal", assiette: assietteDuGroupe(b, bond) };
      expect(loiDeLaCle(cleDeLoi(l))).toEqual(l);
    }
    expect(loiDeLaCle("fiscal:rien")).toBeNull();
  });

  it("une personne : le rang exempte là où il ouvre une charge, et qui est asservi ne paie rien", () => {
    const loi = { regime: regimeDeDepart("orders", enValeurs({}), 0), valeurs: enValeurs({}), traces: new Set<CleDeTrace>() };
    const p = (x: Partial<PersonneDevantLImpot> = {}, appartenance: "ours" | "outsider" = "ours", servitude?: "bonded"): PersonneDevantLImpot => ({
      droits: droitsDe(loi, { appartenance, ...(servitude ? { servitude } : {}) }), desNotres: appartenance === "ours", ...x,
    });
    expect(paieLImpot("heads", "own_account", p())).toBe(true);
    expect(paieLImpot("heads", "own_account", p({ aUnRang: true }))).toBe(false);
    expect(paieLImpot("heads", "own_account", p({ aUnRang: true }, "outsider"))).toBe(true);
    expect(paieLImpot("heads", "own_account", p({ clerge: true }))).toBe(false);
    expect(paieLImpot("heads", "own_account", p({}, "ours", "bonded"))).toBe(false);
    expect(paieLImpot("land", "own_account", p({ travailleLaTerre: true }))).toBe(false);
    expect(paieLImpot("land", "tenancy", p({ travailleLaTerre: true }))).toBe(true);
    expect(paieLImpot("harvest", "wage", p({ travailleLaTerre: true, aUnRang: true }))).toBe(true);
    expect(paieLImpot("gates", "wage", p())).toBe(false);
    expect(paieLImpot("gates", "wage", p({}, "outsider"))).toBe(true);
    expect(paieLImpot("trades", "wage", p({ metierDeGuilde: true }))).toBe(true);
  });

  it("qui perçoit change le tort plus que la recette", () => {
    expect(PERCEPTEURS.farmed.tort).toBeGreaterThan(PERCEPTEURS.agents.tort);
    expect(PERCEPTEURS.communes.tort).toBeLessThan(1);
    for (const c of COLLECTORS) expect(Math.abs(PERCEPTEURS[c].rendement - 1), c).toBeLessThanOrEqual(0.1 + 1e-9);
  });
});

describe("les portes du soin (§7.7)", () => {
  const ville = (p: Partial<VilleQuiSoigne> & { val?: Partial<Record<Valeur, number>> } = {}): VilleQuiSoigne => {
    const { val = {}, ...reste } = p;
    return { valeurs: enValeurs(val), institutions: [], traces: new Set(), guerisseuse: false, lanceur: false, magie: "full", soinFinance: false, ...reste };
  };
  const portes = (v: VilleQuiSoigne) => portesDuSoin(v).map((x) => x.porte);

  it("les siens toujours ; les autres selon ce que la ville a", () => {
    expect(portes(ville())).toEqual(["kin"]);
    expect(portes(ville({ guerisseuse: true, lanceur: true, institutions: [{ cle: "relief_house", force: 0.3 }], traces: new Set(["medicine"]) }))).toEqual(["kin", "healer", "temple", "school", "magic"]);
    expect(portes(ville({ lanceur: true, magie: "none" }))).toEqual(["kin"]);
  });

  it("les prix : un jour, une offrande, trois jours, ou rien quand le soin est financé", () => {
    const v = ville({ guerisseuse: true, institutions: [{ cle: "school", force: 0.5 }] });
    expect(portesDuSoin(v)).toMatchObject([{ prix: { sorte: "free" } }, { prix: { sorte: "days", jours: 1 } }, { prix: { sorte: "days", jours: 3 } }]);
    expect(portesDuSoin({ ...v, soinFinance: true })[2]).toMatchObject({ porte: "school", prix: { sorte: "free" }, pour: "everyone" });
  });

  it("le temple est aux fidèles, sauf là où l'on s'entraide", () => {
    const temple = { institutions: [{ cle: "temple_order" as const, force: 0.5 }] };
    const etranger = { fidele: false, parente: false };
    expect(soinsOuverts(etranger, ville(temple))).toEqual([]);
    expect(soinsOuverts({ ...etranger, fidele: true }, ville(temple)).map((x) => x.porte)).toEqual(["temple"]);
    expect(soinsOuverts(etranger, ville({ ...temple, val: { mutual_aid: 0.5 } })).map((x) => x.porte)).toEqual(["temple"]);
  });
});

describe("le réglage de monde `finances`", () => {
  it("absent, le monde reste celui d'avant", () => {
    const monde = { politique: "alive" } as unknown as AbstractWorld;
    expect(avecLesReglages(monde, zReglagesDuMonde.parse({}))).toEqual(monde);
    expect(avecLesReglages(monde, zReglagesDuMonde.parse({ finances: "alive" })).finances).toBe("alive");
  });
});
