import { describe, expect, it } from "vitest";
import { corpsALever, leveeDe } from "./creationDeSpectre";

const CREATION =
  "The wraith targets a Humanoid corpse within 10 feet of itself that has been dead for no longer than 1 minute. The target's spirit rises as a Specter in the space of its corpse or in the nearest unoccupied space. The specter is under the wraith's control. The wraith can have no more than seven specters under its control at a time.";

describe("V4-184 — la Création de spectre de l'âme-en-peine", () => {
  it("lit le corps visé, la portée, la minute, la créature levée et le plafond", () => {
    expect(leveeDe([{ name: "Create Specter", text: CREATION }])).toEqual({ nom: "Create Specter", type: "humanoid", portee: 3, rounds: 10, creature: "specter", max: 7 });
    expect(leveeDe([{ name: "Life Drain", text: "Melee Attack Roll: +6" }])).toBeNull();
  });

  it("choisit un corps humanoïde, mort depuis une minute au plus, à portée, pas déjà levé ; sous le plafond seulement", () => {
    const p = leveeDe([{ name: "Create Specter", text: CREATION }])!;
    const base = { id: "a", type: "Humanoid", mortAuRound: 3, distance: 1.5, leve: false };
    expect(corpsALever(p, [base], { round: 4, deja: 0 })).toBe("a");
    expect(corpsALever(p, [{ ...base, type: "Beast" }], { round: 4, deja: 0 })).toBeNull();
    expect(corpsALever(p, [{ ...base, mortAuRound: 1 }], { round: 12, deja: 0 })).toBeNull();
    expect(corpsALever(p, [{ ...base, mortAuRound: null }], { round: 4, deja: 0 })).toBeNull();
    expect(corpsALever(p, [{ ...base, distance: 4.5 }], { round: 4, deja: 0 })).toBeNull();
    expect(corpsALever(p, [{ ...base, leve: true }], { round: 4, deja: 0 })).toBeNull();
    expect(corpsALever(p, [base], { round: 4, deja: 7 })).toBeNull();
    // Sans plan, la distance est inconnue : un corps « au contact » compte (distance 0).
    expect(corpsALever(p, [{ ...base, distance: 0 }, { ...base, id: "b", distance: 0 }], { round: 4, deja: 0 })).toBe("a");
  });
});
