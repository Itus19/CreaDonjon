import { describe, expect, it } from "vitest";
import { emptyScene, enterScene } from "./scene";
import { budgetForTurn } from "./actionBudget";
import { applyEffects, type TurnActor, type TurnState } from "./turn";
import { runEffectList } from "./effectList";
import type { EffectNode } from "./triggers";

/** V4-195 — Stabilisation : l'effet `stabilize`, au bout du seuil de PV à 0. */
function acteur(hp: number, deathSaves?: { success: number; fail: number }): TurnActor {
  return { hp: { current: hp, max: 12, temp: 0 }, conditions: hp === 0 ? ["unconscious"] : [], resources: {}, budget: budgetForTurn(9), ...(deathSaves ? { deathSaves } : {}) };
}
function etat(actors: Record<string, TurnActor>): TurnState {
  let s = emptyScene("chapelle");
  for (const id of Object.keys(actors)) s = enterScene(s, { entityId: id, zone: "engaged" });
  return { scene: s, actors };
}

describe("stabiliser une créature à 0 PV (V4-195)", () => {
  it("un mourant devient Stable : trois réussites, ses échecs gardés", () => {
    const out = applyEffects(etat({ ysolde: acteur(0, { success: 1, fail: 2 }) }), [{ action: "stabilize", who: "ysolde" }]);
    expect(out.state.actors.ysolde.deathSaves).toEqual({ success: 3, fail: 2 });
    expect(out.state.actors.ysolde.hp.current).toBe(0);
  });

  it("un mort, une cible debout ou sans jets contre la mort : rien ne change, et le moteur le dit", () => {
    const cas: [TurnActor, string][] = [
      [acteur(0, { success: 0, fail: 3 }), "morte"],
      [acteur(4, { success: 0, fail: 0 }), "points de vie"],
      [acteur(0), "Sans jets contre la mort"],
      [acteur(0, { success: 3, fail: 0 }), "déjà stable"],
    ];
    for (const [a, raison] of cas) {
      const out = applyEffects(etat({ x: a }), [{ action: "stabilize", who: "x" }]);
      expect(out.state.actors.x).toEqual(a);
      expect(out.changes.some((c) => c.kind === "ignored" && c.reason.includes(raison))).toBe(true);
    }
  });

  it("le sort lit les PV de la cible : à 0, il stabilise ; au-dessus, sa branche est vide", () => {
    const sort: EffectNode[] = [{ action: "hp_threshold", who: "target", max: { op: "num", value: 0 }, on_under: [{ action: "stabilize", who: "target" }] }];
    const jouer = (hp: number) =>
      runEffectList({
        effects: sort,
        durableEffects: [],
        actorId: "clerc",
        targetIds: ["ysolde"],
        ctx: { actors: { clerc: { conditions: [], features: [], numbers: {} }, ysolde: { conditions: [], features: [], numbers: { "hp.current": hp, "hp.max": 12 } } } },
        originId: "spell:spare-the-dying",
        currentTurn: null,
        round: null,
        rng: { nextInt: () => 0 },
      });
    const a0 = jouer(0);
    const a5 = jouer(5);
    expect(a0.ok && a0.effects.some((e) => e.action === "stabilize" && e.who === "ysolde")).toBe(true);
    expect(a5.ok && a5.effects.some((e) => e.action === "stabilize")).toBe(false);
  });
});
