import { describe, expect, it } from "vitest";
import type { Activation } from "../schemas/rule-blocks/playable";
import { EMPTY_TURN_USAGE, eligibleReactions, type PendingRoll } from "./rollWindow";

// V4-197 — le lot du Soldat psi. Données inventées : aucune règle hors SRD dans le dépôt
// (specs/ruleset-personnel.md §3.4) ; seules les briques que le moteur lit y figurent.

describe("V4-197 — une réaction aux dégâts que subit un allié à portée (ou soi-même)", () => {
  const ecran: Activation = {
    id: "ecran",
    label: { fr: "Écran" },
    cost: { action: "reaction", resources: [] },
    targets: { kind: "self" },
    effects: [],
    variants: null,
    trigger: { on: "roll", roll: "damage", subject: "damage_against_ally", when: "rolled", range: { value: 9, unit: "m" } },
    roll_operations: [{ op: "reduce_damage", formula: { op: "num", value: 4 } }],
  };
  const degats = (target: string, fromAttack = true): PendingRoll => ({ kind: "damage", roller: "ogre", target, natural: null, total: 9, critRange: 20, ac: null, dc: null, acBonus: 0, damage: null, ...(fromAttack ? {} : { fromAttack: false as const }) });
  const offres = (roll: PendingRoll, positions?: Record<string, { x: number; y: number }>) =>
    eligibleReactions({
      roll,
      candidates: [{ actorId: "brann", ruleKey: "regle-test", activation: ecran, resources: [], used: {}, usage: EMPTY_TURN_USAGE, ownTurnIndex: 0 }],
      ctx: { actors: { brann: { conditions: [], features: [], numbers: {} } } },
      teams: { brann: "pj", lise: "pj", ogre: "mj", gob: "mj" },
      stamp: null,
      rng: { nextInt: () => 0 },
      ...(positions ? { positions } : {}),
    }).choices.length;

  it("les dégâts contre un allié, contre soi, d'une attaque ou d'un sort : offerte ; contre un ennemi : non", () => {
    expect(offres(degats("lise"))).toBe(1);
    expect(offres(degats("brann"))).toBe(1);
    expect(offres(degats("lise", false))).toBe(1);
    expect(offres(degats("gob"))).toBe(0);
  });

  it("la portée se mesure jusqu'à la créature blessée, pas jusqu'à celle qui frappe", () => {
    const loinDeLOgre = { brann: { x: 0, y: 0 }, lise: { x: 6, y: 0 }, ogre: { x: 30, y: 0 } };
    expect(offres(degats("lise"), loinDeLOgre)).toBe(1);
    expect(offres(degats("lise"), { ...loinDeLOgre, lise: { x: 12, y: 0 } })).toBe(0);
  });
});

describe("V4-197 — le solo ne s'arrête sur un compagnon touché que pour qui protège ses alliés", () => {
  it("lit le sujet des réactions de la fiche", async () => {
    const { protegeSesAllies } = await import("./rollWindow");
    expect(protegeSesAllies([{ activation: { activations: [{ trigger: { on: "roll", subject: "damage_against_ally" } }] } }])).toBe(true);
    expect(protegeSesAllies([{ activation: { activations: [{ trigger: { on: "roll", subject: "attack_against_self" } }] } }, {}])).toBe(false);
  });
});

describe("V4-197 — un effet qui tombe quand sa source est Neutralisée", () => {
  it("la fin `source_incapacitated` : l'effet de cette source tombe, pas celui d'une autre", async () => {
    const { expireEffects } = await import("./durableEffects");
    const { zEndsOn } = await import("../schemas/rule-blocks/effectVocabulary");
    expect(zEndsOn.safeParse({ event: "source_incapacitated" }).success).toBe(true);
    const effet = (instanceId: string, source: string, endsOn: { event: "source_incapacitated" }[]) =>
      ({ instanceId, bearer: "lise", source, ruleKey: "regle-test", label: "Écran", conditions: [], modifiers: [], remainingRounds: 10, untilTurnEnd: null, untilRest: null, concentration: false, endsOn, token: null }) as unknown as Parameters<typeof expireEffects>[0][number];
    const r = expireEffects([effet("a", "brann", [{ event: "source_incapacitated" }]), effet("b", "brann", []), effet("c", "autre", [{ event: "source_incapacitated" }])], { kind: "source_incapacitated", source: "brann" });
    expect(r.expired.map((x) => x.effect.instanceId)).toEqual(["a"]);
    expect(r.kept.map((x) => x.instanceId)).toEqual(["b", "c"]);
  });
});

