import { describe, expect, it } from "vitest";
import { characterSheet, type CharacterBuild, type ResolvedRuleset } from "./sheet";
import { FEAT_CATEGORIES } from "../schemas/rule-blocks/featBlocks";
import { zChoicesBlockData } from "../schemas/rule-blocks/choices";
import { zActivation, zRollTrigger, type Activation } from "../schemas/rule-blocks/playable";
import { EMPTY_TURN_USAGE, eligibleReactions, type PendingRoll } from "./rollWindow";
import type { TriggerActorState } from "./triggers";
import { runEffectList } from "./effectList";
import { zDurableEffect } from "../schemas/rule-blocks/effectVocabulary";

// V4-197 — les sous-classes du guerrier du Manuel. Données inventées : aucune règle hors SRD dans le dépôt
// (specs/ruleset-personnel.md §3.4) ; seules les briques que le moteur lit y figurent.

const FIGHTER = { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: ["str", "con"] as const, progression: { 1: { second_wind: 2 }, 3: { des: 4, de: 8 }, 7: { des: 5 }, 10: { de: 10 } } };
const build = (level: number): CharacterBuild => ({
  species: "human",
  classes: [{ key: "fighter", level }],
  abilities: { assigned: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 8 } },
  featureKeys: [],
});
const ruleset: ResolvedRuleset = { classes: { fighter: FIGHTER }, features: {} };

describe("V4-197 — les colonnes atteintes, lues par les formules des activations", () => {
  it("la fiche porte la dernière valeur atteinte de chaque colonne", () => {
    expect(characterSheet(build(3), ruleset, [], []).columns).toEqual({ second_wind: 2, des: 4, de: 8 });
    expect(characterSheet(build(12), ruleset, [], []).columns).toEqual({ second_wind: 2, des: 5, de: 10 });
  });

  it("les manœuvres sont une catégorie de don, choisie par case", () => {
    expect(FEAT_CATEGORIES).toContain("maneuver");
    expect(zChoicesBlockData.safeParse({ grants: [{ id: "m1", label: { fr: "Manœuvre" }, from: { kind: "feat", category: "maneuver" } }, { id: "m4", label: { fr: "Manœuvre" }, at_level: 7, from: { kind: "feat", category: "maneuver" } }] }).success).toBe(true);
  });
});

const offresPour = (activation: Activation, roll: PendingRoll, acteurs: Record<string, TriggerActorState>) =>
  eligibleReactions({
    roll,
    candidates: [{ actorId: "brann", ruleKey: "regle-test", activation, resources: [], used: {}, usage: EMPTY_TURN_USAGE, ownTurnIndex: 0 }],
    ctx: { actors: { brann: { conditions: [], features: [], numbers: {} }, ...acteurs } },
    teams: { brann: "pj", ogre: "mj" },
    stamp: null,
    rng: { nextInt: () => 0 },
  }).choices.length;

describe("V4-197 — une réaction à un test d'une compétence nommée", () => {
  const activation: Activation = {
    id: "test-nomme",
    label: { fr: "Dé au test" },
    cost: { action: "none", resources: [] },
    targets: { kind: "self" },
    effects: [],
    variants: null,
    trigger: { on: "roll", roll: "check", subject: "self", when: "rolled", skills: ["persuasion", "intimidation"] },
    roll_operations: [{ op: "add_die", count: { op: "num", value: 1 }, faces: { op: "num", value: 8 }, sign: 1 }],
  };
  const test = (skill?: string): PendingRoll => ({ kind: "check", roller: "brann", target: null, natural: 9, total: 11, critRange: 20, ac: null, dc: 15, acBonus: 0, damage: null, ...(skill ? { skill } : {}) });

  it("la compétence nommée : offerte ; une autre : non", () => {
    expect(offresPour(activation, test("persuasion"), {})).toBe(1);
    expect(offresPour(activation, test("athletics"), {})).toBe(0);
  });
  it("compétence inconnue (test de caractéristique) : offerte, le joueur tranche", () => expect(offresPour(activation, test(), {})).toBe(1));
  it("« ces compétences » ne se dit que d'un test", () => {
    expect(zRollTrigger.safeParse({ on: "roll", roll: "attack", subject: "self", when: "rolled", skills: ["persuasion"] }).success).toBe(false);
  });
});

