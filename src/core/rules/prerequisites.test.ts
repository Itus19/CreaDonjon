import { describe, expect, it } from "vitest";
import { describePrerequisite, prerequisiteMet, unmetPrerequisites, type PrerequisiteFacts } from "./prerequisites";
import type { Prerequisite } from "../schemas/rule-blocks/featBlocks";

const niveau4: PrerequisiteFacts = {
  level: 4,
  scores: { str: 12, dex: 14, con: 13, int: 8, wis: 10, cha: 10 },
  capabilities: new Set(["fighting_style"]),
  armorTrainings: new Set(["light", "medium", "shield"]),
};

const lutteur: Prerequisite[] = [
  { kind: "level", min: 4 },
  { kind: "ability", any: [{ ability: "str", min: 13 }, { ability: "dex", min: 13 }] },
];

describe("unmetPrerequisites", () => {
  it("accepte quand une des caractéristiques suffit", () => {
    expect(unmetPrerequisites(lutteur, niveau4)).toEqual([]);
  });

  it("dit ce qui manque, avec la valeur du personnage", () => {
    const manque = unmetPrerequisites([{ kind: "level", min: 19 }, { kind: "ability", any: [{ ability: "int", min: 13 }] }], niveau4);
    expect(manque.map((m) => m.reason)).toEqual(["Niveau 19 ou plus (niveau 4)", "Intelligence 13 ou plus (Intelligence 8)"]);
  });

  it("vérifie capacités et formations ; une condition en texte ne bloque pas", () => {
    expect(unmetPrerequisites([{ kind: "capability", any: ["spellcasting", "pact_magic"] }], niveau4)).toHaveLength(1);
    expect(unmetPrerequisites([{ kind: "capability", any: ["fighting_style"] }], niveau4)).toEqual([]);
    expect(unmetPrerequisites([{ kind: "armor_training", any: ["heavy"] }], niveau4)[0].reason).toBe("Formation aux armures lourdes (absente)");
    expect(unmetPrerequisites([{ kind: "text", text: "Être elfe" }], niveau4)).toEqual([]);
  });
});

describe("describePrerequisite", () => {
  it("écrit les alternatives en français", () => {
    expect(describePrerequisite(lutteur[1])).toBe("Force ou Dextérité 13 ou plus");
    expect(describePrerequisite({ kind: "capability", any: ["spellcasting", "pact_magic"] })).toBe("Capacité Sorts ou Magie de pacte");
  });
});

describe("V4-136 — niveau dans une classe et autre don pris (Manifestations occultes)", () => {
  const lameAssoiffee: Prerequisite[] = [
    { kind: "class_level", class: "warlock", label: "Occultiste", min: 5 },
    { kind: "feat", key: "pact-of-the-blade", label: "Pacte de la lame" },
  ];
  it("tient avec le niveau d'occultiste et le pacte pris", () => {
    expect(unmetPrerequisites(lameAssoiffee, { ...niveau4, level: 6, classLevels: { warlock: 5 }, feats: new Set(["pact-of-the-blade"]) })).toEqual([]);
  });
  it("le niveau de personnage ne suffit pas : c'est le niveau dans la classe qui compte", () => {
    const manque = unmetPrerequisites(lameAssoiffee, { ...niveau4, level: 8, classLevels: { warlock: 3, fighter: 5 }, feats: new Set(["pact-of-the-blade"]) });
    expect(manque.map((m) => m.reason)).toEqual(["Occultiste de niveau 5 ou plus (niveau 3)"]);
  });
  it("sans le don requis, la raison le nomme", () => {
    const manque = unmetPrerequisites(lameAssoiffee, { ...niveau4, classLevels: { warlock: 5 }, feats: new Set() });
    expect(manque.map((m) => m.reason)).toEqual(["Pacte de la lame (non pris)"]);
  });
  it("sans les faits (niveaux de classe, dons pris), la table tranche : rien ne bloque", () => {
    expect(prerequisiteMet(lameAssoiffee[0], niveau4)).toBeNull();
    expect(prerequisiteMet(lameAssoiffee[1], niveau4)).toBeNull();
  });
});
