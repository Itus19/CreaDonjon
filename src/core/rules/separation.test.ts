import { describe, expect, it } from "vitest";
import { effectFromRow, effectToRow, instantiateDurableEffect } from "./durableEffects";
import { effetsRompusParLaDistance, phraseDeLaSeparation } from "./separation";
import type { DurableEffect } from "../schemas/rule-blocks/effectVocabulary";

const lien: DurableEffect = { id: "warding-bond", label: { fr: "Lien de protection" }, conditions: [], modifiers: [], duration: { unit: "hour", amount: 1 }, concentration: false, ends_on: [], token: null, ends_beyond_m: 18 };
const pose = instantiateDurableEffect(lien, { bearer: "participant:brann", source: "pj", activationId: "warding-bond", currentTurn: null, round: 1 });

describe("V4-195 — Lien de protection : fin à plus de 18 m", () => {
  it("la distance figée à la pose survit au rangement", () => {
    const relu = effectFromRow({ id: "r1", ...effectToRow(pose, "warding-bond") }, "participant:brann");
    expect(relu?.finAuDelaDe).toBe(18);
  });

  it("à 18 m il tient ; à 19,5 m il tombe ; sans position, il tient", () => {
    const pos = (ici: Record<string, { x: number; y: number } | null>) => (cle: string) => ici[cle] ?? null;
    expect(effetsRompusParLaDistance([pose], pos({ "participant:brann": { x: 0, y: 0 }, pj: { x: 18, y: 0 } }))).toEqual([]);
    expect(effetsRompusParLaDistance([pose], pos({ "participant:brann": { x: 0, y: 0 }, pj: { x: 19.5, y: 0 } }))).toEqual([pose]);
    expect(effetsRompusParLaDistance([pose], pos({ "participant:brann": { x: 0, y: 0 } }))).toEqual([]);
  });

  it("la phrase dit la distance", () => {
    expect(phraseDeLaSeparation(pose, "Brann")).toBe("Lien de protection prend fin : Brann et son lanceur sont à plus de 18 m l'un de l'autre.");
  });
});

describe("V4-197 — un effet sur soi lié à son objet de sort (la réplique à plus de 36 m)", () => {
  const double: DurableEffect = { id: "double", label: { fr: "Double" }, conditions: [], modifiers: [], duration: { unit: "minute", amount: 1 }, concentration: false, ends_on: [], token: null, ends_beyond_m: 36 };
  const soi = instantiateDurableEffect(double, { bearer: "pj", source: "pj", activationId: "double", currentTurn: null, round: 1 });
  const pos = () => ({ x: 0, y: 0 });

  it("sans mesure de l'objet, un effet sur soi n'est jamais rompu", () => {
    expect(effetsRompusParLaDistance([soi], pos)).toEqual([]);
  });

  it("se mesure à l'objet : 36 m tient, 37,5 m tombe, sans objet il tient", () => {
    expect(effetsRompusParLaDistance([soi], pos, () => ({ x: 36, y: 0 }))).toEqual([]);
    expect(effetsRompusParLaDistance([soi], pos, () => ({ x: 37.5, y: 0 }))).toEqual([soi]);
    expect(effetsRompusParLaDistance([soi], pos, () => null)).toEqual([]);
    expect(phraseDeLaSeparation(soi, "Ilsa")).toBe("Double prend fin : son objet est à plus de 36 m de Ilsa.");
  });
});
