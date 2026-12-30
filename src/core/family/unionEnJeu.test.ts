import { describe, expect, it } from "vitest";
import { SERVICES_SRD } from "../rules/servicesSrd";
import { parenteDeLaVille, partDesFoyersAPlusieurs, partSansConjoint, type VilleDeParente } from "../worldgen/parente";
import { CORVELUNE, HAUTS_PRES, SARRANQUE, VAL_D_ESTENE, ville } from "../worldgen/parenteEssai";
import { creerCalculFamilial, type ParenteDuFoyer, type RelationEcrite } from "./family";
import { regleDHeritage } from "./heritage";
import { aDroitAUneAutreUnion, anDeTrainDeVie, contesterLePartage, palierDeLaMaison, partDHeritage, payerLEchange, proposeraitDAdopter, rienAAnnoncer, termesDeLUnion, toitQuiSOuvre, vuDeLAutre } from "./unionEnJeu";

const usage = (v: VilleDeParente): ParenteDuFoyer => {
  const parente = parenteDeLaVille(v);
  return { parente, plusieurs: partDesFoyersAPlusieurs(v, parente), seuls: partSansConjoint(v, parente), lignage: false, enfants: "lesser" };
};
const termes = (v: VilleDeParente, demande: "f" | "m" | undefined, demandee: "f" | "m" | undefined, lois?: { no_bride_price: number }) =>
  termesDeLUnion({ parente: parenteDeLaVille(v), arrange: "families", lois, demande: { ...(demande ? { genre: demande } : {}), palier: "modeste" }, demandee: { ...(demandee ? { genre: demandee } : {}), palier: "riche" }, joursParAn: 360 });

describe("ce qu'une union coûte (V4-331, specs/societes.md §4.9)", () => {
  it("à Sarranque, l'époux paie un an du train de vie de la maison qui reçoit", () => {
    expect(termes(SARRANQUE, "m", "f")).toMatchObject({ echange: "bridewealth", donne: "demande", montantCp: 360 * SERVICES_SRD.trainDeVieCp.riche });
    // Une femme qui demande un homme : c'est encore à lui de payer, au train de vie de sa maison à elle.
    expect(termes(SARRANQUE, "f", "m")).toMatchObject({ donne: "demandee", montantCp: 360 * SERVICES_SRD.trainDeVieCp.modeste });
    // Quand le genre ne le dit pas, la personne qui demande tient la place de l'époux.
    expect(termes(SARRANQUE, "f", "f").donne).toBe("demande");
    expect(termes(SARRANQUE, undefined, "m").donne).toBe("demande");
  });

  it("aux Hauts-Prés, l'époux doit du travail, d'une saison à un an", () => {
    expect(termes(HAUTS_PRES, "m", "f")).toMatchObject({ echange: "service", montantCp: 0, jours: 360 });
    expect(termes(HAUTS_PRES, "f", "m")).toMatchObject({ donne: "demandee", jours: 90 });
  });

  it("la dot vient de la maison de l'épouse", () => {
    const dot = ville({ forme: "merchant", valeurs: {} });
    expect(parenteDeLaVille(dot).exchange).toBe("dowry");
    expect(termes(dot, "m", "f")).toMatchObject({ donne: "demandee", montantCp: 360 * SERVICES_SRD.trainDeVieCp.modeste });
  });

  it("la loi qui interdit le prix l'emporte sur l'usage, et s'annonce", () => {
    const t = termes(SARRANQUE, "m", "f", { no_bride_price: 2 });
    expect(t).toMatchObject({ echange: "none", montantCp: 0, interdit: true });
    expect(rienAAnnoncer(t)).toBe(false);
    expect(rienAAnnoncer({ echange: "none", donne: null, montantCp: 0, jours: 0, arrange: "persons" })).toBe(true);
  });

  it("vus de l'autre personne, les mêmes termes changent de côté", () => {
    const t = termes(SARRANQUE, "m", "f");
    expect(vuDeLAutre(t).donne).toBe("demandee");
    expect(vuDeLAutre(vuDeLAutre(t))).toEqual(t);
  });

  it("on paie tout, ou l'on doit tout", () => {
    expect(payerLEchange(100, 100)).toEqual({ payeCp: 100, detteCp: 0 });
    expect(payerLEchange(100, 99)).toEqual({ payeCp: 0, detteCp: 100 });
  });

  it("une maison noble vit au-dessus des autres, sauf ruinée", () => {
    expect(palierDeLaMaison("enough", "noble")).toBe("aristocratique");
    expect(palierDeLaMaison("poor", "noble")).toBe("pauvre");
    expect(palierDeLaMaison("comfortable", "artisan")).toBe("confortable");
  });
});

