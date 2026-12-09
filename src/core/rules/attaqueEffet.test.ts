import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import type { FormulaNode } from "../formula/ast";
import { zEffectPayload } from "../schemas/rule-blocks/effectVocabulary";
import { runEffectList } from "./effectList";
import { runTriggers, zEffect, type EffectNode, type TriggerContext } from "./triggers";

/**
 * V4-104 (brique C2) — le jet d'attaque comme effet du vocabulaire commun :
 * attaque de corps à corps ou à distance, d'arme ou de sort, bonus en
 * formule, branches `on_hit` et `on_miss`. Le d20 vient du `Rng` injecté
 * (règle absolue 8) ; un 20 naturel touche et double les dés de la branche,
 * un 1 naturel rate. Exemples du SRD 5.2.1.
 */

/** Rend les faces données dans l'ordre (1 à `max`). */
function faces(...valeurs: number[]): Rng {
  let i = 0;
  return {
    nextInt(max: number) {
      if (i >= valeurs.length) throw new Error("plus de dé prévu dans le test");
      const v = valeurs[i++]!;
      if (v < 1 || v > max) throw new Error(`face ${v} hors du dé ${max}`);
      return v - 1;
    },
  };
}

const d = (count: number, faces: number) => ({ op: "dice" as const, count, faces });
const num = (value: number) => ({ op: "num" as const, value });
const plus = (a: FormulaNode, b: FormulaNode): FormulaNode => ({ op: "add", args: [a, b] });

/** Un loup (+4), une goule (+4), un mage (attaque de sort +5), et une guerrière (CA 16, Constitution +2). */
const SCENE: TriggerContext = {
  actors: {
    loup: { conditions: [], features: [], numbers: { "attack.bite": 4 } },
    goule: { conditions: [], features: [], numbers: {} },
    mage: { conditions: [], features: [], numbers: { "spell.attack": 5 } },
    guerriere: { conditions: [], features: [], numbers: { ac: 16, "save.con": 2 } },
    inconnu: { conditions: [], features: [], numbers: {} },
  },
};

/** Loup, Morsure : +4, 1d6 + 2 perforants, À terre (le filtre « taille M ou moins » vient avec V4-107). */
const MORSURE_DU_LOUP: EffectNode = {
  action: "attack",
  who: "target",
  reach: "melee",
  source: "weapon",
  bonus: { op: "ref", name: "attack.bite" },
  on_hit: [
    { action: "deal_damage", who: "target", amount: plus(d(1, 6), num(2)), damage_type: "piercing" },
    { action: "apply_condition", who: "target", key: "prone" },
  ],
};

function lancer(effect: EffectNode, actorId: string, rng: Rng, targetIds: string[] = ["guerriere"]) {
  const r = runEffectList({ effects: [effect], durableEffects: [], actorId, targetIds, ctx: SCENE, originId: "test", currentTurn: null, round: 1, rng });
  if (!r.ok) throw new Error(r.detail);
  return r;
}

