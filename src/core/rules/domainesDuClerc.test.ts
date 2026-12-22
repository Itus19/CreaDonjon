import { describe, expect, it } from "vitest";
import { applyPatches } from "./patches";
import type { ResolvedFeature } from "./sheet";
import type { ActivationBlockData } from "../schemas/rule-blocks/playable";
import { zPatch } from "../schemas/rule-blocks/primitives";
import { CIBLE_ORIGINE_OBJET, CLE_PAS_OBJET, CLE_PLACEMENT_OBJET, origineNommee, pasDeLObjet, reglesDOrigine, vitesseDeLObjetDeSort } from "./targeting";

// V4-197 — les briques génériques des domaines du clerc. Données inventées.

describe("la retouche `activation.<id>.follow_up`", () => {
  it("branche une suite sur la réaction de l'autre règle, sans toucher aux autres activations", () => {
    const eclat: ActivationBlockData = {
      activations: [
        { id: "lueur", label: { fr: "Lueur" }, cost: { action: "reaction", resources: [] }, targets: { kind: "self" }, effects: [], variants: null },
        { id: "autre", label: { fr: "Autre" }, cost: { action: "none", resources: [] }, targets: { kind: "self" }, effects: [], variants: null },
      ],
      durable_effects: [],
    };
    const patch = zPatch.parse({ rule: "base", field: "activation.lueur.follow_up", value: "lueur-pv" });
    const features: ResolvedFeature[] = [
      { key: "base", label: "Base", source: "subclass:x", modifiers: [], activation: eclat },
      { key: "plus", label: "Plus", source: "subclass:x", modifiers: [], patches: [patch] } as ResolvedFeature,
    ];
    const [a, b] = applyPatches(features)[0]!.activation!.activations;
    expect(a!.follow_up).toBe("lueur-pv");
    expect(b!.follow_up).toBeUndefined();
  });
});

describe("le pas que la règle donne à son objet de sort (`object_move`)", () => {
  it("se lit sur l'objet quand la table des sorts ne le connaît pas : la pose au tour du lancer, le pas ensuite", () => {
    const once = { [CLE_PLACEMENT_OBJET]: "2:0", [CLE_PAS_OBJET]: pasDeLObjet({ placement_m: 9, per_turn_m: 9 }) };
    expect(vitesseDeLObjetDeSort("replique-maison", once, "2:0")).toBe(9);
    expect(vitesseDeLObjetDeSort("replique-maison", { ...once, [CLE_PAS_OBJET]: pasDeLObjet({ placement_m: 18, per_turn_m: 3 }) }, "3:0")).toBe(3);
    expect(vitesseDeLObjetDeSort("replique-maison", { [CLE_PLACEMENT_OBJET]: "2:0" }, "2:0")).toBeNull();
  });
});

describe("lancer depuis son objet de sort (`spell_origin.own_object`)", () => {
  it("les règles des effets qui le permettent, et la phrase qui nomme l'objet après « depuis »", () => {
    expect(reglesDOrigine([{ modifiers: [{ target: CIBLE_ORIGINE_OBJET }], ruleKey: "double" }, { modifiers: [{ target: "ac" }], ruleKey: "autre" }])).toEqual(["double"]);
    expect(origineNommee("Je lance une vague tonnante depuis mon double", "Invocation du double")).toBe(true);
    expect(origineNommee("Je lance une vague tonnante", "Double ethere")).toBe(false);
  });
});
