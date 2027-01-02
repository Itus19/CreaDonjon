import { describe, expect, it } from "vitest";
import { avantageDeSauvegardeDeLaFiche, avantageDeTestDeLaFiche, issueAvecLaFiche, supplementsDeLaCompetence, totalDeLaFiche } from "./jetsDeLaFiche";
import type { DerivedSheet } from "./sheet";

/** V4-130 — ce que la fiche donne aux jets de test et de sauvegarde, au-delà du bonus. */

const jet = (rollState: "normal" | "advantage" | "disadvantage" = "normal", sources: { label: string; value: number }[] = []) => ({ mod: 2, rollState, sources });
const fiche = (o: Partial<DerivedSheet> = {}) =>
  ({
    savingThrows: { str: jet("advantage"), dex: jet(), con: jet(), int: jet(), wis: jet(), cha: jet() },
    abilityChecks: { str: jet("advantage"), dex: jet(), con: jet(), int: jet(), wis: jet(), cha: jet() },
    skills: { athletics: jet("advantage"), stealth: jet("normal", [{ label: "Force (Savoir primal)", value: 4 }]), perception: jet() },
    dangerSense: false,
    indomitableMight: false,
    abilities: { str: { score: 20, mod: 5 } },
    ...o,
  }) as unknown as DerivedSheet;

describe("V4-130 — l'avantage de la fiche aux jets", () => {
  it("la Rage : l'avantage aux sauvegardes et tests de Force", () => {
    expect(avantageDeSauvegardeDeLaFiche(fiche(), "str", [])).toBe("advantage");
    expect(avantageDeTestDeLaFiche(fiche(), { kind: "ability", key: "str" })).toBe("advantage");
    expect(avantageDeTestDeLaFiche(fiche(), { kind: "skill", key: "athletics" })).toBe("advantage");
    expect(avantageDeSauvegardeDeLaFiche(fiche(), "wis", [])).toBe("normal");
  });

  it("Sens du danger : l'avantage aux sauvegardes de Dextérité, pas sous Neutralisé", () => {
    expect(avantageDeSauvegardeDeLaFiche(fiche({ dangerSense: true }), "dex", [])).toBe("advantage");
    expect(avantageDeSauvegardeDeLaFiche(fiche({ dangerSense: true }), "dex", ["incapacitated"])).toBe("normal");
  });
});

describe("V4-130 — Puissance indomptable", () => {
  it("un total de Force sous la valeur de Force devient cette valeur", () => {
    const f = fiche({ indomitableMight: true });
    expect(totalDeLaFiche(f, { kind: "save", key: "str" }, 12)).toBe(20);
    expect(totalDeLaFiche(f, { kind: "ability", key: "str" }, 23)).toBe(23);
    expect(totalDeLaFiche(f, { kind: "save", key: "dex" }, 12)).toBe(12);
  });

  it("une compétence jouée en Force par Savoir primal en profite aussi", () => {
    const f = fiche({ indomitableMight: true });
    expect(totalDeLaFiche(f, { kind: "skill", key: "stealth", ability: "dex" }, 9)).toBe(20);
    expect(totalDeLaFiche(f, { kind: "skill", key: "perception", ability: "wis" }, 9)).toBe(9);
  });

  it("sans l'aptitude : rien", () => {
    expect(totalDeLaFiche(fiche(), { kind: "save", key: "str" }, 12)).toBe(12);
  });
});

describe("V4-130 — l'issue d'une sauvegarde, états et fiche", () => {
  it("ratée d'office reste ratée ; avantage et désavantage s'annulent", () => {
    expect(issueAvecLaFiche("fail", "advantage")).toBe("fail");
    expect(issueAvecLaFiche("disadvantage", "advantage")).toBeNull();
    expect(issueAvecLaFiche(null, "advantage")).toBe("advantage");
    expect(issueAvecLaFiche(null, "normal")).toBeNull();
  });
});

describe("V5-27 — une compétence lancée par son nom garde ses dons", () => {
  const niveau = { label: "Savoirs de la terre", value: 4 };
  const don = { label: "Main verte", value: 2 };
  const lot = { label: "Cape des bois", value: 1 };
  const de = { count: 1, faces: 4, label: "Assistance" };
  const f = fiche({
    skills: {
      nature: { ...jet("advantage", [niveau, don, lot]), dice: [de] },
      survival: { ...jet("normal", [niveau, lot]), dice: [de] },
    },
  } as unknown as Partial<DerivedSheet>);
  it("un seul test : tout ce que la fiche y ajoute, sauf le niveau déjà compté", () => {
    expect(supplementsDeLaCompetence(f, ["nature"])).toEqual({ chips: [don, lot], dice: [de], avantage: "advantage" });
  });
  it("plusieurs tests : seulement ce qui vaut pour tous", () => {
    expect(supplementsDeLaCompetence(f, ["nature", "survival"])).toEqual({ chips: [lot], dice: [de], avantage: "normal" });
    expect(supplementsDeLaCompetence(f)).toEqual({ chips: [], dice: [], avantage: "normal" });
  });
});
