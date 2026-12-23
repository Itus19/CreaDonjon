import { describe, expect, it } from "vitest";
import { applyPatches } from "./patches";
import type { ResolvedFeature } from "./sheet";
import type { ActivationBlockData } from "../schemas/rule-blocks/playable";
import { zPatch } from "../schemas/rule-blocks/primitives";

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
