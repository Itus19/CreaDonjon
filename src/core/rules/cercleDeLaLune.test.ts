import { describe, expect, it } from "vitest";
import { characterSheet, type ActiveEffect, type CharacterBuild, type ResolvedFeature, type ResolvedRuleset } from "./sheet";
import { avecLesJumellesRadiantes, formeSauvagePermise, paliersAvecLaFiche, SUFFIXE_RADIANT, type ArmeDeForme } from "./druide";
import { applyPatches } from "./patches";
import { grantedFeatureSpells } from "./subclass";
import type { ActivationBlockData } from "../schemas/rule-blocks/playable";

// V4-197 — les briques du Cercle de la Lune, génériques. Données inventées.

describe("le FP maximal posé par la fiche (`wild_shape.cr_max`)", () => {
  it("remplace celui de la table s'il est plus haut, jamais plus bas ; le vol reste au niveau 8", () => {
    expect(paliersAvecLaFiche(3, 1).frMax).toBe(1);
    expect(paliersAvecLaFiche(9, 0.5).frMax).toBe(1);
    expect(formeSauvagePermise({ creature_type: "Beast", challenge_rating: 1, vole: false }, 3)).toEqual({ ok: false, reason: "cr_too_high" });
    expect(formeSauvagePermise({ creature_type: "Beast", challenge_rating: 1, vole: false }, 3, 1)).toEqual({ ok: true });
    expect(formeSauvagePermise({ creature_type: "Beast", challenge_rating: 1, vole: true }, 3, 1)).toEqual({ ok: false, reason: "no_fly_yet" });
  });

  it("la fiche le calcule par sa formule (le tiers du niveau, arrondi en bas)", () => {
    const rs: ResolvedRuleset = {
      classes: { druid: { key: "druid", label: "Druide", hitDie: 8, savingThrowProficiencies: ["int", "wis"] } },
      features: { lune: { key: "lune", label: "Formes", source: "subclass:lune", modifiers: [{ target: "wild_shape.cr_max", op: "set", formula: { op: "floor", args: [{ op: "div", args: [{ op: "ref", name: "class.level" }, { op: "num", value: 3 }] }] }, source: "lune", label: "Formes", layer: 5 }] } },
    };
    const build: CharacterBuild = { species: "human", classes: [{ key: "druid", level: 7 }], abilities: { assigned: { str: 10, dex: 10, con: 10, int: 10, wis: 16, cha: 10 } }, featureKeys: ["lune"] };
    expect(characterSheet(build, rs, [], []).wildShapeCrMax).toBe(2);
  });
});

describe("la CA plancher d'un effet qui dure (`min` en formule)", () => {
  const rs: ResolvedRuleset = { classes: { druid: { key: "druid", label: "Druide", hitDie: 8, savingThrowProficiencies: ["int", "wis"] } }, features: {} };
  const build: CharacterBuild = { species: "human", classes: [{ key: "druid", level: 3 }], abilities: { assigned: { str: 10, dex: 10, con: 10, int: 10, wis: 16, cha: 10 } }, featureKeys: [] };
  const forme = (ca: number): ActiveEffect => ({ key: "e1", label: "Forme", modifiers: [{ target: "ac", op: "set", value: ca, source: "effect:e1", label: "Loup", layer: 7 }, { target: "ac", op: "min", formula: { op: "add", args: [{ op: "num", value: 13 }, { op: "ref", name: "ability.wis" }] }, source: "effect:e1", label: "Formes du cercle", layer: 7 }] });
  it("la CA de la bête si elle est plus haute, sinon 13 + Sagesse", () => {
    expect(characterSheet(build, rs, [], [forme(11)]).ac.value).toBe(16);
    expect(characterSheet(build, rs, [], [forme(18)]).ac.value).toBe(18);
  });
});

describe("la retouche `activation.<id>.temp_hp`", () => {
  const forme: ActivationBlockData = {
    activations: [
      {
        id: "forme",
        label: { fr: "Forme" },
        cost: { action: "bonus", resources: [] },
        targets: { kind: "self" },
        effects: [],
        variants: [{ id: "loup", label: { fr: "Loup" }, effects: [{ action: "temp_hp", who: "self", amount: { op: "ref", name: "class.level" } }, { action: "temp_hp", who: "target", amount: { op: "num", value: 1 } }] }],
      },
    ],
    durable_effects: [],
  } as unknown as ActivationBlockData;
  it("remplace la quantité des PV temporaires de soi, variantes comprises ; celle d'une autre cible ne bouge pas", () => {
    const triple = { op: "mul", args: [{ op: "num", value: 3 }, { op: "ref", name: "class.level" }] };
    const features: ResolvedFeature[] = [
      { key: "base", label: "Base", source: "class:druid", modifiers: [], activation: forme },
      { key: "lune", label: "Lune", source: "subclass:lune", modifiers: [], patches: [{ rule: "base", field: "activation.forme.temp_hp", value: triple }] } as ResolvedFeature,
    ];
    const effets = applyPatches(features)[0]!.activation!.activations[0]!.variants![0]!.effects as { who: string; amount: unknown }[];
    expect(effets[0]!.amount).toEqual(triple);
    expect(effets[1]!.amount).toEqual({ op: "num", value: 1 });
  });
});

describe("les jumelles radiantes des attaques de la forme", () => {
  const morsure: ArmeDeForme = { id: "forme:morsure", label: "Morsure", weapon: { damageDice: "1d6", damageType: "piercing", versatileDamageDice: null, properties: ["finesse"], isRanged: false, masteryKey: null }, desEnPlus: [] };
  it("une jumelle radiante par attaque, ses dés gardés ; pas de jumelle pour une attaque déjà radiante", () => {
    const armes = avecLesJumellesRadiantes([morsure, { ...morsure, id: "forme:eclat", weapon: { ...morsure.weapon, damageType: "radiant" } }], "(radiants)");
    expect(armes).toHaveLength(3);
    expect(armes[2]).toMatchObject({ id: `forme:morsure${SUFFIXE_RADIANT}`, label: "Morsure (radiants)", weapon: { damageDice: "1d6", damageType: "radiant" } });
  });
});

describe("un sort accordé lançable sous Forme sauvage", () => {
  it("garde `in_wild_shape` jusqu'à la fiche", () => {
    expect(grantedFeatureSpells([{ key: "moonbeam", at_level: 3, always_prepared: true, in_wild_shape: true }], "druid")[0]).toMatchObject({ key: "moonbeam", inWildShape: true });
  });
});
