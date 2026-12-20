import { describe, expect, it } from "vitest";
import { characterSheet, type CharacterBuild, type ResolvedRuleset } from "./sheet";
import { FEAT_CATEGORIES } from "../schemas/rule-blocks/featBlocks";
import { zChoicesBlockData } from "../schemas/rule-blocks/choices";
import { zActivation, zActivationBlockData, zRollTrigger, type Activation } from "../schemas/rule-blocks/playable";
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

describe("V4-197 — une autre cible pour la suite d'une réaction (Balayage)", () => {
  it("garde les créatures voisines de la cible, à l'allonge, que le total touche, les plus blessées d'abord", async () => {
    const { autresCiblesDuCoup } = await import("./autreCibleDuCoup");
    const l = (id: string, x: number, y: number, ca: number | null, pv = 10, pvMax = 10, allie = false) => ({ id, nom: id, ca, pv, pvMax, pos: { x, y }, allie });
    const lignes = [l("guerrier", 0, 0, 18, 30, 30, true), l("orc", 1.5, 0, 13), l("loup", 3, 1.5, 12, 4, 11), l("gobelin", 1.5, 1.5, 15, 3, 7), l("ogre", 1.5, -1.5, 19), l("archer", 6, 0, 10), l("mort", 3, 0, 10, 0, 7)];
    const autres = autresCiblesDuCoup(lignes, { cible: "orc", auteur: "guerrier", rayonM: 1.5, allongeM: 1.5, total: 16 });
    // Le loup est voisin de l'orc mais hors d'allonge ; l'ogre a une CA trop haute ; l'archer est loin ; le mort ne compte pas.
    expect(autres.map((a) => a.id)).toEqual(["gobelin"]);
    expect(autresCiblesDuCoup(lignes, { cible: "orc", auteur: "guerrier", rayonM: 1.5, allongeM: 3, total: 16 }).map((a) => a.id)).toEqual(["loup", "gobelin"]);
  });

  it("sans plan, garde le camp de la cible et écarte une CA inconnue", async () => {
    const { autresCiblesDuCoup } = await import("./autreCibleDuCoup");
    const s = (id: string, ca: number | null, allie: boolean) => ({ id, nom: id, ca, pv: 5, pvMax: 5, pos: null, allie });
    const lignes = [s("guerrier", 18, true), s("ami", 10, true), s("orc", 13, false), s("gobelin", 12, false), s("ombre", null, false)];
    expect(autresCiblesDuCoup(lignes, { cible: "orc", auteur: "guerrier", rayonM: 1.5, allongeM: 1.5, total: 14 }).map((a) => a.id)).toEqual(["gobelin"]);
  });

  it("le schéma accepte une suite sur une autre créature, seulement avec une suite", () => {
    const base = { id: "balayage", label: { fr: "Balayage" }, cost: { action: "none", resources: [] }, targets: { kind: "self" }, effects: [], variants: null, trigger: { on: "roll", roll: "attack", subject: "self", when: "hit" } };
    const suite = { id: "balayage-degats", label: { fr: "Balayage : dégâts" }, cost: { action: "none", resources: [] }, targets: { kind: "creature" }, effects: [], variants: null };
    const bloc = (a: object) => zActivationBlockData.safeParse({ activations: [a, suite], durable_effects: [] }).success;
    expect(bloc({ ...base, follow_up: "balayage-degats", follow_up_other: { within_m: 1.5 } })).toBe(true);
    expect(bloc({ ...base, follow_up_other: { within_m: 1.5 } })).toBe(false);
    expect(bloc({ ...base, trigger: { ...base.trigger, roll: "damage", when: "rolled" }, follow_up: "balayage-degats", follow_up_other: { within_m: 1.5 } })).toBe(false);
  });
});

