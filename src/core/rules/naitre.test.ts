import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementHistoryPresent } from "../schemas/blocks/settlement";
import { originesOffertes, terreDeNaissance } from "../worldgen/terreDeNaissance";
import { JEU_D_ESSAI as JEU } from "./naissanceEssai";
import { cleDeLangue, heuresDeDepart, naitre, partageDesHeures, type Naissance, type Ne } from "./naitre";
import { heuresPour, niveauDe } from "./pratique";

const PRESENT: SettlementHistoryPresent = { stability: 0.6, famine: null, epidemic: null, refugees: 0, war: null };
const ville = (plus: object = {}, present: Partial<SettlementHistoryPresent> | null = {}) =>
  zSettlementBlockData.parse({ __v: 1, seed: 1, population: 5_000, zone: "ville", wealth: "correcte", biome: "grassland", ...(present ? { history_present: { ...PRESENT, ...present } } : {}), ...plus });
const terre = (...a: Parameters<typeof ville>) => terreDeNaissance(ville(...a), { annee: 800, adulte: 18 });

const FORGE = { home: "two_parents" as const, origin: "o-forge", choices: ["t-fer"] };
const naissance = (plus: Partial<Naissance> = {}): Naissance => ({ id: "ada", age: 20, adulte: 18, sang: { species: "human" }, foyers: [FORGE], jeunesse: "t-passe", libres: {}, dons: [], ...plus });
const ne = (plus: Partial<Naissance> = {}, t: Parameters<typeof naitre>[2] = null): Ne => {
  const r = naitre(naissance(plus), JEU, t);
  if ("refus" in r) throw new Error(r.refus.join(" "));
  return r.ne;
};
const refus = (plus: Partial<Naissance>, t: Parameters<typeof naitre>[2] = null) => {
  const r = naitre(naissance(plus), JEU, t);
  return "refus" in r ? r.refus : [];
};

describe("les heures de départ (specs/regles-sans-classes.md §5.2)", () => {
  it("vingt ans donnent quatre mille heures, l'enfance presque rien, l'âge adulte un métier", () => {
    expect([4, 5, 10, 20, 30].map((a) => heuresDeDepart(a, 18))).toEqual([0, 0, 1333, 4000, 17_000]);
    expect(heuresDeDepart(111, 100)).toBeLessThan(4_100);
  });
  it("un tiers pour l'origine, un tiers pour l'apprentissage, le reste libre ; l'âge adulte s'ajoute au reste", () => {
    expect(partageDesHeures(4_000)).toEqual({ enfance: 1333, jeunesse: 1333, libres: 1334 });
    expect(partageDesHeures(17_000)).toEqual({ enfance: 1333, jeunesse: 1333, libres: 14_334 });
  });
});

