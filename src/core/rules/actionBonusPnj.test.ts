import { describe, expect, it } from "vitest";
import { cacheBonus, changementDeFormeBonus, choisirDeplacementBonus, deplacementsBonus, desengagementBonus, phraseDeDeplacement } from "./actionBonusPnj";
import { bonusDeDiscretion } from "./cache";
import { cleDUsage } from "./npcSpells";
import { reactionDeCa } from "./opportunite";
import { jeuDuTexte } from "./actionDeCreature";
import { incantationDuPnj } from "./npcSpells";
import type { ActionDeFiche } from "./npcRolls";

/** Une action telle que l'import l'écrit : son texte anglais du SRD, ses briques. */
const action = (name: string, text: string, cost: "action" | "bonus" | "reaction"): ActionDeFiche => ({ name, text, play: jeuDuTexte({ name, text }, [], cost) });

const RUSE = action("Cunning Action", "The spy takes the Dash, Disengage, or Hide action.", "bonus");
const FUITE = action("Nimble Escape", "The goblin takes the Disengage or Hide action.", "bonus");
const BOND = action("Leap", "The bulette jumps up to 30 feet by spending 10 feet of movement.", "bonus");
const TELEPORT = action("Teleport (Recharge 4-6)", "The dog teleports up to 40 feet to an unoccupied space it can see.", "bonus");
const CHARGE = action("Charge", "The troll moves up to half its Speed straight toward an enemy it can see.", "bonus");
const FOULEE = action("Misty Step (3/Day)", "The mage casts Misty Step, using Intelligence as the spellcasting ability.", "bonus");

describe("les actions bonus des créatures (V4-139)", () => {
  it("lit les actions communes, les déplacements et les sorts lancés en action bonus", () => {
    expect(RUSE.play).toEqual({ cost: "bonus", takes: ["dash", "disengage", "hide"] });
    expect(BOND.play?.moves).toEqual({ metres: 9 });
    expect(TELEPORT.play).toMatchObject({ usage: { kind: "recharge", min: 4, max: 6 }, moves: { metres: 12, teleport: true } });
    expect(CHARGE.play?.moves).toEqual({ speed_fraction: 0.5, toward_enemy: true });
    expect(FOULEE.play).toMatchObject({ usage: { kind: "per_day", times: 3 }, spellcasting: { ability: "int", spells: [{ key: "misty-step", uses: null }] } });
  });

  it("ne lit pas un déplacement soumis à une condition, ni un déplacement en réaction", () => {
    expect(action("Rampage (1/Day)", "Immediately after dealing damage to a creature that is already Bloodied, the gnoll moves up to half its Speed.", "bonus").play?.moves).toBeUndefined();
    expect(action("Whirlwind of Sand", "Trigger: The mummy is hit. Response: The mummy adds 2 to its AC, and it teleports up to 60 feet.", "reaction").play?.moves).toBeUndefined();
  });

  it("choisit le déplacement qui atteint la cible : sans limite d'abord, puis le plus court", () => {
    const options = deplacementsBonus([RUSE, BOND, TELEPORT, CHARGE], 9);
    expect(options.map((o) => [o.nom, o.metres])).toEqual([
      ["Cunning Action", 9],
      ["Leap", 9],
      ["Teleport (Recharge 4-6)", 12],
      ["Charge", 4.5],
    ]);
    expect(choisirDeplacementBonus(options, 4, () => true)?.nom).toBe("Charge");
    expect(choisirDeplacementBonus(options, 11, () => true)?.nom).toBe("Teleport (Recharge 4-6)");
    expect(choisirDeplacementBonus(options, 11, () => false)).toBeNull();
    expect(choisirDeplacementBonus(options, 20, () => true)).toBeNull();
  });

  it("donne la Foulée brumeuse comme un téléport de 9 m, et se désengage avant de fuir", () => {
    expect(deplacementsBonus([FOULEE], 9)).toEqual([{ nom: "Misty Step (3/Day)", usage: "misty-step", metres: 9, genre: "teleport" }]);
    expect(phraseDeDeplacement(deplacementsBonus([FOULEE], 9)[0]!)).toBe("Misty Step (action bonus) : il se téléporte");
    expect(desengagementBonus([BOND, FUITE], () => true)).toEqual({ nom: "Nimble Escape", usage: null });
    expect(desengagementBonus([BOND], () => true)).toBeNull();
  });

  it("garde les sorts lancés en action bonus ou en réaction hors de l'incantation de son action, avec leur coût", () => {
    const incantation = action("Spellcasting", "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): At Will: Light 2/Day Each: Fireball", "action");
    const magie = action("Protective Magic (3/Day)", "The mage casts Counterspell or Shield in response to the spell's trigger, using Intelligence as the spellcasting ability.", "reaction");
    const lue = incantationDuPnj([incantation, FOULEE, { ...magie, play: jeuDuTexte({ name: magie.name, text: magie.text }, [], "reaction", incantation.play?.spellcasting) }]);
    expect(lue?.sorts.map((s) => [s.key, s.usages, s.cout ?? "action"])).toEqual([
      ["light", null, "action"],
      ["fireball", 2, "action"],
      ["misty-step", 3, "bonus"],
      ["counterspell", 3, "reaction"],
      ["shield", 3, "reaction"],
    ]);
    expect(lue?.dd).toBe(14);
  });
});