describe("V4-197 — une réaction contre une cible qui porte l'effet posé par celui qui réagit", () => {
  const activation: Activation = zActivation.parse({
    id: "degats-feinte",
    label: { fr: "Dégâts de feinte" },
    cost: { action: "none", resources: [] },
    targets: { kind: "self" },
    effects: [],
    variants: null,
    limit: { per: "turn" },
    trigger: { on: "roll", roll: "damage", subject: "self", when: "rolled", target_bears_effect: "feinte-test" },
    roll_operations: [{ op: "add_damage", formula: { op: "num", value: 4 } }],
  });
  const degats: PendingRoll = { kind: "damage", roller: "brann", target: "ogre", natural: null, total: 9, critRange: 20, ac: null, dc: null, acBonus: 0, damage: { base: 9, multiplier: 1 } };
  const ogre = (marks: { effect: string; source: string }[]): Record<string, TriggerActorState> => ({ ogre: { conditions: [], features: [], numbers: {}, marks } });

  it("la cible porte l'effet du guerrier : offerte", () => expect(offresPour(activation, degats, ogre([{ effect: "feinte-test", source: "brann" }]))).toBe(1));
  it("posé par un autre, absent, ou sans cible : non", () => {
    expect(offresPour(activation, degats, ogre([{ effect: "feinte-test", source: "aldric" }]))).toBe(0);
    expect(offresPour(activation, degats, ogre([]))).toBe(0);
    expect(offresPour(activation, { ...degats, target: null }, ogre([{ effect: "feinte-test", source: "brann" }]))).toBe(0);
  });
});

describe("V4-197 — un dé lancé une fois à la pose de l'effet", () => {
  const garde = zDurableEffect.parse({
    id: "garde-test",
    label: { fr: "Garde" },
    conditions: [],
    modifiers: [],
    frozen_modifiers: [{ target: "ac", op: "add", value: { op: "dice", count: { op: "num", value: 1 }, faces: { op: "ref", name: "column.de" } } }],
    duration: { unit: "round", amount: 1 },
    concentration: false,
    ends_on: [],
    token: null,
  });

  it("le dé (d8 de la colonne) est lancé à la pose, et l'instance garde le nombre", () => {
    const r = runEffectList({
      actorId: "brann",
      ctx: { actors: { brann: { conditions: [], features: [], numbers: { "column.de": 8 } } } },
      originId: "garde",
      round: 1,
      currentTurn: "brann",
      effects: [{ action: "apply_effect", who: "self", effect: "garde-test" }],
      durableEffects: [garde],
      targetIds: ["brann"],
      rng: { nextInt: (max: number) => (max === 8 ? 5 : 0) },
    });
    expect(r.ok && r.applied[0]?.modifiers).toEqual([{ target: "ac", op: "add", value: 6 }]);
  });
});

describe("V4-197 — révéler les défenses d'une créature visée", () => {
  it("dit chaque défense, en mots, sans rien inventer", async () => {
    const { phraseDesDefenses } = await import("./reveler");
    expect(phraseDesDefenses("Brann", "Étude", "l'ogre", { immunites: ["poison"], resistances: ["fire", "cold"], vulnerabilites: [], etats: ["Empoisonné"] })).toBe(
      "Étude : Brann sait que l'ogre a immunité aux dégâts de poison, résistance aux dégâts de feu et de froid et immunité aux états Empoisonné.",
    );
    expect(phraseDesDefenses("Brann", "Étude", null, { immunites: [], resistances: [], vulnerabilites: [], etats: [] })).toBe("Étude : Brann sait que la créature n'a ni immunité, ni résistance, ni vulnérabilité.");
    expect(phraseDesDefenses("Brann", "Étude", "l'ogre", null)).toContain("le MJ les dit");
  });
  it("l'effet `reveal` accepte les défenses d'une cible", async () => {
    const { zEffect } = await import("./triggers");
    expect(zEffect.safeParse({ action: "reveal", who: "target", what: "defenses", range_m: 9 }).success).toBe(true);
  });
});

