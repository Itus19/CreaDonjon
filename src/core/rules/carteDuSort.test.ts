import { describe, expect, it } from "vitest";
import { carteDuSort } from "./carteDuSort";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { zEffectsBlockData, type SpellCastingBlockData } from "../schemas/rule-blocks/spellBlocks";

/** V4-192 — la carte de la table d'un sort à effet qui dure, déduite de sa charge (une seule saisie). */
const benediction = zEffectsBlockData.parse({
  targets: { kind: "creature", count: { op: "add", args: [{ op: "num", value: 2 }, { op: "ref", name: "slot.level" }] } },
  effects: [{ action: "apply_effect", who: "target", effect: "bless" }],
  durable_effects: [
    {
      id: "bless",
      label: { fr: "Bénédiction" },
      conditions: [],
      modifiers: [{ target: "attack", op: "add", value: { op: "dice", count: { op: "num", value: 1 }, faces: { op: "num", value: 4 } } }],
      duration: { unit: "minute", amount: 1 },
      concentration: true,
      ends_on: [],
      token: null,
    },
  ],
  variants: null,
});

const incantation = (p: Partial<SpellCastingBlockData>): SpellCastingBlockData =>
  ({
    level: 1,
    school: "enchantment",
    casting_time: { unit: "action", amount: 1 },
    range: { kind: "distance", value: 9, unit: "m" },
    duration: { unit: "minute", amount: 1 },
    concentration: true,
    components: ["V", "S"],
    ritual: false,
    classes: ["cleric", "paladin"],
    ...p,
  }) as SpellCastingBlockData;

describe("carteDuSort", () => {
  it("donne une carte à un sort à effet qui dure : coût, emplacement, portée, cibles, effets", () => {
    const carte = carteDuSort({ key: "bless", label: { fr: "Bénédiction", en: "Bless" }, casting: incantation({}), effets: benediction });
    expect(carte).not.toBeNull();
    expect(zActivationBlockData.safeParse(carte).success).toBe(true);
    const a = carte!.activations[0]!;
    expect(a.id).toBe("bless");
    expect(a.cost).toEqual({ action: "magic", resources: [], slot: { level: 1 } });
    expect(a.targets.range).toEqual({ value: 9, unit: "m" });
    expect(a.targets.count).toEqual(benediction.targets.count);
    expect(a.effects).toEqual(benediction.effects);
    expect(carte!.durable_effects.map((d) => d.id)).toEqual(["bless"]);
  });

  it("une action Bonus coûte l'action Bonus ; le contact se mesure à 1,50 m", () => {
    const carte = carteDuSort({ key: "x", label: { fr: "X" }, casting: incantation({ casting_time: { unit: "bonus_action", amount: 1 }, range: { kind: "touch" } }), effets: benediction });
    expect(carte!.activations[0]!.cost.action).toBe("bonus");
    expect(carte!.activations[0]!.targets.range).toEqual({ value: 1.5, unit: "m" });
  });

  it("un sort sur soi n'a pas de portée", () => {
    const soi = zEffectsBlockData.parse({ ...benediction, targets: { kind: "self" }, effects: [{ action: "apply_effect", who: "self", effect: "bless" }] });
    const carte = carteDuSort({ key: "x", label: { fr: "X" }, casting: incantation({ range: { kind: "self" } }), effets: soi });
    expect(carte!.activations[0]!.targets).toEqual({ kind: "self" });
  });

  it("aucune carte pour un sort qui n'est pas un effet qui dure, ni pour une réaction", () => {
    const degats = zEffectsBlockData.parse({ targets: { kind: "creature" }, effects: [{ action: "deal_damage", who: "target", amount: { op: "num", value: 3 } }], durable_effects: [], variants: null });
    expect(carteDuSort({ key: "x", label: { fr: "X" }, casting: incantation({}), effets: degats })).toBeNull();
    expect(carteDuSort({ key: "x", label: { fr: "X" }, casting: incantation({ casting_time: { unit: "reaction", amount: 1 } }), effets: benediction })).toBeNull();
  });
});
