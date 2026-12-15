import { describe, expect, it } from "vitest";
import { characterSheet, rollBonus, type CharacterBuild, type ResolvedRuleset } from "./sheet";
import { appliquerLEpuisement, epuisementDesEtats, etatsAvecEpuisement, malusDEpuisement, marqueDEpuisement, sansMarqueDEpuisement } from "./epuisement";
import { conditionLabel, vitesseRalentie } from "./weaponMastery";
import { deathSaveRules } from "./deathSaves";
import { resoudreJetPnj } from "./npcRolls";

const FIGHTER = { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: ["str", "con"] as const };
const build: CharacterBuild = {
  species: "human",
  classes: [{ key: "fighter", level: 1 }],
  abilities: { assigned: { str: 16, dex: 14, con: 12, int: 10, wis: 12, cha: 8 } },
  featureKeys: [],
};
const ruleset: ResolvedRuleset = { classes: { fighter: FIGHTER }, features: {} };
const base = characterSheet(build, ruleset, [], []);

describe("Épuisement (règles 2024) : -2 par niveau aux tests d20, -5 pieds par niveau à la Vitesse", () => {
  it("niveau 0 : la fiche ne change pas", () => {
    expect(appliquerLEpuisement(base, 0)).toBe(base);
  });

  it("niveau 2 : sauvegardes, tests de caractéristique, compétences et initiative perdent 4, et disent pourquoi", () => {
    const f = appliquerLEpuisement(base, 2);
    expect(f.savingThrows.str.mod).toBe(base.savingThrows.str.mod - 4);
    expect(f.abilityChecks.dex.mod).toBe(base.abilityChecks.dex.mod - 4);
    expect(f.skills.athletics.mod).toBe(base.skills.athletics.mod - 4);
    expect(f.initiative.mod).toBe(base.initiative.mod - 4);
    expect(f.savingThrows.str.sources.at(-1)).toEqual({ label: "Épuisement 2", value: -4 });
  });

  it("niveau 2 : les jets d'attaque perdent 4, pas les dégâts", () => {
    const f = appliquerLEpuisement(base, 2);
    expect(rollBonus(f, { roll: "attack", kind: "weapon" }).value).toBe(rollBonus(base, { roll: "attack", kind: "weapon" }).value - 4);
    expect(rollBonus(f, { roll: "damage", kind: "weapon" }).value).toBe(rollBonus(base, { roll: "damage", kind: "weapon" }).value);
  });

  it("niveau 3 : la Vitesse perd 15 pieds, jamais sous 0 ; les scores passifs ne sont pas des tests d20", () => {
    const f = appliquerLEpuisement(base, 3);
    expect(f.speed.value).toBe(base.speed.value - 15);
    expect(appliquerLEpuisement(base, 6).speed.value).toBe(0);
    expect(f.passives.perception.value).toBe(base.passives.perception.value);
  });

  it("le malus se lit seul (PNJ) : 0 à 0, -2 par niveau, borné à 6", () => {
    expect(malusDEpuisement(0)).toBe(0);
    expect(malusDEpuisement(3)).toBe(-6);
    expect(malusDEpuisement(9)).toBe(-12);
  });
});

describe("Épuisement d'un PNJ : la marque de sa ligne", () => {
  it("se pose de 1 à 6, rien à 0, et se relit parmi les autres états", () => {
    expect(marqueDEpuisement(0)).toBeNull();
    expect(marqueDEpuisement(2)).toBe("epuisement:2");
    expect(marqueDEpuisement(8)).toBe("epuisement:6");
    expect(epuisementDesEtats(["poisoned", "epuisement:3"])).toBe(3);
    expect(epuisementDesEtats(["poisoned"])).toBe(0);
    expect(epuisementDesEtats(null)).toBe(0);
  });
});

describe("Épuisement : le jet contre la mort et les tests d'un PNJ", () => {
  it("la fiche épuisée retranche au jet contre la mort", () => {
    expect(deathSaveRules(appliquerLEpuisement(base, 3).rollModifiers).bonus).toBe(-6);
    expect(deathSaveRules(base.rollModifiers).bonus).toBe(0);
  });
  it("un test de PNJ lit la marque de sa ligne", () => {
    const de = { nextInt: () => 11 }; // un 12 naturel
    expect(resoudreJetPnj(2, 14, de, null, ["epuisement:1"])).toMatchObject({ naturel: 12, total: 12, reussi: false });
    expect(resoudreJetPnj(2, 14, de, null, [])).toMatchObject({ total: 14, reussi: true });
  });
});

describe("Épuisement d'un PNJ : sa Vitesse", () => {
  it("perd 1,5 m par niveau, jamais sous 0", () => {
    expect(vitesseRalentie(9, ["epuisement:2"])).toBe(6);
    expect(vitesseRalentie(9, ["epuisement:6"])).toBe(0);
  });
});

describe("Épuisement d'un PNJ corrigé par le MJ", () => {
  it("remplace la marque, l'ôte à 0, et ne touche pas aux autres états", () => {
    expect(etatsAvecEpuisement(["poisoned", "epuisement:1"], 3)).toEqual(["poisoned", "epuisement:3"]);
    expect(etatsAvecEpuisement(["epuisement:2"], 0)).toEqual([]);
    expect(sansMarqueDEpuisement(["prone", "epuisement:2"])).toEqual(["prone"]);
    expect(conditionLabel("epuisement:2")).toBe("Épuisement 2");
  });
});