describe("V4-197 — le dernier pas compte (Fente)", () => {
  it("écrit le pas de ce tour, le remplace au suivant, et lit l'élan au contact", async () => {
    const { poserDernierPas, dernierPasDuTour, elanDuDernierPas } = await import("./dernierPas");
    const once = poserDernierPas({ autre: "x" }, "2:1", 4.5);
    expect(once.autre).toBe("x");
    expect(dernierPasDuTour(once, "2:1")).toBe(4.5);
    expect(dernierPasDuTour(once, "3:1")).toBeNull();
    const court = poserDernierPas(once, "2:1", 1);
    expect(dernierPasDuTour(court, "2:1")).toBe(1);
    const base = { once, tour: "2:1", minM: 1.5 };
    expect(elanDuDernierPas({ ...base, auteur: { x: 3, y: 3 }, cible: { x: 4.5, y: 4.5 } })).toBe(true);
    expect(elanDuDernierPas({ ...base, auteur: { x: 3, y: 3 }, cible: { x: 6, y: 3 } })).toBe(false);
    expect(elanDuDernierPas({ ...base, once: court, auteur: { x: 3, y: 3 }, cible: { x: 4.5, y: 3 } })).toBe(false);
    expect(elanDuDernierPas({ ...base, tour: "3:1", auteur: null, cible: null })).toBe(false);
    expect(elanDuDernierPas({ ...base, auteur: null, cible: null })).toBe(true);
    expect(elanDuDernierPas({ ...base, auteur: null, cible: null, auContactSansPlan: false })).toBe(false);
  });

  it("lit l'élan sur les lignes du combat, et la phrase sans plan", async () => {
    const { elanDeLaLigne } = await import("./dernierPas");
    const ligne = (x: number | null, once: Record<string, string> = {}) => ({ turn_usage: { reaction_at: null, once }, pos_x: x, pos_y: x === null ? null : 0 });
    expect(elanDeLaLigne(ligne(3, { "dernier-pas": "1:0|6" }), ligne(4.5), "1:0", 1.5)).toBe(true);
    expect(elanDeLaLigne(ligne(3), ligne(4.5), "1:0", 1.5)).toBe(false);
    expect(elanDeLaLigne(ligne(null), ligne(null), "1:0", 1.5, true)).toBe(true);
    expect(elanDeLaLigne(ligne(null), ligne(null), "1:0", 1.5, false)).toBe(false);
    expect(elanDeLaLigne(null, ligne(4.5), "1:0", 1.5)).toBe(false);
  });

  it("une réaction à élan ne se propose que si le jet le dit", () => {
    const trig = { on: "roll", roll: "damage", subject: "self", when: "rolled", last_move_into_contact: { min_m: 1.5 } };
    expect(zRollTrigger.safeParse(trig).success).toBe(true);
    expect(zRollTrigger.safeParse({ ...trig, roll: "save" }).success).toBe(false);
  });
});

describe("V4-197 — l'arme de l'attaque tombe (Désarmement)", () => {
  const gobelin = [{ name: "Multiattack" }, { name: "Scimitar", attack_bonus: 4 }, { name: "Shortbow", attack_bonus: 4 }];
  const loup = [{ name: "Bite", attack_bonus: 4 }];
  const ours = [{ name: "Griffes", attack_bonus: 5 }, { name: "Morsure", attack_bonus: 5 }];
  const orc = [{ name: "Hache à deux mains", attack_bonus: 5 }];

  it("reconnaît les attaques naturelles, en anglais et en français", async () => {
    const { estAttaqueNaturelle } = await import("./desarmement");
    expect(["Bite", "Claws", "Coup de corne", "Griffes (forme hybride)", "Slam", "Tentacule"].every(estAttaqueNaturelle)).toBe(true);
    expect(["Scimitar", "Épée longue", "Arc court", "Hache à deux mains", "Javelin"].some(estAttaqueNaturelle)).toBe(false);
  });

  it("fait perdre l'attaque de l'arme, et seulement elle", async () => {
    const { attaqueDesarmee, attaquesGardees, attaqueRefuseeParLeDesarmement, MARQUE_DESARME } = await import("./desarmement");
    expect(attaqueDesarmee(gobelin)).toBe("Scimitar");
    expect(attaqueDesarmee(loup)).toBeNull();
    expect(attaqueDesarmee(ours)).toBeNull();
    expect(attaquesGardees(gobelin, [MARQUE_DESARME])).toEqual(["Shortbow"]);
    expect(attaquesGardees(gobelin, [])).toEqual(["Scimitar", "Shortbow"]);
    expect(attaquesGardees(orc, [MARQUE_DESARME])).toEqual([]);
    expect(attaqueRefuseeParLeDesarmement(gobelin, [MARQUE_DESARME], "Scimitar")).toBe(true);
    expect(attaqueRefuseeParLeDesarmement(gobelin, [MARQUE_DESARME], "Shortbow")).toBe(false);
    expect(attaqueRefuseeParLeDesarmement(gobelin, [], "Scimitar")).toBe(false);
  });

  it("l'arme tenue d'un PJ est la première arme équipée", async () => {
    const { armeTenueDuSac } = await import("./desarmement");
    const sac = [{ id: "a", equipped: true, arme: false }, { id: "b", equipped: false, arme: true }, { id: "c", equipped: true, arme: true }];
    expect(armeTenueDuSac(sac, (i) => i.arme)?.id).toBe("c");
    expect(armeTenueDuSac(sac.slice(0, 2), (i) => i.arme)).toBeNull();
  });
});

