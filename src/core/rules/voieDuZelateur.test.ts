import { describe, expect, it } from "vitest";
import { zEventTrigger } from "../schemas/rule-blocks/playable";

/** V4-197 (Revitalisation) — la chute à 0 PV d'un allié à portée, un déclencheur que l'on rattrape. */
describe("le déclencheur `drops_to_zero` d'un allié", () => {
  const t = (subject: string, range?: number) => zEventTrigger.safeParse({ on: "event", event: "drops_to_zero", subject, ...(range ? { range: { value: range, unit: "m" } } : {}) }).success;
  it("un allié, avec ou sans portée : permis ; soi-même : sans portée seulement ; un ennemi : refusé", () => {
    expect(t("ally", 9)).toBe(true);
    expect(t("ally")).toBe(true);
    expect(t("self")).toBe(true);
    expect(t("self", 9)).toBe(false);
    expect(t("enemy")).toBe(false);
  });
});

describe("l'offre de rattraper (`rattraper--<règle>`)", () => {
  it("se reconnaît sans nommer la règle", async () => {
    const { regleDeRattrapage, regleQuiRattrape } = await import("./reactionsAuxEvenements");
    expect(regleQuiRattrape(regleDeRattrapage("voie-x"))).toBe("voie-x");
    expect(regleQuiRattrape("counterspell")).toBeNull();
    expect(regleQuiRattrape("rattraper--")).toBeNull();
  });
});

describe("la première touche du tour seulement (`first_hit`)", async () => {
  const { EMPTY_TURN_USAGE, eligibleReactions, limitKey } = await import("./rollWindow");
  const fureur = {
    id: "fureur",
    label: { fr: "Fureur" },
    cost: { action: "none" as const, resources: [] },
    targets: { kind: "self" as const },
    effects: [],
    variants: null,
    trigger: { on: "roll" as const, roll: "damage" as const, subject: "self" as const, when: "rolled" as const, first_hit: true as const },
    limit: { per: "turn" as const },
  };
  const jet = (once: Record<string, string>) =>
    eligibleReactions({
      roll: { kind: "damage", roller: "z", target: "participant:orc", natural: null, total: 7, critRange: 20, ac: null, dc: null, acBonus: 0, damage: null },
      candidates: [{ actorId: "z", ruleKey: "regle-z", activation: fureur, resources: [], used: {}, usage: { ...EMPTY_TURN_USAGE, once }, ownTurnIndex: 0 }],
      ctx: { actors: { z: { conditions: [], features: [], numbers: {} } } },
      teams: { z: "pj", "participant:orc": "mj" },
      stamp: "2:0",
      rng: { nextInt: () => 0 },
    });
  it("offerte à la première touche, marquée pour être comptée dès l'offre ; une fois comptée ce tour, plus rien", () => {
    expect(jet({}).choices).toMatchObject([{ activationId: "fureur", premiereTouche: true }]);
    expect(jet({ [limitKey("regle-z", "fureur")]: "2:0" }).choices).toEqual([]);
  });
});

describe("V4-197 (Vengeance aveuglante) — l'offre au jet contre la mort", () => {
  it("se reconnaît à son préfixe, et rend sa règle", async () => {
    const { regleDeVengeance, regleQuiVenge, regleQuiRattrape } = await import("./reactionsAuxEvenements");
    expect(regleQuiVenge(regleDeVengeance("protecteur-x"))).toBe("protecteur-x");
    expect(regleQuiVenge("venger--")).toBeNull();
    expect(regleQuiRattrape(regleDeVengeance("protecteur-x"))).toBeNull();
  });
  it("`death_save` : sur soi sans portée, ou d'un allié à portée", () => {
    expect(zEventTrigger.safeParse({ on: "event", event: "death_save", subject: "self" }).success).toBe(true);
    expect(zEventTrigger.safeParse({ on: "event", event: "death_save", subject: "ally", range: { value: 18, unit: "m" } }).success).toBe(true);
    expect(zEventTrigger.safeParse({ on: "event", event: "death_save", subject: "self", range: { value: 18, unit: "m" } }).success).toBe(false);
    expect(zEventTrigger.safeParse({ on: "event", event: "death_save", subject: "enemy" }).success).toBe(false);
  });
});
