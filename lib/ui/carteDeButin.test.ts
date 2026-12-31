import { describe, expect, it } from "vitest";
import type { WeaponData } from "@/src/core/rules/srdMapping";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { carteDeLaLigne, chiffresDeLArme, chiffresDeLArmure, detailDeLArme, direLeBonus, type DonneesDuSac } from "./carteDeButin";

const HACHETTE: WeaponData = { damageDice: "1d6", damageType: "Slashing", versatileDamageDice: null, properties: ["light", "thrown"], isRanged: false, masteryKey: "vex", range: { normalFt: 20, longFt: 60 } };
const EPEE: WeaponData = { damageDice: "1d8", damageType: "slashing", versatileDamageDice: "1d10", properties: ["versatile"], isRanged: false, masteryKey: "sap" };
const DONNEES: DonneesDuSac = { armes: { handaxe: HACHETTE, longsword: EPEE }, armures: {}, prix: { handaxe: { quantity: 5, unit: "gp" }, longsword: { quantity: 15, unit: "gp" } }, poids: { handaxe: 2, longsword: 3 } };
const ligne = (cle: string, reste: Partial<InventoryItem>): InventoryItem => ({ id: cle, qty: 1, ref: { kind: "rule", key: cle }, ...reste }) as InventoryItem;
const noms = (i: InventoryItem) => ({ nom: i.id, base: i.id });

describe("V4-406 — ce que la carte de butin écrit", () => {
  it("la hachette et l'épée portée, ordinaire, qu'on lui compare", () => {
    const sac = [ligne("handaxe", { made: { material: "iron", craft: "careful", traits: ["keen"], seed: 1 } }), ligne("longsword", { equipped: true })];
    const lue = carteDeLaLigne(sac[0]!, sac, DONNEES, noms)!;
    expect(chiffresDeLArme(lue.carte.vue.arme!)).toEqual({ principal: "1d6 tranchant", enPlus: [] });
    expect(detailDeLArme(lue.carte.vue.arme!)).toBe("légère · lancer 6/18 m");
    expect(lue.carte.vue.valeurCp).toBe(1000);
    expect(lue.portee).toMatchObject({ id: "longsword", vue: { valeurCp: 1500, rarete: null } });
    expect(carteDeLaLigne(sac[1]!, sac, DONNEES, noms)).toBeNull();
  });

  it("une arme de maître, et ce que sa magie ajoute", () => {
    const vue = carteDeLaLigne(ligne("longsword", { made: { material: "silver", craft: "master", props: [{ key: "strike_radiant", set: { tier: 2 }, known: true }], seed: 1 } }), [], DONNEES, noms)!.carte.vue;
    expect(chiffresDeLArme(vue.arme!)).toEqual({ principal: "1d8 + 1 tranchant", enPlus: ["+ 1d6 radiant"] });
    expect(detailDeLArme(vue.arme!)).toBe("+1 à l'attaque · polyvalente 1d10");
  });

  it("une fiche magique portée ne se compare pas comme une arme ordinaire", () => {
    const sac = [ligne("handaxe", { made: { material: "iron", craft: "common", seed: 1 } }), ligne("longsword", { equipped: true, magic: { kind: "rule", key: "flame-tongue" } })];
    expect(carteDeLaLigne(sac[0]!, sac, DONNEES, noms)!.portee).toBeNull();
  });

  it("le bonus de facture", () => {
    expect(direLeBonus({ attaque: 1, degats: 1, ca: 0 })).toBe("+1 à l'attaque et aux dégâts");
    expect(direLeBonus({ attaque: 2, degats: 1, ca: 0 })).toBe("+2 à l'attaque, +1 aux dégâts");
    expect(direLeBonus({ attaque: 0, degats: 0, ca: -1 })).toBe("−1 à la CA");
    expect(direLeBonus({ attaque: 0, degats: 0, ca: 0 })).toBe("");
  });

  it("une armure et un bouclier", () => {
    const a = { base: 14, bonus: 1, dexterite: true, bouclier: false, forceMinimale: null, discretionGenee: false };
    expect(chiffresDeLArmure(a)).toBe("CA 14 + 1 + Dextérité");
    expect(chiffresDeLArmure({ ...a, base: 2, bonus: 0, dexterite: false, bouclier: true })).toBe("+2 à la CA");
  });
});
