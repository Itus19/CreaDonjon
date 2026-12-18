import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { aLaCapacite, capacitesDesModificateurs, estCapaciteDeMonde, LECTEUR_DE_CAPACITE, WORLD_CAPABILITIES } from "./capacitesDeMonde";
import { MODIFIER_TARGET_OPTIONS, OPS_BY_TARGET_CATEGORY } from "./modifierTargets";
import { characterSheet, resolveDeclaredModifiers, type DeclaredModifier, type ResolvedRuleset } from "./sheet";
import { SRD_CONDITION_EFFECTS } from "./etats";
import { dureeDuReposLong, TRANCE_REST_MINUTES } from "./sleepRest";
import { degatsDeChute, milieuAquatique } from "./survival";
import { peutSeCacherEnCombat } from "./cache";
import { estSourd } from "./perception";

describe("V4-110 (E12) — les capacités de monde", () => {
  it("la liste est fermée : neuf étiquettes, chacune avec son lecteur nommé", () => {
    expect(WORLD_CAPABILITIES).toEqual(["breathe.water", "fall.slow", "walk.water", "rest.trance", "hide.behind_larger", "hearing.none", "sight.darkness", "fall.reduce", "sustenance.none", "sight.invisible", "altitude.native"]);
    for (const c of WORLD_CAPABILITIES) expect(LECTEUR_DE_CAPACITE[c]).toMatch(/\.ts/);
    expect(estCapaciteDeMonde("breathe.water")).toBe(true);
    expect(estCapaciteDeMonde("breathe.fire")).toBe(false);
  });

  it("chaque capacité est une cible de modificateur du catalogue, posée par `set`", () => {
    for (const c of WORLD_CAPABILITIES) {
      const opt = MODIFIER_TARGET_OPTIONS.find((o) => o.target === c);
      expect(opt?.category).toBe("world");
    }
    expect(OPS_BY_TARGET_CATEGORY.world).toContain("set");
  });

  it("lit les capacités d'une liste de modificateurs : un drapeau à 1, une portée en mètres, la plus grande l'emporte", () => {
    const caps = capacitesDesModificateurs([
      { target: "rest.trance", op: "set", value: 1 },
      { target: "sight.darkness", op: "set", value: 18 },
      { target: "sight.darkness", op: "max", value: 36 },
      { target: "breathe.water", op: "set", value: 0 },
      { target: "speed.swim", op: "set", value: 18 },
      { target: "breathe.fire", op: "set", value: 1 },
    ]);
    expect(caps).toEqual({ "rest.trance": 1, "sight.darkness": 36 });
    expect(aLaCapacite(caps, "rest.trance")).toBe(true);
    expect(aLaCapacite(caps, "breathe.water")).toBe(false);
    expect(aLaCapacite(undefined, "rest.trance")).toBe(false);
  });

  it("un drapeau sans valeur compte comme posé", () => {
    expect(capacitesDesModificateurs([{ target: "fall.slow", op: "set" }])).toEqual({ "fall.slow": 1 });
  });
});

describe("V4-110 — la fiche rassemble les capacités de monde", () => {
  const ruleset = (features: Record<string, DeclaredModifier[]>): ResolvedRuleset => ({
    classes: { wizard: { key: "wizard", label: "Magicien", hitDie: 6, savingThrowProficiencies: ["int", "wis"] } },
    features: Object.fromEntries(Object.entries(features).map(([key, m]) => [key, { key, label: key, source: "species:elf", modifiers: resolveDeclaredModifiers(m, key, key, 3) }])),
  });
  const build = (featureKeys: string[]) => ({
    species: "elf",
    classes: [{ key: "wizard", level: 3 }],
    abilities: { assigned: { str: 10, dex: 14, con: 12, int: 16, wis: 10, cha: 8 } },
    featureKeys,
  });

  it("Transe : `rest.trance` sur la fiche ; sans la règle, rien", () => {
    const rs = ruleset({ trance: [{ target: "rest.trance", op: "set", value: 1 }] });
    expect(characterSheet(build(["trance"]), rs, [], []).worldCapabilities).toEqual({ "rest.trance": 1 });
    expect(characterSheet(build([]), rs, [], []).worldCapabilities).toEqual({});
  });
});

describe("V4-110 — les règles du SRD donnent leurs capacités, et leur lecteur les joue", () => {
  const lire = (f: string) => JSON.parse(readFileSync(resolve(process.cwd(), "data/srd", f), "utf-8")) as Record<string, { modifiers?: unknown }>;
  const mods = lire("modifiers-2024.json");
  const objets = lire("objets-2024.json");
  const deRegle = (k: string) => capacitesDesModificateurs((mods[k]?.modifiers ?? []) as { target: string; value?: unknown }[]);
  const dObjet = (k: string) => capacitesDesModificateurs(((objets[k]?.modifiers as { modifiers?: unknown[] } | undefined)?.modifiers ?? []) as { target: string; value?: unknown }[]);

  it("Transe : un elfe termine son repos long en quatre heures", () => {
    expect(dureeDuReposLong(deRegle("trance"))).toBe(TRANCE_REST_MINUTES);
  });
  it("Anneau de feuille morte : une chute ne blesse pas", () => {
    expect(degatsDeChute({ metres: 18, capacites: dObjet("ring-of-feather-falling") }).des).toBe(0);
  });
  it("Cape de la raie manta : ne se noie pas ; Anneau de marche sur l'eau : ne nage pas", () => {
    expect(milieuAquatique({ sousLEau: true, capacites: dObjet("cloak-of-the-manta-ray") })).toBe("rien");
    expect(milieuAquatique({ sousLEau: false, capacites: dObjet("ring-of-water-walking") })).toBe("rien");
  });
  it("Présent des profondeurs respire sous l'eau ; Vision du diable voit à 36 m", () => {
    expect(deRegle("eldritch-invocation-gift-of-the-depths")["breathe.water"]).toBe(1);
    expect(deRegle("eldritch-invocation-devils-sight")["sight.darkness"]).toBe(36);
  });
  it("Discrétion naturelle : se cache derrière une créature Moyenne", () => {
    expect(peutSeCacherEnCombat({ total: 15, ennemisAuContact: 1, capacites: deRegle("naturally-stealthy"), taille: "small", voisins: ["medium"] }).cache).toBe(true);
  });
  it("Assourdi : l'état pose `hearing.none`", () => {
    expect(estSourd({ capacites: capacitesDesModificateurs(SRD_CONDITION_EFFECTS.deafened!.modifiers) })).toBe(true);
  });
});
