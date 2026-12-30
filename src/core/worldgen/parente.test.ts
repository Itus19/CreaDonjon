import { describe, expect, it } from "vitest";
import { CONDITIONS_DE_PARENTE_FR, PARENTE_FR, phraseDeLaBascule, phrasesDeLaParente } from "@/src/i18n/parenteFr";
import {
  AXES_DE_PARENTE,
  CLES_DE_PARENTE,
  deduireLaParente,
  parenteDeLaVille,
  partDesFoyersAPlusieurs,
  partDesPossedants,
  partSansConjoint,
  premiereBascule,
  TABLES_DE_PARENTE,
  zParenteEcrite,
  type AxeDeParente,
  type Parente,
  type VilleDeParente,
} from "./parente";
import { VALEURS, type Valeur } from "./valeurs";

/** Une ville ordinaire, à ses valeurs près. */
function ville(p: Omit<Partial<VilleDeParente>, "valeurs"> & { valeurs?: Partial<Record<Valeur, number>> } = {}): VilleDeParente {
  return {
    couple: "one",
    forme: "orders",
    population: 3_000,
    pauvre: false,
    classes: null,
    terre: "enough",
    hommesAuLoin: false,
    affamee: false,
    armeeDeMetier: false,
    ecole: false,
    guildes: false,
    temple: false,
    ...p,
    valeurs: VALEURS.map((v) => p.valeurs?.[v] ?? 0),
  };
}

// Les quatre sociétés du §4.10.
const SARRANQUE = ville({ couple: "several", classes: [0.17, 0.72, 0.03, 0.03, 0.05], valeurs: { rank: 0.6, couple: 0.4 } });
const VAL_D_ESTENE = ville({ couple: "several", forme: "lineages", terre: "short", valeurs: { kinship: 0.5 } });
const HAUTS_PRES = ville({ forme: "lineages", pauvre: true, hommesAuLoin: true, valeurs: { kinship: 0.25 } });
const CORVELUNE = ville({ forme: "lineages", valeurs: { kinship: 0.6, ancestors: 0.6 } });

const huit = (p: Parente) => [p.unions, p.descent, p.residence, p.inheritance, p.exchange, p.authority, p.rearing, p.union_age];

describe("la parenté déduite — V4-328 (§4.3)", () => {
  it("Sarranque : plusieurs épouses, l'aîné hérite, et les pauvres attendent", () => {
    expect(huit(parenteDeLaVille(SARRANQUE))).toEqual(["many_wives", "father", "his", "eldest", "bridewealth", "father", "parents", "late"]);
  });

  it("le Val d'Estène : des frères partagent une épouse et le domaine ne se divise pas", () => {
    expect(huit(parenteDeLaVille(VAL_D_ESTENE))).toEqual(["many_husbands", "father", "longhouse", "undivided", "bridewealth", "elders", "house", "early"]);
  });

  it("les Hauts-Prés : la maison passe par les mères", () => {
    expect(huit(parenteDeLaVille(HAUTS_PRES))).toEqual(["one", "mother", "hers", "daughter", "service", "mothers_kin", "mothers_kin", "early"]);
  });

  it("Corvelune : des maisons longues, indivises, où l'on entre par une épreuve", () => {
    const p = parenteDeLaVille(CORVELUNE);
    expect(huit(p)).toEqual(["one", "father", "longhouse", "undivided", "bridewealth", "elders", "house", "early"]);
    expect([p.coming_of_age, p.old_age, p.care]).toEqual(["rite", "rule", "house"]);
  });

  it("chaque table se ferme, et chacun de ses crans y a sa place", () => {
    for (const axe of CLES_DE_PARENTE) {
      const table = TABLES_DE_PARENTE[axe] as readonly (readonly [string, string])[];
      expect(table.at(-1)![0], axe).toBe("always");
      expect(new Set(table.map(([, cran]) => cran)), axe).toEqual(new Set(AXES_DE_PARENTE[axe]));
      expect(new Set(table.map(([c]) => c)).size, axe).toBe(table.length);
    }
  });

  it("`unions` ne précise que l'usage « plusieurs liens » de V4-49", () => {
    // Mille villes de tous les genres : un seul lien reste un seul lien, des liens libres restent libres.
    for (let k = 0; k < 1_000; k++) {
      const n = (d: number) => Math.floor(k / d) % 3;
      const base = { terre: (["short", "enough", "ample"] as const)[n(1)]!, forme: (["bands", "lineages", "orders"] as const)[n(3)]!, valeurs: { kinship: 0.6 * (n(9) - 1), rank: 0.6 * (n(27) - 1), mutual_aid: 0.6 * (n(81) - 1), warlike: 0.6 * (n(243) - 1) } };
      expect(parenteDeLaVille(ville({ ...base, couple: "one" })).unions).toBe("one");
      expect(parenteDeLaVille(ville({ ...base, couple: "free" })).unions).toBe("free");
      expect(["many_wives", "many_husbands", "group"]).toContain(parenteDeLaVille(ville({ ...base, couple: "several" })).unions);
    }
  });

  it("une loi de famille ne l'emporte sur l'usage qu'après trente ans", () => {
    expect(parenteDeLaVille({ ...SARRANQUE, lois: { one_spouse: 29 } }).unions).toBe("many_wives");
    const tenue = parenteDeLaVille({ ...SARRANQUE, lois: { one_spouse: 30, equal_shares: 45 } });
    expect([tenue.unions, tenue.inheritance]).toEqual(["one", "partition"]);
    // Deux lois contraires : la plus ancienne a fait l'usage.
    expect(parenteDeLaVille({ ...SARRANQUE, lois: { entail: 80, equal_shares: 45 } }).inheritance).toBe("eldest");
  });

  it("le MJ garde la main : un axe écrit l'emporte, les autres se déduisent", () => {
    const p = parenteDeLaVille(SARRANQUE, zParenteEcrite.parse({ descent: "mother" }));
    expect(p.descent).toBe("mother");
    expect(p.unions).toBe("many_wives");
    expect(() => zParenteEcrite.parse({ descent: "nobody" })).toThrow();
  });

  it("les âges de la vie suivent l'école, les armes, la faim et le temple", () => {
    expect(parenteDeLaVille(ville({ ecole: true, valeurs: { knowledge: 0.5 } })).childhood).toBe("schooled");
    expect(parenteDeLaVille(ville({ guildes: true })).childhood).toBe("apprenticed");
    expect(parenteDeLaVille(ville({ armeeDeMetier: true })).coming_of_age).toBe("service");
    expect(parenteDeLaVille(ville({ affamee: true })).old_age).toBe("set_aside");
    expect(parenteDeLaVille(ville({ temple: true, valeurs: { piety: 0.5 } })).care).toBe("temple");
    expect(parenteDeLaVille(ville({ valeurs: { kinship: -0.5 } })).care).toBe("nobody");
    expect(parenteDeLaVille(ville({ vie: 750 })).union_age).toBe("late");
  });
});

