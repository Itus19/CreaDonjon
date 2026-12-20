import { describe, expect, it } from "vitest";
import { effetsDeSauvegarde, issueDeSauvegardeRefaite, npcSaveActionFromAction, npcSaveActionFromText, petrificationALaTouche } from "./actionsDeSauvegarde";

/**
 * V4-176 — les actions à sauvegarde qui effraient avec une sauvegarde répétée
 * (Effroi du quasit, Visage troublant du doppelganger), lues seulement quand
 * l'appelant sait tenir l'état par un effet qui dure (le tour solo des PNJ).
 */

const EFFROI =
  "Wisdom Saving Throw: DC 10, one creature within 20 feet. Failure: The target has the Frightened condition. At the end of each of its turns, the target repeats the save, ending the effect on itself on a success. After 1 minute, it succeeds automatically.";
const VISAGE =
  "Wisdom Saving Throw: DC 12, each creature in a 15-foot Emanation originating from the doppelganger that can see the doppelganger. Failure: The target has the Frightened condition and repeats the save at the end of each of its turns, ending the effect on itself on a success. After 1 minute, it succeeds automatically.";
const GEMISSEMENT =
  "Wisdom Saving Throw: DC 13, each creature in a 60-foot Emanation originating from the cloaker. Failure: The target has the Frightened condition until the end of the cloaker's next turn. Success: The target is immune to this cloaker's Moan for the next 24 hours.";
const BASILIC =
  "Constitution Saving Throw: DC 12, each creature in a 30-foot Cone. If the basilisk sees its reflection in the Cone, the basilisk must make this save. First Failure: The target has the Restrained condition and repeats the save at the end of its next turn if it is still Restrained, ending the effect on itself on a success. Second Failure: The target has the Petrified condition instead of the Restrained condition.";

describe("V4-176 — la sauvegarde répétée, sur demande", () => {
  it("sans l'option, rien ne change : l'état qui dure n'est pas lu", () => {
    expect(npcSaveActionFromText({ name: "Scare (1/Day)", text: EFFROI })).toBeNull();
    expect(npcSaveActionFromAction({ name: "Scare (1/Day)", text: EFFROI })).toBeNull();
  });
  it("avec l'option, l'état et sa sauvegarde répétée", () => {
    expect(npcSaveActionFromText({ name: "Scare (1/Day)", text: EFFROI }, { repetee: true })).toMatchObject({ ability: "wis", dc: 10, zone: null, failCondition: "frightened", repetee: true });
    expect(npcSaveActionFromAction({ name: "Unsettling Visage (Recharge 6)", text: VISAGE }, { repetee: true })).toMatchObject({
      ability: "wis",
      dc: 12,
      zone: { shape: "emanation", origin: "self" },
      failCondition: "frightened",
      repetee: true,
    });
  });
  it("une durée en tours ou un échec en deux temps restent refusés", () => {
    expect(npcSaveActionFromText({ name: "Moan", text: GEMISSEMENT }, { repetee: true })).toBeNull();
  });
});

const REGARD =
  "Wisdom Saving Throw: DC 11, one creature the mummy can see within 60 feet. Failure: The target has the Frightened condition until the end of the mummy's next turn. Success: The target is immune to this mummy's Dreadful Glare for 24 hours.";
const REGARD_AUGUSTE =
  "Wisdom Saving Throw: DC 17, one creature the mummy can see within 60 feet. Failure: 25 (6d6 + 4) Psychic damage, and the target has the Paralyzed condition until the end of the mummy's next turn.";
const VISAGE_DU_SPECTRE =
  "Wisdom Saving Throw: DC 13, each creature in a 60-foot Cone that can see the ghost and isn't an Undead. Failure: 10 (2d6 + 3) Psychic damage, and the target has the Frightened condition until the start of the ghost's next turn. Success: The target is immune to this ghost's Horrific Visage for 24 hours.";
const CHAINE =
  "The devil conjures a fiery chain to bind a creature. Dexterity Saving Throw: DC 15, one creature the devil can see within 60 feet. Failure: 9 (2d4 + 4) Fire damage, and the target has the Restrained condition until the end of the devil's next turn, at which point the chain disappears. If the target is Large or smaller, the devil moves the target up to 30 feet straight toward itself. Success: The chain disappears.";

