import type { BandeDeVille } from "./bandes";
import { describe, expect, it } from "vitest";
import {
  REGIME_AGGREGATES,
  applyRegimeEffect,
  deriveInterestGroups,
  ecartDHeritage,
  heritageDeLHistoire,
  initialRegime,
  regimeAt,
  suivreLHistoire,
  zRegimeBlockData,
  type RegimeBlockData,
} from "./regime";
import type { SettlementBlockData } from "../schemas/blocks/settlement";

const VILLE: SettlementBlockData = {
  __v: 1,
  seed: 1234,
  population: 12_000,
  zone: "ville",
  wealth: "correcte",
  biome: "temperate_deciduous_forest",
  peoples: [],
  trades: [
    { key: "marchands", share: 40 },
    { key: "artisans", share: 30 },
    { key: "pecheurs", share: 20 },
    { key: "clerge", share: 6 },
    { key: "gardes", share: 4 },
  ],
};

const neutre = (): RegimeBlockData => zRegimeBlockData.parse({ __v: 1 });

describe("le bloc régime", () => {
  it("se crée vide : sept agrégats à 0, sans date ni groupes", () => {
    const r = neutre();
    for (const a of REGIME_AGGREGATES) {
      expect(r.equilibrium[a]).toBe(0);
      expect(r.current[a]).toBe(0);
    }
    expect(r.asOfWeek).toBeNull();
    expect(r.interestGroups).toEqual([]);
  });
});

describe("regimeAt : le retour vers l'équilibre", () => {
  const secouee: RegimeBlockData = { ...neutre(), current: { ...neutre().current, stability: -60, crime: 40 }, asOfWeek: 100 };

  it("une ville sans événement revient vers son équilibre en quelques mois de jeu", () => {
    const apresUnMois = regimeAt(secouee, 104);
    const apresTroisMois = regimeAt(secouee, 113);
    const apresSixMois = regimeAt(secouee, 126);
    expect(apresUnMois.stability).toBeLessThan(-30);
    expect(Math.abs(apresTroisMois.stability)).toBeLessThan(20);
    // Six mois après, il ne reste qu'un écart de quelques points, que les joueurs ne perçoivent plus.
    expect(Math.abs(apresSixMois.stability)).toBeLessThanOrEqual(3);
    expect(Math.abs(apresSixMois.crime)).toBeLessThanOrEqual(3);
    expect(regimeAt(secouee, 152).stability).toBe(0);
  });

  it("rend la valeur stockée à sa propre semaine, et jamais avant", () => {
    expect(regimeAt(secouee, 100).stability).toBe(-60);
    expect(regimeAt(secouee, 90).stability).toBe(-60);
  });

  it("des groupes d'intérêt mécontents tirent la légitimité vers le bas", () => {
    const mecontents: RegimeBlockData = { ...neutre(), interestGroups: [{ key: "marchands", satisfaction: -80 }, { key: "artisans", satisfaction: -40 }] };
    expect(regimeAt(mecontents, 500).legitimacy).toBeLessThan(0);
    const contents: RegimeBlockData = { ...neutre(), interestGroups: [{ key: "marchands", satisfaction: 80 }] };
    expect(regimeAt(contents, 500).legitimacy).toBeGreaterThan(0);
  });

  it("une répression durable use la légitimité", () => {
    const repressive: RegimeBlockData = { ...neutre(), equilibrium: { ...neutre().equilibrium, grip: 80 } };
    const laxiste: RegimeBlockData = { ...neutre(), equilibrium: { ...neutre().equilibrium, grip: -40 } };
    expect(regimeAt(repressive, 500).legitimacy).toBeLessThan(regimeAt(laxiste, 500).legitimacy);
  });
});

describe("applyRegimeEffect", () => {
  it("part de la valeur du jour, amortit le mouvement et date le résultat", () => {
    const r = { ...neutre(), current: { ...neutre().current, stability: -60 }, asOfWeek: 100 };
    const apres = applyRegimeEffect(r, 113, "stability", -10);
    expect(apres.asOfWeek).toBe(113);
    // Trois mois plus tard, la ville s'était presque remise : le coup part de là, pas de −60.
    expect(apres.current.stability).toBeGreaterThan(-30);
    expect(apres.current.stability).toBeLessThan(regimeAt(r, 113).stability);
  });

  it("s'amortit près des extrêmes et reste dans les bornes", () => {
    let r = neutre();
    for (let i = 0; i < 30; i++) r = applyRegimeEffect(r, 100, "crime", 30);
    expect(r.current.crime).toBeLessThanOrEqual(100);
    const unCoup = applyRegimeEffect(neutre(), 100, "crime", 30).current.crime;
    const surUnSommet = applyRegimeEffect({ ...neutre(), current: { ...neutre().current, crime: 90 }, asOfWeek: 100 }, 100, "crime", 30).current.crime - 90;
    expect(surUnSommet).toBeLessThan(unCoup);
  });

  it("ne déplace jamais l'équilibre : seul le MJ le règle", () => {
    const apres = applyRegimeEffect(neutre(), 100, "prosperity", -20);
    expect(apres.equilibrium.prosperity).toBe(0);
  });
});

