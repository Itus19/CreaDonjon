import { describe, expect, it } from "vitest";
import { zEffectPayload, zEffectTargets } from "./effectVocabulary";
import { zActivation } from "./playable";

/**
 * V4-61 (ADR 0152) — la charge d'effets commune : qui est visé, ce que ça
 * fait, ce qui dure, les variantes. Les exemples sont du SRD 5.2.1.
 */

/** Immobilisation de personne (SRD 5.2.1) : sauvegarde de Sagesse, Paralysé, sauvegarde répétée, concentration. */
const IMMOBILISATION = {
  targets: { kind: "creature", range: { value: 18, unit: "m" }, must_see: true },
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
};

describe("zEffectPayload", () => {
  it("lit la charge d'un sort sans coût, variantes et effets qui durent par défaut", () => {
    const lu = zEffectPayload.parse({ targets: { kind: "self" }, effects: [{ action: "temp_hp", who: "self", amount: { op: "num", value: 7 } }] });
    expect(lu.durable_effects).toEqual([]);
    expect(lu.variants).toBeNull();
  });

  it("lit Immobilisation de personne : sauvegarde à branches, état qui dure, sauvegarde répétée", () => {
    const lu = zEffectPayload.parse(IMMOBILISATION);
    expect(lu.durable_effects[0].repeat_save?.ability).toBe("wis");
  });

  it("refuse un effet posé que la charge ne décrit pas, même dans une variante", () => {
    const r = zEffectPayload.safeParse({
      ...IMMOBILISATION,
      variants: [{ id: "v", label: { fr: "V" }, effects: [{ action: "apply_effect", who: "target", effect: "absent" }] }],
    });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toContain("absent");
  });

  it("refuse un type d'effet hors du vocabulaire fermé (le « leap » d'un seul sort)", () => {
    const r = zEffectPayload.safeParse({ targets: { kind: "self" }, effects: [{ action: "leap", who: "self" }] });
    expect(r.success).toBe(false);
  });
});

describe("zEffectTargets", () => {
  it("une zone géométrique en mètres : Mains brûlantes, cône de 4,5 m depuis soi", () => {
    expect(zEffectTargets.safeParse({ kind: "area", area: { shape: "cone", size: 4.5, origin: "self" } }).success).toBe(true);
  });

  it("une cible « zone » sans zone, ou une zone sans cible « zone », est refusée", () => {
    expect(zEffectTargets.safeParse({ kind: "area" }).success).toBe(false);
    expect(zEffectTargets.safeParse({ kind: "creature", area: { shape: "sphere", size: 6, origin: "point" } }).success).toBe(false);
  });
});

describe("l'activation emploie le vocabulaire commun", () => {
  it("une charge d'effets, avec un coût, est une activation valide", () => {
    // Sans l'effet qui dure : un bloc `activation` le décrit à côté de ses activations, pas dedans.
    const charge = { targets: IMMOBILISATION.targets, effects: [{ action: "temp_hp", who: "self", amount: { op: "num", value: 1 } }] };
    const r = zActivation.safeParse({
      id: "hold-person",
      label: { fr: "Immobilisation de personne" },
      cost: { action: "magic", resources: [], slot: { level: 2 } },
      variants: null,
      ...charge,
    });
    expect(r.success).toBe(true);
  });
});
