import { describe, expect, it } from "vitest";
import { lecteurDeCompetences } from "./competences";
import { composer, zComposition } from "./composer";
import { MAGIE_D_ESSAI as JEU } from "./magieEssai";
import { heuresPour } from "./pratique";
import { affinage, cleDeRecette, ddDuCout, etudierUnSort, heuresDesRecettes, nombresDeLaRecette, prixDuSort, recetteDuSort } from "./recettes";

/** V5-32 — une recette : ce qu'elle coûte, ce que l'étude y change. */
const lecteur = (niveaux: Record<string, number>) => lecteurDeCompetences(JEU, Object.fromEntries(Object.entries(niveaux).map(([k, n]) => [k, heuresPour(n)])));
const BOULE = { cle: "boule", casting: { level: 3, school: "Evocation", recipe: { cost: 5, skills: ["i-harm", "e-feu"] } } };

describe("ce que demande un sort", () => {
  it("une composition porte son coût et ses compétences, l'intention d'abord", () => {
    const r = composer(JEU, zComposition.parse({ intention: "i-harm", elements: ["e-feu"], pouvoir: "damage", tranches: 4, zone: { forme: "sphere", taille: 6 } }), "Boule");
    expect(r.ok && r.sort.casting.recipe).toEqual(BOULE.casting.recipe);
  });
  it("un sort que rien ne range coûte son niveau, sur la compétence qui canalise", () => {
    expect(recetteDuSort(JEU, { cle: "inconnu", casting: { level: 3, school: "Divination" } })).toEqual({ cost: 5, skills: ["c-puits"] });
  });
  it("le DD suit l'élément le plus faible, l'attaque l'intention", () => {
    expect(nombresDeLaRecette(lecteur({ "i-harm": 4, "e-feu": 6, "e-eau": 2 }), ["i-harm", "e-feu", "e-eau"])).toMatchObject({ saveDc: 10, attackBonus: 4 });
    expect(nombresDeLaRecette(lecteur({}), [])).toEqual({ saveDc: 8, attackBonus: 0 });
  });
  it("libre jusqu'au plafond, forcé au-dessus, refusé trop loin", () => {
    const prix = (n: number, heures = 0) => prixDuSort(JEU, lecteur({ "i-harm": 9, "e-feu": n }), BOULE, heures);
    expect(prix(5)).toMatchObject({ points: 5, effort: { geste: "libre" } });
    expect(prix(3)).toMatchObject({ points: 5, effort: { geste: "forcer", de: 2, dd: 15 } });
    expect(prix(0).effort.geste).toBe("forcer");
    // Affiné de deux points, le même sort passe sous un plafond de trois.
    expect(prix(3, 180)).toMatchObject({ cout: 3, points: 3, effort: { geste: "libre" } });
  });
});

describe("l'étude", () => {
  it("les seuils suivent le coût", () => {
    expect([59, 60, 179, 180].map((h) => affinage(5, h))).toEqual([0, 1, 1, 2]);
    expect(ddDuCout(5)).toBe(15);
    expect(heuresDesRecettes({ [cleDeRecette("boule")]: 20, "i-harm": 5 })).toEqual({ boule: 20 });
  });
  const etudier = (p: Partial<Parameters<typeof etudierUnSort>[0]>) => etudierUnSort({ pratique: undefined, sort: "boule", cout: 5, source: { kind: "alone" }, jours: 1, depuis: 3, connu: true, ...p });
  it("une personne qui le sait l'enseigne deux fois plus vite, un parchemin une fois et demie, et rien ne s'apprend sans source", () => {
    expect(etudier({ connu: false, source: { kind: "teacher", heures: 20 }, jours: 9 })).toMatchObject({ jours: 2, heures: 20, appris: true, epuise: true });
    expect(etudier({ connu: false, source: { kind: "scroll" }, jours: 1 })).toMatchObject({ heures: 12, appris: false });
    expect(etudier({ connu: false })).toMatchObject({ jours: 0, heures: 0, appris: false });
  });
  it("qui le sait l'affine d'un point, puis de deux, et s'arrête là", () => {
    expect(etudier({ jours: 5 })).toMatchObject({ jours: 5, heures: 40, avant: 0, apres: 1 });
    expect(etudier({ jours: 90 })).toMatchObject({ jours: 20, heures: 160, apres: 2, epuise: true });
  });
  it("la journée est commune à toutes les compétences", () => {
    const r = etudier({ pratique: { hours: { "i-harm": 9 }, day: { key: "scene:3", hours: 6 } } });
    expect(r.heures).toBe(2);
    expect(r.pratique).toMatchObject({ hours: { "i-harm": 9, [cleDeRecette("boule")]: 22 }, day: { key: "scene:3", hours: 8 } });
  });
});
