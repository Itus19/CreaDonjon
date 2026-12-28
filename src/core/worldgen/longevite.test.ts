import { describe, expect, it } from "vitest";
import { ageAdulte, anneesDeVie, aPuVoir, cleDEspeceDeLaLangue, facteurDeVie, regneMaximal, rythmeDeLaMemoire, rythmeDesNaissances } from "./longevite";

describe("la longévité lue sur la fiche de l'espèce (V4-41)", () => {
  it("lit le plus grand nombre d'années du texte", () => {
    expect(anneesDeVie("Environ 750 ans")).toBe(750);
    expect(anneesDeVie("Jusqu'à 160 ans")).toBe(160);
    expect(anneesDeVie("de 3 à 5 siècles")).toBe(500);
    expect(anneesDeVie("1\u202f200 ans")).toBe(1_200);
    expect(anneesDeVie("un millénaire")).toBeNull();
    expect(anneesDeVie("2 millénaires")).toBe(2_000);
    expect(anneesDeVie("Très longue")).toBeNull();
    expect(anneesDeVie(undefined)).toBeNull();
  });

  it("l'âge adulte vient de la fiche, sinon d'un cinquième de la vie", () => {
    expect(ageAdulte(90)).toBe(18);
    expect(ageAdulte(750, 100)).toBe(100);
  });

  it("sans espèce, rien ne change ; une vie longue fait peu d'enfants et une longue mémoire", () => {
    expect(facteurDeVie(null)).toBe(1);
    expect(rythmeDesNaissances(1)).toBe(1);
    expect(rythmeDeLaMemoire(1)).toBe(1);
    const elfe = facteurDeVie({ lifespan: 750 });
    expect(rythmeDesNaissances(elfe)).toBeLessThan(0.3);
    expect(rythmeDeLaMemoire(elfe)).toBeLessThan(0.4);
    expect(rythmeDesNaissances(facteurDeVie({ lifespan: 80 }))).toBeGreaterThan(1);
  });

  it("un règne va au plus de l'âge adulte à la fin de la vie", () => {
    expect(regneMaximal(null)).toBe(72);
    expect(regneMaximal({ key: "elf", name: "Elfe", lifespan: 750, adult: 100 })).toBe(650);
  });

  it("on n'a vu que ce qui est arrivé de son vivant, passé la petite enfance", () => {
    expect(aPuVoir(400, 407, 1_000)).toBe(false);
    expect(aPuVoir(400, 408, 1_000)).toBe(true);
    expect(aPuVoir(400, 1_001, 1_000)).toBe(false);
  });

  it("reconnaît les bases de noms d'Azgaar qui disent une espèce", () => {
    expect(["Elven", "Dark Elven", "Dwarven", "Orc", "Giant", "Draconic", "Norse", "Forcian", null].map(cleDEspeceDeLaLangue)).toEqual(["elf", "elf", "dwarf", "orc", "goliath", "dragonborn", null, null, null]);
  });
});
