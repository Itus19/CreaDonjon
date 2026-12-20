import { describe, expect, it } from "vitest";
import { drainDuMaximum, effetDeDrain, montantDuDrain } from "./drainDuMaximum";

describe("V4-184 — la baisse du maximum de points de vie (Drain de vie)", () => {
  it("lit « equal to the damage taken », « the Acid damage taken », « the Necrotic damage taken », et le soin de la source", () => {
    expect(drainDuMaximum("Melee Attack Roll: +6, reach 5 ft. Hit: 21 (4d8 + 3) Necrotic damage. If the target is a creature, its Hit Point maximum decreases by an amount equal to the damage taken.")).toEqual({ type: null, soigneLaSource: false });
    expect(drainDuMaximum("Hit: 10 (1d10 + 5) Bludgeoning damage plus 6 (1d12) Acid damage, and the target's Hit Point maximum decreases by an amount equal to the Acid damage taken.")).toEqual({ type: "acid", soigneLaSource: false });
    expect(drainDuMaximum("Failure: 6 (1d4 + 4) Piercing damage plus 13 (3d8) Necrotic damage. The target's Hit Point maximum decreases by an amount equal to the Necrotic damage taken, and the vampire regains Hit Points equal to that amount.")).toEqual({ type: "necrotic", soigneLaSource: true });
    expect(drainDuMaximum("Hit: 7 (2d6) Slashing damage.")).toBeNull();
  });

  it("le montant : tous les dégâts subis, ou la part du type nommé (au prorata de ce qui a passé les défenses)", () => {
    expect(montantDuDrain({ type: null, soigneLaSource: false }, { subis: 18, parts: [{ type: "necrotic", amount: 21 }] })).toBe(18);
    expect(montantDuDrain({ type: "acid", soigneLaSource: false }, { subis: 16, parts: [{ type: "bludgeoning", amount: 10 }, { type: "acid", amount: 6 }] })).toBe(6);
    expect(montantDuDrain({ type: "acid", soigneLaSource: false }, { subis: 8, parts: [{ type: "bludgeoning", amount: 10 }, { type: "acid", amount: 6 }] })).toBe(3);
    expect(montantDuDrain({ type: "necrotic", soigneLaSource: true }, { subis: 0, parts: [{ type: "necrotic", amount: 13 }] })).toBe(0);
  });

  it("l'effet : −n au maximum de PV (cible hp.max), jusqu'à un repos long", () => {
    const e = effetDeDrain({ cle: "life-drain", nom: "Life Drain", montant: 18, porteur: "pj", sourceId: "p-wraith", round: 2 });
    expect(e.modifiers).toEqual([{ target: "hp.max", op: "add", value: -18 }]);
    expect(e.untilRest).toBe("long");
    expect(e.remainingRounds).toBeNull();
    expect(e.bearer).toBe("pj");
  });
});
