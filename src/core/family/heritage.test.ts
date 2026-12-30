import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { parenteDeLaVille, partDesFoyersAPlusieurs, partSansConjoint, type VilleDeParente } from "../worldgen/parente";
import { CORVELUNE, HAUTS_PRES, SARRANQUE, VAL_D_ESTENE, ville } from "../worldgen/parenteEssai";
import { notablesOfCity } from "../intrigues/notables";
import { AGE_ADULTE, ECART_PARENT_ENFANT_MIN } from "./ages";
import { creerCalculFamilial, type ContexteFamilial, type Foyer, type ParenteDuFoyer, type Proche } from "./family";
import { enfantsAppeles, heritiersDe, nommerLeProche, nomQuePorte, parenteDuFoyer, regleDHeritage, tortsDeFamille, toitDe, type RegleDHeritage } from "./heritage";
import { liensDeFamille } from "./links";

const GRAINE = 424242;
const usage = (v: VilleDeParente, p: Partial<ParenteDuFoyer> = {}): ParenteDuFoyer => {
  const parente = parenteDeLaVille(v);
  return { parente, plusieurs: partDesFoyersAPlusieurs(v, parente), seuls: partSansConjoint(v, parente), lignage: false, enfants: "lesser", ...p };
};
const calcul = (v: VilleDeParente, ctx: Partial<ContexteFamilial> = {}) => creerCalculFamilial(GRAINE, { population: 3000, parente: usage(v), ...ctx });
const EN_GROUPE = ville({ couple: "several", valeurs: { mutual_aid: 0.6, rank: -0.6 } });
const SOCIETES = { SARRANQUE, VAL_D_ESTENE, HAUTS_PRES, CORVELUNE, EN_GROUPE };

const de = (f: Foyer, lien: Proche["lien"]) => f.proches.filter((p) => p.lien === lien);
const ids = (l: readonly { id: string }[]) => l.map((p) => p.id).sort();
/** La maison entière : qui est uni, et tous les enfants. */
const maisonDe = (f: Foyer) => ({ adultes: [f.personneId, ...ids(de(f, "spouse")), ...ids(f.coConjoints ?? [])].sort(), enfants: ids([...de(f, "child"), ...(f.autresEnfants ?? [])]) });

