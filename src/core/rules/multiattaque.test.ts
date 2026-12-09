import { describe, expect, it } from "vitest";
import { attaquesParAction, multiattaqueDesActions, readMultiattack, sequenceDeMultiattaque, zMultiattack } from "./multiattaque";
import { npcAttacks } from "./npcRolls";

/**
 * V4-104 (brique F2) — la multiattaque : une action de créature qui enchaîne
 * des attaques nommées, avec ses variantes. Les textes sont ceux du SRD 5.2.1
 * (`data/srd/srd-2024.json`), tels que les fiches allégées les portent.
 */

const OURS_BRUN = [
  { name: "Multiattack", text: "The bear makes one Bite attack and one Claw attack." },
  { name: "Bite", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Piercing damage." },
  { name: "Claw", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 5 (1d4 + 3) Slashing damage. If the target is a Large or smaller creature, it has the Prone condition." },
];

const CAPITAINE = [
  { name: "Multiattack", text: "The bandit makes two attacks, using Scimitar and Pistol in any combination." },
  { name: "Scimitar", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 6 (1d6 + 3) Slashing damage." },
  { name: "Pistol", text: "Ranged Attack Roll: +5, range 30/90 ft. Hit: 8 (1d10 + 3) Piercing damage." },
];

const noms = (lignes: readonly { name: string }[]) => lignes.map((l) => l.name);

describe("V4-104 — lire la multiattaque du SRD (F2)", () => {
  it("Goule : deux Morsures", () => {
    expect(readMultiattack("The ghoul makes two Bite attacks.", ["Bite", "Claw"])).toEqual({ options: [{ steps: [{ attacks: ["Bite"], count: 2 }] }] });
  });

  it("Ours brun : une Morsure et une Griffe", () => {
    expect(readMultiattack(OURS_BRUN[0]!.text, noms(OURS_BRUN))).toEqual({
      options: [{ steps: [{ attacks: ["Bite"], count: 1 }, { attacks: ["Claw"], count: 1 }] }],
    });
  });

  it("Capitaine bandit : deux attaques, Cimeterre et Pistolet dans n'importe quel ordre", () => {
    expect(readMultiattack(CAPITAINE[0]!.text, noms(CAPITAINE))).toEqual({ options: [{ steps: [{ attacks: ["Scimitar", "Pistol"], count: 2 }] }] });
  });

  it("Diable barbelé : une variante entière (« or it makes two Hurl Flame attacks »)", () => {
    const m = readMultiattack("The devil makes one Claws attack and one Tail attack, or it makes two Hurl Flame attacks.", ["Claws", "Tail", "Hurl Flame"]);
    expect(m?.options).toEqual([
      { steps: [{ attacks: ["Claws"], count: 1 }, { attacks: ["Tail"], count: 1 }] },
      { steps: [{ attacks: ["Hurl Flame"], count: 2 }] },
    ]);
  });

  it("Roc : une attaque peut être remplacée par une attaque de Serres", () => {
    expect(readMultiattack("The roc makes two Beak attacks. It can replace one attack with a Talons attack.", ["Beak", "Talons"])).toEqual({
      options: [{ steps: [{ attacks: ["Beak"], count: 2 }] }],
      replace: { count: 1, with: ["Talons"] },
    });
  });

  it("Naga gardienne : « any attack » remplacée par une capacité qui n'est pas une attaque, gardée comme usage", () => {
    const m = readMultiattack("The naga makes two Bite attacks. It can replace any attack with a use of Poisonous Spittle.", ["Bite", "Poisonous Spittle"]);
    expect(m).toEqual({ options: [{ steps: [{ attacks: ["Bite"], count: 2 }] }], uses: ["Poisonous Spittle"] });
  });

  it("Béhir : une Morsure, puis « uses Constrict » (un usage, joué ailleurs)", () => {
    expect(readMultiattack("The behir makes one Bite attack and uses Constrict.", ["Bite", "Constrict"])).toEqual({
      options: [{ steps: [{ attacks: ["Bite"], count: 1 }] }],
      uses: ["Constrict"],
    });
  });

  it("Tarasque : une Morsure et trois autres attaques, Griffe ou Queue", () => {
    expect(readMultiattack("The tarrasque makes one Bite attack and three other attacks, using Claw or Tail in any combination.", ["Bite", "Claw", "Tail"])?.options).toEqual([
      { steps: [{ attacks: ["Bite"], count: 1 }, { attacks: ["Claw", "Tail"], count: 3 }] },
    ]);
  });

  it("Oni : « two Claw or Nightmare Ray attacks »", () => {
    expect(readMultiattack("The oni makes two Claw or Nightmare Ray attacks. It can replace one attack with a use of Spellcasting.", ["Claw", "Nightmare Ray"])?.options).toEqual([
      { steps: [{ attacks: ["Claw", "Nightmare Ray"], count: 2 }] },
    ]);
  });

  it("Golem d'argile : la variante sous condition (« if it used Hasten ») n'est pas retenue", () => {
    expect(readMultiattack("The golem makes two Slam attacks, or it makes three Slam attacks if it used Hasten this turn.", ["Slam"])?.options).toEqual([
      { steps: [{ attacks: ["Slam"], count: 2 }] },
    ]);
  });

  it("Hydre : un nombre qui dépend de la créature ne se lit pas (null, une attaque comme avant)", () => {
    expect(readMultiattack("The hydra makes as many Bite attacks as it has heads.", ["Bite"])).toBeNull();
  });

  it("une attaque nommée absente de la fiche : null, jamais une attaque devinée", () => {
    expect(readMultiattack("The bear makes one Bite attack and one Claw attack.", ["Bite"])).toBeNull();
  });

  it("la forme lue se valide par le schéma de la brique", () => {
    expect(zMultiattack.safeParse(readMultiattack(CAPITAINE[0]!.text, noms(CAPITAINE))).success).toBe(true);
    expect(zMultiattack.safeParse({ options: [] }).success).toBe(false);
  });

  it("le nombre d'attaques d'une action Attaque : la variante la plus longue", () => {
    const m = readMultiattack("The devil makes one Claws attack and one Tail attack, or it makes two Hurl Flame attacks.", ["Claws", "Tail", "Hurl Flame"])!;
    expect(attaquesParAction(m)).toBe(2);
    expect(attaquesParAction(readMultiattack("The xorn makes one Bite attack and three Claw attacks.", ["Bite", "Claw"])!)).toBe(4);
  });

  it("une liste d'actions sans multiattaque n'en donne pas", () => {
    expect(multiattaqueDesActions(CAPITAINE.slice(1))).toBeNull();
    expect(multiattaqueDesActions(OURS_BRUN)).not.toBeNull();
  });
});

describe("V4-104 — la séquence jouée dans un tour", () => {
  it("Ours brun au contact : Morsure puis Griffe", () => {
    const m = multiattaqueDesActions(OURS_BRUN)!;
    const seq = sequenceDeMultiattaque(m, npcAttacks(OURS_BRUN), (a) => a.melee);
    expect(seq.map((a) => a.name)).toEqual(["Bite", "Claw"]);
  });

  it("Capitaine bandit : la meilleure arme du mode choisi, deux fois", () => {
    const m = multiattaqueDesActions(CAPITAINE)!;
    expect(sequenceDeMultiattaque(m, npcAttacks(CAPITAINE), (a) => a.melee).map((a) => a.name)).toEqual(["Scimitar", "Scimitar"]);
    expect(sequenceDeMultiattaque(m, npcAttacks(CAPITAINE), (a) => a.ranged).map((a) => a.name)).toEqual(["Pistol", "Pistol"]);
  });

  it("Diable barbelé loin : la variante à distance, entière", () => {
    const actions = [
      { name: "Multiattack", text: "The devil makes one Claws attack and one Tail attack, or it makes two Hurl Flame attacks." },
      { name: "Claws", text: "Melee Attack Roll: +6, reach 5 ft. Hit: 10 (2d6 + 3) Piercing damage." },
      { name: "Tail", text: "Melee Attack Roll: +6, reach 10 ft. Hit: 7 (1d8 + 3) Piercing damage." },
      { name: "Hurl Flame", text: "Ranged Attack Roll: +5, range 150 ft. Hit: 17 (5d6) Fire damage." },
    ];
    const m = multiattaqueDesActions(actions)!;
    expect(sequenceDeMultiattaque(m, npcAttacks(actions), (a) => a.ranged).map((a) => a.name)).toEqual(["Hurl Flame", "Hurl Flame"]);
    // Au contact, la variante qui fait le plus de dégâts en moyenne.
    expect(sequenceDeMultiattaque(m, npcAttacks(actions), () => true).map((a) => a.name)).toEqual(["Hurl Flame", "Hurl Flame"]);
    expect(sequenceDeMultiattaque(m, npcAttacks(actions), (a) => a.melee).map((a) => a.name)).toEqual(["Claws", "Tail"]);
  });

  it("Roc : le remplacement n'est pris que s'il frappe plus fort", () => {
    const actions = [
      { name: "Multiattack", text: "The roc makes two Beak attacks. It can replace one attack with a Talons attack." },
      { name: "Beak", text: "Melee Attack Roll: +13, reach 10 ft. Hit: 28 (4d10 + 6) Piercing damage." },
      { name: "Talons", text: "Melee Attack Roll: +13, reach 5 ft. Hit: 23 (4d6 + 9) Slashing damage. The target has the Grappled condition (escape DC 19)." },
    ];
    const m = multiattaqueDesActions(actions)!;
    expect(sequenceDeMultiattaque(m, npcAttacks(actions), (a) => a.melee).map((a) => a.name)).toEqual(["Beak", "Beak"]);
    const fortes = actions.map((a) => (a.name === "Talons" ? { ...a, text: "Melee Attack Roll: +13, reach 5 ft. Hit: 40 (6d10 + 7) Slashing damage." } : a));
    expect(sequenceDeMultiattaque(multiattaqueDesActions(fortes)!, npcAttacks(fortes), (a) => a.melee).map((a) => a.name)).toEqual(["Talons", "Beak"]);
  });

  it("aucune attaque utilisable : une séquence vide (le tour garde sa tactique)", () => {
    const m = multiattaqueDesActions(OURS_BRUN)!;
    expect(sequenceDeMultiattaque(m, npcAttacks(OURS_BRUN), (a) => a.ranged)).toEqual([]);
  });
});