describe("V4-184 — l'état jusqu'au prochain tour de la créature, sur demande", () => {
  it("sans l'option : refusé, comme avant", () => {
    expect(npcSaveActionFromText({ name: "Dreadful Glare", text: REGARD })).toBeNull();
  });
  it("avec l'option : l'état, sa durée et l'immunité d'une réussite", () => {
    expect(npcSaveActionFromText({ name: "Dreadful Glare", text: REGARD }, { tours: true })).toMatchObject({ ability: "wis", dc: 11, zone: null, failCondition: "frightened", failDamage: null, jusquAuProchainTour: true, immunite: true });
    expect(npcSaveActionFromText({ name: "Moan", text: GEMISSEMENT }, { tours: true })).toMatchObject({ zone: { shape: "emanation", size: 18 }, failCondition: "frightened", immunite: true });
    expect(npcSaveActionFromText({ name: "Dreadful Glare", text: REGARD_AUGUSTE }, { tours: true })).toMatchObject({ failCondition: "paralyzed", failDamage: { count: 6, faces: 6, bonus: 4, type: "psychic" }, jusquAuProchainTour: true });
    expect(npcSaveActionFromText({ name: "Dreadful Glare", text: REGARD_AUGUSTE }, { tours: true })?.immunite).toBeUndefined();
    expect(npcSaveActionFromText({ name: "Horrific Visage", text: VISAGE_DU_SPECTRE }, { tours: true })).toMatchObject({ failCondition: "frightened", jusquAuProchainTour: true, immunite: true });
  });
  it("une chaîne qui tire la cible, un échec en deux temps : toujours refusés", () => {
    expect(npcSaveActionFromText({ name: "Conjure Infernal Chain", text: CHAINE }, { tours: true })).toBeNull();
    expect(npcSaveActionFromText({ name: "Petrifying Gaze", text: BASILIC }, { tours: true })).toBeNull();
  });
});

describe("V4-184 — « until the end of its next turn » (Nuage fétide du dretch)", () => {
  it("lu avec l'option, comme un état jusqu'au prochain tour", () => {
    const nuage = "Constitution Saving Throw: DC 11, each creature in a 10-foot Emanation originating from the dretch. Failure: The target has the Poisoned condition until the end of its next turn. While Poisoned, the creature can take either an action or a Bonus Action on its turn, not both, and it can't take Reactions.";
    expect(npcSaveActionFromText({ name: "Fetid Cloud (1/Day)", text: nuage }, { repetee: true, tours: true })).toMatchObject({ failCondition: "poisoned", jusquAuProchainTour: true, zone: { shape: "emanation", size: 3 } });
    expect(npcSaveActionFromText({ name: "Fetid Cloud (1/Day)", text: nuage })).toBeNull();
  });
});

