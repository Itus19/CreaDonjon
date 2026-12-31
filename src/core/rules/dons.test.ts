import { describe, expect, it } from "vitest";
import { lecteurDeCompetences } from "./competences";
import { budgetRestant, donsDeLignee, donsDuSort, donsPortes, lectureSousDons, longeviteSousDons, pratiqueSousDons, refusDesDons, type DonPorte } from "./dons";
import { JEU_D_ESSAI } from "./naissanceEssai";
import { crediter, heuresPour } from "./pratique";
import { characterSheet } from "./sheet";

const { competences, dons } = JEU_D_ESSAI;
const cles = (...l: string[]): DonPorte[] => l.map((key) => ({ key }));
const refus = (choisis: DonPorte[], plus = {}) => refusDesDons(dons, competences, { choisis, ...plus });
const portes = (...l: DonPorte[]) => donsPortes(dons, l);
const metier = { key: "t-fer", family: "metiers" };

describe("le budget de dons (specs/regles-sans-classes.md §5.1)", () => {
  it("un budget dépassé est refusé avec la raison en mots", () => {
    expect(refus(cles("d-tout"))).toEqual([]);
    expect(refus(cles("d-tout", "d-main"))).toEqual(["Ces dons coûtent 4 points, et le budget en permet 3 (3 de départ, 0 rendus par les tares, qui n'en rendent jamais plus de 6)."]);
    expect(refus(cles("d-tout", "d-main", "t-un"))).toEqual([]);
    expect(refus(cles("d-main"), { budget: 0 })).toHaveLength(1);
  });
  it("les tares ne rendent jamais plus de six points, et il y en a quatre au plus", () => {
    expect(budgetRestant(dons, cles("t-verre", "t-lent", "t-boite"))).toBe(9);
    expect(refus(cles("t-verre", "t-lent", "t-boite", "t-nuit", "t-un"))).toEqual(["4 tares au plus : il y en a 5."]);
  });
  it("cinq dons au plus, chacun une fois, et pas avec son contraire", () => {
    expect(refus(cles("d-main", "d-main"))).toContain("« Mains » ne se prend qu'une fois.");
    expect(refus(cles("d-roc", "t-verre"))).toEqual(["« Roc » et « Verre » ne vont pas ensemble."]);
    expect(refus(cles("t-verre"), { recus: cles("d-roc") })).toEqual(["« Roc » et « Verre » ne vont pas ensemble."]);
    expect(refus(cles("d-tout", "d-main", "d-ame", "d-roc", "d-touche", "d-main", "t-lent"), { budget: 6 })).toContain("5 dons au plus : il y en a 6.");
  });
  it("ce que le sort donne ne s'achète pas ; un choix dit sur quoi il porte", () => {
    expect(refus([{ key: "d-rare", of: "t-fer" }])).toEqual(["« Éclat » ne s'achète pas : c'est le sort qui le donne."]);
    expect(refus(cles("d-sang"))).toEqual(["« Sang » demande de nommer une compétence."]);
    expect(refus([{ key: "d-sang", of: "t-fer" }])).toEqual(["« Sang » ne porte pas sur ce choix."]);
    expect(refus([{ key: "d-sang", of: "t-feu" }])).toEqual([]);
  });
  it("un don de lignée ne s'invente pas quand on connaît les deux parents ; celui de l'espèce ne se paie pas", () => {
    const sang = { key: "d-sang", of: "t-feu" };
    expect(refus([sang], { parents: [[], []] })).toEqual(["« Sang » vient du sang, et aucun des deux parents ne le porte."]);
    expect(refus([sang], { parents: [[], [sang]] })).toEqual([]);
    expect(refus(cles("d-main"), { recus: cles("d-main") })).toEqual(["« Mains » vient déjà de naissance : inutile de le payer."]);
  });
});

describe("le sang et le sort", () => {
  const enfants = Array.from({ length: 400 }, (_, i) => `enfant-${i}`);
  it("un don de lignée passe une fois sur deux, toujours pareil pour la même personne ; les autres ne passent pas", () => {
    const parent = [{ key: "d-sang", of: "t-feu" }, { key: "d-main" }];
    const recus = enfants.map((id) => donsDeLignee(dons, id, [parent, []]));
    expect(recus).toEqual(enfants.map((id) => donsDeLignee(dons, id, [parent, []])));
    const n = recus.filter((r) => r.length > 0).length;
    expect(n).toBeGreaterThan(160);
    expect(n).toBeLessThan(240);
    expect(recus.flat().every((d) => d.key === "d-sang" && d.of === "t-feu")).toBe(true);
  });
  it("une personne sur dix mille naît avec le don du sort, sur la compétence où elle penche", () => {
    const elues = Array.from({ length: 100_000 }, (_, i) => donsDuSort(dons, competences, `personne-${i}`, "t-fer")).filter((d) => d.length > 0);
    expect(elues.length).toBeGreaterThan(2);
    expect(elues.length).toBeLessThan(25);
    expect(elues[0]).toEqual([{ key: "d-rare", of: "t-fer" }]);
  });
});

