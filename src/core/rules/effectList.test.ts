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

/** V4-120 — Boule de feu : Dextérité DD 13, 8d6 de feu, la moitié sur une réussite. */
const HUIT_D6 = { op: "dice" as const, count: 8, faces: 6 };
const BOULE_DE_FEU = zEffectPayload.parse({
  targets: { kind: "creature" },
  effects: [
    {
      action: "saving_throw",
      who: "target",
      ability: "dex",
      dc: { op: "ref", name: "spell_save_dc" },
      on_fail: [{ action: "deal_damage", who: "target", amount: HUIT_D6, damage_type: "fire" }],
      on_pass: [{ action: "deal_damage", who: "target", amount: { op: "floor", args: [{ op: "div", args: [HUIT_D6, { op: "num", value: 2 }] }] }, damage_type: "fire" }],
    },
  ],
  durable_effects: [],
  variants: null,
});

const TROIS: TriggerContext = {
  actors: {
    mage: { conditions: [], features: [], numbers: { spell_save_dc: 13 } },
    b1: { conditions: [], features: [], numbers: { "save.dex": 0 } },
    b2: { conditions: [], features: [], numbers: { "save.dex": 0 } },
    b3: { conditions: [], features: [], numbers: { "save.dex": 0 } },
  },
};

describe("runEffectList — les dés d'un sort lancés une fois (V4-120)", () => {
  it("Boule de feu sur trois cibles : 8d6 lancés une fois, une sauvegarde chacune, la moitié pour qui la réussit", () => {
    // Huit d6 (total 28), puis trois d20 : 5 (raté), 15 (réussi), 2 (raté). Un dé de plus ferait échouer `faces`.
    const r = runEffectList({ ...base, ctx: TROIS, effects: BOULE_DE_FEU.effects, durableEffects: [], targetIds: ["b1", "b2", "b3"], rng: faces(1, 2, 3, 4, 5, 6, 4, 3, 5, 15, 2), sharedDice: true });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const degats = r.effects.flatMap((e) => (e.action === "deal_damage" ? [[e.who, e.amount, e.damage_type]] : []));
    expect(degats).toEqual([
      ["b1", 28, "fire"],
      ["b2", 14, "fire"],
      ["b3", 28, "fire"],
    ]);
  });

  it("le lanceur de dés de l'appelant reçoit la formule principale une fois, avec son rang", () => {
    const vus: unknown[] = [];
    const r = runEffectList({
      ...base,
      ctx: TROIS,
      effects: BOULE_DE_FEU.effects,
      durableEffects: [],
      targetIds: ["b1", "b2"],
      rng: faces(20, 1),
      sharedDice: (f, info) => {
        vus.push([f, info]);
        return 30;
      },
    });
    expect(vus).toEqual([[HUIT_D6, { action: "deal_damage", damageType: "fire", critical: false, index: 0 }]]);
    expect(r.ok && r.effects.flatMap((e) => (e.action === "deal_damage" ? [e.amount] : []))).toEqual([15, 30]);
  });

  it("sans cible, seuls les dés se lancent (le sort à la table, avant la sauvegarde demandée)", () => {
    let appels = 0;
    const r = runEffectList({ ...base, ctx: TROIS, effects: BOULE_DE_FEU.effects, durableEffects: [], targetIds: [], rng: faces(), sharedDice: () => ++appels * 10 });
    expect(r).toEqual({ ok: true, effects: [], applied: [] });
    expect(appels).toBe(1);
  });

  it("deux types de dégâts aux dés identiques se lancent à part (Colonne de flamme : feu et radiant)", () => {
    const cinq = { op: "dice" as const, count: 5, faces: 6 };
    const totaux: number[] = [];
    runEffectList({
      ...base,
      ctx: TROIS,
      effects: [
        { action: "deal_damage", who: "target", amount: cinq, damage_type: "fire" },
        { action: "deal_damage", who: "target", amount: cinq, damage_type: "radiant" },
      ],
      durableEffects: [],
      targetIds: ["b1"],
      rng: faces(),
      sharedDice: (_f, info) => {
        totaux.push(info.index);
        return 10;
      },
    });
    expect(totaux).toEqual([0, 1]);
  });
});

