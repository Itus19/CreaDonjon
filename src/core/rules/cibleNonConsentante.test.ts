import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { zDurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import { runEffectList } from "./effectList";
import { zEffect, type EffectNode, type TriggerContext } from "./triggers";

/**
 * V4-195 — Agrandissement/rapetissement : « si la cible est une créature non
 * consentante, elle effectue un jet de sauvegarde de Constitution ; si elle le
 * réussit, le sort n'a aucun effet ». Le nœud `apply_effect` porte
 * `unwilling_save` ; l'appelant dit qui ne consent pas (`unwilling`), et
 * l'exécuteur lance le jet avant de poser l'effet. Qui consent ne lance rien.
 */
function faces(...valeurs: number[]): Rng {
  let i = 0;
  return { nextInt: (max: number) => Math.min(max - 1, (valeurs[i++] ?? 1) - 1) };
}

const rapetisser: EffectNode = { action: "apply_effect", who: "target", effect: "reduce", unwilling_save: { ability: "con", dc: { op: "ref", name: "spell_save_dc" } } };
const reduce = zDurableEffect.parse({ id: "reduce", label: { fr: "Rapetissement" }, conditions: [], modifiers: [{ target: "size", op: "add", value: -1 }], duration: { unit: "minute", amount: 1 }, concentration: true, ends_on: [], token: null });

const scene = (unwilling: boolean): TriggerContext => ({
  actors: {
    mage: { conditions: [], features: [], numbers: { spell_save_dc: 15 } },
    ogre: { conditions: [], features: [], numbers: { "save.con": 2 }, ...(unwilling ? { unwilling: true } : {}) },
  },
});

const lancer = (unwilling: boolean, de: number) =>
  runEffectList({ effects: [rapetisser], durableEffects: [reduce], actorId: "mage", targetIds: ["ogre"], ctx: scene(unwilling), originId: "enlarge-reduce", currentTurn: null, round: 1, rng: faces(de) });

describe("unwilling_save", () => {
  it("le nœud se valide", () => {
    const lu = zEffect.safeParse(rapetisser);
    expect(lu.success && lu.data.action === "apply_effect" && lu.data.unwilling_save?.ability).toBe("con");
  });

  it("une cible qui consent : aucun jet, l'effet est posé", () => {
    const r = lancer(false, 20);
    if (!r.ok) throw new Error(r.detail);
    expect(r.effects.some((e) => e.action === "saving_throw")).toBe(false);
    expect(r.applied.map((a) => a.effectId)).toEqual(["reduce"]);
  });

  it("une cible non consentante qui rate (5 + 2 < 15) : l'effet est posé", () => {
    const r = lancer(true, 5);
    if (!r.ok) throw new Error(r.detail);
    expect(r.effects[0]).toMatchObject({ action: "saving_throw", who: "ogre", ability: "con", dc: 15, passed: false });
    expect(r.applied.map((a) => a.effectId)).toEqual(["reduce"]);
  });

  it("une cible non consentante qui réussit (13 + 2) : le sort n'a aucun effet", () => {
    const r = lancer(true, 13);
    if (!r.ok) throw new Error(r.detail);
    expect(r.effects[0]).toMatchObject({ action: "saving_throw", passed: true });
    expect(r.applied).toEqual([]);
  });
});