describe("V4-197 — l'ordre donné à un allié (Instruction, Manœuvre tactique)", () => {
  it("nomme l'offre de l'allié et en relit le dé", async () => {
    const { regleDeLOrdre, deDeLOrdre, estUnOrdreDeDeplacement } = await import("./ordreALAllie");
    expect(regleDeLOrdre({ kind: "attack", faces: 10 })).toBe("ordre-de-frapper-d10");
    expect(deDeLOrdre("ordre-de-frapper-d10")).toBe(10);
    expect(deDeLOrdre("ordre-de-frapper")).toBeNull();
    expect(deDeLOrdre("retaliation")).toBeNull();
    expect(regleDeLOrdre({ kind: "half_move" })).toBe("ordre-de-deplacement");
    expect(estUnOrdreDeDeplacement("ordre-de-deplacement")).toBe(true);
    expect("ordre-de-frapper-d8".includes(":")).toBe(false);
  });

  it("trie l'allié et l'ennemi parmi les deux cibles", async () => {
    const { allieEtEnnemi, alliesDuCoup } = await import("./ordreALAllie");
    const brann = { id: "brann", nom: "Brann", allie: true, pv: 20 };
    const ysolde = { id: "ysolde", nom: "Ysolde", allie: true, pv: 12 };
    const orc = { id: "orc", nom: "Orc", allie: false, pv: 15 };
    const tombe = { id: "tombe", nom: "Tombé", allie: true, pv: 0 };
    expect(allieEtEnnemi([orc, ysolde], { camp: true, auteur: "brann" })).toEqual({ allie: ysolde, ennemi: orc });
    expect(allieEtEnnemi([brann, orc], { camp: true, auteur: "brann" })).toBeNull();
    expect(allieEtEnnemi([ysolde, tombe], { camp: true, auteur: "brann" })).toBeNull();
    expect(alliesDuCoup([brann, ysolde, orc, tombe], { auteur: "brann", camp: true })).toEqual([{ id: "ysolde", nom: "Ysolde" }]);
  });

  it("le schéma accepte l'offre à l'allié, et une suite sur un allié", () => {
    const ordre = { id: "instruction", label: { fr: "Ordre" }, cost: { action: "attack", resources: [] }, targets: { kind: "creature", count: { op: "num", value: 2 } }, effects: [], variants: null, ally_offer: { kind: "attack", damage_die: { op: "num", value: 8 } } };
    expect(zActivation.safeParse(ordre).success).toBe(true);
    const base = { id: "manoeuvre", label: { fr: "M" }, cost: { action: "none", resources: [] }, targets: { kind: "self" }, effects: [], variants: null, trigger: { on: "roll", roll: "attack", subject: "self", when: "hit" }, follow_up: "suite", follow_up_other: { allies: true } };
    const suite = { id: "suite", label: { fr: "S" }, cost: { action: "none", resources: [] }, targets: { kind: "creature", count: { op: "num", value: 2 } }, effects: [], variants: null, ally_offer: { kind: "half_move" } };
    expect(zActivationBlockData.safeParse({ activations: [base, suite], durable_effects: [] }).success).toBe(true);
  });
});