describe("la seconde union et le toit", () => {
  it("plusieurs épouses pour un homme qui en a les moyens, plusieurs époux pour une femme", () => {
    expect(aDroitAUneAutreUnion("many_wives", { genre: "m", aLesMoyens: true })).toBe(true);
    expect(aDroitAUneAutreUnion("many_wives", { genre: "m", aLesMoyens: false })).toBe(false);
    expect(aDroitAUneAutreUnion("many_wives", { genre: "f", aLesMoyens: true })).toBe(false);
    expect(aDroitAUneAutreUnion("many_husbands", { genre: "f", aLesMoyens: false })).toBe(true);
    expect(aDroitAUneAutreUnion("many_husbands", { genre: "m", aLesMoyens: true })).toBe(false);
    expect(aDroitAUneAutreUnion("one", { aLesMoyens: true })).toBe(false);
    expect(aDroitAUneAutreUnion("free", { aLesMoyens: false })).toBe(true);
  });

  it("la résidence dit chez qui le couple vit", () => {
    expect(toitQuiSOuvre(parenteDeLaVille(SARRANQUE), "epoux")).toBe(false);
    expect(toitQuiSOuvre(parenteDeLaVille(SARRANQUE), "epouse")).toBe(true);
    expect(toitQuiSOuvre(parenteDeLaVille(HAUTS_PRES), "epoux")).toBe(true);
    expect(toitQuiSOuvre(parenteDeLaVille(CORVELUNE), "epoux")).toBe(true);
    expect(toitQuiSOuvre({ residence: "apart", descent: "both" }, "epouse")).toBe(false);
  });
});