describe("le foyer selon la parenté (V4-329, specs/societes.md §4.8)", () => {
  it("sans parenté, les foyers d'avant ne bougent pas d'un octet", () => {
    const h = createHash("sha256");
    for (let i = 0; i < 500; i++) {
      const calc = creerCalculFamilial(GRAINE, { population: 3000 });
      const f = calc.familleDe(`p-${i}`);
      h.update(JSON.stringify(f));
      for (const p of f.proches) h.update(JSON.stringify(calc.familleDe(p.id)));
    }
    const wiki: ContexteFamilial = {
      population: 800,
      nobles: new Set(["p-1", "p-2"]),
      relations: [{ from: "p-1", type: "married_to", to: "x" }, { from: "p-2", type: "parent_of", to: "y" }, { from: "z", type: "adopted_by", to: "p-1" }],
      unions: new Map([["kin:p-2:child:0", "q"]]),
      pages: new Map([["kin:p-3:spouse:0", "page"]]),
    };
    for (let i = 0; i < 100; i++) h.update(JSON.stringify(creerCalculFamilial(7, wiki).familleDe(`p-${i}`)));
    // Relevé sur le code d'avant V4-329.
    expect(h.digest("hex").slice(0, 16)).toBe("9c81983733d1f709");
  });

  it("à Sarranque, un foyer sur cinq au plus a plusieurs épouses, et chacun a son compte", () => {
    const calc = calcul(SARRANQUE);
    let maries = 0;
    let plusieurs = 0;
    const seuls = { f: 0, m: 0 };
    const adultes = { f: 0, m: 0 };
    let dansUneMaisonPartagee = 0;
    let mariees = 0;
    for (let i = 0; i < 6_000; i++) {
      const f = calc.familleDe(`p-${i}`);
      const epoux = de(f, "spouse");
      adultes[f.genre!]++;
      if (epoux.length === 0) seuls[f.genre!]++;
      else if (f.genre === "m") {
        maries++;
        if (epoux.length > 1) plusieurs++;
        expect(epoux.length).toBeLessThanOrEqual(4);
        expect(f.coConjoints).toBeUndefined();
      } else {
        expect(epoux).toHaveLength(1);
        mariees++;
        if (f.coConjoints) dansUneMaisonPartagee++;
      }
    }
    expect(plusieurs / maries).toBeLessThanOrEqual(0.2);
    expect(plusieurs / maries).toBeGreaterThan(0.12);
    // Les épouses comptées depuis les hommes sont celles qu'on compte depuis les femmes.
    expect(dansUneMaisonPartagee / mariees).toBeCloseTo((2 * (plusieurs / maries)) / (1 + plusieurs / maries), 1);
    // Les hommes sans épouse sont plus nombreux que les femmes sans époux, d'un homme sur sept à peu près.
    const ecart = (1 - seuls.f / adultes.f) - (1 - seuls.m / adultes.m);
    expect(ecart).toBeGreaterThan(0.05);
    expect(ecart).toBeLessThan(0.16);
  });

  it("les enfants se comptent par mère, et chacune a l'âge des siens", () => {
    const calc = calcul(SARRANQUE);
    let vus = 0;
    for (let i = 0; i < 2_000; i++) {
      const f = calc.familleDe(`p-${i}`);
      if (f.genre !== "m" || de(f, "spouse").length < 2) continue;
      vus++;
      const meres = new Map(de(f, "spouse").map((p) => [p.id, p.age!]));
      for (const e of de(f, "child")) {
        expect(meres.has(e.mere!)).toBe(true);
        expect(meres.get(e.mere!)! - e.age!).toBeGreaterThanOrEqual(ECART_PARENT_ENFANT_MIN);
        expect(f.age - e.age!).toBeGreaterThanOrEqual(ECART_PARENT_ENFANT_MIN);
        const parents = ids(de(calc.familleDe(e.id), "parent"));
        expect(parents).toEqual([f.personneId, e.mere!].sort());
      }
    }
    expect(vus).toBeGreaterThan(50);
  });

  it("sous la loi d'une seule union, les autres épouses restent, et leurs enfants passent pour nés hors union (V4-330)", () => {
    const [avant, apres] = [calcul(SARRANQUE), calcul(SARRANQUE, { parente: usage(SARRANQUE, { uneSeuleReconnue: true }) })];
    let vus = 0;
    for (let i = 0; i < 2_000; i++) {
      const [a, b] = [avant.familleDe(`p-${i}`), apres.familleDe(`p-${i}`)];
      if (b.genre !== "m" || de(b, "spouse").length < 2) continue;
      expect(ids(de(b, "spouse"))).toEqual(ids(de(a, "spouse")));
      for (const e of de(b, "child")) {
        expect(e.horsUnion === true).toBe(e.mere !== `kin:p-${i}:spouse:0`);
        if (e.horsUnion) vus++;
      }
      const autre = de(b, "child").find((e) => e.horsUnion);
      if (autre && de(b, "child").some((e) => !e.horsUnion && e.vivant)) expect(heritiersDe(b, regleDHeritage(usage(SARRANQUE))).parts).not.toContain(autre.id);
    }
    expect(vus).toBeGreaterThan(20);
  });

  for (const [nom, v] of Object.entries(SOCIETES)) {
    it(`${nom} : deux membres d'une même maison, calculés à part, décrivent la même`, () => {
      let partagees = 0;
      for (let i = 0; i < 600; i++) {
        const f = calcul(v).familleDe(`p-${i}`);
        const ici = maisonDe(f);
        if (ici.adultes.length > 2) partagees++;
        for (const id of ici.adultes) {
          const vue = calcul(v).familleDe(id);
          expect(maisonDe(vue), id).toEqual(ici);
          expect(vue.genre).toBe(id === f.personneId ? f.genre : [...f.proches, ...(f.coConjoints ?? [])].find((p) => p.id === id)!.genre);
          expect([vue.age, ...de(vue, "spouse").map((p) => p.age!)].every((a) => a >= AGE_ADULTE || ici.adultes.length === 1)).toBe(true);
        }
        for (const id of ici.enfants) {
          const vue = calcul(v).familleDe(id);
          expect(ids(de(vue, "sibling"))).toEqual(ici.enfants.filter((x) => x !== id));
          expect(de(vue, "parent").every((p) => ici.adultes.includes(p.id))).toBe(true);
        }
      }
      if (["many_wives", "many_husbands", "group"].includes(parenteDeLaVille(v).unions)) expect(partagees).toBeGreaterThan(10);
      else expect(partagees).toBe(0);
    });
  }

  it("au Val d'Estène, les époux d'une même femme sont frères : mêmes parents, chacun dans la fratrie de l'autre", () => {
    const calc = calcul(VAL_D_ESTENE);
    let vus = 0;
    for (let i = 0; i < 600; i++) {
      const f = calc.familleDe(`p-${i}`);
      if (f.genre !== "f" || de(f, "spouse").length < 2) continue;
      vus++;
      const [a, b] = de(f, "spouse").map((p) => calc.familleDe(p.id)) as [Foyer, Foyer];
      expect(ids(de(a, "parent"))).toEqual(ids(de(b, "parent")));
      expect(ids(de(a, "sibling"))).toContain(b.personneId);
      expect(ids(de(b, "sibling"))).toContain(a.personneId);
      for (const p of de(b, "parent")) expect(p.age! - b.age).toBeGreaterThanOrEqual(ECART_PARENT_ENFANT_MIN);
    }
    expect(vus).toBeGreaterThan(5);
  });

  it("le wiki l'emporte : un conjoint écrit remplace la maison calculée, un conjoint calculé devenu page la garde", () => {
    const calc = calcul(SARRANQUE);
    const f = Array.from({ length: 500 }, (_, i) => calc.familleDe(`p-${i}`)).find((x) => x.genre === "m" && de(x, "spouse").length > 1)!;
    const ecrit = calcul(SARRANQUE, { relations: [{ from: f.personneId, type: "married_to", to: "page-x" }] }).familleDe(f.personneId);
    expect(ids(de(ecrit, "spouse"))).toEqual(["page-x"]);
    const seconde = de(f, "spouse")[1]!.id;
    const devenue = calcul(SARRANQUE, { pages: new Map([[seconde, "page-y"]]), relations: [{ from: f.personneId, type: "married_to", to: "page-y" }] });
    expect(ids(de(devenue.familleDe(f.personneId), "spouse"))).toEqual([de(f, "spouse")[0]!.id, "page-y", ...ids(de(f, "spouse").slice(2))].sort());
    expect(maisonDe(devenue.familleDe("page-y"))).toEqual(maisonDe(devenue.familleDe(f.personneId)));
  });

  it("le genre écrit sur une fiche l'emporte sur le tirage", () => {
    for (const g of ["f", "m"] as const) expect(calcul(HAUTS_PRES, { genres: new Map([["p-1", g]]) }).familleDe("p-1").genre).toBe(g);
  });
});