describe("se cacher, changer de forme, usages partagés (V4-140)", () => {
  const OMBRE = action("Shadow Stealth", "While in Dim Light or Darkness, the shadow takes the Hide action.", "bonus");
  const LOUP = action("Shape-Shift", "The werewolf shape-shifts into a Large wolf-humanoid hybrid or a Medium wolf, or it returns to its true humanoid form. Its game statistics, other than its size, are the same in each form. Any equipment it is wearing or carrying isn't transformed.", "bonus");
  const VAMPIRE = action("Shape-Shift", "If the vampire isn't in sunlight or running water, it shape-shifts into a Tiny bat (Speed 5 ft., Fly Speed 30 ft.) or a Medium cloud of mist (Speed 5 ft., Fly Speed 20 ft.), or it returns to its true form.", "bonus");

  it("se cache par la Fuite agile ; l'ombre seulement hors de la lumière vive", () => {
    expect(cacheBonus([FUITE], () => true, "bright")).toEqual({ nom: "Nimble Escape", usage: null });
    expect(cacheBonus([OMBRE], () => true, "bright")).toBeNull();
    expect(cacheBonus([OMBRE], () => true, "dim")).toEqual({ nom: "Shadow Stealth", usage: null });
    expect(cacheBonus([BOND], () => true, "dark")).toBeNull();
  });

  it("un changement de forme sans changement de profil est sans effet en combat ; le lycanthrope prend sa forme hybride", () => {
    expect(LOUP.play).toEqual({ cost: "bonus", no_combat_effect: true });
    expect(VAMPIRE.play?.no_combat_effect).toBeUndefined();
    expect(changementDeFormeBonus([LOUP])).toEqual({ nom: "Shape-Shift", cle: "shape-shift" });
    expect(changementDeFormeBonus([VAMPIRE])).toBeNull();
  });

  it("la Discrétion d'une fiche : la compétence écrite, sinon la Dextérité", () => {
    expect(bonusDeDiscretion({ skills: { Stealth: 6 }, abilities: { dex: 14 } })).toBe(6);
    expect(bonusDeDiscretion({ abilities: { dex: 14 } })).toBe(2);
  });

  it("les sorts d'une action à usages les partagent sous la clé de l'action ; Bouclier aussi", () => {
    const aide = action("Divine Aid (2/Day)", "The priest casts Bless, Dispel Magic, Healing Word, or Lesser Restoration, using Wisdom as the spellcasting ability (spell save DC 13).", "bonus");
    const sorts = incantationDuPnj([aide])!.sorts;
    expect(sorts.length).toBeGreaterThan(1);
    expect(new Set(sorts.map(cleDUsage))).toEqual(new Set(["divine-aid"]));
    const magie = action("Protective Magic (3/Day)", "The mage casts Counterspell or Shield in response to the spell's trigger, using Intelligence as the spellcasting ability.", "reaction");
    expect(reactionDeCa([magie])?.bouclier).toEqual({ usages: 3, cle: "protective-magic" });
    expect(cleDUsage({ key: "fireball" })).toBe("spell:fireball");
  });
});

describe("V4-184 — la Ruée de bulles de l'hippocampe", () => {
  const RUEE = action("Bubble Dash", "While underwater, the seahorse moves up to half its Swim Speed without provoking Opportunity Attacks.", "bonus");
  const RUEE_PLEINE = action("Bubble Dash", "While underwater, the seahorse moves up to its Swim Speed without provoking Opportunity Attacks.", "bonus");

  it("lit la condition « sous l'eau », la Vitesse de nage et l'absence d'attaque d'opportunité", () => {
    expect(RUEE.play?.moves).toEqual({ speed_fraction: 0.5, swim: true, underwater: true, no_opportunity: true });
    expect(RUEE_PLEINE.play?.moves).toEqual({ speed_fraction: 1, swim: true, underwater: true, no_opportunity: true });
    // Une autre condition « While… » reste illisible.
    expect(action("Dash", "While flying, the bird moves up to its Speed.", "bonus").play?.moves).toBeUndefined();
  });

  it("sous l'eau seulement, sur sa Vitesse de nage ; elle le désengage pour fuir", () => {
    expect(deplacementsBonus([RUEE], 1.5)).toEqual([]);
    expect(deplacementsBonus([RUEE], 1.5, { sousLEau: true, nage: 12 })).toEqual([{ nom: "Bubble Dash", usage: null, metres: 6, genre: "nage" }]);
    expect(phraseDeDeplacement(deplacementsBonus([RUEE], 1.5, { sousLEau: true, nage: 12 })[0]!)).toBe("Bubble Dash (action bonus) : il file dans l'eau");
    expect(desengagementBonus([RUEE], () => true)).toBeNull();
    expect(desengagementBonus([RUEE], () => true, { sousLEau: true, nage: 12 })).toEqual({ nom: "Bubble Dash", usage: null });
    // Sans « sans provoquer », un déplacement ne désengage pas.
    expect(desengagementBonus([CHARGE], () => true, { sousLEau: true, nage: 12 })).toBeNull();
  });
});
