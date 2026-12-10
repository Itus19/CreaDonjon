import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { validateBlockData } from "../schemas/rule-blocks/blocks";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { applyPatches } from "./patches";
import type { ResolvedFeature } from "./sheet";

/**
 * V4-130 — le barbare complet : les règles saisies à la main se lisent comme
 * le moteur les lira après l'import (`ingest-srd.ts`), et font ce que dit le SRD 5.2.1.
 */

const lire = (fichier: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${fichier}`), "utf-8")) as Record<string, Record<string, unknown>>;
const PLAYABLE = lire("playable-2024.json");
const MODIFIERS = lire("modifiers-2024.json");
const CHOICES = lire("choices-2024.json");

const activation = (cle: string) => zActivationBlockData.parse((PLAYABLE[cle] as { activation: unknown }).activation);
const modificateurs = (cle: string) => validateBlockData("modifiers", { modifiers: MODIFIERS[cle]!.modifiers, ...(MODIFIERS[cle]!.patches ? { patches: MODIFIERS[cle]!.patches } : {}) }) as { modifiers: { target: string; cap?: number }[]; patches?: ResolvedFeature["patches"] };

describe("les fiches de règle du barbare se lisent", () => {
  it("la Rage : ni sort ni Concentration, plus de lacune ; Rage persistante non plus", () => {
    const rage = activation("barbarian-rage").durable_effects[0]!;
    expect(rage.restrictions).toEqual(["no_spellcasting", "no_concentration"]);
    expect(PLAYABLE["barbarian-rage"]!.coverage).toBeUndefined();
    expect(PLAYABLE["barbarian-persistent-rage"]!.coverage).toBeUndefined();
  });

  it("Témérité : avantage aux attaques de Force, avantage contre soi, un round", () => {
    const d = activation("barbarian-reckless-attack").durable_effects[0]!;
    expect(d.modifiers).toEqual([{ target: "attack.weapon.str", op: "advantage" }]);
    expect(d.rolls).toEqual({ attacks_against: [{ roll: "advantage", range: "any" }] });
    expect(d.duration).toEqual({ unit: "round", amount: 1 });
  });

  it("Présence intimidante : action Bonus, zone de 9 m, Effrayé avec sauvegarde refaite ; une Rage la rend", () => {
    const bloc = activation("berserker-intimidating-presence");
    const a = bloc.activations[0]!;
    expect(a.cost.action).toBe("bonus");
    expect(a.targets).toMatchObject({ kind: "area", area: { shape: "emanation", size: 9 } });
    expect(a.variants?.[0]?.cost?.resources[0]?.key).toBe("rage");
    expect(bloc.durable_effects[0]).toMatchObject({ conditions: ["frightened"], repeat_save: { ability: "wis" } });
    expect((validateBlockData("resources", (PLAYABLE["berserker-intimidating-presence"] as { resources: unknown }).resources) as { resources: { recharge: string }[] }).resources[0]!.recharge).toBe("long_rest");
  });

  it("des modificateurs valides ; Champion primitif plafonné à 25", () => {
    for (const cle of ["barbarian-danger-sense", "barbarian-fast-movement", "barbarian-feral-instinct", "barbarian-indomitable-might", "barbarian-primal-champion"]) expect(modificateurs(cle).modifiers.length).toBeGreaterThan(0);
    expect(modificateurs("barbarian-primal-champion").modifiers.map((m) => m.cap)).toEqual([25, 25]);
  });

  it("Savoir primal et Faveur épique : des choix", () => {
    expect(validateBlockData("choices", { grants: CHOICES["barbarian-primal-knowledge"]!.grants })).toMatchObject({ grants: [{ from: { kind: "skill" } }] });
    expect(validateBlockData("choices", { grants: CHOICES["barbarian-epic-boon"]!.grants })).toMatchObject({ grants: [{ from: { kind: "feat", category: "epic-boon" } }] });
  });
});

describe("Bond instinctif, Savoir primal et Rage aveugle retouchent la Rage", () => {
  const rage = (): ResolvedFeature => ({ key: "barbarian-rage", label: "Rage", source: "class:barbarian", modifiers: [], activation: activation("barbarian-rage") });
  const retouche = (cle: string): ResolvedFeature => ({ key: cle, label: cle, source: "class:barbarian", modifiers: [], patches: modificateurs(cle).patches });

  it("l'activation accorde la moitié de la Vitesse et retire Charmé et Effrayé ; l'effet porte les compétences à la Force et les immunités", () => {
    const [r] = applyPatches([rage(), retouche("barbarian-instinctive-pounce"), retouche("barbarian-primal-knowledge"), retouche("berserker-mindless-rage")]);
    const effets = r!.activation!.activations[0]!.effects.map((e) => e.action);
    expect(effets).toEqual(["apply_effect", "grant_budget", "remove_condition", "remove_condition"]);
    const cibles = r!.activation!.durable_effects[0]!.modifiers.map((m) => m.target);
    expect(cibles).toEqual(expect.arrayContaining(["skill_str.stealth", "skill_str.perception", "immune_condition.charmed", "immune_condition.frightened", "damage.weapon.str"]));
  });
});