describe("initialRegime et deriveInterestGroups", () => {
  it("tire deux à quatre groupes d'intérêt parmi les métiers les plus présents", () => {
    const groupes = deriveInterestGroups(VILLE.trades);
    expect(groupes.map((g) => g.key)).toEqual(["marchands", "artisans", "pecheurs", "clerge"]);
    expect(groupes.every((g) => g.satisfaction === 0)).toBe(true);
    expect(deriveInterestGroups([{ key: "seul", share: 10 }])).toHaveLength(1);
    expect(deriveInterestGroups([])).toEqual([]);
  });

  it("part d'un équilibre lu sur la ville, à graine fixe", () => {
    const a = initialRegime(VILLE);
    expect(a).toEqual(initialRegime(VILLE));
    expect(zRegimeBlockData.parse(a)).toEqual(a);
    expect(a.current).toEqual(a.equilibrium);
    const riche = initialRegime({ ...VILLE, wealth: "reputee" });
    const pauvre = initialRegime({ ...VILLE, wealth: "modeste" });
    expect(riche.equilibrium.prosperity).toBeGreaterThan(pauvre.equilibrium.prosperity);
    const capitale = initialRegime({ ...VILLE, population: 200_000, zone: "capitale" });
    const hameau = initialRegime({ ...VILLE, population: 150, zone: "bourg" });
    expect(capitale.equilibrium.crime).toBeGreaterThan(hameau.equilibrium.crime);
  });
});

describe("le régime et l'histoire (V4-220, §13.8)", () => {
  const present = (sim: Partial<NonNullable<SettlementBlockData["history_present"]>>): NonNullable<SettlementBlockData["history_present"]> =>
    ({ stability: null, famine: null, epidemic: null, refugees: 0, war: null, ...sim });
  const ville = (sim: Partial<NonNullable<SettlementBlockData["history_present"]>> | null) => ({ population: VILLE.population, ...(sim ? { history_present: present(sim) } : {}) });

  it("garde les chocs de prospérité et de stabilité, datés, une ligne par semaine", () => {
    let r = applyRegimeEffect(neutre(), 100, "prosperity", -20);
    r = applyRegimeEffect(r, 100, "prosperity", -5);
    r = applyRegimeEffect(r, 100, "crime", 12);
    r = applyRegimeEffect(r, 101, "stability", -8);
    expect(r.shocks).toEqual([
      { week: 100, aggregate: "prosperity", delta: -25 },
      { week: 101, aggregate: "stability", delta: -8 },
    ]);
    expect(applyRegimeEffect(r, 185, "stability", 1).shocks).toEqual([{ week: 185, aggregate: "stability", delta: 1 }]);
    expect(zRegimeBlockData.parse(r)).toEqual(r);
  });

  it("l'équilibre d'une ville neuve est la base plus l'héritage", () => {
    const sans = initialRegime(VILLE);
    const histoire = present({ stability: 0.2, refugees: 600 });
    const avec = initialRegime({ ...VILLE, history_present: histoire });
    const h = heritageDeLHistoire(histoire, VILLE.population);
    expect(REGIME_AGGREGATES.some((k) => h[k] !== 0)).toBe(true);
    for (const k of REGIME_AGGREGATES) expect(avec.equilibrium[k]).toBe(sans.equilibrium[k] + h[k]);
  });

  it("un malheur fini rend à l'équilibre ce qu'il avait pris, sans toucher au réglage du MJ", () => {
    const regle = { ...neutre(), equilibrium: { ...neutre().equilibrium, prosperity: 12 } };
    const frappe = suivreLHistoire(regle, ville(null), ville({ stability: 0.2, refugees: 600 }))!;
    expect(frappe.equilibrium).not.toEqual(regle.equilibrium);
    expect(frappe.current).toEqual(regle.current);
    expect(suivreLHistoire(frappe, ville({ stability: 0.2, refugees: 600 }), ville(null))!.equilibrium).toEqual(regle.equilibrium);
  });

  it("rien ne change quand le présent ne change pas", () => {
    expect(suivreLHistoire(neutre(), ville({ refugees: 600 }), ville({ refugees: 600 }))).toBeNull();
    expect(Object.values(ecartDHeritage(ville(null), ville(null))).every((x) => x === 0)).toBe(true);
  });
});

describe("V4-216 : une bande sur les routes de la ville", () => {
  const present = (genre: BandeDeVille["genre"]) => ({ stability: null, famine: null, epidemic: null, refugees: 0, war: null, bands: [{ id: "b", genre, cause: "famine", effectif: 30, chefs: ["Aude"], ville: "Ostral", vers: ["Brume"] }] }) as unknown as NonNullable<Parameters<typeof heritageDeLHistoire>[0]>;
  it("pèse sur le crime, sauf une compagnie qui attend un contrat", () => {
    expect(heritageDeLHistoire(present("brigands"), 1_000).crime).toBe(8);
    expect(heritageDeLHistoire(present("mercenaires"), 1_000).crime).toBe(0);
  });
});
