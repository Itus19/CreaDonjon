import { describe, expect, it } from "vitest";
import type { ResolvedFeature } from "./sheet";
import { applyPatches, SEPARATEUR_DE_VARIANTE } from "./patches";
import type { ActivationBlockData } from "../schemas/rule-blocks/playable";

// V4-197 — une activation de la fenêtre du jet qui porte des variantes : une activation sœur par variante. Données inventées.

const L = (fr: string) => ({ fr, en: fr });
const conv = (t: string) => ({ id: t, label: L(t === "fire" ? "Feu" : "Froid"), effects: [], roll_operations: [{ op: "convert_damage" as const, damage_type: t }] });
const bloc: ActivationBlockData = {
  activations: [
    {
      id: "frappe",
      label: L("Frappe"),
      cost: { action: "none", resources: [] },
      targets: { kind: "self" },
      effects: [],
      variants: [conv("fire"), conv("cold")],
      trigger: { on: "roll", roll: "damage", subject: "self", when: "rolled" },
      limit: { per: "turn" },
      follow_up: "pousser",
    },
    { id: "pousser", label: L("Pousser"), cost: { action: "none", resources: [] }, targets: { kind: "creature" }, effects: [], variants: [conv("fire")] },
    {
      id: "defense",
      label: L("Défense"),
      cost: { action: "reaction", resources: [] },
      targets: { kind: "self" },
      effects: [],
      variants: [{ id: "fire", label: L("Feu"), effects: [], damage_type: "fire" }],
      trigger: { on: "roll", roll: "damage", subject: "attack_against_self", when: "rolled" },
    },
  ],
  durable_effects: [],
} as ActivationBlockData;
const feature = { key: "moine", label: "Moine", source: "subclass:x", modifiers: [], activation: bloc } as ResolvedFeature;

describe("les variantes d'une activation de la fenêtre du jet, dépliées", () => {
  const ids = () => applyPatches([feature])[0]!.activation!.activations.map((a) => a.id);

  it("une activation sœur par variante, ses opérations et son libellé ; la limite partagée ; la suite gardée", () => {
    const [feu, froid] = applyPatches([feature])[0]!.activation!.activations;
    expect(feu).toMatchObject({ id: `frappe${SEPARATEUR_DE_VARIANTE}fire`, label: { fr: "Frappe (Feu)" }, roll_operations: [{ op: "convert_damage", damage_type: "fire" }], limit: { per: "turn", group: "frappe" }, follow_up: "pousser", variants: null });
    expect(froid).toMatchObject({ id: `frappe${SEPARATEUR_DE_VARIANTE}cold`, roll_operations: [{ op: "convert_damage", damage_type: "cold" }] });
  });

  it("une activation sans déclencheur de jet, ou dont la variante suit le type des dégâts subis, reste telle quelle", () => {
    expect(ids()).toEqual([`frappe${SEPARATEUR_DE_VARIANTE}fire`, `frappe${SEPARATEUR_DE_VARIANTE}cold`, "pousser", "defense"]);
  });
});