describe("V4-197 — un sort accordé à une caractéristique fixée par la règle", () => {
  it("la fiche calcule son DD avec elle, même pour une classe sans incantation", async () => {
    const { grantedFeatureSpells } = await import("./subclass");
    const [sort] = grantedFeatureSpells([{ key: "sort-invente", at_level: 18, always_prepared: true, ability: "int", free_cast: { uses: 1, refresh: "long_rest" } }], "fighter");
    expect(sort).toMatchObject({ key: "sort-invente", atLevel: 18, classKey: "fighter", alwaysPrepared: true, ability: "int", freeCast: { uses: 1, refresh: "long_rest" } });
  });
});

describe("V4-197 — une attaque par l'action Bonus pendant la Concentration sur le sort de l'aptitude", () => {
  it("la fiche liste les sorts de l'aptitude qui porte la cible ; sans elle, rien", async () => {
    const { characterSheet } = await import("./sheet");
    const FIGHTER = { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: ["str", "con"] as const, progression: {} };
    const build = (avecCible: boolean) => ({ species: "human", classes: [{ key: "fighter", level: 18 }], abilities: { assigned: { str: 16, dex: 12, con: 14, int: 14, wis: 10, cha: 8 } }, featureKeys: [avecCible ? "maitre-invente" : "autre-invente"] });
    const aptitude = (avecCible: boolean) => ({
      key: "maitre-invente",
      label: "Maître inventé",
      source: "class:fighter",
      modifiers: avecCible ? [{ target: "bonus_attack.while_concentrating", op: "set" as const, value: 1, layer: 5 as const, source: "feature:maitre-invente", label: "Maître inventé" }] : [],
      spells: [{ key: "sort-invente", atLevel: 18, classKey: "fighter", alwaysPrepared: true, ability: "int" as const }],
    });
    const fiche = (avecCible: boolean) => characterSheet(build(avecCible), { classes: { fighter: FIGHTER }, features: { "maitre-invente": aptitude(true), "autre-invente": { ...aptitude(false), key: "autre-invente" } } }, [], []);
    expect(fiche(true).bonusAttackWhileConcentrating).toEqual(["sort-invente"]);
    expect(fiche(false).bonusAttackWhileConcentrating).toBeUndefined();
    // Le sort accordé prend le DD de l'Intelligence fixée par la règle (8 + 6 + 2).
    expect(fiche(true).grantedSpells.find((g) => g.key === "sort-invente")).toMatchObject({ ability: "int", saveDc: 16 });
  });

  it("l'action et ses attaques épuisées, l'action Bonus libre : l'attaque passe en Bonus", async () => {
    const { attaqueEnBonusPendantLaConcentration } = await import("./collegesDuBarde");
    expect(attaqueEnBonusPendantLaConcentration({ action: 0, bonus: 1, attacks: 0, extraNotMagic: 0 })).toBe(true);
    expect(attaqueEnBonusPendantLaConcentration({ action: 0, bonus: 0, attacks: 0, extraNotMagic: 0 })).toBe(false);
    expect(attaqueEnBonusPendantLaConcentration({ action: 0, bonus: 1, attacks: 1, extraNotMagic: 0 })).toBe(false);
  });
});

