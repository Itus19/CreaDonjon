import { describe, expect, it } from "vitest";
import { characterSheet, type ActiveEffect, type CharacterBuild, type ResolvedRuleset } from "./sheet";
import { ABRI_IMPORTANT, ABRI_PARTIEL, CHATIMENT_DE_PROTECTION, MARQUE_CHATIMENT_DE_PROTECTION, abriDesModificateurs, abriLePlusFort, marqueApresActivation, nomDeLAbri } from "./abri";
import { aurasCovering, type AuraSource } from "./auras";
import { expiredMasteryMarkers, conditionLabel } from "./weaponMastery";

/**
 * V4-152 — l'abri (SRD 5.2.1 « Abri ») : partiel +2, important +5 à la CA et
 * aux sauvegardes de Dextérité, total : pas de cible. Seul le meilleur compte.
 */
describe("l'abri", () => {
  it("le meilleur abri des modificateurs `cover` : partiel, important, rien ; une valeur inconnue se range au cran du dessous", () => {
    expect(abriDesModificateurs([])).toBe(0);
    expect(abriDesModificateurs([{ target: "cover", op: "max", value: 2 }])).toBe(ABRI_PARTIEL);
    expect(abriDesModificateurs([{ target: "cover", op: "max", value: 2 }, { target: "cover", op: "max", value: 5 }])).toBe(ABRI_IMPORTANT);
    expect(abriDesModificateurs([{ target: "cover", op: "max", value: 3 }])).toBe(ABRI_PARTIEL);
    expect(abriDesModificateurs([{ target: "cover", op: "max", value: 1 }, { target: "ac", op: "add", value: 5 }])).toBe(0);
  });

  it("deux abris ne s'additionnent pas : le plus fort l'emporte, l'abri total (null) avant tout", () => {
    expect(abriLePlusFort(2, 0)).toBe(2);
    expect(abriLePlusFort(2, 5)).toBe(5);
    expect(abriLePlusFort(5, null)).toBeNull();
    expect(abriLePlusFort()).toBe(0);
  });

  it("se nomme comme dans les règles", () => {
    expect(nomDeLAbri(2)).toBe("Abri partiel");
    expect(nomDeLAbri(5)).toBe("Abri important");
    expect(nomDeLAbri(0)).toBeNull();
  });
});

