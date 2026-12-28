import { describe, expect, it } from "vitest";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { zPatch } from "../schemas/rule-blocks/primitives";
import { retoucherHorsDeLaFiche } from "./patches";

/** V4-197 (Maléfice occulte) — une aptitude retouche un sort qu'elle ne possède pas : ses variantes, ses effets qui durent. Données inventées. */

const SORT = zActivationBlockData.parse({
  activations: [
    {
      id: "fleau",
      label: { fr: "Fléau" },
      cost: { action: "bonus", resources: [] },
      targets: { kind: "creature" },
      effects: [{ action: "apply_effect", who: "target", effect: "fleau-for" }],
      variants: [
        { id: "for", label: { fr: "Force" }, effects: [{ action: "apply_effect", who: "target", effect: "fleau-for" }] },
        { id: "dex", label: { fr: "Dextérité" }, effects: [{ action: "apply_effect", who: "target", effect: "fleau-dex" }] },
      ],
    },
  ],
  durable_effects: [
    { id: "fleau-for", label: { fr: "Fléau" }, conditions: [], modifiers: [], duration: { unit: "hour", amount: 1 }, concentration: true, ends_on: [], token: null },
    { id: "fleau-dex", label: { fr: "Fléau" }, conditions: [], modifiers: [], duration: { unit: "hour", amount: 1 }, concentration: true, ends_on: [], token: null },
  ],
});

const VARIANTES = {
  replace: [{ id: "dex", label: { fr: "Dextérité" }, effects: [{ action: "apply_effect", who: "target", effect: "fleau-dex" }, { action: "apply_effect", who: "target", effect: "fleau-dex-plus" }] }],
};
const AJOUT = {
  append: [{ id: "fleau-dex-plus", label: { fr: "Fléau aggravé" }, conditions: [], modifiers: [{ target: "save.dex", op: "disadvantage", value: 1 }], duration: { unit: "hour", amount: 1 }, concentration: false, ends_on: [], token: null, ends_with: "fleau-dex" }],
};

describe("retoucherHorsDeLaFiche", () => {
  it("le champ `durable_effect.*` accepte `durable_effects` (ajouts) dans le vocabulaire des retouches", () => {
    expect(zPatch.safeParse({ rule: "fleau", field: "durable_effects", value: AJOUT }).success).toBe(true);
  });

  it("applique les retouches des aptitudes qui visent la règle, et elles seules", () => {
    const aptitudes = [{ key: "pacte", patches: [{ rule: "fleau", field: "activation.fleau.variants", value: VARIANTES }, { rule: "fleau", field: "durable_effects", value: AJOUT }, { rule: "autre", field: "aura.radius", value: 9 }] }];
    const b = retoucherHorsDeLaFiche(aptitudes, "fleau", SORT);
    const dex = b.activations[0]!.variants!.find((v) => v.id === "dex")!;
    expect(dex.effects.map((e) => (e.action === "apply_effect" ? e.effect : e.action))).toEqual(["fleau-dex", "fleau-dex-plus"]);
    expect(b.activations[0]!.variants!.find((v) => v.id === "for")!.effects).toHaveLength(1);
    expect(b.durable_effects.map((d) => d.id)).toEqual(["fleau-for", "fleau-dex", "fleau-dex-plus"]);
  });

  it("sans retouche vers la règle, le bloc reste le même", () => {
    expect(retoucherHorsDeLaFiche([{ key: "x" }], "fleau", SORT)).toBe(SORT);
  });

  it("un effet ajouté déjà là n'est pas doublé", () => {
    const deux = [{ key: "a", patches: [{ rule: "fleau", field: "durable_effects", value: AJOUT }] }, { key: "b", patches: [{ rule: "fleau", field: "durable_effects", value: AJOUT }] }];
    expect(retoucherHorsDeLaFiche(deux, "fleau", SORT).durable_effects).toHaveLength(3);
  });
});