describe("hériter : la même règle pour un PNJ et pour le personnage", () => {
  const DOMAINE = anDeTrainDeVie("confortable", 360);
  const relations: RelationEcrite[] = [
    ...["ainee", "pj", "benjamin"].map((e) => ({ from: "parent", type: "parent_of", to: e })),
    { from: "parent", type: "married_to", to: "conjoint" },
  ];
  const ages = new Map([["parent", 60], ["ainee", 35], ["pj", 30], ["benjamin", 20], ["conjoint", 58]]);
  const genres = new Map([["ainee", "f"], ["pj", "m"], ["benjamin", "m"], ["parent", "m"], ["conjoint", "f"]] as const);
  /** La part de chacun des trois enfants d'une même maison. */
  const parts = (v: VilleDeParente, ecrit: Partial<ReturnType<typeof parenteDeLaVille>> = {}) => {
    const parente = usage(v);
    parente.parente = { ...parente.parente, ...ecrit };
    // Personne d'autre que les trois enfants écrits : les calculés sont tenus pour morts.
    const base = { population: 3000, relations, ages, genres, parente };
    const tous = creerCalculFamilial(5, base).familleDe("parent").proches.filter((p) => p.lien === "child" && p.calcule).map((p) => p.id);
    const calc = creerCalculFamilial(5, { ...base, morts: new Set(["parent", ...tous]) });
    const regle = regleDHeritage(parente);
    return Object.fromEntries(["ainee", "pj", "benjamin", "conjoint"].map((personne) => [personne, partDHeritage({ foyer: calc.familleDe("parent"), regle, calc, personne, domaineCp: DOMAINE })]));
  };

  it("à Sarranque, l'aînée prend tout, et les cadets rien", () => {
    const p = parts(SARRANQUE);
    expect(p.ainee).toMatchObject({ droit: "all", partCp: DOMAINE });
    expect(p.pj).toMatchObject({ droit: "passed", partCp: 0, heritierId: "ainee" });
  });

  it("là où l'on partage, chacun a la même part", () => {
    const p = parts(ville());
    expect(p.pj).toMatchObject({ droit: "share", entre: 3, partCp: Math.floor(DOMAINE / 3) });
    expect(p.ainee!.partCp).toBe(p.benjamin!.partCp);
  });

  it("aux Hauts-Prés, la fille ; à Corvelune, une place pour chacun et rien à compter", () => {
    expect(parts(HAUTS_PRES).ainee!.droit).toBe("all");
    expect(parts(HAUTS_PRES).pj!.droit).toBe("passed");
    for (const qui of ["ainee", "pj", "benjamin", "conjoint"]) expect(parts(CORVELUNE)[qui]).toMatchObject({ droit: "place", partCp: 0 });
  });

  it("là où le couple décide ensemble, qui survit garde tout", () => {
    const p = parts(ville(), { authority: "couple" });
    expect(p.conjoint).toMatchObject({ droit: "all", partCp: DOMAINE });
    expect(p.pj!.droit).toBe("passed");
  });

  it("contester : l'usage tient presque partout, la loi du partage égal donne raison", () => {
    expect(contesterLePartage({ lois: undefined, aisance: "enough", jet: 0.3 })).toBe(false);
    expect(contesterLePartage({ lois: { equal_shares: 3 }, aisance: "enough", jet: 0.3 })).toBe(true);
    expect(contesterLePartage({ lois: { entail: 3 }, aisance: "wealthy", jet: 0.3 })).toBe(false);
  });
});

describe("adopter", () => {
  const parente = usage(VAL_D_ESTENE);
  const calc = (relations: RelationEcrite[] = []) => creerCalculFamilial(11, { population: 3000, parente, relations });
  const sansEnfant = (() => {
    const c = calc();
    for (let i = 0; i < 2_000; i++) {
      const f = c.familleDe(`p-${i}`);
      const neveux = f.proches.filter((p) => p.lien === "sibling").some((s) => c.familleDe(s.id).proches.some((q) => q.lien === "child" && q.vivant));
      if (f.age > 45 && !neveux && !f.proches.some((p) => p.lien === "child" && p.vivant)) return f;
    }
    throw new Error("Aucune maison sans enfant");
  })();
  const demande = (p: Partial<Parameters<typeof proposeraitDAdopter>[0]> = {}) => proposeraitDAdopter({ foyer: sansEnfant, regle: regleDHeritage(parente), calc: calc(), ageDeLAdopte: 25, adulte: true, ...p });

  it("une maison indivise et sans enfant se cherche quelqu'un, adulte et plus jeune", () => {
    expect(demande()).toBe(true);
    expect(demande({ adulte: false })).toBe(false);
    expect(demande({ ageDeLAdopte: null })).toBe(false);
    expect(demande({ ageDeLAdopte: sansEnfant.age - 5 })).toBe(false);
  });

  it("là où l'on partage, non ; une fois quelqu'un adopté, plus non", () => {
    expect(demande({ regle: regleDHeritage(usage(ville())) })).toBe(false);
    const c = calc([{ from: "pj", type: "adopted_by", to: sansEnfant.personneId }]);
    expect(demande({ foyer: c.familleDe(sansEnfant.personneId), calc: c })).toBe(false);
    // Et l'adopté hérite par la règle ordinaire.
    expect(partDHeritage({ foyer: c.familleDe(sansEnfant.personneId), regle: { ...regleDHeritage(parente), inheritance: "eldest" }, calc: c, personne: "pj", domaineCp: 500 })).toMatchObject({ droit: "all", partCp: 500 });
  });
});
