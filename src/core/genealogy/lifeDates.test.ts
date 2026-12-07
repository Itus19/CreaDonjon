import { describe, expect, it } from "vitest";
import { lifeDatesFromCharacter, ageWithDeath } from "./lifeDates";
import type { GameDate } from "../calendar/types";

function date(year: number, month: number | null = null, day: number | null = null): GameDate {
  return { year, month, day, precision: day !== null ? "day" : month !== null ? "month" : "year", end: null, label: null };
}

describe("dates de vie lues dans le bloc character (V3.1-74)", () => {
  it("naissance et mort", () => {
    expect(lifeDatesFromCharacter({ birth: date(1420), death: date(1478) })).toEqual({ birth: date(1420), death: date(1478) });
  });

  it("une fiche sans date n'en invente aucune", () => {
    expect(lifeDatesFromCharacter({ age: 40 })).toEqual({});
    expect(lifeDatesFromCharacter(undefined)).toEqual({});
  });

  it("une date mal formée est ignorée, l'autre reste", () => {
    expect(lifeDatesFromCharacter({ birth: { year: "x" }, death: date(1478) })).toEqual({ death: date(1478) });
  });
});

describe("l'âge s'arrête à la mort (V3.1-74)", () => {
  const today = date(1500, 1, 1);
  it("vivant : âge à la date du jour", () => {
    expect(ageWithDeath(date(1420, 3, 1), today, undefined)).toBe(79);
  });
  it("défunt : âge au jour de la mort, quelle que soit la date du jour", () => {
    expect(ageWithDeath(date(1420, 3, 1), today, date(1478, 6, 1))).toBe(58);
  });
  it("sans naissance, ou sans date du jour pour un vivant : pas d'âge", () => {
    expect(ageWithDeath(undefined, today, date(1478))).toBeUndefined();
    expect(ageWithDeath(date(1420), null, undefined)).toBeUndefined();
  });
  it("défunt sans date du jour réglée : l'âge se calcule quand même", () => {
    expect(ageWithDeath(date(1420), null, date(1478))).toBe(58);
  });
});

describe("V3.2-137 — l'âge d'une fiche, pour les garde-fous du récit", () => {
  it("la naissance à la date du jour, sinon l'ancien champ age", async () => {
    const { ageFromCharacter } = await import("./lifeDates");
    expect(ageFromCharacter({ age: 30 }, null)).toBe(30);
    expect(ageFromCharacter({ birth: date(1400, 3, 1) }, date(1425, 5, 1))).toBe(25);
    expect(ageFromCharacter({ birth: date(1400, 3, 1), death: date(1410, 1, 1) }, date(1425, 5, 1))).toBe(9);
  });

  it("V3.2-183 — une naissance datable l'emporte sur l'ancien champ, qui reste le repli", async () => {
    const { ageFromCharacter } = await import("./lifeDates");
    expect(ageFromCharacter({ age: 30, birth: date(1400, 3, 1) }, date(1425, 5, 1))).toBe(25);
    expect(ageFromCharacter({ age: 30, birth: date(1400, 3, 1) }, null)).toBe(30);
  });

  it("sans date du jour ni âge, rien n'est inventé", async () => {
    const { ageFromCharacter } = await import("./lifeDates");
    expect(ageFromCharacter({ birth: date(1400, 3, 1) }, null)).toBeNull();
    expect(ageFromCharacter(null, date(1425))).toBeNull();
  });
});
