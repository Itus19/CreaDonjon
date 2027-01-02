import { describe, expect, it } from "vitest";
import { CLES_D_ECARTS } from "../worldgen/courants";
import { DOMAINES, FORMES_DE_FOI, zFaitsDeFoi, type Domaine, type FaitsDeFoi, type FormeDeFoi } from "../worldgen/doctrineFaits";
import { NB_VALEURS, rangDeValeur, type Valeur } from "../worldgen/valeurs";
import type { FoiGardee } from "../schemas/foi";
import type { CatalogueDeCompetences } from "./competences";
import { ACTES_DE_FOI, avisDeLaFoi, CLES_D_ACTES, domainesDe, fermeteDeLaFoi, foiEcriteALaMain, foiEnJeu, foiSuivie, gesteDeFoi, prieresDe, reserveDeFaveur, unDieuRepond, type GesteDeFoi } from "./foi";

const faits = (valeurs: Partial<Record<Valeur, number>>, dieux: Domaine[] = ["law"], forme: FormeDeFoi = "monotheism"): FaitsDeFoi => {
  const values = Array.from({ length: NB_VALEURS }, () => 0);
  for (const [v, x] of Object.entries(valeurs)) values[rangDeValeur(v as Valeur)] = x;
  return { seed: 3, root: "r1", form: FORMES_DE_FOI.indexOf(forme), gods: dieux.map((d, i) => [`Dieu ${i}`, DOMAINES.indexOf(d)]), people: null, born: null, inherited: [], values, world: Array.from({ length: NB_VALEURS }, () => 0) };
};
const DOUCE = avisDeLaFoi({ faits: faits({ mutual_aid: 6, warlike: -6, concord: 5 }, ["healing"]), ways: [] });
const CRUELLE = avisDeLaFoi({ faits: faits({ warlike: 9, concord: -6, law: -5 }, ["war"], "dark_cult"), ways: [] });
const NEUVE: FoiGardee = { of: "Ordre du Soleil", creed: { facts: faits({}, ["sun"]), ways: [] }, points: 0, acts: {}, pilgrimages: {} };
const faire = (foi: FoiGardee, g: GesteDeFoi, plus: Partial<Parameters<typeof gesteDeFoi>[2]> = {}) => gesteDeFoi(foi, g, { avis: DOUCE, jour: "scene:1", niveau: 3, repond: true, ...plus });

describe("ce qu'une foi pense d'un acte (V5-34)", () => {
  it("le même meurtre donne de la Faveur dans une foi et vide la réserve dans une autre", () => {
    expect(CRUELLE.murder.avis).toBe("valorise");
    expect(DOUCE.murder).toMatchObject({ avis: "condamne", grave: true });
    const foi = { ...NEUVE, points: 6 };
    expect(faire(foi, { geste: "acte", acte: "murder" }, { avis: CRUELLE }).points).toBeGreaterThan(0);
    expect(faire(foi, { geste: "acte", acte: "murder" })).toMatchObject({ issue: "vide", points: -6, foi: { points: 0 } });
  });

  it("le don plaît à qui s'entraide, et un acte vaut de deux à cinq points", () => {
    expect(DOUCE.alms.avis).toBe("valorise");
    for (const avis of [DOUCE, CRUELLE]) for (const a of CLES_D_ACTES) { const x = avis[a]; if (x.avis !== "indifferent") expect(x.points).toBeGreaterThanOrEqual(2); if (x.avis !== "indifferent") expect(x.points).toBeLessThanOrEqual(5); }
  });

  it("une foi qui tient la magie pour une faute le dit, une autre l'aime", () => {
    expect(avisDeLaFoi({ faits: faits({}), ways: ["forbidden_magic"] }).channel).toMatchObject({ avis: "condamne", points: 5 });
    expect(avisDeLaFoi({ faits: { ...faits({}), inherited: [CLES_D_ECARTS.indexOf("sacred_magic")] }, ways: [] }).channel.avis).toBe("valorise");
  });

  it("aucune foi ne laisse sans rien à faire pour lui plaire", () => {
    const tiede = avisDeLaFoi({ faits: faits({}, ["fate"]), ways: [] });
    expect(CLES_D_ACTES.filter((a) => tiede[a].avis === "valorise").length).toBeGreaterThanOrEqual(3);
    expect(Object.keys(ACTES_DE_FOI)).toHaveLength(CLES_D_ACTES.length);
  });
});

