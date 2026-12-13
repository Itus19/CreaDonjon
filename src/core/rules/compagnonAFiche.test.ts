import { describe, expect, it } from "vitest";
import { characterSheet, resolveDeclaredModifiers, type CharacterBuild, type DeclaredModifier, type ResolvedRuleset } from "./sheet";
import { activationsDeSoin, attaqueDeLArme, cleDEmplacement, emplacementsDuPassage, profilDuCompagnon } from "./compagnonAFiche";
import type { WeaponData } from "./srdMapping";

/** V4-177 — un compagnon bâti comme un personnage, traduit pour le tour des PNJ du solo. */

const ruleset = (features: Record<string, DeclaredModifier[]>, classe: "fighter" | "cleric"): ResolvedRuleset => ({
  classes:
    classe === "fighter"
      ? { fighter: { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: ["str", "con"] } }
      : { cleric: { key: "cleric", label: "Clerc", hitDie: 8, savingThrowProficiencies: ["wis", "cha"], spellcasting: { ability: "wis", casterWeight: { fraction: "full", rounding: "down" }, slotsByLevel: { 3: { 1: 4, 2: 2 } } } } },
  features: Object.fromEntries(Object.entries(features).map(([key, m]) => [key, { key, label: key, source: `class:${classe}`, modifiers: resolveDeclaredModifiers(m, key, key, 3) }])),
});
const build = (classe: "fighter" | "cleric", level: number, featureKeys: string[] = []): CharacterBuild => ({
  species: "human",
  classes: [{ key: classe, level }],
  abilities: { assigned: { str: 16, dex: 12, con: 14, int: 10, wis: 16, cha: 10 } },
  featureKeys,
});
const epee: WeaponData = { damageDice: "1d8", damageType: "slashing", versatileDamageDice: "1d10", properties: ["versatile"], isRanged: false, masteryKey: "sap", category: "martial" };
const masse: WeaponData = { damageDice: "1d6", damageType: "bludgeoning", versatileDamageDice: null, properties: [], isRanged: false, masteryKey: "sap", category: "simple" };

describe("emplacementsDuPassage (V4-177)", () => {
  it("le maximum moins ce que la fiche a dépensé hors de ce combat (la ligne recopie les siennes sur la fiche)", () => {
    const r = emplacementsDuPassage({ slots: { 1: 4, 2: 2 }, pacte: null, usesFiche: { 1: 3, 2: 1 }, pacteFiche: 0, usesLigne: { [cleDEmplacement(1)]: 2 } });
    expect(r).toEqual({ slots: { 1: 3, 2: 1 }, pacte: 0 });
    expect(emplacementsDuPassage({ slots: {}, pacte: { count: 2, slotLevel: 3 }, usesFiche: {}, pacteFiche: 2, usesLigne: {} }).pacte).toBe(0);
  });
});

