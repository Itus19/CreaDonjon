import { describe, expect, it } from "vitest";
import { zCharacterBlockData } from "./character";

describe("zCharacterBlockData", () => {
  const valid = {
    __v: 1 as const,
    species: { kind: "rule" as const, key: "orc" },
    background: { kind: "rule" as const, key: "soldier" },
    classes: [{ class: { kind: "rule" as const, key: "fighter" }, level: 1, subclass: null, hp_rolls: [] as number[] }],
    abilities: {
      method: "standard_array" as const,
      base: { str: 15, dex: 14, con: 15, int: 12, wis: 10, cha: 8 },
    },
    choices: { "fighter.l1.skills": ["athletics", "intimidation"] },
    hp_method: "fixed" as const,
    portrait_asset_id: null,
  };

  it("valide un build complet", () => {
    expect(zCharacterBlockData.parse(valid)).toEqual(valid);
  });

  it("V4-58 : relit un gnome d'avant les fiches de lignage dans la nouvelle forme (sauvegarde en fichier comprise)", () => {
    const ancien = { ...valid, species: { kind: "rule" as const, key: "gnome" }, choices: { "gnomish-lineage.lineage": ["rock-gnome"], "gnomish-lineage.ability": ["int"] } };
    const lu = zCharacterBlockData.parse(ancien);
    expect(lu.species).toEqual({ kind: "rule", key: "gnomish-lineage-rock-gnome" });
    expect(lu.choices).toEqual({ "gnomish-lineage-rock-gnome.ability": ["int"] });
  });

  it("accepte espece/historique absents (creation en cours)", () => {
    expect(() => zCharacterBlockData.parse({ ...valid, species: null, background: null })).not.toThrow();
  });

  it("rejette une valeur derivee glissee par erreur (.strict())", () => {
    expect(() => zCharacterBlockData.parse({ ...valid, ac: 18 })).toThrow();
  });

  it("rejette un niveau de classe invalide (>= 1 requis)", () => {
    expect(() => zCharacterBlockData.parse({ ...valid, classes: [{ class: { kind: "rule", key: "fighter" }, level: 0, subclass: null }] })).toThrow();
  });

  it("valide un bloc anterieur a V1-C4, sans gender ni pronouns", () => {
    expect(zCharacterBlockData.parse(valid)).toEqual(valid);
  });

  it("accepte les quatre valeurs de genre enumerees", () => {
    for (const gender of ["feminine", "masculine", "neutral", "unspecified"] as const) {
      expect(() => zCharacterBlockData.parse({ ...valid, gender })).not.toThrow();
    }
  });

  it("accepte un genre personnalise", () => {
    const withCustom = { ...valid, gender: { custom: "androgyne" } };
    expect(zCharacterBlockData.parse(withCustom)).toEqual(withCustom);
  });

  it("distingue unspecified de neutral (deux etats, jamais fusionnes)", () => {
    const unspecified = zCharacterBlockData.parse({ ...valid, gender: "unspecified" });
    const neutral = zCharacterBlockData.parse({ ...valid, gender: "neutral" });
    expect(unspecified.gender).not.toEqual(neutral.gender);
  });

  it("V3.1-193 : un ancien texte de pronoms se relit comme saisie libre ; la forme nouvelle passe telle quelle", () => {
    expect(zCharacterBlockData.parse({ ...valid, pronouns: "iel" }).pronouns).toEqual({ sets: [], custom: "iel" });
    expect(zCharacterBlockData.parse({ ...valid, pronouns: { sets: ["he", "she"] } }).pronouns).toEqual({ sets: ["he", "she"] });
  });

  it("rejette une valeur de genre hors enumeration", () => {
    expect(() => zCharacterBlockData.parse({ ...valid, gender: "other" })).toThrow();
  });

  it("valide un bloc anterieur a V3-Z1, sans age", () => {
    const parsed = zCharacterBlockData.parse(valid);
    expect(parsed).toEqual(valid);
    expect("age" in parsed).toBe(false);
  });

  it("accepte un age entier, zero compris", () => {
    expect(zCharacterBlockData.parse({ ...valid, age: 127 }).age).toBe(127);
    expect(zCharacterBlockData.parse({ ...valid, age: 0 }).age).toBe(0);
  });

  it("rejette un age negatif, decimal ou ecrit en texte", () => {
    expect(() => zCharacterBlockData.parse({ ...valid, age: -1 })).toThrow();
    expect(() => zCharacterBlockData.parse({ ...valid, age: 12.5 })).toThrow();
    expect(() => zCharacterBlockData.parse({ ...valid, age: "d'âge mûr" })).toThrow();
  });

  it("relit une fiche ancienne qui n'a que `age` (ni prenom, ni nom, ni naissance)", () => {
    const parsed = zCharacterBlockData.parse({ ...valid, age: 121 });
    expect(parsed.age).toBe(121);
    expect(parsed.birth).toBeUndefined();
    expect(parsed.given_name).toBeUndefined();
    expect(parsed.family_name).toBeUndefined();
  });

  it("accepte prenom, nom et une naissance en date de jeu", () => {
    const birth = { year: 1370, month: 10, day: 3, precision: "day" as const };
    const parsed = zCharacterBlockData.parse({ ...valid, given_name: "Mira", family_name: "Vance", birth });
    expect(parsed.given_name).toBe("Mira");
    expect(parsed.birth).toMatchObject({ year: 1370, month: 10, day: 3, end: null, label: null });
  });

  it("rejette une naissance mal formee", () => {
    expect(() => zCharacterBlockData.parse({ ...valid, birth: { year: "1370" } })).toThrow();
  });
});