describe("le Châtiment de protection (Dévotion 15)", () => {
  it("Châtiment divin, par emplacement ou sans, pose la marque chez un paladin qui a le Châtiment de protection ; rien sinon", () => {
    expect(marqueApresActivation({ ruleKey: "divine-smite", features: [CHATIMENT_DE_PROTECTION] })).toBe(MARQUE_CHATIMENT_DE_PROTECTION);
    expect(marqueApresActivation({ ruleKey: "paladin-paladins-smite", features: ["paladin-paladins-smite", CHATIMENT_DE_PROTECTION] })).toBe(MARQUE_CHATIMENT_DE_PROTECTION);
    expect(marqueApresActivation({ ruleKey: "divine-smite", features: [] })).toBeNull();
    expect(marqueApresActivation({ ruleKey: "second-wind", features: [CHATIMENT_DE_PROTECTION] })).toBeNull();
  });

  it("la marque tombe au début du tour suivant de son porteur, pas à celui d'un autre", () => {
    const etats = [MARQUE_CHATIMENT_DE_PROTECTION];
    expect(expiredMasteryMarkers(etats, { startingSource: "aldric", endingSource: null, round: 2, bearer: "aldric" })).toEqual([MARQUE_CHATIMENT_DE_PROTECTION]);
    expect(expiredMasteryMarkers(etats, { startingSource: "gob", endingSource: null, round: 2, bearer: "aldric" })).toEqual([]);
    expect(expiredMasteryMarkers(etats, { startingSource: null, endingSource: "aldric", round: 2, bearer: "aldric" })).toEqual([]);
    expect(conditionLabel(MARQUE_CHATIMENT_DE_PROTECTION)).toBe("Châtiment de protection");
  });

  const paladin: AuraSource = {
    id: "aldric",
    pos: { x: 0, y: 0 },
    team: "pj",
    conditions: [],
    numbers: {},
    label: "Châtiment de protection",
    auras: [{ radius: 3, affects: "allies", self: true, while_conditions: [MARQUE_CHATIMENT_DE_PROTECTION], unless_conditions: ["incapacitated"], modifiers: [{ target: "cover", op: "max", value: 2 }] }],
  };
  const pour = (source: AuraSource, id = "lia", pos = { x: 3, y: 0 }, team = "pj") => aurasCovering({ target: { id, pos, team }, sources: [source] });

  it("l'aura d'abri ne s'allume que tant que le paladin porte la marque", () => {
    expect(pour(paladin)).toEqual([]);
    const allume = { ...paladin, conditions: [MARQUE_CHATIMENT_DE_PROTECTION] };
    expect(pour(allume)).toEqual([{ key: "aura:aldric:0", label: "Châtiment de protection", modifiers: [{ target: "cover", op: "max", value: 2 }] }]);
    expect(pour(allume, "aldric", { x: 0, y: 0 })).toHaveLength(1);
    expect(pour(allume, "lia", { x: 4.5, y: 0 })).toEqual([]);
    expect(pour(allume, "gob", { x: 1.5, y: 0 }, "adv")).toEqual([]);
    expect(pour({ ...allume, conditions: [MARQUE_CHATIMENT_DE_PROTECTION, "incapacitated"] })).toEqual([]);
  });

  it("un allié à 3 m d'un paladin allumé reçoit +2 de CA contre l'attaque : l'abri reçu, au plus fort avec celui du plan", () => {
    const recu = pour({ ...paladin, conditions: [MARQUE_CHATIMENT_DE_PROTECTION] }).flatMap((r) => r.modifiers);
    const abriDAura = abriDesModificateurs(recu);
    const caDuGobelinVise = 14 + (abriLePlusFort(abriDAura, 0) ?? 0);
    expect(caDuGobelinVise).toBe(16);
    expect(abriLePlusFort(abriDAura, 5)).toBe(5);
  });
});

describe("l'abri sur la fiche", () => {
  const rs: ResolvedRuleset = { classes: { fighter: { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: ["str", "con"] } }, features: {} };
  const build: CharacterBuild = { species: "human", classes: [{ key: "fighter", level: 5 }], abilities: { assigned: { str: 10, dex: 14, con: 10, int: 10, wis: 10, cha: 10 } }, featureKeys: [] };
  const recue = (value: number): ActiveEffect => ({ key: "aura:aldric:0", label: "Châtiment de protection", modifiers: [{ target: "cover", op: "max", value, source: "aura:aldric:0", label: "Châtiment de protection (aura)", layer: 7 }] });

  it("l'abri reçu va aux sauvegardes de Dextérité, se lit à part pour la CA (le plan peut en donner un meilleur), et ne touche pas la CA de la fiche", () => {
    const sans = characterSheet(build, rs, [], []);
    const avec = characterSheet(build, rs, [], [recue(2)]);
    expect(sans.cover).toBe(0);
    expect(avec.cover).toBe(2);
    expect(avec.savingThrows.dex.mod).toBe(sans.savingThrows.dex.mod + 2);
    expect(avec.savingThrows.dex.sources.some((s) => s.label.startsWith("Abri partiel"))).toBe(true);
    expect(avec.savingThrows.wis.mod).toBe(sans.savingThrows.wis.mod);
    expect(avec.ac.value).toBe(sans.ac.value);
    expect(characterSheet(build, rs, [], [recue(2), recue(5)]).savingThrows.dex.mod).toBe(sans.savingThrows.dex.mod + 5);
  });
});
