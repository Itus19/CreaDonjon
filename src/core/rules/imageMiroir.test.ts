import { describe, expect, it } from "vitest";
import { coupSurLesDoubles, effetADoubles, phraseDesDoubles, voitAuTraversDesDoubles } from "./imageMiroir";
import { effectFromRow, effectToRow, instantiateDurableEffect, type ActiveDurableEffect } from "./durableEffects";
import type { DurableEffect } from "../schemas/rule-blocks/effectVocabulary";

const des = (...valeurs: number[]) => ({ nextInt: () => (valeurs.shift() ?? 1) - 1 });

describe("Image miroir : des doubles qui détournent les attaques (V4-195)", () => {
  it("un d6 par double ; un 3 ou plus détourne le coup et détruit un double", () => {
    expect(coupSurLesDoubles(3, des(1, 2, 3))).toEqual({ detourne: true, des: [1, 2, 3], restants: 2 });
    expect(coupSurLesDoubles(2, des(1, 2))).toEqual({ detourne: false, des: [1, 2], restants: 2 });
    expect(coupSurLesDoubles(1, des(6))).toEqual({ detourne: true, des: [6], restants: 0 });
  });

  it("un assaillant Aveuglé, à vision aveugle ou véritable n'est pas trompé", () => {
    expect(voitAuTraversDesDoubles({ conditions: ["blinded"], senses: {} })).toBe(true);
    expect(voitAuTraversDesDoubles({ conditions: [], senses: { blindsight: 9 } })).toBe(true);
    expect(voitAuTraversDesDoubles({ conditions: [], senses: { truesight: 36 } })).toBe(true);
    expect(voitAuTraversDesDoubles({ conditions: [], senses: { darkvision: 18 } })).toBe(false);
  });

  it("l'effet posé porte trois doubles, gardés par sa ligne en base", () => {
    const def: DurableEffect = { id: "mirror-image", label: { fr: "Image miroir" }, conditions: [], modifiers: [], duration: { unit: "minute", amount: 1 }, concentration: false, ends_on: [], token: null, duplicates: 3 };
    const pose = instantiateDurableEffect(def, { activationId: "spell:mirror-image", bearer: "pj", source: "pj", locale: "fr", round: 1, currentTurn: "pj" });
    expect(pose.doubles).toBe(3);
    const ligne = effectToRow({ ...pose, doubles: 1 }, "mirror-image");
    const relu = effectFromRow({ id: "e1", label: ligne.label, source_key: "mirror-image", modifiers: ligne.modifiers, duration: ligne.duration, payload: ligne.payload }, "pj") as ActiveDurableEffect;
    expect(relu.doubles).toBe(1);
    expect(effetADoubles([relu], "pj")?.instanceId).toBe("e1");
    expect(effetADoubles([{ ...relu, doubles: 0 }], "pj")).toBeUndefined();
  });

  it("la phrase dit les dés et ce qui reste", () => {
    expect(phraseDesDoubles({ detourne: true, des: [4], restants: 0 }, "Ysolde")).toContain("le sort prend fin");
    expect(phraseDesDoubles({ detourne: false, des: [1, 2], restants: 2 }, "Ysolde")).toContain("Ysolde est touché·e");
  });
});
