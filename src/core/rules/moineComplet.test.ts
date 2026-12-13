import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { validateBlockData } from "../schemas/rule-blocks/blocks";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { applyPatches } from "./patches";
import type { ResolvedFeature } from "./sheet";

/**
 * V4-172 — le moine complet : les règles saisies à la main se lisent comme
 * le moteur les lira après l'import (`ingest-srd.ts`), et font ce que dit le SRD 5.2.1.
 */

const lire = (fichier: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${fichier}`), "utf-8")) as Record<string, Record<string, unknown>>;
const PLAYABLE = lire("playable-2024.json");
const MODIFIERS = lire("modifiers-2024.json");
const TRIGGERS = lire("triggers-2024.json");

const activation = (cle: string) => zActivationBlockData.parse((PLAYABLE[cle] as { activation: unknown }).activation);
const modificateurs = (cle: string) =>
  validateBlockData("modifiers", { modifiers: MODIFIERS[cle]!.modifiers, ...(MODIFIERS[cle]!.patches ? { patches: MODIFIERS[cle]!.patches } : {}) }) as {
    modifiers: { target: string; op: string; value?: unknown; when?: unknown }[];
    patches?: ResolvedFeature["patches"];
  };

describe("les fiches de règle du moine se lisent", () => {
  it("chaque fiche jouable du moine et de la Paume ouverte passe le schéma", () => {
    for (const cle of Object.keys(PLAYABLE).filter((k) => k.startsWith("monk-") || k.startsWith("open-hand-"))) {
      if (PLAYABLE[cle]!.activation) expect(() => activation(cle), cle).not.toThrow();
      if (PLAYABLE[cle]!.resources) expect(() => validateBlockData("resources", PLAYABLE[cle]!.resources), cle).not.toThrow();
    }
    for (const cle of Object.keys(MODIFIERS).filter((k) => k.startsWith("monk-"))) expect(() => modificateurs(cle), cle).not.toThrow();
    expect(() => validateBlockData("triggers", { triggers: TRIGGERS["monk-self-restoration"]!.triggers })).not.toThrow();
  });

  it("Arts martiaux et Déplacement sans armure ne valent que sans armure ni bouclier", () => {
    const [de] = modificateurs("monk-martial-arts").modifiers;
    expect(de).toMatchObject({ target: "martial_arts.die", when: { armor: ["none"], shield: false } });
    expect(modificateurs("monk-unarmored-movement").modifiers[0]).toMatchObject({ target: "speed", when: { armor: ["none"], shield: false } });
  });

  it("Corps et esprit : +4 en Dextérité et en Sagesse, plafond 25", () => {
    expect(modificateurs("monk-body-and-mind").modifiers.map((m) => (m as { cap?: number }).cap)).toEqual([25, 25]);
  });

  it("Credo : une réserve au repos court, et les trois techniques par une action Bonus", () => {
    const credo = activation("monk-monks-focus");
    const ids = credo.activations.map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(["flurry-of-blows", "patient-defense", "patient-defense-focus", "step-of-the-wind", "step-of-the-wind-focus"]));
    for (const a of credo.activations) expect(a.cost.action).toBe("bonus");
    const ressources = validateBlockData("resources", PLAYABLE["monk-monks-focus"]!.resources) as { resources: { key: string; recharge: string }[] };
    expect(ressources.resources[0]).toMatchObject({ key: "focus", recharge: "short_rest" });
  });

  it("Frappe étourdissante : un point de Credo, une fois par tour, sauvegarde de Constitution", () => {
    const a = activation("monk-stunning-strike").activations[0]!;
    expect(a.cost.resources[0]).toMatchObject({ key: "focus", amount: { op: "num", value: 1 } });
    expect(JSON.stringify(a.effects)).toContain('"con"');
    const titube = activation("monk-stunning-strike").durable_effects.find((d) => d.id === "staggered")!;
    expect(titube.modifiers.map((m) => m.target)).toContain("speed_halved");
  });

  it("Déviation des attaques ne vise que contondant, perforant, tranchant ; Déviation d'énergie la remplace", () => {
    const deviation = activation("monk-deflect-attacks").activations[0]!;
    expect(deviation.trigger).toMatchObject({ damage_types: ["bludgeoning", "piercing", "slashing"] });
    expect(activation("monk-deflect-energy").activations[0]!.trigger).not.toHaveProperty("damage_types");
  });
});

describe("Credo accru retouche Patience défensive et Porté par le vent", () => {
  const credo = (): ResolvedFeature => ({ key: "monk-monks-focus", label: "Credo", source: "class:monk", modifiers: [], activation: activation("monk-monks-focus") });
  const accru = (): ResolvedFeature => ({ key: "monk-heightened-focus", label: "Credo accru", source: "class:monk", modifiers: [], patches: modificateurs("monk-heightened-focus").patches });

  it("la Patience avec un point donne des PV temporaires ; le Vent avec un point emporte quelqu'un", () => {
    const [r] = applyPatches([credo(), accru()]);
    const parId = (id: string) => r!.activation!.activations.find((a) => a.id === id)!.effects.map((e) => e.action);
    expect(parId("patient-defense-focus")).toContain("temp_hp");
    expect(parId("step-of-the-wind-focus")).toContain("apply_effect");
    expect(parId("patient-defense")).not.toContain("temp_hp");
  });
});
