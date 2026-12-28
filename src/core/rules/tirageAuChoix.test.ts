import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { resolveEffectList, type EffectNode, type TriggerContext } from "./triggers";
import { choixEnAttente, tableNommee, tirageGardeValide, type ChoixDeTable } from "./tirageAuChoix";

const des = (...faces: number[]): Rng => {
  let i = 0;
  return { nextInt: () => (faces[i++ % faces.length] ?? 1) - 1 };
};
const TABLE: EffectNode = {
  action: "roll_table",
  label: "Bouffée",
  die: 4,
  entries: [
    { from: 1, to: 2, label: "Soin", effects: [{ action: "heal", who: "self", amount: { op: "num", value: 3 } }] },
    { from: 3, to: 4, label: "Brûlure", effects: [{ action: "deal_damage", who: "self", amount: { op: "num", value: 2 }, damage_type: "fire" }] },
  ],
  choice_if: { op: "gte", args: [{ op: "ref", name: "class.sorcerer.level" }, { op: "num", value: 14 }] },
};
const ctx = (niveau: number, garde?: number): TriggerContext => ({
  actors: { self: { conditions: [], features: [], numbers: { "class.sorcerer.level": niveau } } },
  ...(garde !== undefined ? { tableChoices: { Bouffée: garde } } : {}),
});
const lancer = { event: "action_taken" as const, subject: "self" };

describe("V4-197 (Chaos maîtrisé) — deux tirages, l'un gardé", () => {
  it("la condition tient : deux dés, aucune entrée jouée, le choix attend", () => {
    const r = resolveEffectList([TABLE], ctx(14), lancer, des(1, 4));
    expect(r.filter((e) => e.action !== "roll_table")).toEqual([]);
    expect(choixEnAttente(r)).toEqual({ label: "Bouffée", tirages: [{ valeur: 1, entree: "Soin" }, { valeur: 4, entree: "Brûlure" }] });
  });

  it("la condition ne tient pas : un seul dé, son entrée jouée", () => {
    const r = resolveEffectList([TABLE], ctx(13), lancer, des(1));
    expect(choixEnAttente(r)).toBeNull();
    expect(r.some((e) => e.action === "heal")).toBe(true);
  });

  it("le dé gardé joue son entrée, sans relancer", () => {
    const r = resolveEffectList([TABLE], ctx(14, 4), lancer, des(1, 1));
    expect(choixEnAttente(r)).toBeNull();
    expect(r.map((e) => e.action)).toEqual(["roll_table", "deal_damage"]);
  });

  it("la table se retrouve dans l'entrée d'une autre, et seule une face tirée se garde", () => {
    const d20: EffectNode = { action: "roll_table", label: "d20", die: 2, entries: [{ from: 1, to: 1, label: "Rien", effects: [] }, { from: 2, to: 2, label: "La bouffée", effects: [TABLE] }] };
    expect(tableNommee([d20], "Bouffée")).toBe(TABLE);
    expect(tableNommee([d20], "Autre")).toBeNull();
    const choix: ChoixDeTable = { label: "Bouffée", tirages: [{ valeur: 1, entree: "Soin" }, { valeur: 4, entree: "Brûlure" }] };
    expect(tirageGardeValide(choix, 4)).toBe(true);
    expect(tirageGardeValide(choix, 3)).toBe(false);
  });
});
