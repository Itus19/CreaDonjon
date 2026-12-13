import { describe, expect, it } from "vitest";
import { characterSheet, resolveDeclaredModifiers, type CharacterBuild, type DeclaredModifier, type ResolvedRuleset } from "./sheet";
import { attaqueDeLArme, EMPLACEMENTS_DU_COMPAGNON, profilDuCompagnon } from "./compagnonAFiche";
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
    const total = Object.values(sheet.spellcasting!.slots).reduce((n, x) => n + x, 0);
    expect(p.incantation).toMatchObject({ caracteristique: "wis", dd: sheet.spellcasting!.saveDc, bonusAttaque: sheet.spellcasting!.attackBonus, sansMateriel: true });
    expect(p.incantation!.sorts).toEqual([
      { key: "sacred-flame", nom: "Flamme sacrée", usages: null, niveauLance: null },
      { key: "cure-wounds", nom: "Soins", usages: total, niveauLance: 1, cleUsage: EMPLACEMENTS_DU_COMPAGNON },
      { key: "healing-word", nom: "Mot de guérison", usages: total, niveauLance: 1, cleUsage: EMPLACEMENTS_DU_COMPAGNON, cout: "bonus" },
    ]);
    expect(p.multiattaque).toBeNull();
    expect(p.medecine).toBe(sheet.skills.medicine.mod);
  });

  it("une arme sans dé (frappe à mains nues) inflige au moins 1", () => {
    const sheet = characterSheet({ ...build("fighter", 1), abilities: { assigned: { str: 8, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } } }, ruleset({}, "fighter"), [], []);
    const a = attaqueDeLArme(sheet, { id: "unarmed", label: "Frappe", weapon: { damageDice: "1", damageType: "bludgeoning", versatileDamageDice: null, properties: [], isRanged: false, masteryKey: null } });
    expect(a.damage[0]).toEqual({ count: 0, faces: 0, bonus: 1, type: "bludgeoning" });
  });
});