describe("V4-104 — l'effet « jet d'attaque » (C2)", () => {
  it("se valide dans zEffect, branches comprises", () => {
    expect(zEffect.safeParse(MORSURE_DU_LOUP).success).toBe(true);
    expect(zEffect.safeParse({ ...MORSURE_DU_LOUP, reach: "touch" }).success).toBe(false);
    expect(zEffect.safeParse({ ...MORSURE_DU_LOUP, source: "breath" }).success).toBe(false);
  });

  it("touche : le jet, puis les effets de la branche on_hit, par la même exécution que les autres effets", () => {
    // d20 = 12 (+4 = 16 contre CA 16 : touché), puis 1d6 = 3.
    const r = lancer(MORSURE_DU_LOUP, "loup", faces(12, 3));
    expect(r.effects).toEqual([
      { action: "attack", who: "guerriere", by: "loup", reach: "melee", source: "weapon", natural: 12, total: 16, ac: 16, hit: true, critical: false },
      { action: "deal_damage", who: "guerriere", amount: 5, damage_type: "piercing" },
      { action: "apply_condition", who: "guerriere", key: "prone" },
    ]);
  });

  it("rate : la branche on_miss seule, aucun dé de dégâts", () => {
    const avecRate: EffectNode = { ...MORSURE_DU_LOUP, on_miss: [{ action: "narrate_hint", text: "Les crocs claquent dans le vide." }] } as EffectNode;
    const r = lancer(avecRate, "loup", faces(11)); // 11 + 4 = 15 < 16
    expect(r.effects.map((e) => e.action)).toEqual(["attack", "narrate_hint"]);
    expect(r.effects[0]).toMatchObject({ hit: false, total: 15 });
  });

  it("20 naturel : touche quelle que soit la CA, et double les dés (jamais le bonus fixe)", () => {
    const sansChance: EffectNode = { ...MORSURE_DU_LOUP, bonus: num(-10) } as EffectNode;
    // d20 = 20, puis 2d6 = 4 + 5, + 2.
    const r = lancer(sansChance, "loup", faces(20, 4, 5));
    expect(r.effects[0]).toMatchObject({ natural: 20, hit: true, critical: true });
    expect(r.effects[1]).toEqual({ action: "deal_damage", who: "guerriere", amount: 11, damage_type: "piercing" });
  });

  it("1 naturel : rate quelle que soit la CA", () => {
    const r = lancer({ ...MORSURE_DU_LOUP, bonus: num(30) } as EffectNode, "loup", faces(1));
    expect(r.effects[0]).toMatchObject({ natural: 1, hit: false, critical: false });
    expect(r.effects).toHaveLength(1);
  });

  it("CA inconnue : pas de verdict inventé, aucune branche (la table tranche)", () => {
    const r = lancer(MORSURE_DU_LOUP, "loup", faces(15), ["inconnu"]);
    expect(r.effects).toEqual([{ action: "attack", who: "inconnu", by: "loup", reach: "melee", source: "weapon", natural: 15, total: 19, ac: null, hit: null, critical: false }]);
  });

  it("Goule, Griffes : à la touche, une sauvegarde de Constitution DD 10, ou Paralysée jusqu'à la fin de son prochain tour", () => {
    const griffes = zEffectPayload.parse({
      targets: { kind: "creature", count: { op: "num", value: 1 } },
      effects: [
        {
          action: "attack",
          who: "target",
          reach: "melee",
          source: "weapon",
          bonus: { op: "num", value: 4 },
          on_hit: [
            { action: "deal_damage", who: "target", amount: { op: "add", args: [d(1, 4), num(2)] }, damage_type: "slashing" },
            { action: "saving_throw", who: "target", ability: "con", dc: num(10), on_fail: [{ action: "apply_effect", who: "target", effect: "paralysie" }] },
          ],
        },
      ],
      durable_effects: [
        {
          id: "paralysie",
          label: { fr: "Paralysé" },
          conditions: ["paralyzed"],
          modifiers: [],
          duration: { unit: "until_turn_end", whose: "bearer", which: "next" },
          concentration: false,
          ends_on: [],
          token: null,
        },
      ],
    });
    // d20 = 14 (18, touché), 1d4 = 2, sauvegarde d20 = 5 (+2 = 7 < 10 : ratée).
    const r = runEffectList({ effects: griffes.effects, durableEffects: griffes.durable_effects, actorId: "goule", targetIds: ["guerriere"], ctx: SCENE, originId: "griffes", currentTurn: "goule", round: 2, rng: faces(14, 2, 5) });
    if (!r.ok) throw new Error(r.detail);
    expect(r.effects.map((e) => e.action)).toEqual(["attack", "deal_damage", "saving_throw", "apply_effect"]);
    expect(r.effects[1]).toMatchObject({ amount: 4 });
    expect(r.applied).toHaveLength(1);
    expect(r.applied[0]).toMatchObject({ bearer: "guerriere", source: "goule", conditions: ["paralyzed"] });
  });

  it("Goule, Griffes : au critique, les dés des dégâts de la branche doublent, pas ceux de la sauvegarde", () => {
    const griffes: EffectNode = {
      action: "attack",
      who: "target",
      reach: "melee",
      source: "weapon",
      bonus: num(4),
      on_hit: [
        { action: "saving_throw", who: "target", ability: "con", dc: num(10), on_fail: [{ action: "deal_damage", who: "target", amount: d(1, 4) }] },
      ],
    };
    // d20 = 20 ; sauvegarde 3 (+2 = 5, ratée) ; 2d4 = 1 + 4.
    const r = lancer(griffes, "goule", faces(20, 3, 1, 4));
    expect(r.effects.map((e) => e.action)).toEqual(["attack", "saving_throw", "deal_damage"]);
    expect(r.effects[2]).toMatchObject({ amount: 5 });
  });

  it("Rayon de givre : une attaque de sort à distance, 1d10 de froid et la vitesse réduite de 3 m", () => {
    const rayon: EffectNode = {
      action: "attack",
      who: "target",
      reach: "ranged",
      source: "spell",
      bonus: { op: "ref", name: "spell.attack" },
      on_hit: [
        { action: "deal_damage", who: "target", amount: d(1, 10), damage_type: "cold" },
        {
          action: "apply_modifier",
          who: "target",
          modifier: { target: "speed.walk", op: "add", value: -3, source: "ray-of-frost", label: "Rayon de givre", layer: 5 },
        },
      ],
    };
    const r = lancer(rayon, "mage", faces(11, 7)); // 11 + 5 = 16 : touché
    expect(r.effects[0]).toMatchObject({ reach: "ranged", source: "spell", total: 16, hit: true });
    expect(r.effects[1]).toEqual({ action: "deal_damage", who: "guerriere", amount: 7, damage_type: "cold" });
    expect(r.effects[2]).toMatchObject({ action: "apply_modifier", who: "guerriere" });
  });

  it("une règle écrite en déclencheur émet attack_hit pour l'attaquant", () => {
    const r = runTriggers({
      event: { event: "turn_start", subject: "loup" },
      triggers: [
        { id: "morsure", when: { event: "turn_start" }, then: [MORSURE_DU_LOUP] },
        { id: "vu", when: { event: "attack_hit" }, then: [{ action: "narrate_hint", text: "touché" }] },
      ],
      ctx: { actors: { ...SCENE.actors, target: SCENE.actors.guerriere! } },
      rng: faces(12, 3),
    });
    expect(r.failures).toEqual([]);
    expect(r.trace).toContain("attack_hit -> vu (profondeur 2)");
  });
});