describe("qui hérite (V4-329, §4.3 et §4.4)", () => {
  const enfant = (id: string, age: number, plus: Partial<Proche> = {}): Proche => ({ id, lien: "child", age, vivant: true, calcule: true, genre: "m", ...plus });
  const foyer = (...proches: Proche[]): Foyer => ({ personneId: "ego", age: 60, proches, secrets: [], genre: "m" });
  const regle = (inheritance: RegleDHeritage["inheritance"], p: Partial<RegleDHeritage> = {}): RegleDHeritage => ({ inheritance, authority: "father", lignage: false, enfants: "lesser", ...p });
  const quatre = foyer(enfant("aine", 40), enfant("fille", 35, { genre: "f" }), enfant("cadet", 25), enfant("petite", 9, { genre: "f" }));

  it("chaque règle désigne les siens", () => {
    expect(heritiersDe(quatre, null).unique).toBe("aine");
    expect(heritiersDe(quatre, regle("eldest")).unique).toBe("aine");
    expect(heritiersDe(quatre, regle("youngest")).unique).toBe("cadet");
    expect(heritiersDe(quatre, regle("daughter")).unique).toBe("fille");
    expect(heritiersDe(quatre, regle("partition"))).toEqual({ unique: null, parts: ["aine", "fille", "cadet", "petite"], adopte: null });
    expect(heritiersDe(quatre, regle("undivided")).parts).toHaveLength(4);
    expect(heritiersDe(quatre, regle("none"))).toEqual({ unique: null, parts: [], adopte: null });
  });

  it("là où la maison passe par les filles, une sœur passe avant un fils", () => {
    const f = foyer(enfant("fils", 30), { ...enfant("soeur", 50, { genre: "f" }), lien: "sibling" });
    expect(heritiersDe(f, regle("daughter")).unique).toBe("soeur");
    expect(heritiersDe(f, regle("eldest")).unique).toBe("fils");
  });

  it("un enfant né hors union hérite comme les autres, après eux, ou jamais", () => {
    const enfants = [enfant("hors", 30, { horsUnion: true }), enfant("dans", 20)];
    const appeles = (e: RegleDHeritage["enfants"], l = enfants) => enfantsAppeles(l, regle("partition", { enfants: e })).map((p) => p.id);
    expect(appeles("equal")).toEqual(["hors", "dans"]);
    expect(appeles("lesser")).toEqual(["dans"]);
    expect(appeles("lesser", [enfants[0]!])).toEqual(["hors"]);
    expect(appeles("outcast", [enfants[0]!])).toEqual([]);
  });

  it("un enfant adopté ne passe après les autres que là où le sang prime", () => {
    const enfants = [enfant("adopte", 30, { adopte: true }), enfant("ne", 20)];
    expect(heritiersDe(foyer(...enfants), regle("eldest")).unique).toBe("adopte");
    expect(heritiersDe(foyer(...enfants), regle("eldest", { lignage: true })).unique).toBe("ne");
    const calc = calcul(SARRANQUE, { relations: [{ from: "page-z", type: "adopted_by", to: "p-1" }] });
    expect(calc.familleDe("p-1").proches.find((p) => p.id === "page-z")?.adopte).toBe(true);
  });

  it("une maison sans enfant adopte une nièce ou un neveu avant de passer à la fratrie", () => {
    const calc = calcul(SARRANQUE, { ages: new Map(Array.from({ length: 400 }, (_, i) => [`p-${i}`, 60])) });
    let adoptions = 0;
    for (let i = 0; i < 400; i++) {
      const f = calc.familleDe(`p-${i}`);
      const h = heritiersDe(f, regle("eldest"), calc);
      if (h.adopte === null) continue;
      adoptions++;
      expect(h.unique).toBe(h.adopte);
      expect(de(f, "child").some((p) => p.vivant && !p.horsUnion)).toBe(false);
      expect(de(f, "sibling").some((p) => calc.familleDe(p.id).proches.some((q) => q.lien === "child" && q.id === h.adopte))).toBe(true);
      expect(heritiersDe(f, regle("partition"), calc).adopte).toBeNull();
    }
    expect(adoptions).toBeGreaterThan(5);
  });

  it("les trois torts naissent de la règle, et d'elle seule", () => {
    const veuve: Proche = { ...enfant("veuve", 55, { genre: "f" }), lien: "spouse" };
    const bati = enfant("ecarte", 28, { horsUnion: true });
    const proches = [...quatre.proches, veuve, bati];
    const torts = (r: RegleDHeritage | null) => tortsDeFamille(proches, "aine", r, (p) => p.age! >= AGE_ADULTE).map((t) => `${t.kind}:${t.victimId}`);
    expect(torts(regle("eldest", { enfants: "outcast" }))).toEqual(["passed_over:fille", "passed_over:cadet", "left_dependent:veuve", "set_apart:ecarte"]);
    expect(torts(regle("partition", { enfants: "outcast" }))).toEqual(["set_apart:ecarte"]);
    expect(torts(regle("partition"))).toEqual([]);
    expect(torts(null)).toEqual([]);
  });
});

