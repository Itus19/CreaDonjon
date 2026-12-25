import { describe, expect, it } from "vitest";
import { EMPTY_TURN_USAGE, eligibleReactions } from "./rollWindow";
import { ONCE_DELUGE } from "./moine";
import { zRollTrigger } from "../schemas/rule-blocks/playable";

// V4-197 — les briques du Credo de la Miséricorde, génériques. Données inventées.

describe("une réaction aux dégâts d'une frappe du Déluge de coups (`during_flurry`)", () => {
  const coup = {
    id: "coup",
    label: { fr: "Coup" },
    cost: { action: "none" as const, resources: [] },
    targets: { kind: "self" as const },
    effects: [],
    variants: null,
    trigger: { on: "roll" as const, roll: "damage" as const, subject: "self" as const, when: "rolled" as const, during_flurry: true as const },
  };
  const jet = (once: Record<string, string>, stamp: string | null = "2:0") =>
    eligibleReactions({
      roll: { kind: "damage", roller: "m", target: "participant:orc", natural: null, total: 5, critRange: 20, ac: null, dc: null, acBonus: 0, damage: null },
      candidates: [{ actorId: "m", ruleKey: "regle-m", activation: coup, resources: [], used: {}, usage: { ...EMPTY_TURN_USAGE, once }, ownTurnIndex: 0 }],
      ctx: { actors: { m: { conditions: [], features: [], numbers: {} } } },
      teams: { m: "pj", "participant:orc": "mj" },
      stamp,
      rng: { nextInt: () => 0 },
    }).choices;

  it("offerte une fois le Déluge ouvert ce tour, même à sa dernière frappe ; sans Déluge, ou ouvert à un autre tour, ou hors combat : non", () => {
    expect(jet({ [ONCE_DELUGE]: "2:0|1" })).toHaveLength(1);
    expect(jet({ [ONCE_DELUGE]: "2:0|0" })).toHaveLength(1);
    expect(jet({})).toHaveLength(0);
    expect(jet({ [ONCE_DELUGE]: "1:0|1" })).toHaveLength(0);
    expect(jet({ [ONCE_DELUGE]: "2:0|1" }, null)).toHaveLength(0);
  });

  it("ne se dit que d'une attaque ou de ses dégâts", () => {
    expect(zRollTrigger.safeParse({ on: "roll", roll: "save", subject: "self", when: "failed", during_flurry: true }).success).toBe(false);
    expect(zRollTrigger.safeParse({ on: "roll", roll: "damage", subject: "self", when: "rolled", during_flurry: true }).success).toBe(true);
  });
});