describe("la Faveur (V5-34)", () => {
  it("un don fait deux fois le même jour ne rapporte qu'une fois", () => {
    const un = faire(NEUVE, { geste: "acte", acte: "alms" });
    expect(un.issue).toBe("gagne");
    expect(faire(un.foi, { geste: "acte", acte: "alms" })).toMatchObject({ issue: "deja_fait", points: 0, heures: 0 });
    expect(faire(un.foi, { geste: "acte", acte: "alms" }, { jour: "scene:2" }).points).toBe(un.points);
  });

  it("la réserve ne dépasse pas quatre points par niveau de Ferveur, et un niveau perdu ne reprend rien", () => {
    const presque = { ...NEUVE, points: reserveDeFaveur(3) - 1 };
    expect(faire(presque, { geste: "pelerinage", lieu: "L1", annee: 412 })).toMatchObject({ points: 1, heures: 10, foi: { points: 12 } });
    expect(faire({ ...NEUVE, points: 12 }, { geste: "rite" }, { niveau: 2 }).foi.points).toBe(12);
  });

  it("un pèlerinage compte une fois par lieu et par an", () => {
    const un = faire(NEUVE, { geste: "pelerinage", lieu: "L1", annee: 412 });
    expect(un.points).toBe(10);
    expect(faire(un.foi, { geste: "pelerinage", lieu: "L1", annee: 412 }, { jour: "scene:9" }).issue).toBe("deja_fait");
    expect(faire(un.foi, { geste: "pelerinage", lieu: "L1", annee: 413 }).issue).toBe("gagne");
  });

  it("le rite du jour vaut un point, deux dans un lieu de sa foi", () => {
    expect(faire(NEUVE, { geste: "rite" }).points).toBe(1);
    expect(faire(NEUVE, { geste: "rite", auTemple: true }).points).toBe(2);
  });

  it("une faute retire ce qu'un acte du même poids aurait donné, jamais sous zéro", () => {
    const avis = { ...DOUCE, steal: { avis: "condamne", points: 3 } } as typeof DOUCE;
    expect(faire({ ...NEUVE, points: 5 }, { geste: "acte", acte: "steal" }, { avis })).toMatchObject({ issue: "perd", points: -3, foi: { points: 2 } });
    expect(faire({ ...NEUVE, points: 2 }, { geste: "acte", acte: "steal" }, { avis }).foi.points).toBe(0);
    expect(faire({ ...NEUVE, points: 5 }, { geste: "acte", acte: "steal" }, { avis, dons: { pardonne: true } }).points).toBe(-2);
    expect(faire({ ...NEUVE, points: 8 }, { geste: "acte", acte: "murder" }, { dons: { pardonne: true } }).foi.points).toBe(4);
  });

  it("des dieux muets, ou qui le honnissent : des heures, jamais de Faveur", () => {
    expect(unDieuRepond(["sun"], "silent")).toBe(false);
    expect(unDieuRepond([], "answer")).toBe(false);
    for (const acte of CLES_D_ACTES) expect(faire(NEUVE, { geste: "acte", acte }, { repond: false }).points).toBeLessThanOrEqual(0);
    expect(faire(NEUVE, { geste: "acte", acte: "alms" }, { repond: false })).toMatchObject({ points: 0, issue: "gagne" });
    expect(faire(NEUVE, { geste: "rite" }, { dons: { honni: true } }).points).toBe(0);
  });

  it("changer de foi repart sans Faveur ; la même garde tout", () => {
    const foi = { ...NEUVE, points: 7 };
    const lune = { nom: "Rite d'Alme", faits: faits({}, ["moon"]), ways: [] };
    expect(foiSuivie(foi, { nom: "Ordre du Soleil", faits: faits({}, ["sun"]), ways: [] })).toEqual({ foi, convertie: false });
    const autre = foiSuivie(foi, lune);
    expect(autre).toMatchObject({ convertie: true, foi: { points: 0 } });
    expect(domainesDe(autre.foi)).toEqual(["moon"]);
    expect(foiSuivie(undefined, lune).convertie).toBe(false);
  });

  it("une foi écrite à la main suit les domaines que le texte nomme", () => {
    const { faits: f, ways } = foiEcriteALaMain("Tempus (la guerre)", ["war"]);
    expect(zFaitsDeFoi.safeParse(f).success).toBe(true);
    expect(f.gods).toEqual([["Tempus", DOMAINES.indexOf("war")]]);
    expect(avisDeLaFoi({ faits: f, ways }).vanquish.avis).toBe("valorise");
    expect(foiEcriteALaMain("Rien de connu", []).faits.gods).toEqual([]);
  });
});

describe("les prières (V5-34)", () => {
  const catalogue = [{ key: "ferveur", name: "Ferveur", family: "lien", roles: ["faith"], magic: { kind: "faith", common: ["light"], domains: { healing: ["cure-wounds", "light"], war: ["shield-of-faith"] } } }] as unknown as CatalogueDeCompetences;
  it("viennent des domaines de ses dieux ; sans dieu, aucune", () => {
    expect(prieresDe(catalogue, ["healing"])).toEqual(["light", "cure-wounds"]);
    expect(prieresDe(catalogue, [])).toEqual([]);
    expect(prieresDe([], ["war"])).toEqual([]);
  });
});

describe("sans dieu qui réponde (V5-34)", () => {
  const JEU_DE_FOI = [{ key: "foi", name: "Ferveur", family: "lien", roles: ["faith"] }] as unknown as CatalogueDeCompetences;
  const enJeu = (dieux: "answer" | "silent") => foiEnJeu(JEU_DE_FOI, { propres: { foi: 6 }, foi: NEUVE, dieux, dons: [], appris: [] })!;
  it("la Ferveur porte la Volonté contre la peur et les charmes, jamais quand un dieu répond", () => {
    expect(fermeteDeLaFoi(enJeu("silent"), 2)).toBe(4);
    expect(fermeteDeLaFoi(enJeu("silent"), 8)).toBe(0);
    expect(fermeteDeLaFoi(enJeu("answer"), 2)).toBe(0);
  });
});