describe("V4-197 — une jumelle sans coût, une fois par tour toutes règles confondues", () => {
  it("chaque activation qui paie le dé gagne une jumelle à 1d8, sans le dé, au groupe partagé", async () => {
    const { allegerLesActivations, SUFFIXE_DE_JUMELLE } = await import("./patches");
    const { limitKey } = await import("./rollWindow");
    const DE = { op: "dice" as const, count: { op: "num" as const, value: 1 }, faces: { op: "ref" as const, name: "column.de" } };
    const bloc = allegerLesActivations(
      {
        activations: [
          { id: "coup", label: { fr: "Coup" }, cost: { action: "bonus", resources: [{ key: "des", amount: { op: "num", value: 1 } }] }, targets: { kind: "self" }, effects: [{ action: "apply_effect", who: "self", effect: "garde" }], variants: null },
          { id: "libre", label: { fr: "Libre" }, cost: { action: "none", resources: [] }, targets: { kind: "self" }, effects: [], variants: null },
        ],
        durable_effects: [
          { id: "garde", label: { fr: "Garde" }, conditions: [], modifiers: [], frozen_modifiers: [{ target: "ac", op: "add", value: DE }], duration: { unit: "round", amount: 1 }, concentration: false, ends_on: [], token: null },
        ],
      },
      { resource: "des", ref: "column.de", value: 8, group: "@implacable", suffix: { fr: " (1d8)" } },
    );
    const jumelle = bloc.activations.find((a) => a.id === "coup" + SUFFIXE_DE_JUMELLE);
    expect(bloc.activations).toHaveLength(3);
    expect(jumelle?.label.fr).toBe("Coup (1d8)");
    expect(jumelle?.cost.resources).toEqual([]);
    expect(jumelle?.limit).toEqual({ per: "turn", group: "@implacable" });
    expect(jumelle?.effects).toEqual([{ action: "apply_effect", who: "self", effect: "garde" + SUFFIXE_DE_JUMELLE }]);
    expect(bloc.durable_effects.find((d) => d.id === "garde" + SUFFIXE_DE_JUMELLE)?.frozen_modifiers?.[0]?.value).toEqual({ ...DE, faces: { op: "num", value: 8 } });
    expect(limitKey("manoeuvre-a", "@implacable")).toBe(limitKey("manoeuvre-b", "@implacable"));
  });
});

describe("V4-197 — une activation d'Initiative sur choix (une case avant le jet)", () => {
  const activation = (automatic?: true): Activation => ({
    id: "guet",
    label: { fr: "Guet-apens" },
    cost: { action: "none", resources: [{ key: "des", amount: { op: "num", value: 1 } }] },
    targets: { kind: "self" },
    effects: [],
    variants: null,
    trigger: { on: "event", event: "initiative", subject: "self", ...(automatic ? { automatic } : {}) },
    initiative_bonus: { formula: { op: "num", value: 4 } },
  });
  it("seule une activation sans `automatic`, payable, devient une case", async () => {
    const { optionsDInitiative } = await import("./bonusDInitiative");
    const f = (a: Activation) => [{ key: "regle", activation: { activations: [a] } }];
    expect(optionsDInitiative(f(activation()), {}, [{ key: "des", max: 3 }])).toEqual([{ cle: "regle/guet", libelle: { fr: "Guet-apens" } }]);
    expect(optionsDInitiative(f(activation()), { des: 3 }, [{ key: "des", max: 3 }])).toEqual([]);
    expect(optionsDInitiative(f(activation(true)), {}, [{ key: "des", max: 3 }])).toEqual([]);
  });
  it("la phrase du solo la choisit par son nom, sans accents", async () => {
    const { optionsDeLaPhrase } = await import("./bonusDInitiative");
    const options = [{ cle: "regle/guet", libelle: { fr: "Guet-apens" } }];
    expect(optionsDeLaPhrase("Je leur tends un guet-apens derrière le mur", options)).toEqual(["regle/guet"]);
    expect(optionsDeLaPhrase("J'attaque l'orc", options)).toEqual([]);
  });
  it("sans rayon, le bonus ne va qu'au porteur", async () => {
    const { lignesDuBonusDInitiative } = await import("./bonusDInitiative");
    const lignes = [
      { id: "moi", allie: true, porteur: true, initiative: 12, pos: null },
      { id: "amie", allie: true, porteur: false, initiative: 9, pos: null },
    ];
    expect(lignesDuBonusDInitiative(lignes, undefined)).toEqual(["moi"]);
    expect(lignesDuBonusDInitiative(lignes, 9)).toEqual(["moi", "amie"]);
  });
});