describe("profilDuCompagnon (V4-177)", () => {
  it("un guerrier : son épée avec Force et maîtrise, deux attaques avec Attaque supplémentaire", () => {
    const rs = ruleset({ extra: [{ target: "attacks_per_action", op: "set", value: 2 }] }, "fighter");
    const sheet = characterSheet(build("fighter", 5, ["extra"]), rs, [], []);
    const p = profilDuCompagnon({ sheet, niveau: 5, armes: [{ id: "i1", label: "Épée longue", weapon: epee }], sorts: [] });
    expect(p.attaques).toEqual([{ name: "Épée longue", melee: true, ranged: false, attackBonus: 3 + 3, damage: [{ count: 1, faces: 8, bonus: 3, type: "slashing" }] }]);
    expect(p.multiattaque).toEqual({ options: [{ steps: [{ attacks: ["Épée longue"], count: 2 }] }] });
    expect(p.incantation).toBeNull();
    expect(p.statblock.challenge_rating).toBe("5");
    expect(p.statblock.abilities.str).toBe(16);
    expect(p.statblock.saving_throws?.str).toBe(sheet.savingThrows.str.mod);
    expect(p.statblock.hp.value).toBe(sheet.hitPoints.max);
  });

  it("un clerc : sorts mineurs à volonté, sorts de niveau sur une réserve commune d'emplacements, action bonus gardée", () => {
    const sheet = characterSheet(build("cleric", 3), ruleset({}, "cleric"), [], []);
    expect(sheet.spellcasting).toBeDefined();
    const p = profilDuCompagnon({
      sheet,
      niveau: 3,
      armes: [{ id: "i2", label: "Masse d'armes", weapon: masse }],
      sorts: [
        { key: "sacred-flame", label: "Flamme sacrée", level: 0, cost: "action" },
        { key: "cure-wounds", label: "Soins", level: 1, cost: "action" },
        { key: "healing-word", label: "Mot de guérison", level: 1, cost: "bonus" },
        { key: "find-traps", label: "Détection des pièges", level: 2, cost: "other" },
      ],
    });
    expect(sheet.spellcasting!.slots).toEqual({ 1: 4, 2: 2 });
    expect(p.incantation).toMatchObject({ caracteristique: "wis", dd: sheet.spellcasting!.saveDc, bonusAttaque: sheet.spellcasting!.attackBonus });
    expect(p.incantation!.sansMateriel).toBeUndefined();
    expect(p.incantation!.sorts).toEqual([
      { key: "sacred-flame", nom: "Flamme sacrée", usages: null, niveauLance: null },
      { key: "cure-wounds", nom: "Soins", usages: 4, niveauLance: 1, cleUsage: "emplacement:1" },
      { key: "healing-word", nom: "Mot de guérison", usages: 4, niveauLance: 1, cleUsage: "emplacement:1", cout: "bonus" },
    ]);
    expect(p.multiattaque).toBeNull();
    expect(p.medecine).toBe(sheet.skills.medicine.mod);
  });

  it("les emplacements du niveau du sort épuisés, il le lance plus haut ; plus rien, il ne le propose plus", () => {
    const sheet = characterSheet(build("cleric", 3), ruleset({}, "cleric"), [], []);
    const soins = [{ key: "cure-wounds", label: "Soins", level: 1, cost: "action" as const }];
    const haut = profilDuCompagnon({ sheet, niveau: 3, armes: [], sorts: soins, capacite: { slots: { 1: 0, 2: 1 }, pacte: 0 } });
    expect(haut.incantation!.sorts).toEqual([{ key: "cure-wounds", nom: "Soins", usages: 1, niveauLance: 2, cleUsage: "emplacement:2" }]);
    expect(profilDuCompagnon({ sheet, niveau: 3, armes: [], sorts: soins, capacite: { slots: { 1: 0, 2: 0 }, pacte: 0 } }).incantation).toBeNull();
  });

  it("ses activations de soin : Second souffle sur soi en action Bonus, Survivance sur des alliés en action Magie ; pas une réaction", () => {
    const heal = { action: "heal" as const, who: "self", amount: { op: "num" as const, value: 5 } };
    const act = (id: string, action: "bonus" | "magic" | "reaction", kind: "self" | "creature") => ({
      id, label: { fr: id }, cost: { action, resources: [] }, targets: { kind }, effects: [heal], variants: null,
    });
    const features = [
      { key: "fighter-second-wind", activation: { activations: [act("second-wind", "bonus", "self")], durable_effects: [] } },
      { key: "life-preserve-life", activation: { activations: [act("preserve-life", "magic", "creature")], durable_effects: [] } },
      { key: "x", activation: { activations: [act("riposte", "reaction", "self")], durable_effects: [] } },
    ] as unknown as Parameters<typeof activationsDeSoin>[0];
    expect(activationsDeSoin(features)).toEqual([
      { ruleKey: "fighter-second-wind", activationId: "second-wind", label: "second-wind", cout: "bonus", surSoi: true },
      { ruleKey: "life-preserve-life", activationId: "preserve-life", label: "preserve-life", cout: "action", surSoi: false },
    ]);
  });

  it("une arme sans dé (frappe à mains nues) inflige au moins 1", () => {
    const sheet = characterSheet({ ...build("fighter", 1), abilities: { assigned: { str: 8, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } } }, ruleset({}, "fighter"), [], []);
    const a = attaqueDeLArme(sheet, { id: "unarmed", label: "Frappe", weapon: { damageDice: "1", damageType: "bludgeoning", versatileDamageDice: null, properties: [], isRanged: false, masteryKey: null } });
    expect(a.damage[0]).toEqual({ count: 0, faces: 0, bonus: 1, type: "bludgeoning" });
  });
});