describe("V4-197 — une réaction aux seuls dégâts d'une arme", () => {
  const frappe: Activation = {
    id: "frappe",
    label: { fr: "Frappe" },
    cost: { action: "none", resources: [] },
    targets: { kind: "self" },
    effects: [],
    variants: null,
    trigger: { on: "roll", roll: "damage", subject: "self", when: "rolled", weapon_only: true },
    roll_operations: [{ op: "add_damage", formula: { op: "num", value: 3 }, damage_type: "force" }],
  };
  it("offerte sur les dégâts d'une arme, pas sur ceux d'un sort", () => {
    const jet = (arme: boolean): PendingRoll => ({ kind: "damage", roller: "brann", target: "ogre", natural: null, total: 7, critRange: 20, ac: null, dc: null, acBonus: 0, damage: null, ...(arme ? { weaponProperties: [] } : {}) });
    const n = (roll: PendingRoll) =>
      eligibleReactions({ roll, candidates: [{ actorId: "brann", ruleKey: "regle-test", activation: frappe, resources: [], used: {}, usage: EMPTY_TURN_USAGE, ownTurnIndex: 0 }], ctx: { actors: { brann: { conditions: [], features: [], numbers: {} } } }, teams: { brann: "pj", ogre: "mj" }, stamp: null, rng: { nextInt: () => 0 } }).choices.length;
    expect(n(jet(true))).toBe(1);
    expect(n(jet(false))).toBe(0);
  });

  it("« une cible dans un rayon de 9 m » : mesurée jusqu'à la cible, pas jusqu'à soi", () => {
    const loin: Activation = { ...frappe, trigger: { on: "roll", roll: "damage", subject: "self", when: "rolled", weapon_only: true, range: { value: 9, unit: "m" }, range_to_target: true } };
    const jet: PendingRoll = { kind: "damage", roller: "brann", target: "ogre", natural: null, total: 7, critRange: 20, ac: null, dc: null, acBonus: 0, damage: null, weaponProperties: ["ammunition"] };
    const n = (ogre: { x: number; y: number }) =>
      eligibleReactions({ roll: jet, candidates: [{ actorId: "brann", ruleKey: "regle-test", activation: loin, resources: [], used: {}, usage: EMPTY_TURN_USAGE, ownTurnIndex: 0 }], ctx: { actors: { brann: { conditions: [], features: [], numbers: {} } } }, teams: { brann: "pj", ogre: "mj" }, stamp: null, rng: { nextInt: () => 0 }, positions: { brann: { x: 0, y: 0 }, ogre } }).choices.length;
    expect(n({ x: 6, y: 0 })).toBe(1);
    expect(n({ x: 24, y: 0 })).toBe(0);
  });
});

describe("V4-197 — un plancher figé à la pose (une Vitesse de vol double de la Vitesse)", () => {
  it("le nombre est calculé une fois et posé en `max`", async () => {
    const { zDurableEffect } = await import("../schemas/rule-blocks/effectVocabulary");
    const { runEffectList } = await import("./effectList");
    const bond = zDurableEffect.parse({
      id: "bond-test",
      label: { fr: "Bond" },
      conditions: [],
      modifiers: [],
      frozen_modifiers: [{ target: "speed.fly", op: "max", value: { op: "div", args: [{ op: "mul", args: [{ op: "ref", name: "speed" }, { op: "num", value: 20 }] }, { op: "num", value: 3 }] } }],
      duration: { unit: "until_turn_end", whose: "bearer", which: "current" },
      concentration: false,
      ends_on: [],
      token: null,
    });
    const r = runEffectList({
      actorId: "brann",
      ctx: { actors: { brann: { conditions: [], features: [], numbers: { speed: 9 } } } },
      originId: "bond",
      round: 1,
      currentTurn: "brann",
      effects: [{ action: "apply_effect", who: "self", effect: "bond-test" }],
      durableEffects: [bond],
      targetIds: ["brann"],
      rng: { nextInt: () => 0 },
    });
    expect(r.ok && r.applied[0]?.modifiers).toEqual([{ target: "speed.fly", op: "max", value: 60 }]);
  });
});
