import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { zEffectPayload } from "../schemas/rule-blocks/effectVocabulary";
import { runEffectList } from "./effectList";
import type { TriggerContext } from "./triggers";

/**
 * V4-61 (ADR 0152 §2) — la seule exécution d'une liste d'effets : une
 * résolution par cible, les dés du `Rng` injecté, les effets qui durent
 * ancrés sur leur porteur. Exemples du SRD 5.2.1.
 */

/** Rend les faces données dans l'ordre (1 à `max`). */
function faces(...valeurs: number[]): Rng {
  let i = 0;
  return {
    nextInt(max: number) {
      if (i >= valeurs.length) throw new Error("plus de dé prévu dans le test");
      const v = valeurs[i++];
      if (v < 1 || v > max) throw new Error(`face ${v} hors du dé ${max}`);
      return v - 1;
    },
  };
}

/** Une magicienne (DD 13) et deux bandits (Sagesse +0). */
const SCENE: TriggerContext = {
  actors: {
    mage: { conditions: [], features: [], numbers: { spell_save_dc: 13 } },
    b1: { conditions: [], features: [], numbers: { "save.wis": 0 } },
    b2: { conditions: [], features: [], numbers: { "save.wis": 0 } },
  },
};

/** Immobilisation de personne, réduite à sa charge d'effets. */
const IMMOBILISATION = zEffectPayload.parse({
  targets: { kind: "creature", count: { op: "num", value: 2 } },
  effects: [
    {
      action: "saving_throw",
      who: "target",
      ability: "wis",
      dc: { op: "ref", name: "spell_save_dc" },
      on_fail: [{ action: "apply_effect", who: "target", effect: "paralysed" }],
    },
  ],
  durable_effects: [
    {
      id: "paralysed",
      label: { fr: "Paralysé" },
      conditions: ["paralyzed"],
      modifiers: [],
      duration: { unit: "minute", amount: 1 },
      concentration: true,
      ends_on: [],
      token: null,
      repeat_save: { ability: "wis", dc: { op: "ref", name: "spell_save_dc" } },
    },
  ],
});

const base = {
  actorId: "mage",
  ctx: SCENE,
  originId: "hold-person",
  round: 1,
  currentTurn: "mage",
};

describe("runEffectList", () => {
  it("résout la liste une fois par cible : une sauvegarde chacune, un état qui dure pour qui la rate", () => {
    const r = runEffectList({ ...base, effects: IMMOBILISATION.effects, durableEffects: IMMOBILISATION.durable_effects, targetIds: ["b1", "b2"], rng: faces(5, 18) });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const saves = r.effects.filter((e) => e.action === "saving_throw");
    expect(saves.map((s) => (s.action === "saving_throw" ? [s.who, s.passed] : null))).toEqual([
      ["b1", false],
      ["b2", true],
    ]);
    expect(r.applied).toHaveLength(1);
    expect(r.applied[0]).toMatchObject({ bearer: "b1", source: "mage", concentration: true, repeatSave: { ability: "wis", dc: 13 } });
    expect(r.applied[0].instanceId).toBe("hold-person:paralysed:b1");
  });

  it("« self » désigne celui qui agit : Simulacre de vie, 2d4 + 4 PV temporaires", () => {
    const r = runEffectList({
      ...base,
      effects: [{ action: "temp_hp", who: "self", amount: { op: "add", args: [{ op: "dice", count: 2, faces: 4 }, { op: "num", value: 4 }] } }],
      durableEffects: [],
      targetIds: ["mage"],
      rng: faces(3, 2),
    });
    expect(r).toEqual({ ok: true, effects: [{ action: "temp_hp", who: "mage", amount: 9 }], applied: [] });
  });

  it("refuse un effet qui dure que la charge ne décrit pas, sans rien rendre", () => {
    const r = runEffectList({
      ...base,
      effects: [{ action: "apply_effect", who: "target", effect: "inconnu" }],
      durableEffects: [],
      targetIds: ["b1"],
      rng: faces(),
    });
    expect(r).toEqual({ ok: false, reason: "unknown_effect", detail: "inconnu" });
  });

  it("refuse une formule qui ne se calcule pas", () => {
    const r = runEffectList({
      ...base,
      effects: [{ action: "deal_damage", who: "target", amount: { op: "ref", name: "nulle_part" } }],
      durableEffects: [],
      targetIds: ["b1"],
      rng: faces(),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("invalid_formula");
  });
});

describe("V4-113 — pousser, attirer, téléporter dans la liste d'effets (exemples du SRD 5.2.1)", () => {
  const MOINE: TriggerContext = {
    actors: {
      moine: { conditions: [], features: [], numbers: { ki_save_dc: 14 } },
      orc: { conditions: [], features: [], numbers: { "save.str": 3 } },
      allie: { conditions: [], features: [], numbers: {} },
    },
  };
  const avec = { actorId: "moine", ctx: MOINE, originId: "open-hand", round: 1, currentTurn: "moine" };

  it("Technique de la Paume (Repousser) : sauvegarde de Force ratée, la cible poussée de 4,5 m depuis le moine", () => {
    const paume = zEffectPayload.parse({
      targets: { kind: "creature" },
      effects: [{ action: "saving_throw", who: "target", ability: "str", dc: { op: "ref", name: "ki_save_dc" }, on_fail: [{ action: "move", who: "target", forced: { metres: 4.5, direction: "away", from: "self", max_size: "large" } }] }],
      durable_effects: [],
      variants: null,
    });
    const r = runEffectList({ ...avec, effects: paume.effects, durableEffects: [], targetIds: ["orc"], rng: faces(4) });
    expect(r.ok && r.effects).toContainEqual({ action: "move", who: "orc", forced: { metres: 4.5, direction: "away", from: "moine", max_size: "large" } });
  });

  it("Foulée brumeuse et Porte dimensionnelle (lieu décrit, un compagnon) : l'effet `teleport` sur soi", () => {
    const r = runEffectList({ ...avec, effects: [{ action: "teleport", who: "self", range_m: 150, to: "described", companions: 1 }], durableEffects: [], targetIds: ["moine"], rng: faces() });
    expect(r.ok && r.effects).toEqual([{ action: "teleport", who: "moine", range_m: 150, to: "described", companions: 1 }]);
  });

  it("l'échange de places nomme l'autre créature par sa cible", () => {
    const r = runEffectList({ ...avec, effects: [{ action: "teleport", who: "self", range_m: 9, swap_with: "target" }], durableEffects: [], targetIds: ["allie"], rng: faces() });
    expect(r.ok && r.effects).toEqual([{ action: "teleport", who: "moine", range_m: 9, swap_with: "allie" }]);
  });
});
