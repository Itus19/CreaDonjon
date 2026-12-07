import { describe, expect, it } from "vitest";
import type { CharacterBlockData } from "@/src/core/schemas/blocks/character";
import type { GameDate } from "@/src/core/calendar/types";
import { ageAffiche, patchAge, patchAnneeNaissance, patchJourMois } from "./naissance";

function jour(year: number, month: number, day: number): GameDate {
  return { year, month, day, precision: "day", end: null, label: null };
}
function an(year: number): GameDate {
  return { year, month: null, day: null, precision: "year", end: null, label: null };
}
// Seuls les champs de naissance comptent ici ; le reste du bloc n'est pas lu.
const fiche = (champs: Partial<CharacterBlockData>) => champs as CharacterBlockData;
const AUJOURDHUI = jour(1492, 5, 10);

describe("V3.2-183 — l'âge écrit l'année de naissance, et inversement", () => {
  it("saisir l'âge écrit l'année d'après la date du jour, sans inventer de jour ni de mois", () => {
    expect(patchAge(fiche({}), 25, AUJOURDHUI)).toEqual({ birth: an(1467), age: undefined });
  });

  it("l'âge saisi garde un anniversaire déjà connu, et en tient compte", () => {
    const nePlusTard = fiche({ birth: jour(1460, 8, 3) });
    expect(patchAge(nePlusTard, 25, AUJOURDHUI)).toEqual({ birth: jour(1466, 8, 3), age: undefined });
  });

  it("saisir l'année recalcule l'âge affiché", () => {
    const patch = patchAnneeNaissance(fiche({}), "1470", AUJOURDHUI);
    expect(patch).toEqual({ birth: an(1470), age: undefined });
    expect(ageAffiche(fiche({ ...patch }), AUJOURDHUI)).toBe(22);
  });

  it("vider l'âge efface la naissance ; vider l'année aussi ; une année non entière ne s'écrit pas", () => {
    expect(patchAge(fiche({ birth: an(1470) }), undefined, AUJOURDHUI)).toEqual({ birth: undefined, age: undefined });
    expect(patchAnneeNaissance(fiche({ birth: an(1470) }), " ", AUJOURDHUI)).toEqual({ birth: undefined });
    expect(patchAnneeNaissance(fiche({}), "14.5", AUJOURDHUI)).toBeNull();
  });

  it("choisir un mois garde l'âge et décale l'année si l'anniversaire n'est pas encore passé", () => {
    const f = fiche({ birth: an(1467) });
    expect(ageAffiche(f, AUJOURDHUI)).toBe(25);
    expect(patchJourMois(f, 8, 1, AUJOURDHUI)).toEqual({ birth: jour(1466, 8, 1), age: undefined });
    expect(patchJourMois(fiche({}), 8, 1, AUJOURDHUI)).toBeNull();
  });
});

describe("V3.2-183 — sans date du jour réglée", () => {
  it("l'âge saisi se garde dans l'ancien champ, et s'affiche", () => {
    expect(patchAge(fiche({}), 30, null)).toEqual({ age: 30 });
    expect(ageAffiche(fiche({ age: 30 }), null)).toBe(30);
  });

  it("l'année se saisit à part, sans effacer l'âge saisi", () => {
    expect(patchAnneeNaissance(fiche({ age: 30 }), "1460", null)).toEqual({ birth: an(1460) });
    expect(ageAffiche(fiche({ age: 30, birth: an(1460) }), null)).toBe(30);
  });

  it("une fois la date du jour réglée, la naissance l'emporte sur l'ancien champ", () => {
    expect(ageAffiche(fiche({ age: 30, birth: an(1460) }), AUJOURDHUI)).toBe(32);
  });
});
