import { describe, expect, it } from "vitest";
import { competenceApprise, lecteurDeCompetences, pratiquer, type CatalogueDeCompetences } from "./competences";
import { heuresPour } from "./pratique";
import { zSkillBlockData } from "../schemas/rule-blocks/blocks";

// Des compétences inventées pour les tests : les vraies listes sont des données du ruleset de l'auteur.
const JEU: CatalogueDeCompetences = [
  { key: "t-corps", name: "Corps d'essai", family: "fond", core: "vigor" },
  { key: "t-vif", name: "Vif d'essai", family: "fond", core: "reflexes" },
  { key: "t-nage", name: "Nage", family: "corps", trains: "vigor", checks: ["athletics"], book_max: 3 },
  { key: "t-course", name: "Course", family: "corps", trains: "vigor", checks: ["athletics"] },
  { key: "t-hache", name: "Haches", family: "armes", weapons: ["handaxe"] },
  { key: "t-poing", name: "Poings", family: "mains", roles: ["unarmed"] },
];
const avec = (niveaux: Record<string, number>) => lecteurDeCompetences(JEU, Object.fromEntries(Object.entries(niveaux).map(([k, n]) => [k, heuresPour(n)])));

describe("la compétence voisine (§2.3)", () => {
  it("sans Nage mais avec Course 8, on nage à +4", () => {
    expect(avec({ "t-course": 8 }).lire("t-nage")).toEqual({ key: "t-nage", name: "Course", level: 4, borrowed: true });
  });
  it("arrondit en dessous, et ne prend rien hors de la famille", () => {
    expect(avec({ "t-course": 7 }).lire("t-nage").level).toBe(3);
    expect(avec({ "t-hache": 9 }).lire("t-nage").level).toBe(0);
  });
  it("une compétence pratiquée, même peu, parle pour elle-même", () => {
    expect(avec({ "t-course": 8, "t-nage": 1 }).lire("t-nage")).toMatchObject({ level: 1, borrowed: false });
  });
  it("une compétence de fond ne s'emprunte pas", () => {
    expect(avec({ "t-vif": 8 }).fond("vigor").level).toBe(0);
  });
});

describe("ce qui répond à un jet", () => {
  it("un test du SRD prend la meilleure compétence qui le couvre", () => {
    expect(avec({ "t-course": 8, "t-nage": 2 }).test("athletics")).toMatchObject({ key: "t-course", level: 8 });
    expect(avec({ "t-course": 8 }).test("arcana").level).toBe(0);
  });
  it("une arme se lit par son groupe, les mains nues par leur compétence", () => {
    const l = avec({ "t-hache": 5, "t-poing": 3 });
    expect([l.arme("handaxe").level, l.arme(null).level, l.arme("longbow").level]).toEqual([5, 3, 0]);
  });
});

describe("pratiquer", () => {
  const geste = { heures: 1, jour: "1", sources: [{ kind: "stake" as const }] };
  it("crédite la compétence et la compétence de fond que sa fiche désigne", () => {
    expect(pratiquer(JEU, undefined, { ...geste, key: "t-nage" })?.hours).toEqual({ "t-nage": 1, "t-corps": 0.25 });
    expect(competenceApprise(JEU, "t-nage")).toEqual({ key: "t-nage", trains: "t-corps", bookMax: 3 });
  });
  it("avec un ruleset à classes, rien ne change", () => {
    expect(pratiquer(undefined, undefined, { ...geste, key: "t-nage" })).toBeNull();
  });
  it("une compétence inconnue du ruleset ne s'invente pas", () => {
    expect(pratiquer(JEU, undefined, { ...geste, key: "t-autre" })).toBeNull();
  });
});

describe("la fiche d'une compétence", () => {
  it("n'accepte qu'un fond et des tests connus", () => {
    expect(zSkillBlockData.safeParse({ family: "corps", trains: "vigor", checks: ["athletics"] }).success).toBe(true);
    expect(zSkillBlockData.safeParse({ family: "corps", trains: "force" }).success).toBe(false);
    expect(zSkillBlockData.safeParse({ family: "corps", checks: ["natation"] }).success).toBe(false);
  });
});