describe("ce que change un don", () => {
  it("un don ne donne aucun niveau : il change ce que valent les heures ; le meilleur et le pire comptent, une fois chacun", () => {
    expect(pratiqueSousDons(portes({ key: "d-main" }), metier)).toEqual({ facteur: 1.5 });
    expect(pratiqueSousDons(portes({ key: "d-main" }), { key: "t-prix", family: "parole" })).toEqual({});
    expect(pratiqueSousDons(portes({ key: "d-main" }, { key: "d-tout" }), metier).facteur).toBe(1.5);
    expect(pratiqueSousDons(portes({ key: "d-main" }, { key: "t-lent" }), metier).facteur).toBe(1.125);
    expect(pratiqueSousDons(portes({ key: "d-rare", of: "t-fer" }), metier).facteur).toBe(2);
    expect(pratiqueSousDons(portes({ key: "d-rare", of: "t-feu" }), metier)).toEqual({});
  });
  it("une leçon, un entraînement seul et une journée se comptent selon la personne", () => {
    const lecon = { competence: { key: "t-fer" }, heures: 8, jour: "1", sources: [{ kind: "teacher" as const, level: 12 }] };
    expect(crediter({ hours: {} }, { ...lecon, dons: pratiqueSousDons(portes({ key: "d-ame" }), metier) }).credite).toBe(20);
    expect(crediter({ hours: {} }, { ...lecon, dons: pratiqueSousDons(portes({ key: "t-nuit" }), metier) }).credite).toBe(12);
    const seule = { competence: { key: "t-fer" }, heures: 8, jour: "1", sources: [{ kind: "alone" as const }] };
    expect(crediter({ hours: { "t-fer": heuresPour(6) } }, seule).credite).toBe(0);
    expect(crediter({ hours: { "t-fer": heuresPour(6) } }, { ...seule, dons: pratiqueSousDons(portes({ key: "d-ame" }), metier) }).credite).toBe(8);
  });
  it("une tare plafonne une compétence, à l'étude comme au jet ; un don relève ce que vaut une voisine", () => {
    const saut = { key: "t-saut", family: "corps" };
    const seche = { competence: { key: "t-saut" }, heures: 8, jour: "1", sources: [{ kind: "stake" as const }], dons: pratiqueSousDons(portes({ key: "t-boite" }), saut) };
    expect(crediter({ hours: { "t-saut": heuresPour(5) } }, seche).credite).toBe(0);
    const lit = (...l: string[]) => lecteurDeCompetences(competences, { "t-saut": heuresPour(9), "t-fer": heuresPour(8) }, lectureSousDons(portes(...cles(...l))));
    expect(lit("t-boite").lire("t-saut").level).toBe(5);
    expect(lit().lire("t-pain")).toMatchObject({ level: 4, borrowed: true });
    expect(lit("d-touche").lire("t-pain")).toMatchObject({ level: 6, borrowed: true });
  });
  it("un point de vie de plus par niveau de Vigueur, dit sur la fiche", () => {
    const fiche = (...l: string[]) =>
      characterSheet({ species: "", classes: [], abilities: { assigned: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, featureKeys: [], heures: { "t-corps": heuresPour(5), "t-passe": heuresPour(8) } }, { classes: {}, features: {}, competences, dons: portes(...cles(...l)) }, [], []);
    expect(fiche().hitPoints.max).toBe(40);
    expect(fiche("d-roc").hitPoints).toMatchObject({ max: 45, sources: [{ label: "Base" }, { label: "Corps d'essai", value: 30 }, { label: "Roc", value: 5 }] });
    expect(fiche("t-verre").hitPoints.max).toBe(35);
  });
  it("la longévité, et une clé que le ruleset ne connaît plus", () => {
    const longue = [{ don: { key: "x", name: "X", kind: "gift" as const, cost: 2, lifespan: 1.25 } }];
    expect(longeviteSousDons(80, longue)).toBe(100);
    expect(donsPortes(dons, cles("perdu", "d-main", "d-main"))).toHaveLength(1);
  });
});
