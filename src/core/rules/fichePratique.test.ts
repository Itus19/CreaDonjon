import { describe, expect, it } from "vitest";
import { fichesDesCompetences, lecteurDeCompetences, type CatalogueDeCompetences } from "./competences";
import { caracteristiqueDeLaCompetence, jetDeLaCompetence, MEME_FOND, pratiqueVue, sommeDesNiveaux, versLeSuivant } from "./fichePratique";
import { heuresPour, noterLesHeures, provenance, type PratiqueGardee } from "./pratique";

const JEU: CatalogueDeCompetences = [
  { key: "t-fond", name: "Élan", family: "fond", core: "power" },
  { key: "t-nage", name: "Brasse", family: "corps", trains: "power", checks: ["athletics"] },
  { key: "t-mur", name: "Paroi", family: "corps", trains: "power", checks: ["athletics"] },
  { key: "t-four", name: "Fournil", family: "metiers" },
  { key: "t-lame", name: "Lames", family: "armes", weapons: ["dagger"], techniques: [{ feature: "coup-a", tiers: [{ level: 2, class_level: 1 }, { level: 6, class_level: 5 }] }, { feature: "coup-b", tiers: [{ level: 4, class_level: 3 }] }] },
];
const vue = (hours: Record<string, number>, plus: Partial<PratiqueGardee> = {}) => {
  const lecteur = lecteurDeCompetences(JEU, hours);
  return pratiqueVue({ catalogue: JEU, lecteur, fiches: fichesDesCompetences(JEU, lecteur), pratique: { hours, ...plus }, heures: hours, dons: [], nomDeLaLangue: (c) => `langue ${c}` });
};

describe("la fiche sans classe (V5-27)", () => {
  it("compte les heures depuis le niveau atteint, pas depuis zéro", () => {
    expect(versLeSuivant(0)).toEqual({ level: 0, faites: 0, aFaire: Math.round(heuresPour(1) * 10) / 10 });
    const v = versLeSuivant(heuresPour(3) + 5);
    expect(v.level).toBe(3);
    expect(v.faites).toBeCloseTo(5, 1);
    expect(v.aFaire).toBeCloseTo(heuresPour(4) - heuresPour(3), 1);
  });

  it("range par famille ce qui a été pratiqué, et met de côté le reste avec ce que prête une voisine", () => {
    const v = vue({ "t-nage": heuresPour(4), "t-four": 3, "language:sel": heuresPour(2) });
    expect(v.familles.map((f) => [f.key, f.competences.map((c) => [c.name, c.level])])).toEqual([["corps", [["Brasse", 4]]], ["metiers", [["Fournil", 0]]], ["langues", [["langue sel", 2]]]]);
    expect(v.dormantes.map((d) => [d.key, d.roll, d.voisine])).toEqual([["t-fond", 0, null], ["t-mur", 2, "Brasse"], ["t-lame", 0, null]]);
  });

  it("montre les techniques atteintes et le prochain palier", () => {
    const lames = vue({ "t-lame": heuresPour(3) }).familles[0]!.competences[0]!;
    expect(lames.techniques).toEqual([{ key: "coup-a", level: 2 }]);
    expect(lames.prochaine).toEqual({ key: "coup-b", level: 4 });
  });

  it("dit d'où viennent les dernières heures", () => {
    const v = vue({ "t-four": 9 }, { last: [{ key: "t-four", hours: 8, from: "book", day: "a" }, { key: "t-nage", hours: 1, from: "stake", day: "a" }, { key: "t-four", hours: 1, from: "gm", day: "b" }] });
    expect(v.familles[0]!.competences[0]!.dernieres).toEqual([{ hours: 8, from: "book" }, { hours: 1, from: "gm" }]);
  });

  it("le jet : la caractéristique du fond, le test du SRD qu'elle porte vraiment, sinon son nom ; une arme n'en a pas", () => {
    const lecteur = lecteurDeCompetences(JEU, { "t-nage": heuresPour(4), "t-mur": heuresPour(1) });
    expect(JEU.map((c) => jetDeLaCompetence(c, lecteur))).toEqual([{ kind: "ability", ability: "str" }, { kind: "skill", skill: "athletics" }, { kind: "competence", key: "t-mur" }, { kind: "competence", key: "t-four" }, null]);
    expect(JEU.map(caracteristiqueDeLaCompetence)).toEqual(["str", "str", "str", "wis", "wis"]);
    expect(MEME_FOND.int).toEqual(["int", "wis", "cha"]);
  });

  it("la somme des niveaux est une simple addition", () => expect(sommeDesNiveaux([{ level: 4 }, { level: 7 }])).toBe(11));
});

describe("d'où viennent les heures", () => {
  const note = { key: "a", from: "stake" as const, day: "scene:1" };
  it("un même usage dans la journée tient sur une ligne ; rien de gagné, rien de noté", () => {
    const un = noterLesHeures(undefined, { hours: { a: 1 } }, note);
    const deux = noterLesHeures(un, { ...un, hours: { a: 2 } }, note);
    expect(deux.last).toEqual([{ ...note, hours: 2 }]);
    expect(noterLesHeures(deux, deux, note)).toBe(deux);
    expect(noterLesHeures(deux, { ...deux, hours: { a: 5 } }, { ...note, day: "scene:2" }).last).toEqual([{ ...note, day: "scene:2", hours: 3 }, { ...note, hours: 2 }]);
  });
  it("n'en garde que vingt-quatre", () => {
    let p: PratiqueGardee = { hours: {} };
    for (let i = 1; i <= 30; i++) p = noterLesHeures(p, { ...p, hours: { a: i } }, { ...note, day: `scene:${i}` });
    expect(p.last).toHaveLength(24);
    expect(p.last![0]!.day).toBe("scene:30");
  });
  it("nomme la source qui a le plus appris", () => {
    expect(provenance([{ kind: "alone" }, { kind: "book", level: 3 }])).toBe("book");
    expect(provenance([{ kind: "stake", near: true }])).toBe("near");
    expect(provenance([{ kind: "alone" }])).toBe("alone");
  });
});
