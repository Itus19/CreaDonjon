import { describe, expect, it } from "vitest";
import type { StatBlockBlockData } from "../schemas/rule-blocks";
import { blocSansClasse, chanceDeToucher, dangerFace, nombresDeLaCreature, sauvegardesDeFond, type NombresDeCombat } from "./creatureSansClasse";
import { monsterSaveBonus } from "./targeting";

/** V5-43 — un bloc du SRD dans les règles sans classes. Les nombres : l'ogre et le jeune dragon rouge du SRD 5.2.1. */
const ogre: StatBlockBlockData = { size: "Large", creature_type: "Giant", armor_class: 11, hit_points: 68, hit_dice: "8d10", speed: {}, abilities: { str: 19, dex: 8, con: 16, int: 5, wis: 7, cha: 7 }, challenge_rating: 2, proficiency_bonus: 2 };
const massue = { name: "Greatclub", description: "Melee Attack Roll: +6, reach 5 ft. Hit: 13 (2d8 + 4) Bludgeoning damage." };
const sorciere: StatBlockBlockData = { ...ogre, abilities: { str: 8, dex: 14, con: 12, int: 16, wis: 13, cha: 10 }, saving_throws: [{ ability: "Con", bonus: 4 }, { ability: "WIS", bonus: 6 }] };

describe("les sauvegardes rabattues sur les compétences de fond (§6)", () => {
  it("Volonté : la meilleure d'Intelligence, Sagesse ou Charisme, sauvegarde maîtrisée comprise", () => {
    const lu = sauvegardesDeFond(sorciere);
    expect(["int", "wis", "cha"].map((a) => monsterSaveBonus(lu, a))).toEqual([6, 6, 6]);
    expect(["str", "dex", "con"].map((a) => monsterSaveBonus(lu, a))).toEqual([-1, 2, 4]);
    expect(["int", "wis", "cha"].map((a) => monsterSaveBonus(sauvegardesDeFond(ogre), a))).toEqual([-2, -2, -2]);
  });
  it("la fiche du SRD n'est pas modifiée (règle 18), et relire un bloc déjà rabattu ne change rien", () => {
    const avant = structuredClone(sorciere);
    const lu = blocSansClasse(Object.freeze(sorciere) as StatBlockBlockData, { actions: [massue] });
    expect(sorciere).toEqual(avant);
    expect(sauvegardesDeFond(lu).saving_throws).toEqual(lu.saving_throws);
  });
});

describe("le danger en nombres (§9)", () => {
  it("points de vie, CA, attaque, dégâts par round", () => {
    expect(nombresDeLaCreature(ogre, { actions: [massue] })).toEqual({ pv: 68, ca: 11, attaque: 6, degatsParRound: 13 });
    expect(nombresDeLaCreature(ogre, undefined)).toEqual({ pv: 68, ca: 11, attaque: 0, degatsParRound: 0 });
  });
  it("la multiattaque compte toutes ses attaques, un souffle sert une fois sur trois rounds, les actions légendaires s'ajoutent", () => {
    const dragon = {
      actions: [
        { name: "Multiattack", description: "The dragon makes three Rend attacks." },
        { name: "Rend", description: "Melee Attack Roll: +10, reach 10 ft. Hit: 13 (2d6 + 6) Slashing damage." },
        { name: "Fire Breath (Recharge 5-6)", description: "Dexterity Saving Throw: DC 17, each creature in a 30-foot Cone. Failure: 56 (16d6) Fire damage. Success: Half damage." },
      ],
    };
    // 3 × 13 = 39 ; le souffle : 56 × 3/4 = 42 ; (42 + 39 + 39) / 3 = 40.
    expect(nombresDeLaCreature(ogre, dragon)).toMatchObject({ attaque: 10, degatsParRound: 40 });
    expect(nombresDeLaCreature(ogre, { actions: [massue] }, { actions: [{ name: "Slam", description: massue.description }], uses: { count: 3 } })).toMatchObject({ degatsParRound: 13 + 39 });
  });
  it("un 1 rate toujours, un 20 touche toujours", () => {
    expect([chanceDeToucher(5, 15), chanceDeToucher(40, 15), chanceDeToucher(0, 40)]).toEqual([0.55, 0.95, 0.05]);
  });
});

describe("le danger comparé au personnage", () => {
  const pj = (pv: number, ca: number, attaque: number, degatsParRound: number): NombresDeCombat => ({ pv, ca, attaque, degatsParRound });
  const o = nombresDeLaCreature(ogre, { actions: [massue] });
  it("le même ogre est mortel, à égalité ou sans danger selon qui lui fait face", () => {
    expect(dangerFace(o, [pj(10, 11, 1, 5)])?.danger).toBe("deadly");
    expect(dangerFace(o, [pj(46, 16, 7, 9)])).toEqual({ danger: "even", tombeEn: 9, faitTomberEn: 7 });
    expect(dangerFace(o, [pj(130, 24, 18, 30)])?.danger).toBe("harmless");
  });
  it("un groupe additionne ses coups et ses points de vie", () => {
    const debutant = pj(28, 13, 3, 7);
    expect(dangerFace(o, [debutant])?.danger).toBe("deadly");
    expect(dangerFace(o, [debutant, debutant, debutant, debutant])?.danger).toBe("easy");
  });
  it("sans personnage, pas de comparaison ; une créature qui ne blesse pas est sans danger", () => {
    expect(dangerFace(o, [])).toBeNull();
    expect(dangerFace({ ...o, attaque: 0, degatsParRound: 0 }, [pj(10, 10, 0, 0)])).toEqual({ danger: "harmless", tombeEn: null, faitTomberEn: null });
  });
});