describe("naître", () => {
  it("l'origine partage l'enfance dans ses proportions, et un quart va au fond de chaque compétence", () => {
    const { hours } = ne().practice;
    const cout = heuresPour(5) + heuresPour(3) + heuresPour(2);
    expect(hours["t-fer"]).toBeCloseTo((1333 * heuresPour(5)) / cout, 1);
    expect(hours["t-force"]).toBeCloseTo((1333 * heuresPour(3)) / cout + hours["t-fer"]! / 4, 1);
    expect(hours["t-passe"]).toBe(1333);
    expect(niveauDe(hours["t-fer"]!)).toBe(8);
  });
  it("une enfant adoptée prend l'origine de sa famille d'adoption et l'espèce de ses parents de sang", () => {
    const sang = { species: null, parents: [{ species: "elf" }, { species: "elf" }] };
    const adoptee = ne({ sang, foyers: [{ home: "adoptive", origin: "o-four" }] });
    expect(adoptee.species).toBe("elf");
    expect(Object.keys(adoptee.practice.hours).sort()).toEqual(["t-corps", "t-pain", "t-passe"]);
  });
  it("deux foyers à la suite comptent chacun pour la moitié, et l'on part de chez le dernier", () => {
    const deux = ne({ foyers: [{ home: "two_parents", origin: "o-four" }, { home: "none", origin: "o-rue" }] });
    expect(deux.practice.hours["t-pain"]).toBeCloseTo(666.5, 1);
    expect(deux.practice.hours["t-saut"]).toBeCloseTo(666.5, 1);
    expect(deux.goods).toEqual([]);
    expect(ne().goods).toEqual(["un marteau"]);
  });
  it("un don multiplie les heures d'avant le jeu et n'en donne aucune ; un budget dépassé est refusé", () => {
    expect(ne({ dons: [{ key: "d-main" }] }).practice.hours["t-fer"]).toBeCloseTo(ne().practice.hours["t-fer"]! * 1.5, 1);
    expect(ne({ dons: [{ key: "d-main" }] }).practice.hours["t-passe"]).toBe(1333);
    expect(refus({ dons: [{ key: "d-tout" }, { key: "d-roc" }] })[0]).toMatch(/^Ces dons coûtent 5 points, et le budget en permet 3/);
  });
  it("une tare plafonne aussi l'enfance", () => {
    expect(niveauDe(ne({ foyers: [{ home: "none", origin: "o-rue" }], dons: [{ key: "t-boite" }] }).practice.hours["t-saut"]!)).toBe(5);
  });
  it("les dons de l'espèce s'ajoutent hors budget, et le don du sang vient des parents", () => {
    expect(ne({ donsDeLEspece: ["d-tout"], dons: [{ key: "d-main" }] }).gifts).toEqual([{ key: "d-tout" }, { key: "d-main" }]);
    const parents = [{ species: "human", gifts: [{ key: "d-sang", of: "t-feu" }] }, { species: "human", gifts: [{ key: "d-sang", of: "t-feu" }] }];
    const fratrie = Array.from({ length: 40 }, (_, i) => ne({ id: `enfant-${i}`, sang: { species: null, parents } }).gifts.length);
    expect(new Set(fratrie)).toEqual(new Set([0, 1]));
  });
  it("tout ce qui ne va pas se dit en mots", () => {
    expect(refus({ foyers: [{ home: "two_parents", origin: "o-forge" }] })).toEqual(["L'origine « Forge » laisse choisir une compétence : Fer, Pain."]);
    expect(refus({ foyers: [{ home: "none", origin: "o-four" }] })).toEqual(["« Four » suppose que quelqu'un vous élève."]);
    expect(refus({ foyers: [{ home: "institution", origin: "o-four" }] })).toEqual(["Aucune institution n'élève dans l'origine « Four »."]);
    expect(refus({ libres: { "t-prix": 5_000 } })).toEqual(["5000 heures libres placées, pour 1334 à répartir."]);
    expect(refus({ jeunesse: "t-force" })).toHaveLength(1);
    expect(refus({ foyers: [{ ...FORGE, lore: "t-passe" }] })).toHaveLength(1);
  });
  it("des grands-parents transmettent un savoir ancien ou une langue ; sans apprentissage, sa part est libre", () => {
    const chez = (lore: string) => ne({ jeunesse: null, libres: { "t-prix": 2_667 }, foyers: [{ home: "grandparents", origin: "o-four", lore }] }).practice.hours;
    expect(chez("t-passe")["t-passe"]).toBe(heuresPour(2));
    expect(chez(cleDeLangue("vieil-orm"))[cleDeLangue("vieil-orm")]).toBe(heuresPour(2));
    expect(chez("t-passe")["t-prix"]).toBe(2_667);
  });
});

describe("ce que le monde fournit", () => {
  const offertes = (t: ReturnType<typeof terre> | null) => originesOffertes(JEU.origines, t).map((o) => o.origine.key).sort();
  it("dans une ville sans école de magie, l'origine École de magie n'est pas offerte", () => {
    expect(offertes(terre())).not.toContain("o-mage");
    expect(refus({ foyers: [{ home: "institution", origin: "o-mage" }] }, terre())).toEqual(["« École de magie » : La ville n'a pas d'école de magie."]);
    const ecole = terre({}, { traces: [{ key: "magic_school", since: 700, crisis: "famine", borrowed: false }] });
    expect(offertes(ecole)).toContain("o-mage");
    // Une page écrite à la main n'en dit rien : une école de magie se prouve. Sans lieu, la table décide.
    expect(offertes(terre({}, null))).not.toContain("o-mage");
    expect(offertes(null)).toEqual(["o-forge", "o-four", "o-mage", "o-rue"]);
  });
  it("les métiers de la ville font les origines, et leur part", () => {
    const four = terre({ trades: [{ key: "boulanger·ère", share: 9 }, { key: "marin", share: 1 }] });
    expect(originesOffertes(JEU.origines, four)[0]!.origine.key).toBe("o-four");
    expect(offertes(terre({ trades: [{ key: "marin", share: 1 }] }))).toEqual(["o-forge", "o-rue"]);
    expect(offertes(terre({ population: 300 }))).toEqual(["o-forge", "o-four"]);
  });
  it("la langue de la maison à 9, et la raison d'avoir été élevée par d'autres dans ce que la ville a subi", () => {
    const peste = terre({}, { memory: [[760, "une crue"], [806, "une épidémie"], [840, "un incendie"]], languages: { people: { key: "orm", name: "Orm" } } });
    const enfant = ne({ foyers: [{ ...FORGE, home: "grandparents" }] }, peste);
    expect(enfant.pourquoi).toEqual([806, "une épidémie"]);
    expect(niveauDe(enfant.practice.hours[cleDeLangue("orm")]!)).toBe(9);
    expect(enfant.langue).toEqual({ key: "orm", name: "Orm" });
    expect(ne({}, peste).pourquoi).toBeNull();
  });
});