describe("le toit et le nom (V4-329, §4.7 et §4.8)", () => {
  it("la maison longue réunit trois à cinq couples", () => {
    for (const v of [CORVELUNE, VAL_D_ESTENE]) {
      const calc = calcul(v);
      const p = parenteDeLaVille(v);
      let assez = 0;
      for (let i = 0; i < 200; i++) {
        const t = toitDe(calc, `p-${i}`, p);
        expect(t.couples.length).toBeLessThanOrEqual(5);
        if (t.couples.length >= 3) assez++;
      }
      expect(assez / 200).toBeGreaterThan(0.75);
    }
  });

  for (const [nom, v] of Object.entries(SOCIETES)) {
    it(`${nom} : celles et ceux d'un même toit décrivent le même toit`, () => {
      const p = parenteDeLaVille(v);
      const calc = calcul(v);
      for (let i = 0; i < 80; i++) {
        const t = toitDe(calc, `p-${i}`, p);
        expect(t.membres).toContain(`p-${i}`);
        for (const id of t.membres) expect(toitDe(calcul(v), id, p), `${id} depuis p-${i}`).toEqual(t);
      }
    });
  }

  it("chez lui, chez elle, ou à part : les parents qui vivent là suivent la résidence", () => {
    const calc = calcul(HAUTS_PRES, { ages: new Map(Array.from({ length: 300 }, (_, i) => [`p-${i}`, 25])) });
    const base = parenteDeLaVille(HAUTS_PRES);
    let vus = 0;
    for (let i = 0; i < 300; i++) {
      const f = calc.familleDe(`p-${i}`);
      const siens = de(f, "parent").filter((x) => x.vivant).map((x) => x.id);
      if (siens.length === 0 || !de(f, "spouse").some((x) => x.vivant)) continue;
      vus++;
      const chez = (residence: "his" | "hers" | "apart") => siens.some((x) => toitDe(calc, f.personneId, { ...base, residence }).membres.includes(x));
      expect(chez("hers")).toBe(f.genre === "f");
      expect(chez("his")).toBe(f.genre === "m");
      expect(chez("apart")).toBe(false);
    }
    expect(vus).toBeGreaterThan(30);
  });

  it("le nom suit la filiation", () => {
    expect(nomQuePorte("child", "m", "m", "father")).toBe("same");
    expect(nomQuePorte("child", "m", "f", "father")).toBe("own");
    expect(nomQuePorte("child", "m", "f", "mother")).toBe("same");
    expect(nomQuePorte("child", "f", "f", "both")).toBe("joined");
    expect(nomQuePorte("parent", "f", "m", "father")).toBe("own");
    expect(nomQuePorte("spouse", "f", "m", "father")).toBe("own");
    expect(nomQuePorte("spouse", "f", "m", null)).toBe("same");
    expect(nommerLeProche("Odile Marchand", "Mira Valois", "same")).toBe("Odile Valois");
    expect(nommerLeProche("Odile Marchand", "Mira Valois", "own")).toBe("Odile Marchand");
    expect(nommerLeProche("Odile Marchand", "Mira Valois", "joined")).toBe("Odile Valois-Marchand");
    expect(nommerLeProche("Odile Marchand", "Mira Valois-Serre", "joined")).toBe("Odile Valois-Marchand");
    expect(nommerLeProche("Odile Marchand", "noble, d'âge mûr", "joined")).toBe("Odile Marchand");
  });
});

