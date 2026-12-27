import { describe, expect, it } from "vitest";
import { reductionParJeton } from "./jetonDeReduction";
import type { ActiveDurableEffect } from "./durableEffects";
import type { Activation } from "../schemas/rule-blocks/playable";

const RENFORT: Activation = {
  id: "rempart-de",
  label: { fr: "Rempart : un dé" },
  cost: { action: "none", resources: [] },
  targets: { kind: "self" },
  effects: [],
  variants: null,
  trigger: { on: "roll", roll: "damage", subject: "damage_against_self", when: "rolled" },
  roll_operations: [{ op: "reduce_damage", formula: { op: "dice", count: 1, faces: 8 } }],
};

function jeton(bearer: string, uses: number): ActiveDurableEffect {
  return {
    instanceId: `rempart:rempart:${bearer}`,
    effectId: "rempart",
    activationId: "rempart",
    label: "Rempart",
    bearer,
    source: "pj",
    conditions: [],
    modifiers: [],
    concentration: false,
    endsOn: [],
    remainingRounds: null,
    untilTurnEnd: null,
    untilRest: "long",
    tokenGrants: "rempart-de",
    tokenUsesLeft: uses,
    startedRound: null,
    ruleKey: "regle-maison-rempart",
  };
}

const lire = (cle: string, id: string) => (cle === "regle-maison-rempart" && id === "rempart-de" ? RENFORT : undefined);

describe("V4-197 — un compagnon dépense d'office le jeton qui réduit ses dégâts", () => {
  it("un dé lancé, jamais plus que les dégâts", () => {
    const r = reductionParJeton([jeton("participant:loup", 3)], ["participant:loup"], 12, lire, { nextInt: () => 5 });
    expect(r).toEqual({ instanceId: "rempart:rempart:participant:loup", bearer: "participant:loup", reduction: 6, label: "Rempart" });
    expect(reductionParJeton([jeton("participant:loup", 3)], ["participant:loup"], 4, lire, { nextInt: () => 7 })?.reduction).toBe(4);
  });
  it("sans jeton, d'un autre porteur, ou épuisé : rien", () => {
    expect(reductionParJeton([jeton("participant:ours", 3)], ["participant:loup"], 12, lire, { nextInt: () => 5 })).toBeNull();
    expect(reductionParJeton([jeton("participant:loup", 0)], ["participant:loup"], 12, lire, { nextInt: () => 5 })).toBeNull();
    expect(reductionParJeton([jeton("participant:loup", 3)], ["participant:loup"], 12, () => undefined, { nextInt: () => 5 })).toBeNull();
  });
});