describe("V4-184 — la pétrification en deux temps (basilic, méduse, gorgone)", () => {
  const GORGONE =
    "Constitution Saving Throw: DC 15, each creature in a 30-foot Cone. First Failure: The target has the Restrained condition and repeats the save at the end of its next turn if it is still Restrained, ending the effect on itself on a success. Second Failure: The target has the Petrified condition instead of the Restrained condition.";
  it("Entravé d'abord, Pétrifié si la sauvegarde refaite rate", () => {
    expect(npcSaveActionFromText({ name: "Petrifying Gaze (Recharge 4-6)", text: BASILIC }, { repetee: true })).toEqual({
      name: "Petrifying Gaze (Recharge 4-6)",
      ability: "con",
      dc: 12,
      zone: { shape: "cone", size: 9, origin: "self" },
      failDamage: null,
      failCondition: "restrained",
      halfOnSuccess: false,
      repetee: true,
      aggrave: { conditions: ["petrified"], repeat: false, rounds: null, endsOnDamage: false },
      reflet: true,
    });
    expect(npcSaveActionFromText({ name: "Petrifying Breath (Recharge 5-6)", text: GORGONE }, { repetee: true })).toMatchObject({ dc: 15, failCondition: "restrained", aggrave: { conditions: ["petrified"] } });
  });
  it("sans l'option, toujours refusée (l'appelant ne tient pas l'état)", () => {
    expect(npcSaveActionFromText({ name: "Petrifying Breath", text: GORGONE })).toBeNull();
  });
  it("la gorgone ne se voit pas : pas de reflet", () => {
    expect(npcSaveActionFromText({ name: "Petrifying Breath", text: GORGONE }, { repetee: true })?.reflet).toBeUndefined();
  });
  it("la Morsure pétrifiante de la cocatrice : à la touche, une cible, Pétrifiée 24 heures au second échec", () => {
    const morsure =
      "Melee Attack Roll: +3, reach 5 ft. Hit: 3 (1d4 + 1) Piercing damage. If the target is a creature, it is subjected to the following effect. Constitution Saving Throw: DC 11. First Failure: The target has the Restrained condition. The target repeats the save at the end of its next turn if it is still Restrained, ending the effect on itself on a success. Second Failure: The target has the Petrified condition, instead of the Restrained condition, for 24 hours.";
    expect(petrificationALaTouche({ name: "Petrifying Bite", text: morsure })).toEqual({
      name: "Petrifying Bite",
      ability: "con",
      dc: 11,
      zone: null,
      failDamage: null,
      failCondition: "restrained",
      halfOnSuccess: false,
      repetee: true,
      aggrave: { conditions: ["petrified"], repeat: false, rounds: 14400, endsOnDamage: false },
    });
    expect(petrificationALaTouche({ name: "Bite", text: "Melee Attack Roll: +3, reach 5 ft. Hit: 3 (1d4 + 1) Piercing damage." })).toBeNull();
  });
});

describe("V4-184 — les Tentacules paralysants du chtuul", () => {
  const TENTACULES =
    "Constitution Saving Throw: DC 13, one creature Grappled by the chuul. Failure: The target has the Poisoned condition and repeats the save at the end of each of its turns, ending the effect on itself on a success. After 1 minute, it succeeds automatically. While Poisoned, the target has the Paralyzed condition.";
  it("Empoisonné et Paralysé, une minute au plus, sur sa proie seulement", () => {
    const cap = npcSaveActionFromText({ name: "Paralyzing Tentacles", text: TENTACULES }, { repetee: true, tours: true })!;
    expect(cap).toMatchObject({ ability: "con", dc: 13, zone: null, failCondition: "poisoned", repetee: true, etatsLies: ["paralyzed"], rounds: 10, surSaProie: true });
    expect(effetsDeSauvegarde(cap, 0)[0]).toMatchObject({ on_fail: [{ key: "poisoned" }, { key: "paralyzed" }] });
    expect(issueDeSauvegardeRefaite(cap, 0, false).etats).toEqual(["poisoned", "paralyzed"]);
  });
});

describe("V4-184 — la Morsure du vampire : deux dégâts typés, une proie tenue par ses états", () => {
  const MORSURE =
    "Constitution Saving Throw: DC 17, one creature within 5 feet that is willing or that has the Grappled, Incapacitated, or Restrained condition. Failure: 6 (1d4 + 4) Piercing damage plus 13 (3d8) Necrotic damage. The target's Hit Point maximum decreases by an amount equal to the Necrotic damage taken, and the vampire regains Hit Points equal to that amount.";
  it("lit les dégâts perforants et nécrotiques, et la proie empoignée, neutralisée ou entravée", () => {
    const cap = npcSaveActionFromText({ name: "Bite (Bat or Vampire Form Only)", text: MORSURE })!;
    expect(cap).toMatchObject({ ability: "con", dc: 17, failDamage: { count: 1, faces: 4, bonus: 4, type: "piercing" }, failDamagePlus: { count: 3, faces: 8, bonus: 0, type: "necrotic" }, proies: { etats: ["grappled", "incapacitated", "restrained"], portee: 1.5, quiconque: true } });
    const [jet] = effetsDeSauvegarde(cap, 8, 14);
    expect(jet).toMatchObject({ on_fail: [{ action: "deal_damage", amount: { op: "num", value: 8 }, damage_type: "piercing" }, { action: "deal_damage", amount: { op: "num", value: 14 }, damage_type: "necrotic" }] });
  });
});
