import { describe, expect, it } from "vitest";
import { clignoteALaFinDuTour, horsDAtteinteEthere, MARQUE_ETHERE, phraseDuClignotement } from "./clignotement";
import { conditionLabel } from "./weaponMastery";
import { effectFromRow, effectToRow, instantiateDurableEffect } from "./durableEffects";
import type { DurableEffect } from "../schemas/rule-blocks/effectVocabulary";

const de = (v: number) => ({ nextInt: () => v - 1 });
const def: DurableEffect = { id: "blink", label: { fr: "Clignotement" }, conditions: [], modifiers: [], duration: { unit: "minute", amount: 1 }, concentration: false, ends_on: [], token: null, blink: true };

describe("Clignotement : le d6 de fin de tour (V4-195)", () => {
  const pose = instantiateDurableEffect(def, { activationId: "spell:blink", bearer: "pj", source: "pj", locale: "fr", round: 1, currentTurn: "pj" });

  it("l'effet posé clignote, et sa ligne en base le garde", () => {
    expect(pose.clignote).toBe(true);
    const l = effectToRow(pose, "blink");
    expect(effectFromRow({ id: "e1", label: l.label, source_key: "blink", modifiers: l.modifiers, duration: l.duration, payload: l.payload }, "pj")?.clignote).toBe(true);
  });

  it("4 à 6 : sur le Plan Éthéré ; 1 à 3 : il reste", () => {
    expect(clignoteALaFinDuTour([pose], "pj", de(4))?.ethere).toBe(true);
    expect(clignoteALaFinDuTour([pose], "pj", de(6))?.ethere).toBe(true);
    expect(clignoteALaFinDuTour([pose], "pj", de(3))?.ethere).toBe(false);
    expect(clignoteALaFinDuTour([pose], "autre", de(6))).toBeNull();
  });

  it("la phrase dit le dé et le passage", () => {
    expect(phraseDuClignotement({ effet: pose, de: 5, ethere: true }, "Ysolde")).toContain("Plan Éthéré");
    expect(phraseDuClignotement({ effet: pose, de: 2, ethere: false }, "Ysolde")).toContain("reste sur ce plan");
  });

  it("à la table, la marque met la ligne hors d'atteinte des autres, pas d'elle-même", () => {
    const cible = { id: "l1", conditions: [MARQUE_ETHERE] };
    expect(horsDAtteinteEthere(cible, "l2")).toBe(true);
    expect(horsDAtteinteEthere(cible, "l1")).toBe(false);
    expect(horsDAtteinteEthere({ id: "l1", conditions: [] }, "l2")).toBe(false);
    expect(conditionLabel(MARQUE_ETHERE)).toBe("Sur le Plan Éthéré");
  });
});
