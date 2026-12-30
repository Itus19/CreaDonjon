import { describe, expect, it } from "vitest";
import { chargeDuSortRange, sortRangeDansLaPhrase, sortRangeAdmis } from "./glypheASort";

const immobilisation = {
  targets: { kind: "creature" as const },
  effects: [{ action: "saving_throw" as const, who: "target", ability: "wis", dc: { op: "ref" as const, name: "spell_save_dc" }, on_fail: [{ action: "apply_effect" as const, who: "target", effect: "hold-person" }], on_pass: [] }],
  durable_effects: [{ id: "hold-person", label: { fr: "Immobilisation" }, conditions: ["paralyzed"], modifiers: [], duration: { unit: "minute" as const, amount: 1 }, concentration: true, ends_on: [], token: null }],
  variants: null,
};

describe("V4-195 (Glyphe de garde) — le glyphe à sort", () => {
  it("la charge du sort rangé : ses effets sur qui déclenche, la caractéristique de sa sauvegarde, sans concentration", () => {
    const c = chargeDuSortRange(immobilisation as never);
    expect(c.carac).toBe("wis");
    expect(c.effects).toHaveLength(1);
    expect(c.durableEffects[0]?.concentration).toBe(false);
  });
  it("la phrase nomme le sort rangé parmi ceux que le lanceur connaît", () => {
    const sorts = [{ key: "hold-person", nom: "Immobilisation de personne", niveau: 2 }, { key: "fireball", nom: "Boule de feu", niveau: 3 }];
    expect(sortRangeDansLaPhrase("je trace un glyphe et j'y range Boule de feu", sorts)?.key).toBe("fireball");
    expect(sortRangeDansLaPhrase("je trace un glyphe explosif", sorts)).toBeNull();
  });
  it("le sort rangé est du 3e niveau au plus, et pas au-dessus de l'emplacement du glyphe", () => {
    expect(sortRangeAdmis(3, 3)).toBe(true);
    expect(sortRangeAdmis(4, 5)).toBe(false);
    expect(sortRangeAdmis(3, 2)).toBe(false);
    expect(sortRangeAdmis(0, 3)).toBe(false);
  });
});
