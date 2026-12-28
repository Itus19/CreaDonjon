import { describe, expect, it } from "vitest";
import { reductionParJeton } from "./jetonDeReduction";
import { activationUnlocked, consumeToken, type ActiveDurableEffect } from "./durableEffects";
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

describe("V4-197 (Bastion de loi) — plusieurs usages du jeton d'un coup", () => {
  const bloc = {
    durable_effects: [{ token: { grants: "rempart-de" } }],
    activations: [{ id: "rempart-de" }, { id: "rempart-de-3", token_only: true as const, token_uses: 3 }],
  };
  const avecAussi = (uses: number): ActiveDurableEffect => ({ ...jeton("pj", uses), tokenGrantsAlso: [{ ruleKey: "regle-maison-rempart", activationId: "rempart-de-3" }] });
  it("offerte seulement s'il reste assez d'usages", () => {
    expect(activationUnlocked(bloc, "rempart-de-3", [avecAussi(3)], "regle-maison-rempart")).toBe(true);
    expect(activationUnlocked(bloc, "rempart-de-3", [avecAussi(2)], "regle-maison-rempart")).toBe(false);
    expect(activationUnlocked(bloc, "rempart-de", [avecAussi(2)], "regle-maison-rempart")).toBe(true);
  });
  it("dépense les usages d'un coup ; les derniers retirent l'effet", () => {
    const r = consumeToken([avecAussi(5)], { instanceId: "rempart:rempart:pj", by: "pj", uses: 3 });
    expect(r.ok && r.kept[0]?.tokenUsesLeft).toBe(2);
    const fin = consumeToken([avecAussi(3)], { instanceId: "rempart:rempart:pj", by: "pj", uses: 3 });
    expect(fin.ok && fin.kept.length).toBe(0);
  });
});
