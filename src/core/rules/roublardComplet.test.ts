import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { validateBlockData } from "../schemas/rule-blocks/blocks";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { applyPatches } from "./patches";
import { FRAPPES_MALICIEUSES } from "./roublard";
import type { ResolvedFeature } from "./sheet";

/**
 * V4-125 — le roublard complet : les règles saisies à la main se lisent comme
 * le moteur les lira après l'import (`ingest-srd.ts`), et font ce que dit le SRD 5.2.1.
 */

const lire = (fichier: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${fichier}`), "utf-8")) as Record<string, Record<string, unknown>>;
const PLAYABLE = lire("playable-2024.json");
const MODIFIERS = lire("modifiers-2024.json");
const CHOICES = lire("choices-2024.json");

const activation = (cle: string) => zActivationBlockData.parse((PLAYABLE[cle] as { activation: unknown }).activation);
const modificateurs = (cle: string) => validateBlockData("modifiers", { modifiers: MODIFIERS[cle]!.modifiers, ...(MODIFIERS[cle]!.patches ? { patches: MODIFIERS[cle]!.patches } : {}) }) as { modifiers: unknown[]; patches?: ResolvedFeature["patches"] };

describe("les fiches de règle du roublard se lisent", () => {
  it("Attaque sournoise vérifie l'avantage ou l'allié ; Esquive instinctive, l'assaillant vu ; aucune lacune", () => {
    expect(activation("rogue-sneak-attack").activations[0]!.trigger).toMatchObject({ on: "roll", roll: "damage", edge: true });
    expect(activation("rogue-uncanny-dodge").activations[0]!.trigger).toMatchObject({ sees_roller: true });
    for (const cle of ["rogue-sneak-attack", "rogue-uncanny-dodge", "rogue-cunning-strike"]) expect(PLAYABLE[cle]!.coverage).toBeUndefined();
  });

  it("Visée appliquée : action Bonus, sans s'être déplacé, pose la marque sur soi", () => {
    const a = activation("rogue-steady-aim").activations[0]!;
    expect(a.cost.action).toBe("bonus");
    expect(a.requires).toEqual({ op: "lte", args: [{ op: "ref", name: "turn.moved" }, { op: "num", value: 0 }] });
    expect(a.effects).toEqual([{ action: "apply_condition", who: "self", key: "visee-stable" }]);
  });

  it("Esquive totale, Insaisissable, Esprit fuyant, Mains lestes, Monte-en-l'air, Objets magiques : des modificateurs valides", () => {
    for (const cle of ["rogue-evasion", "rogue-elusive", "rogue-slippery-mind", "thief-fast-hands", "thief-second-story-work", "thief-use-magic-device"]) expect(modificateurs(cle).modifiers.length).toBeGreaterThan(0);
  });

  it("Faveur épique : le choix d'un don de Faveur épique", () => {
    expect(validateBlockData("choices", { grants: CHOICES["rogue-epic-boon"]!.grants })).toMatchObject({ grants: [{ from: { kind: "feat", category: "epic-boon" } }] });
  });
});

describe("Coups vicieux et Furtivité suprême ajoutent leurs effets à la Frappe malicieuse", () => {
  const frappe = (): ResolvedFeature => ({ key: "rogue-cunning-strike", label: "Frappe malicieuse", source: "class:rogue", modifiers: [], activation: activation("rogue-cunning-strike") });
  const retouche = (cle: string): ResolvedFeature => ({ key: cle, label: cle, source: "class:rogue", modifiers: [], patches: modificateurs(cle).patches });
  const variantes = (fs: ResolvedFeature[]) => applyPatches(fs)[0]!.activation!.activations[0]!.variants!.map((v) => v.id);

  it("seule : Poison, Croc-en-jambe, Repli ; avec les deux : les sept effets que connaît le moteur", () => {
    expect(variantes([frappe()])).toEqual(["trip", "poison", "withdraw"]);
    const toutes = variantes([frappe(), retouche("rogue-devious-strikes"), retouche("thief-supreme-sneak")]);
    expect([...toutes].sort()).toEqual([...FRAPPES_MALICIEUSES].sort());
  });

  it("chaque effet qui dure, nommé par une variante, existe sur la fiche de la Frappe", () => {
    const ids = activation("rogue-cunning-strike").durable_effects.map((d) => d.id);
    expect(ids).toEqual(expect.arrayContaining(["cunning-strike-poisoned", "cunning-strike-dazed", "cunning-strike-knocked-out", "cunning-strike-blinded"]));
    const assomme = activation("rogue-cunning-strike").durable_effects.find((d) => d.id === "cunning-strike-knocked-out")!;
    expect(assomme.ends_on).toEqual([{ event: "damage_taken", subject: "bearer" }]);
    expect(assomme.repeat_save?.ability).toBe("con");
  });
});