describe("les familles d'une ville dont la parenté vit (V4-329)", () => {
  const VILLE: SettlementBlockData = {
    __v: 1, seed: 1234, population: 5_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [],
    kinship: { unions: "many_wives", inheritance: "partition", descent: "mother" },
    history_present: { stability: null, famine: null, epidemic: null, refugees: 0, war: null, mores: [0, 0, 0, 0, 0, 0], intimates: [4, 0, 0, 0], values: new Array(18).fill(0), kinship: {} },
  };
  const entree = (v: SettlementBlockData) => {
    const notables = notablesOfCity(v, "ville");
    return { graine: 777, cityId: "ville", population: v.population, semaine: 0, ancres: notables.people.map((p) => ({ id: p.id, label: p.label, archetype: p.archetype })), relations: notables.relations, dejaAuVivier: new Set(notables.people.map((p) => p.id)), ville: v };
  };

  it("le bloc de la ville donne la parenté au foyer, et ne donne rien dans un monde simple", () => {
    expect(parenteDuFoyer(VILLE)?.parente).toMatchObject({ unions: "many_wives", inheritance: "partition", descent: "mother" });
    expect(parenteDuFoyer({ ...VILLE, history_present: { ...VILLE.history_present!, kinship: undefined } })).toBeNull();
    expect(parenteDuFoyer(undefined)).toBeNull();
  });

  it("une maison qui se partage n'a pas d'héritier unique, et chacun porte le nom de sa ligne", () => {
    const l = liensDeFamille(entree(VILLE));
    expect(l.houses.length).toBeGreaterThan(0);
    for (const h of l.houses) expect([h.heritierId, h.regle?.inheritance]).toEqual([null, "partition"]);
    const conjoints = l.people.filter((p) => p.lien === "spouse");
    expect(conjoints.length).toBeGreaterThan(0);
    for (const p of conjoints) expect(p.nomDeMaison).toBe("own");
  });

  it("le vivier d'une ville de 5 000 personnes se calcule encore sous 20 ms", () => {
    const e = entree(VILLE);
    for (let i = 0; i < 3; i++) liensDeFamille(e);
    const t0 = performance.now();
    liensDeFamille(e);
    expect(performance.now() - t0).toBeLessThan(20);
  });
});
