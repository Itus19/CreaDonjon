import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { evaluate } from "../formula/evaluate";
import type { FormulaNode } from "../formula/ast";
import { zEffectsBlockData, type EffectsBlockData } from "../schemas/rule-blocks/spellBlocks";
import { ciblesAuNiveau, spellSummary } from "./spellCast";
import { instantiateDurableEffect } from "./durableEffects";

/**
 * V4-192 — les sorts de classe des niveaux 0 à 3 écrits en briques (`spell-effects-2024.json`) : ce que le
 * moteur en lit, niveau d'emplacement par niveau d'emplacement.
 */
const RAW = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")) as Record<string, { payload?: unknown }>;
const charge = (cle: string): EffectsBlockData => zEffectsBlockData.parse(RAW[cle]?.payload);
const SANS_DE = { nextInt: () => 0 };
const valeur = (f: FormulaNode | number | undefined): number => (typeof f === "number" ? f : evaluate(f!, {}, SANS_DE, "average").value);
const fige = (cle: string, niveau: number) => {
  const c = charge(cle);
  return instantiateDurableEffect(c.durable_effects[0]!, { bearer: "b", source: "s", activationId: `cast:${cle}`, round: null, currentTurn: null, slotLevel: niveau });
};

describe("V4-192 — les sorts du paladin", () => {
  it("Bénédiction : trois cibles, une de plus par niveau au-delà du 1er ; 1d4 aux attaques et aux sauvegardes", () => {
    const r = spellSummary(charge("bless"));
    expect(r.genre).toBe("buff");
    expect([1, 2, 3].map((n) => ciblesAuNiveau(r, n))).toEqual([3, 4, 5]);
    expect(r.buff!.concentration).toBe(true);
    expect(r.buff!.modifiers.map((m) => m.target)).toEqual(["attack", "save"]);
  });

  it("Aide : 5 PV max et 5 PV au 2e niveau, 5 de plus par niveau au-delà", () => {
    expect([2, 3, 4].map((n) => valeur(fige("aid", n).modifiers[0]!.value))).toEqual([5, 10, 15]);
    const soin = charge("aid").effects.find((e) => e.action === "heal");
    expect(soin).toBeDefined();
  });

  it("Arme magique : +1 au 2e niveau, +2 du 3e au 5e, +3 au 6e et au-delà, avec cette arme seulement", () => {
    expect([2, 3, 5, 6, 9].map((n) => valeur(fige("magic-weapon", n).modifiers[0]!.value))).toEqual([1, 2, 2, 3, 3]);
    expect(fige("magic-weapon", 2).modifiers.every((m) => m.when?.this_item === true)).toBe(true);
  });

  it("Héroïsme : immunité à Effrayé, PV temporaires au début de chaque tour ; une cible par niveau", () => {
    const r = spellSummary(charge("heroism"));
    expect([1, 2].map((n) => ciblesAuNiveau(r, n))).toEqual([1, 2]);
    expect(r.buff!.modifiers[0]).toMatchObject({ target: "immune_condition.frightened", op: "set" });
    expect(r.buff!.periodic?.[0]).toMatchObject({ when: "turn_start", kind: "temp_hp" });
  });

  it("Protection contre le poison : met fin à Empoisonné, Résistance au poison, Avantage contre l'état", () => {
    const c = charge("protection-from-poison");
    expect(c.effects.some((e) => e.action === "end_effect")).toBe(true);
    expect(c.durable_effects[0]!.modifiers.map((m) => m.target)).toEqual(["resist.poison", "save"]);
  });

  it("Protection contre le mal et le bien : le Désavantage des Fiélons et des Morts-vivants, concentration 10 minutes", () => {
    const d = charge("protection-from-evil-and-good").durable_effects[0]!;
    expect(d.concentration).toBe(true);
    expect(d.rolls?.attacks_against?.[0]).toMatchObject({ roll: "disadvantage", range: "any" });
    expect(d.rolls?.attacks_against?.[0]?.from_creature_types).toEqual(expect.arrayContaining(["fiend", "undead", "fey"]));
  });

  it("Grande foulée : +3 m (10 pieds) de Vitesse, une créature par niveau", () => {
    const r = spellSummary(charge("longstrider"));
    expect([1, 3].map((n) => ciblesAuNiveau(r, n))).toEqual([1, 3]);
    expect(r.buff!.modifiers[0]).toMatchObject({ target: "speed", op: "add", value: 10 });
  });

  it("Peau d'écorce : une CA d'au moins 17, sans concentration", () => {
    const d = charge("barkskin").durable_effects[0]!;
    expect(d.modifiers[0]).toMatchObject({ target: "ac", op: "min", value: 17 });
    expect(d.concentration).toBe(false);
  });

  it("Protection contre l'énergie : une variante par type, chacune sa Résistance", () => {
    const c = charge("protection-from-energy");
    expect(c.variants?.map((v) => v.id)).toEqual(["acid", "fire", "lightning", "cold", "thunder"]);
    expect(c.durable_effects.map((d) => d.modifiers[0]!.target)).toEqual(["resist.acid", "resist.fire", "resist.lightning", "resist.cold", "resist.thunder"]);
  });
});
