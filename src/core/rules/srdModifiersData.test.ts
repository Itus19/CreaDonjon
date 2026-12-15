import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { validateBlockData } from "../schemas/rule-blocks/blocks";

/**
 * V3.1-121 — `data/srd/modifiers-2024.json` est de la DONNÉE saisie à la
 * main, comme `triggers-2024.json` : ce qui peut se tromper sans que rien
 * ne le dise. Une faute de frappe dans une clé attacherait l'effet à une
 * fiche inexistante ; la Ténacité naine resterait ignorée en silence.
 */

const RAW = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/modifiers-2024.json"), "utf-8")) as Record<
  string,
  { _regle?: string; modifiers?: unknown[]; auras?: unknown[]; patches?: unknown[] }
>;

const SRD = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/srd-2024.json"), "utf-8")) as Record<
  string,
  { index?: string }[]
>;

const entrees = Object.entries(RAW).filter(([k]) => !k.startsWith("_"));

describe("les effets passifs SRD écrits à la main", () => {
  it("chaque bloc produit est un bloc `modifiers` valide, non vide (modificateurs, auras ou retouches, V3.1-171)", () => {
    for (const [key, value] of entrees) {
      const taille = (value.modifiers?.length ?? 0) + (value.auras?.length ?? 0) + (value.patches?.length ?? 0);
      expect(taille, key).toBeGreaterThan(0);
      const bloc = { modifiers: value.modifiers ?? [], ...(value.auras ? { auras: value.auras } : {}), ...(value.patches ? { patches: value.patches } : {}) };
      expect(() => validateBlockData("modifiers", bloc), key).not.toThrow();
    }
  });

  it("V3.1-171 : Résistance naine (V4-106 : et l'Avantage contre Empoisonné), Aura de protection à 3 m, Aura étendue à 9 m", () => {
    expect(RAW["dwarven-resilience"].modifiers).toEqual([
      { target: "resist.poison", op: "add", value: 1 },
      { target: "save", op: "advantage", if: { op: "save_vs_condition", key: "poisoned" } },
    ]);
    expect(RAW["fey-ancestry"].modifiers).toEqual([{ target: "save", op: "advantage", if: { op: "save_vs_condition", key: "charmed" } }]);
    expect(RAW["brave"].modifiers).toEqual([{ target: "save", op: "advantage", if: { op: "save_vs_condition", key: "frightened" } }]);
    expect(RAW["paladin-aura-of-protection"].auras).toMatchObject([{ radius: 3, affects: "allies", self: false }]);
    // V4-131 : les Auras de dévotion et de courage suivent le rayon de l'Aura de protection.
    // V4-149 : et la zone du Nimbe sacré, avec sa Lumière vive.
    expect(RAW["paladin-aura-expansion"].patches).toEqual([
      ...["paladin-aura-of-protection", "devotion-aura-of-devotion", "paladin-aura-of-courage", "devotion-smite-of-protection"].map((rule) => ({ rule, field: "aura.radius", value: 9 })),
      { rule: "devotion-holy-nimbus", field: "durable_effect.holy-nimbus.zone_size", value: 9 },
      { rule: "devotion-holy-nimbus", field: "durable_effect.holy-nimbus.modifiers", value: { append: [{ target: "light.bright", op: "max", value: 9 }] } },
    ]);
  });

  it("chaque clé désigne une VRAIE entrée du SRD 2024", () => {
    const connues = new Set<string>();
    for (const liste of Object.values(SRD)) {
      if (!Array.isArray(liste)) continue;
      for (const e of liste) if (e?.index) connues.add(e.index);
    }
    // V4-136 : les Manifestations occultes, que l'import ajoute aux dons (data/srd/invocations-2024.json).
    for (const k of Object.keys(JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/invocations-2024.json"), "utf-8")) as Record<string, unknown>)) if (!k.startsWith("_")) connues.add(k);
    // V3.1-167 : une aptitude fusionnée entre classes par l'import (« Extra Attack ») se vise par sa clé fusionnée.
    const noms = new Map<string, number>();
    for (const f of (SRD.Features ?? []) as { name?: string }[]) if (f?.name) noms.set(f.name, (noms.get(f.name) ?? 0) + 1);
    for (const [nom, n] of noms) if (n > 1) connues.add(nom.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
    for (const [key] of entrees) expect(connues.has(key), `clé inconnue du SRD : ${key}`).toBe(true);
  });

  it("chaque entrée documente la règle qu'elle traduit", () => {
    for (const [key, value] of entrees) expect(value._regle, key).toBeTruthy();
  });

  it("la Ténacité naine : +1 PV max par niveau", () => {
    expect(RAW["dwarven-toughness"].modifiers).toEqual([{ target: "hp.max", op: "add", value: 1, per_level: true }]);
  });

  it("le Touche-à-tout du barde : la moitié de la maîtrise sur tout jet de caractéristique (V3.1-46)", () => {
    expect(RAW["bard-jack-of-all-trades"].modifiers).toEqual([{ target: "check", op: "half_proficiency" }]);
  });

  it("les dons de Style de combat : Archerie (+2 à distance, selon l'arme du jet) et Défense (+1 CA, en armure)", () => {
    expect(RAW.archery.modifiers).toEqual([{ target: "attack.weapon", op: "add", value: 2, when: { wielding: "ranged" } }]);
    expect(RAW.defense.modifiers).toEqual([{ target: "ac", op: "add", value: 1, when: { armor: ["light", "medium", "heavy"] } }]);
  });
});