describe("qui y a droit en pratique (§4.3)", () => {
  it("les foyers à plusieurs sont ceux qui possèdent, un sur cinq au plus", () => {
    expect(partDesFoyersAPlusieurs(SARRANQUE, { unions: "many_wives" })).toBe(0.17);
    expect(partDesFoyersAPlusieurs({ classes: [0.5, 0.4, 0, 0, 0.1] }, { unions: "many_wives" })).toBe(0.2);
    expect(partDesFoyersAPlusieurs(SARRANQUE, { unions: "one" })).toBe(0);
    expect(partDesFoyersAPlusieurs(SARRANQUE, { unions: "free" })).toBe(0);
  });

  it("autant d'hommes que de femmes : un homme sur sept reste sans épouse à Sarranque, des femmes sans époux au Val d'Estène", () => {
    const s = partSansConjoint(SARRANQUE, { unions: "many_wives" });
    expect(s.hommes).toBeCloseTo(1 / 7, 2);
    expect(s.femmes).toBe(0);
    const v = partSansConjoint(VAL_D_ESTENE, { unions: "many_husbands" });
    expect(v.hommes).toBe(0);
    expect(v.femmes).toBeGreaterThan(0);
    expect(v.femmes).toBeLessThanOrEqual(0.2);
    expect(partSansConjoint(SARRANQUE, { unions: "group" })).toEqual({ hommes: 0, femmes: 0 });
  });

  it("la part des possédants grandit avec leur nombre, et passe le tiers à Sarranque", () => {
    expect(partDesPossedants(null)).toBeLessThan(1 / 3);
    expect(partDesPossedants(SARRANQUE.classes)).toBeGreaterThan(1 / 3);
  });
});

describe("la bascule (§4.3)", () => {
  it("rien ne bascule entre deux états pareils", () => {
    expect(premiereBascule(deduireLaParente(CORVELUNE), deduireLaParente({ ...CORVELUNE }))).toBeNull();
  });

  it("le premier axe de la liste, et la condition devenue vraie", () => {
    const b = premiereBascule(deduireLaParente(ville()), deduireLaParente(ville({ hommesAuLoin: true })));
    expect(b).toEqual({ axe: "descent", de: "father", a: "mother", cause: { condition: "men_away", tombee: false } });
    expect(phraseDeLaBascule(b!.cause)).toContain("au loin");
  });

  it("la condition tombée, quand c'est elle qui portait l'usage", () => {
    const b = premiereBascule(deduireLaParente(ville({ hommesAuLoin: true })), deduireLaParente(ville()));
    expect(b).toMatchObject({ axe: "descent", a: "father", cause: { condition: "men_away", tombee: true } });
  });

  it("la loi tenue une génération est sa propre cause, et sa levée aussi", () => {
    const [avant, apres] = [deduireLaParente(SARRANQUE), deduireLaParente({ ...SARRANQUE, lois: { one_spouse: 30 } })];
    expect(premiereBascule(avant, apres)!.cause).toEqual({ loi: "one_spouse", tombee: false });
    expect(premiereBascule(apres, avant)!.cause).toEqual({ loi: "one_spouse", tombee: true });
    expect(phraseDeLaBascule({ loi: "one_spouse", tombee: false })).toContain("tenue une génération");
  });
});

describe("la parenté en mots", () => {
  it("une phrase par cran, toutes différentes sur un axe, sans nom technique", () => {
    for (const axe of Object.keys(PARENTE_FR) as AxeDeParente[]) {
      const phrases = Object.values(PARENTE_FR[axe]);
      expect(new Set(phrases).size, axe).toBe(AXES_DE_PARENTE[axe].length);
      for (const p of phrases) expect(p).toMatch(/^[A-ZÀ-Ý].*\.$/);
    }
    for (const [oui, non] of Object.values(CONDITIONS_DE_PARENTE_FR)) expect(oui).not.toBe(non);
    expect(phrasesDeLaParente(parenteDeLaVille(CORVELUNE), ["residence", "inheritance"])).toHaveLength(2);
  });
});