describe("runEffectList — l'attaque déjà lancée par l'appelant (V4-120)", () => {
  const TRAIT_DE_FEU = [{ action: "attack" as const, who: "target", reach: "ranged" as const, source: "spell" as const, bonus: { op: "ref" as const, name: "spell_attack_bonus" }, on_hit: [{ action: "deal_damage" as const, who: "target", amount: { op: "dice" as const, count: 1, faces: 10 }, damage_type: "fire" }] }];

  it("touché : la branche de la touche se joue, sans nouveau d20", () => {
    const r = runEffectList({ ...base, ctx: TROIS, effects: TRAIT_DE_FEU, durableEffects: [], targetIds: ["b1"], rng: faces(7), attackVerdict: { hit: true, critical: false } });
    expect(r).toEqual({ ok: true, effects: [{ action: "deal_damage", who: "b1", amount: 7, damage_type: "fire" }], applied: [] });
  });

  it("critique : les dés de la branche se doublent", () => {
    const r = runEffectList({ ...base, ctx: TROIS, effects: TRAIT_DE_FEU, durableEffects: [], targetIds: ["b1"], rng: faces(7, 3), attackVerdict: { hit: true, critical: true }, sharedDice: true });
    expect(r.ok && r.effects).toEqual([{ action: "deal_damage", who: "b1", amount: 10, damage_type: "fire" }]);
  });

  it("raté : rien ne se joue", () => {
    const r = runEffectList({ ...base, ctx: TROIS, effects: TRAIT_DE_FEU, durableEffects: [], targetIds: ["b1"], rng: faces(), attackVerdict: { hit: false, critical: false } });
    expect(r).toEqual({ ok: true, effects: [], applied: [] });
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

describe("V4-195 — Couteau de glace : les cibles après la première sont les voisines de l'explosion", () => {
  const COUTEAU = zEffectPayload.parse({
    targets: { kind: "creature" },
    effects: [
      { action: "attack", who: "target", reach: "ranged", source: "spell", bonus: { op: "num", value: 5 }, on_hit: [{ action: "deal_damage", who: "target", amount: { op: "num", value: 4 }, damage_type: "piercing" }] },
      { action: "saving_throw", who: "target", ability: "dex", dc: { op: "num", value: 13 }, splash_m: 1.5, on_fail: [{ action: "deal_damage", who: "target", amount: { op: "num", value: 6 }, damage_type: "cold" }] },
    ],
    durable_effects: [],
  });
  const scene: TriggerContext = {
    actors: {
      mage: { conditions: [], features: [], numbers: {} },
      b1: { conditions: [], features: [], numbers: { ac: 10, "save.dex": 0 } },
      b2: { conditions: [], features: [], numbers: { ac: 10, "save.dex": 0 } },
    },
  };

  it("la première est attaquée et sauvegarde ; la voisine ne fait que la sauvegarde", () => {
    // d20 d'attaque 15 (touche), JS de b1 5 (raté), JS de b2 5 (raté).
    const r = runEffectList({ ...base, ctx: scene, originId: "ice-knife", effects: COUTEAU.effects, durableEffects: [], targetIds: ["b1", "b2"], rng: faces(15, 5, 5) });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const attaques = r.effects.filter((e) => e.action === "attack");
    expect(attaques.map((a) => a.who)).toEqual(["b1"]);
    expect(r.effects.filter((e) => e.action === "saving_throw").map((s) => s.who)).toEqual(["b1", "b2"]);
    expect(r.effects.filter((e) => e.action === "deal_damage").map((d) => (d.action === "deal_damage" ? [d.who, d.damage_type] : null))).toEqual([
      ["b1", "piercing"],
      ["b1", "cold"],
      ["b2", "cold"],
    ]);
  });
});

describe("V4-247 — Flèche de foudre : une explosion qui épargne la cible (`splash_skips_target`)", () => {
  it("la cible subit les dégâts sans sauvegarder ; la voisine sauvegarde seule", () => {
    const FLECHE = zEffectPayload.parse({
      targets: { kind: "creature" },
      effects: [
        { action: "deal_damage", who: "target", amount: { op: "num", value: 9 }, damage_type: "lightning" },
        { action: "saving_throw", who: "target", ability: "dex", dc: { op: "num", value: 13 }, splash_m: 3, splash_skips_target: true, on_fail: [{ action: "deal_damage", who: "target", amount: { op: "num", value: 4 }, damage_type: "lightning" }] },
      ],
      durable_effects: [],
    });
    const scene: TriggerContext = { actors: { mage: { conditions: [], features: [], numbers: {} }, b1: { conditions: [], features: [], numbers: { "save.dex": 0 } }, b2: { conditions: [], features: [], numbers: { "save.dex": 0 } } } };
    // Un seul JS (b2, 5 : raté).
    const r = runEffectList({ ...base, ctx: scene, originId: "fleche", effects: FLECHE.effects, durableEffects: [], targetIds: ["b1", "b2"], rng: faces(5) });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.effects.filter((e) => e.action === "saving_throw").map((s) => s.who)).toEqual(["b2"]);
    expect(r.effects.filter((e) => e.action === "deal_damage").map((d) => (d.action === "deal_damage" ? [d.who, d.amount] : null))).toEqual([
      ["b1", 9],
      ["b2", 4],
    ]);
  });
});
