import { describe, expect, it } from "vitest";
import { tenueDeLaCapacite } from "./tenueDeSauvegarde";
import type { NpcSaveAction } from "./actionsDeSauvegarde";

const base: NpcSaveAction = { name: "Dreadful Glare", ability: "wis", dc: 11, zone: null, failDamage: null, failCondition: "frightened", halfOnSuccess: false };
const p = { porteur: "participant:pj", lanceurId: "momie", round: 3, etats: ["frightened"] };

describe("tenueDeLaCapacite (V4-184, états qui durent à la table)", () => {
  it("rien sans durée ni sauvegarde refaite : l'état posé seul suffit", () => {
    expect(tenueDeLaCapacite(base, p)).toBeNull();
    expect(tenueDeLaCapacite({ ...base, repetee: true }, { ...p, etats: [] })).toBeNull();
  });

  it("jusqu'à la fin du prochain tour de la créature", () => {
    const e = tenueDeLaCapacite({ ...base, jusquAuProchainTour: true }, p)!;
    expect(e.conditions).toEqual(["frightened"]);
    expect(e.repeatSave).toBeUndefined();
    expect(e.untilTurnEnd).toEqual(expect.objectContaining({ actor: "participant:momie" }));
  });

  it("sauvegarde refaite en fin de tour, avec la minute qui borne", () => {
    const e = tenueDeLaCapacite({ ...base, name: "Scare", repetee: true, rounds: 10 }, p)!;
    expect(e.repeatSave).toEqual(expect.objectContaining({ ability: "wis", dc: 11 }));
    expect(e.remainingRounds).toBe(10);
    expect(e.label).toBe("Scare");
  });

  it("une durée seule, sans sauvegarde refaite", () => {
    const e = tenueDeLaCapacite({ ...base, rounds: 10 }, p)!;
    expect(e.repeatSave).toBeUndefined();
    expect(e.remainingRounds).toBe(10);
  });

  it("la concentration de la créature", () => {
    expect(tenueDeLaCapacite({ ...base, repetee: true, concentration: true }, p)!.concentration).toBe(true);
  });
});
