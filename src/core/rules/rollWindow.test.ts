import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import type { Activation } from "../schemas/rule-blocks/playable";
import { rollOperationProblems, zActivationBlockData } from "../schemas/rule-blocks/playable";
import type { TriggerActorState, TriggerContext, TriggerZone } from "./triggers";
import { distance } from "./geometry";
import {
  applyRollOperations,
  cleDesNombres,
  eligibleReactions,
  memeCandidat,
  partsDesDegats,
  limitKey,
  outcomeOf,
  reactionAvailable,
  recordUse,
  stillFailed,
  turnStamp,
  wouldChangeOutcome,
  zonePoint,
  EMPTY_TURN_USAGE,
  type PendingRoll,
  type ReactionCandidate,
} from "./rollWindow";

/**
 * V3.1-159 (ADR 0075) — intervenir sur un jet, en fonctions PURES : qui peut
 * réagir, ce que la réaction fait au jet, et le compte de la réaction et du
 * « une fois par tour ». Les dés passent par le `Rng` injecté (règle 8).
 */

/** Un Rng qui rend les valeurs données (0-indexées : 0 = un 1 au dé). */
function des(...valeurs: number[]): Rng {
  let i = 0;
  return { nextInt: () => valeurs[i++] ?? 0 };
}

const n = (value: number) => ({ op: "num" as const, value });
const ref = (name: string) => ({ op: "ref" as const, name });

function acteur(numbers: Record<string, number> = {}): TriggerActorState {
  return { numbers, conditions: [], features: [], hp: 10, hpMax: 10, tempHp: 0 } as unknown as TriggerActorState;
}

function activation(a: Partial<Activation> & Pick<Activation, "id" | "trigger">): Activation {
  return {
    label: { fr: a.id },
    cost: { action: "reaction", resources: [] },
    targets: { kind: "self" },
    effects: [],
    variants: null,
    ...a,
  } as Activation;
}

const ESQUIVE = activation({
  id: "uncanny-dodge",
  trigger: { on: "roll", roll: "damage", subject: "attack_against_self", when: "rolled" },
  roll_operations: [{ op: "damage_multiplier", factor: 0.5 }],
});
const BOUCLIER = activation({
  id: "shield",
  trigger: { on: "roll", roll: "attack", subject: "attack_against_self", when: "hit" },
  roll_operations: [{ op: "ac_bonus", value: n(5) }],
});
const CHANCE = activation({
  id: "luck",
  cost: { action: "none", resources: [] },
  trigger: { on: "roll", roll: "d20", subject: "self", when: "natural", natural: 1, automatic: true },
  roll_operations: [{ op: "reroll" }],
});
const INDOMPTABLE = activation({
  id: "indomitable",
  cost: { action: "none", resources: [{ key: "indomitable", amount: n(1) }] },
  trigger: { on: "roll", roll: "save", subject: "self", when: "failed" },
  roll_operations: [{ op: "reroll", bonus: ref("class.level") }],
});
const COUP_DE_CHANCE = activation({
  id: "stroke-of-luck",
  cost: { action: "none", resources: [{ key: "stroke-of-luck", amount: n(1) }] },
  trigger: { on: "roll", roll: "d20", subject: "self", when: "failed" },
  roll_operations: [{ op: "set_natural", value: 20 }],
});
const MOTS_CINGLANTS = activation({
  id: "cutting-words",
  cost: { action: "reaction", resources: [{ key: "bardic-inspiration", amount: n(1) }] },
  trigger: { on: "roll", roll: "d20", subject: "enemy", when: "rolled", range: { value: 18, unit: "m" } },
  roll_operations: [{ op: "add_die", count: n(1), faces: n(6), sign: -1 }],
});
const SOURNOISE = activation({
  id: "sneak-attack",
  cost: { action: "none", resources: [] },
  trigger: { on: "roll", roll: "damage", subject: "self", when: "rolled" },
  roll_operations: [{ op: "add_damage", formula: { op: "dice", count: n(3), faces: n(6) } }],
  limit: { per: "turn" },
});

const attaque = (p: Partial<PendingRoll> = {}): PendingRoll => ({
  kind: "attack",
  roller: "gobelin",
  target: "lia",
  natural: 12,
  total: 17,
  critRange: 20,
  ac: 15,
  dc: null,
  acBonus: 0,
  damage: null,
  ...p,
});

const ctx: TriggerContext = {
  actors: { gobelin: acteur(), lia: acteur({ "class.level": 5 }), barde: acteur(), guerrier: acteur({ "class.level": 9 }) },
};
const equipes = { gobelin: "monstres", lia: "pj", barde: "pj", guerrier: "pj" };

function candidat(actorId: string, act: Activation, ressources: { key: string; max: number }[] = [], used: Record<string, number> = {}): ReactionCandidate {
  return { actorId, ruleKey: act.id, activation: act, resources: ressources, used, usage: EMPTY_TURN_USAGE, ownTurnIndex: 2 };
}

const eligibles = (roll: PendingRoll, candidats: ReactionCandidate[], stamp: string | null = "1:0") =>
  eligibleReactions({ roll, candidates: candidats, ctx, teams: equipes, stamp, rng: des() });

describe("outcomeOf : l'issue d'un jet, refaite par les règles existantes", () => {
  it("attaque : le total contre la CA (plus le bonus de CA contre ce jet) ; 20 naturel touche, 1 rate", () => {
    expect(outcomeOf(attaque())).toBe("hit");
    expect(outcomeOf(attaque({ acBonus: 5 }))).toBe("miss");
    expect(outcomeOf(attaque({ natural: 20, total: 3 }))).toBe("hit");
    expect(outcomeOf(attaque({ natural: 19, total: 3, critRange: 19 }))).toBe("hit");
    expect(outcomeOf(attaque({ natural: 1, total: 30 }))).toBe("miss");
    expect(outcomeOf(attaque({ ac: null }))).toBeNull();
  });

  it("sauvegarde et test : le total contre le DD ; sans DD, aucune issue inventée", () => {
    const sauv: PendingRoll = { ...attaque(), kind: "save", target: null, ac: null, dc: 15, total: 14 };
    expect(outcomeOf(sauv)).toBe("failure");
    expect(outcomeOf({ ...sauv, total: 15 })).toBe("success");
    expect(outcomeOf({ ...sauv, dc: null })).toBeNull();
  });
});

describe("eligibleReactions : qui peut réagir", () => {
  it("Bouclier : la cible touchée, pas l'attaquant ni un allié ; pas sur un échec", () => {
    const r = eligibles(attaque(), [candidat("lia", BOUCLIER), candidat("barde", BOUCLIER), candidat("gobelin", BOUCLIER)]);
    expect(r.choices.map((c) => c.actorId)).toEqual(["lia"]);
    expect(eligibles(attaque({ total: 10 }), [candidat("lia", BOUCLIER)]).choices).toEqual([]);
  });

  it("Bouclier change une touche à 17 contre CA 15 en échec, et le dit ; pas une touche à 25", () => {
    expect(eligibles(attaque(), [candidat("lia", BOUCLIER)]).choices[0].changesOutcome).toBe(true);
    expect(eligibles(attaque({ total: 25 }), [candidat("lia", BOUCLIER)]).choices[0].changesOutcome).toBe(false);
  });

  it("Chance : un 1 naturel sur son propre d20, sans fenêtre (automatique)", () => {
    const sauv: PendingRoll = { ...attaque(), roller: "lia", kind: "save", target: null, ac: null, dc: 12, natural: 1, total: 3 };
    const r = eligibles(sauv, [candidat("lia", CHANCE)]);
    expect(r.automatic.map((c) => c.ruleKey)).toEqual(["luck"]);
    expect(r.choices).toEqual([]);
    expect(eligibles({ ...sauv, natural: 2 }, [candidat("lia", CHANCE)]).automatic).toEqual([]);
  });

  it("Mots cinglants : un jet ENNEMI, jamais celui d'un allié ; il faut une Inspiration bardique", () => {
    const res = [{ key: "bardic-inspiration", max: 3 }];
    expect(eligibles(attaque(), [candidat("barde", MOTS_CINGLANTS, res)]).choices.map((c) => c.actorId)).toEqual(["barde"]);
    const jetAllie = attaque({ roller: "lia", target: "gobelin" });
    expect(eligibles(jetAllie, [candidat("barde", MOTS_CINGLANTS, res)]).choices).toEqual([]);
    expect(eligibles(attaque(), [candidat("barde", MOTS_CINGLANTS, res, { "bardic-inspiration": 3 })]).choices).toEqual([]);
  });

  it("une réaction déjà dépensée dans le round : plus éligible ; une activation sans coût de réaction l'est encore", () => {
    const depensee = { ...EMPTY_TURN_USAGE, reaction_at: "1:0" };
    expect(eligibles(attaque(), [{ ...candidat("lia", BOUCLIER), usage: depensee }]).choices).toEqual([]);
    const sauv: PendingRoll = { ...attaque(), roller: "guerrier", kind: "save", target: null, ac: null, dc: 15, total: 10 };
    const res = [{ key: "indomitable", max: 1 }];
    expect(eligibles(sauv, [{ ...candidat("guerrier", INDOMPTABLE, res), usage: depensee }]).choices).toHaveLength(1);
  });

  it("Attaque sournoise : une fois par tour ; le tour suivant, de nouveau ; hors combat, sans compte", () => {
    const degats: PendingRoll = { ...attaque(), kind: "damage", roller: "lia", target: "gobelin", damage: { base: 6, multiplier: 1 } };
    const usage = recordUse(EMPTY_TURN_USAGE, { key: "sneak-attack:sneak-attack", reaction: false, stamp: "1:0" });
    expect(eligibles(degats, [{ ...candidat("lia", SOURNOISE), usage }], "1:0").choices).toEqual([]);
    expect(eligibles(degats, [{ ...candidat("lia", SOURNOISE), usage }], "1:1").choices).toHaveLength(1);
    expect(eligibles(degats, [{ ...candidat("lia", SOURNOISE), usage }], null).choices).toHaveLength(1);
  });

  it("chacun au plus une fois par fenêtre", () => {
    const r = eligibles(attaque(), [candidat("lia", BOUCLIER), candidat("lia", BOUCLIER)]);
    expect(r.choices).toHaveLength(1);
  });
});

describe("applyRollOperations : ce que la réaction fait au jet", () => {
  it("V4-197 (Marée du chaos) : l'Avantage donné garde le plus haut de deux d20 ; au Désavantage, un d20 neuf ; déjà à l'Avantage, rien", () => {
    const jet: PendingRoll = { ...attaque(), natural: 6, total: 11 };
    const haut = applyRollOperations(jet, [{ actorId: "ens", operations: [{ op: "grant_advantage" }], numbers: {} }], des(14));
    expect([haut.roll.natural, haut.roll.total, haut.roll.advantage]).toEqual([15, 20, "advantage"]);
    const bas = applyRollOperations(jet, [{ actorId: "ens", operations: [{ op: "grant_advantage" }], numbers: {} }], des(2));
    expect([bas.roll.natural, bas.roll.total]).toEqual([6, 11]);
    const annule = applyRollOperations({ ...jet, advantage: "disadvantage" }, [{ actorId: "ens", operations: [{ op: "grant_advantage" }], numbers: {} }], des(2));
    expect([annule.roll.natural, annule.roll.advantage]).toEqual([3, undefined]);
    const deja = applyRollOperations({ ...jet, advantage: "advantage" }, [{ actorId: "ens", operations: [{ op: "grant_advantage" }], numbers: {} }], des(19));
    expect(deja.roll.natural).toBe(6);
  });

  it("V4-197 (Comme par hasard) : le sujet « other », le jet d'une autre créature, jamais le sien", () => {
    const HASARD = activation({ id: "hasard", trigger: { on: "roll", roll: "d20", subject: "other", when: "rolled" }, roll_operations: [{ op: "add_die", count: n(1), faces: n(4), sign: 1 }] });
    expect(eligibles(attaque(), [candidat("ens", HASARD)]).choices).toHaveLength(1);
    expect(eligibles({ ...attaque(), roller: "ens" }, [candidat("ens", HASARD)]).choices).toEqual([]);
  });

  it("V4-197 (Équilibre restauré) : seulement un d20 à l'Avantage ou au Désavantage, qui redevient un jet simple", () => {
    const EQUILIBRE = activation({
      id: "equilibre",
      trigger: { on: "roll", roll: "d20", subject: "any", when: "rolled", advantage_state: true },
      roll_operations: [{ op: "straight" }],
    });
    expect(eligibles(attaque(), [candidat("ens", EQUILIBRE)]).choices).toEqual([]);
    expect(eligibles({ ...attaque(), advantage: "advantage" }, [candidat("ens", EQUILIBRE)]).choices).toHaveLength(1);
    const jet: PendingRoll = { ...attaque(), natural: 18, total: 23, advantage: "advantage" };
    const r = applyRollOperations(jet, [{ actorId: "ens", operations: [{ op: "straight" }], numbers: {} }], des(3));
    expect([r.roll.natural, r.roll.total, r.roll.advantage]).toEqual([4, 9, undefined]);
    const simple = applyRollOperations({ ...jet, advantage: undefined }, [{ actorId: "ens", operations: [{ op: "straight" }], numbers: {} }], des(3));
    expect(simple.roll.natural).toBe(18);
  });

  it("V4-197 (Éclat protecteur) : le Désavantage imposé garde le plus bas de deux d20", () => {
    const jet: PendingRoll = { ...attaque(), natural: 15, total: 20 };
    const bas = applyRollOperations(jet, [{ actorId: "clerc", operations: [{ op: "impose_disadvantage" }], numbers: {} }], des(4));
    expect([bas.roll.natural, bas.roll.total]).toEqual([5, 10]);
    const haut = applyRollOperations(jet, [{ actorId: "clerc", operations: [{ op: "impose_disadvantage" }], numbers: {} }], des(17));
    expect([haut.roll.natural, haut.roll.total]).toEqual([15, 20]);
    expect(rollOperationProblems({ on: "roll", roll: "damage", subject: "enemy", when: "rolled" }, [{ op: "impose_disadvantage" }]).length).toBeGreaterThan(0);
  });

  it("V4-197 (Éclat protecteur) : à l'Avantage, les deux s'annulent (un d20 neuf, même plus haut) ; au Désavantage, rien ne change", () => {
    const op = [{ actorId: "clerc", operations: [{ op: "impose_disadvantage" as const }], numbers: {} }];
    const avantage: PendingRoll = { ...attaque(), natural: 15, total: 20, advantage: "advantage" };
    const neuf = applyRollOperations(avantage, op, des(17));
    expect([neuf.roll.natural, neuf.roll.total, neuf.roll.advantage]).toEqual([18, 23, undefined]);
    const desavantage: PendingRoll = { ...attaque(), natural: 15, total: 20, advantage: "disadvantage" };
    const tel = applyRollOperations(desavantage, op, des(2));
    expect([tel.roll.natural, tel.roll.total]).toEqual([15, 20]);
  });

  it("Chance relance le 1 ; le nouveau dé s'impose", () => {
    const sauv: PendingRoll = { ...attaque(), roller: "lia", kind: "save", target: null, ac: null, dc: 12, natural: 1, total: 3 };
    const r = applyRollOperations(sauv, [{ actorId: "lia", operations: CHANCE.roll_operations!, numbers: {} }], des(13));
    expect(r.roll.natural).toBe(14);
    expect(r.roll.total).toBe(16);
    expect(outcomeOf(r.roll)).toBe("success");
  });

  it("Indomptable relance une sauvegarde ratée avec + niveau de guerrier", () => {
    const sauv: PendingRoll = { ...attaque(), roller: "guerrier", kind: "save", target: null, ac: null, dc: 18, natural: 5, total: 7 };
    const r = applyRollOperations(sauv, [{ actorId: "guerrier", operations: INDOMPTABLE.roll_operations!, numbers: { "class.level": 9 } }], des(7));
    expect(r.roll.natural).toBe(8);
    expect(r.roll.total).toBe(7 - 5 + 8 + 9);
    expect(outcomeOf(r.roll)).toBe("success");
  });

  it("Coup de chance : le test raté devient un 20", () => {
    const test: PendingRoll = { ...attaque(), roller: "lia", kind: "check", target: null, ac: null, dc: 20, natural: 4, total: 9 };
    const r = applyRollOperations(test, [{ actorId: "lia", operations: COUP_DE_CHANCE.roll_operations!, numbers: {} }], des());
    expect(r.roll.natural).toBe(20);
    expect(r.roll.total).toBe(25);
  });

  it("Mots cinglants retire le dé ; Bouclier ajoute à la CA contre ce jet", () => {
    const r = applyRollOperations(
      attaque(),
      [
        { actorId: "barde", operations: MOTS_CINGLANTS.roll_operations!, numbers: {} },
        { actorId: "lia", operations: BOUCLIER.roll_operations!, numbers: {} },
      ],
      des(2),
    );
    expect(r.roll.total).toBe(14);
    expect(r.roll.acBonus).toBe(5);
    expect(outcomeOf(r.roll)).toBe("miss");
    expect(r.steps.map((s) => s.op)).toEqual(["add_die", "ac_bonus"]);
  });

  it("Esquive instinctive divise les dégâts (arrondi à l'inférieur) ; Attaque sournoise les augmente avant", () => {
    const degats: PendingRoll = { ...attaque(), kind: "damage", damage: { base: 11, multiplier: 1 } };
    const r = applyRollOperations(degats, [{ actorId: "lia", operations: ESQUIVE.roll_operations!, numbers: {} }], des());
    expect(r.roll.total).toBe(5);
    const s = applyRollOperations(
      { ...degats, roller: "lia" },
      [
        { actorId: "lia", operations: SOURNOISE.roll_operations!, numbers: {} },
        { actorId: "gobelin", operations: ESQUIVE.roll_operations!, numbers: {} },
      ],
      des(0, 1, 2),
    );
    expect(s.roll.total).toBe(Math.floor((11 + 1 + 2 + 3) / 2));
  });
});

describe("wouldChangeOutcome", () => {
  it("vrai, faux, ou inconnu (null) quand un dé décide", () => {
    expect(wouldChangeOutcome(attaque(), BOUCLIER.roll_operations!, {})).toBe(true);
    expect(wouldChangeOutcome(attaque({ total: 30 }), BOUCLIER.roll_operations!, {})).toBe(false);
    expect(wouldChangeOutcome(attaque(), MOTS_CINGLANTS.roll_operations!, {})).toBeNull();
  });
});

describe("le compte de la réaction et du « une fois par tour »", () => {
  it("dépenser la réaction la date ; elle revient au début du prochain tour du participant, sans écriture", () => {
    const u = recordUse(EMPTY_TURN_USAGE, { key: "shield:shield", reaction: true, stamp: turnStamp(2, 1) });
    expect(u).toEqual({ reaction_at: "2:1", once: { "shield:shield": "2:1" } });
    // Son tour est le 3e (index 2) : dépensée au tour 1 du round 2, elle revient au tour 2 du même round.
    expect(reactionAvailable(u, "2:1", 2)).toBe(false);
    expect(reactionAvailable(u, "2:2", 2)).toBe(true);
    // Son tour est le 1er (index 0) : elle revient au round suivant.
    expect(reactionAvailable(u, "2:4", 0)).toBe(false);
    expect(reactionAvailable(u, "3:0", 0)).toBe(true);
    // Hors combat : rien n'est compté.
    expect(recordUse(EMPTY_TURN_USAGE, { key: "x", reaction: true, stamp: null })).toEqual(EMPTY_TURN_USAGE);
    expect(reactionAvailable(u, null, 0)).toBe(true);
  });
});

describe("le schéma refuse une opération hors de propos", () => {
  it("ac_bonus sur une sauvegarde, une opération sans déclencheur", () => {
    const bloc = (a: object) => zActivationBlockData.safeParse({ activations: [{ ...ESQUIVE, ...a }], durable_effects: [] });
    expect(bloc({}).success).toBe(true);
    expect(bloc({ trigger: { on: "roll", roll: "save", subject: "self", when: "failed" }, roll_operations: [{ op: "ac_bonus", value: n(5) }] }).success).toBe(false);
    expect(bloc({ trigger: undefined }).success).toBe(false);
    expect(bloc({ trigger: { on: "roll", roll: "save", subject: "self", when: "hit" }, roll_operations: [] }).success).toBe(false);
  });
});

describe("V3.1-207 — « sauvegarde ou l'attaque rate » (Majesté souveraine)", () => {
  const MAJESTE = [{ op: "attacker_save" as const, ability: "cha" as const, dc: ref("spell_save_dc") }];

  it("l'assaillant rate sa sauvegarde : la touche devient un raté", () => {
    // d20 = 5, Cha +1 → 6 contre DD 15.
    const r = applyRollOperations(attaque({ rollerSaves: { cha: 1 } }), [{ actorId: "lia", operations: MAJESTE, numbers: { spell_save_dc: 15 } }], des(4));
    expect(r.roll.forcedMiss).toBe(true);
    expect(outcomeOf(r.roll)).toBe("miss");
    expect(r.steps).toEqual([{ actorId: "lia", op: "attacker_save", value: 6, dice: [5] }]);
  });

  it("l'assaillant réussit : l'attaque garde son issue", () => {
    // d20 = 18, Cha +1 → 19 contre DD 15.
    const r = applyRollOperations(attaque({ rollerSaves: { cha: 1 } }), [{ actorId: "lia", operations: MAJESTE, numbers: { spell_save_dc: 15 } }], des(17));
    expect(r.roll.forcedMiss).toBeFalsy();
    expect(outcomeOf(r.roll)).toBe("hit");
  });

  it("le dé décide : le moteur ne prédit pas l'issue", () => {
    expect(wouldChangeOutcome(attaque(), MAJESTE, { spell_save_dc: 15 })).toBeNull();
  });

  it("n'a de sens que sur une attaque", () => {
    const r = applyRollOperations({ ...attaque(), kind: "save", dc: 12, ac: null }, [{ actorId: "lia", operations: MAJESTE, numbers: { spell_save_dc: 15 } }], des(0));
    expect(r.roll.forcedMiss).toBeFalsy();
    expect(r.steps).toEqual([]);
  });
});

describe("V3.1-169 (ADR 0077) — la portée d'une réaction sur le plan", () => {
  const avec = (positions: Record<string, { x: number; y: number }>) =>
    eligibleReactions({ roll: attaque(), candidates: [candidat("barde", MOTS_CINGLANTS, [{ key: "bardic-inspiration", max: 3 }])], ctx, teams: equipes, stamp: "1:0", rng: des(), positions });

  it("à 18 m ou moins : proposée ; au-delà : écartée ; sans position : proposée (portée non vérifiée)", () => {
    expect(avec({ barde: { x: 0, y: 0 }, gobelin: { x: 18, y: 0 } }).choices).toHaveLength(1);
    expect(avec({ barde: { x: 0, y: 0 }, gobelin: { x: 19, y: 0 } }).choices).toHaveLength(0);
    expect(avec({ barde: { x: 0, y: 0 } }).choices).toHaveLength(1);
  });
});

describe("V3.1-171 (ADR 0077) — une réaction conditionnée par l'arme du jet (Attaque sournoise)", () => {
  const SOURNOISE_ARME = { ...SOURNOISE, when: { wielding: ["finesse", "ranged"] } };
  const degats = (weaponProperties?: string[]): PendingRoll => ({
    ...attaque(),
    kind: "damage",
    roller: "lia",
    natural: null,
    total: 6,
    ac: null,
    damage: { base: 6, multiplier: 1 },
    ...(weaponProperties ? { weaponProperties } : {}),
  });
  const avec = (roll: PendingRoll) => eligibleReactions({ roll, candidates: [candidat("lia", SOURNOISE_ARME)], ctx, teams: equipes, stamp: "1:0", rng: des() });

  it("avec une rapière (finesse) ou un arc (à distance) : proposée ; avec une hache : écartée ; arme inconnue : proposée", () => {
    expect(avec(degats(["finesse", "light"])).choices).toHaveLength(1);
    expect(avec(degats(["ammunition", "ranged"])).choices).toHaveLength(1);
    expect(avec(degats(["heavy", "two-handed"])).choices).toHaveLength(0);
    expect(avec(degats()).choices).toHaveLength(1);
  });
});

describe("V3.1-216 — la portée faute de plan : les trois zones abstraites", () => {
  it("deux acteurs de la même zone sont à portée de tout ; les zones s'éloignent de 9 m puis de 30 m", () => {
    expect(distance(zonePoint("engaged"), zonePoint("engaged"))).toBe(0);
    expect(distance(zonePoint("far"), zonePoint("far"))).toBe(0);
    expect(distance(zonePoint("engaged"), zonePoint("near"))).toBe(9);
    expect(distance(zonePoint("near"), zonePoint("far"))).toBe(21);
    expect(distance(zonePoint("engaged"), zonePoint("far"))).toBe(30);
  });

  it("Mots cinglants (18 m) : proposée depuis la zone voisine, écartée de l'autre bout de la scène", () => {
    const avec = (barde: TriggerZone, gobelin: TriggerZone) =>
      eligibleReactions({
        roll: attaque(),
        candidates: [candidat("barde", MOTS_CINGLANTS, [{ key: "bardic-inspiration", max: 3 }])],
        ctx,
        teams: equipes,
        stamp: "1:0",
        rng: des(),
        positions: { barde: zonePoint(barde), gobelin: zonePoint(gobelin) },
      });
    expect(avec("near", "near").choices).toHaveLength(1);
    expect(avec("engaged", "near").choices).toHaveLength(1);
    expect(avec("engaged", "far").choices).toHaveLength(0);
  });
});

describe("Sauvagerie martiale — relancer les dés de dégâts de l'arme et garder le meilleur", () => {
  const SAUVAGERIE = activation({
    id: "savage-attacker",
    cost: { action: "none", resources: [] },
    trigger: { on: "roll", roll: "damage", subject: "self", when: "rolled", automatic: true },
    roll_operations: [{ op: "reroll_weapon_dice" }],
    limit: { per: "turn" },
  });
  // Épée longue 1d8 + 3 : le d8 a donné 2, total 5.
  const degats = (p: Partial<PendingRoll> = {}): PendingRoll =>
    attaque({ kind: "damage", roller: "lia", target: "gobelin", natural: null, total: 5, ac: null, damage: { base: 5, multiplier: 1, weaponDice: { count: 1, faces: 8, sum: 2 } }, ...p });

  it("un meilleur second jet remplace le premier ; un moins bon est ignoré", () => {
    const mieux = applyRollOperations(degats(), [{ actorId: "lia", operations: SAUVAGERIE.roll_operations!, numbers: {} }], des(6));
    expect(mieux.roll.total).toBe(10); // 7 au lieu de 2 : +5
    expect(mieux.roll.damage?.weaponDice?.sum).toBe(7);
    expect(mieux.steps).toEqual([{ actorId: "lia", op: "reroll_weapon_dice", value: 7, dice: [7] }]);
    const pire = applyRollOperations(degats(), [{ actorId: "lia", operations: SAUVAGERIE.roll_operations!, numbers: {} }], des(0));
    expect(pire.roll.total).toBe(5);
    expect(pire.roll.damage?.weaponDice?.sum).toBe(2);
  });

  it("au critique, tous les dés de l'arme sont relancés (2d8)", () => {
    const crit = degats({ total: 9, damage: { base: 9, multiplier: 1, weaponDice: { count: 2, faces: 8, sum: 6 } } });
    const r = applyRollOperations(crit, [{ actorId: "lia", operations: SAUVAGERIE.roll_operations!, numbers: {} }], des(7, 7));
    expect(r.roll.total).toBe(19); // 16 au lieu de 6
  });

  it("automatique, une fois par tour ; sans dés d'arme connus (un sort), rien n'est proposé ni compté", () => {
    expect(eligibles(degats(), [candidat("lia", SAUVAGERIE)]).automatic).toHaveLength(1);
    const usage = recordUse(EMPTY_TURN_USAGE, { key: limitKey("savage-attacker", "savage-attacker"), reaction: false, stamp: "1:0" });
    expect(eligibles(degats(), [{ ...candidat("lia", SAUVAGERIE), usage }], "1:0").automatic).toEqual([]);
    expect(eligibles(degats({ damage: { base: 5, multiplier: 1 } }), [candidat("lia", SAUVAGERIE)]).automatic).toEqual([]);
  });

  it("le schéma : l'opération ne se pose que sur un jet de dégâts", () => {
    expect(rollOperationProblems({ on: "roll", roll: "damage", subject: "self", when: "rolled" }, [{ op: "reroll_weapon_dice" }])).toEqual([]);
    expect(rollOperationProblems({ on: "roll", roll: "attack", subject: "self", when: "rolled" }, [{ op: "reroll_weapon_dice" }])).toHaveLength(1);
  });
});

describe("Sens tactique — ajouter 1d10 à un test raté, la ressource rendue s'il rate encore", () => {
  const SENS = activation({
    id: "tactical-mind",
    cost: { action: "none", resources: [{ key: "second-wind", amount: n(1) }] },
    trigger: { on: "roll", roll: "check", subject: "self", when: "failed" },
    roll_operations: [{ op: "add_die", count: n(1), faces: n(10), sign: 1 }],
    refund_if_failed: true,
  });
  const test = (p: Partial<PendingRoll> = {}): PendingRoll => attaque({ kind: "check", roller: "lia", target: null, natural: 8, total: 10, ac: null, dc: 15, ...p });

  it("proposé sur son propre test raté, s'il reste un Second souffle ; pas sur un test réussi", () => {
    expect(eligibles(test(), [candidat("lia", SENS, [{ key: "second-wind", max: 2 }])]).choices).toHaveLength(1);
    expect(eligibles(test(), [candidat("lia", SENS, [{ key: "second-wind", max: 2 }], { "second-wind": 2 })]).choices).toEqual([]);
    expect(eligibles(test({ total: 16 }), [candidat("lia", SENS, [{ key: "second-wind", max: 2 }])]).choices).toEqual([]);
  });

  it("le d10 peut le convertir en réussite ; sinon, il rate encore et la ressource est rendue", () => {
    const reussi = applyRollOperations(test(), [{ actorId: "lia", operations: SENS.roll_operations!, numbers: {} }], des(6)).roll;
    expect(reussi.total).toBe(17);
    expect(stillFailed(reussi)).toBe(false);
    const rate = applyRollOperations(test(), [{ actorId: "lia", operations: SENS.roll_operations!, numbers: {} }], des(1)).roll;
    expect(rate.total).toBe(12);
    expect(stillFailed(rate)).toBe(true);
    // Sans DD, l'issue ne se sait pas : rien n'est rendu.
    expect(stillFailed(test({ dc: null }))).toBe(false);
  });

  it("le schéma : « rendu s'il rate encore » ne va qu'avec une réaction à un jet raté", () => {
    expect(zActivationBlockData.safeParse({ activations: [SENS] }).success).toBe(true);
    const auClic = { ...SENS, trigger: undefined, roll_operations: undefined };
    expect(zActivationBlockData.safeParse({ activations: [auClic] }).success).toBe(false);
  });
});

describe("V3.2-269 — le d20 au plancher : « un naturel au plus N compte comme N » (Savoir-faire)", () => {
  const SAVOIR_FAIRE = activation({
    id: "reliable-talent",
    cost: { action: "none", resources: [] },
    trigger: { on: "roll", roll: "check", subject: "self", when: "natural", natural_at_most: 9, proficient: true, automatic: true },
    roll_operations: [{ op: "floor_natural", value: 10 }],
  });
  const test = (p: Partial<PendingRoll> = {}): PendingRoll => ({ ...attaque(), roller: "lia", kind: "check", target: null, ac: null, dc: 15, natural: 7, total: 12, proficient: true, ...p });

  it("un 7 naturel devient 10 ; un 11 n'est pas touché", () => {
    expect(eligibles(test(), [candidat("lia", SAVOIR_FAIRE)]).automatic.map((e) => e.ruleKey)).toEqual(["reliable-talent"]);
    const r = applyRollOperations(test(), [{ actorId: "lia", operations: SAVOIR_FAIRE.roll_operations!, numbers: {} }], des());
    expect(r.roll.natural).toBe(10);
    expect(r.roll.total).toBe(15);
    expect(outcomeOf(r.roll)).toBe("success");
    expect(eligibles(test({ natural: 11, total: 16 }), [candidat("lia", SAVOIR_FAIRE)]).automatic).toEqual([]);
    expect(eligibles(test({ natural: 9, total: 14 }), [candidat("lia", SAVOIR_FAIRE)]).automatic).toHaveLength(1);
  });

  it("seulement un test qui emploie une maîtrise : ni un test sans maîtrise, ni une sauvegarde, ni une attaque", () => {
    expect(eligibles(test({ proficient: false }), [candidat("lia", SAVOIR_FAIRE)]).automatic).toEqual([]);
    expect(eligibles(test({ proficient: undefined }), [candidat("lia", SAVOIR_FAIRE)]).automatic).toEqual([]);
    expect(eligibles(test({ kind: "save" }), [candidat("lia", SAVOIR_FAIRE)]).automatic).toEqual([]);
  });

  it("le plancher ne baisse jamais un dé : appliqué après Chance qui a relancé le 1 en 15, il laisse 15", () => {
    const r = applyRollOperations(test({ natural: 1, total: 6 }), [{ actorId: "lia", operations: CHANCE.roll_operations!, numbers: {} }, { actorId: "lia", operations: SAVOIR_FAIRE.roll_operations!, numbers: {} }], des(14));
    expect(r.roll.natural).toBe(15);
    expect(r.roll.total).toBe(20);
  });

  it("Chance et Savoir-faire sur un 1 : le plancher passe en dernier, quel que soit l'ordre des règles", () => {
    const r = eligibles(test({ natural: 1, total: 6 }), [candidat("lia", SAVOIR_FAIRE), candidat("lia", CHANCE)]);
    expect(r.automatic.map((e) => e.ruleKey)).toEqual(["luck", "reliable-talent"]);
  });

  it("le plancher change l'issue d'un test raté, et le moteur le sait", () => {
    expect(wouldChangeOutcome(test(), SAVOIR_FAIRE.roll_operations!, {})).toBe(true);
    expect(wouldChangeOutcome(test({ dc: 20 }), SAVOIR_FAIRE.roll_operations!, {})).toBe(false);
  });

  it("le schéma : le seuil et la valeur exacte ne se cumulent pas ; « maîtrise » ne se dit que d'un test ; le plancher pas sur des dégâts", () => {
    const bloc = (a: object) => zActivationBlockData.safeParse({ activations: [{ ...SAVOIR_FAIRE, ...a }], durable_effects: [] });
    expect(bloc({}).success).toBe(true);
    expect(bloc({ trigger: { ...SAVOIR_FAIRE.trigger, natural: 9 } }).success).toBe(false);
    expect(bloc({ trigger: { on: "roll", roll: "check", subject: "self", when: "rolled", natural_at_most: 9 } }).success).toBe(false);
    expect(bloc({ trigger: { on: "roll", roll: "save", subject: "self", when: "natural", natural_at_most: 9, proficient: true } }).success).toBe(false);
    expect(rollOperationProblems({ on: "roll", roll: "damage", subject: "self", when: "rolled" }, [{ op: "floor_natural", value: 10 }])).toHaveLength(1);
  });
});

describe("Botte tactique (Guerrier 9, V4-70) : remplacer la botte de l'arme", () => {
  it("l'opération change la botte du jet, jamais son issue ; elle ne se dit que d'une attaque", () => {
    const ops = [{ op: "replace_mastery" as const, mastery: "sap" as const }];
    const r = applyRollOperations(attaque({ natural: 15, total: 20, ac: 14 }), [{ actorId: "edran", operations: ops, numbers: {} }], des(1));
    expect(r.roll.masteryOverride).toBe("sap");
    expect(r.roll.total).toBe(20);
    expect(wouldChangeOutcome(attaque({ natural: 15, total: 20, ac: 14 }), ops, {})).toBe(false);
    expect(rollOperationProblems({ on: "roll", roll: "save", subject: "self", when: "failed" }, ops)).toHaveLength(1);
    expect(rollOperationProblems({ on: "roll", roll: "attack", subject: "self", when: "hit" }, ops)).toEqual([]);
  });
});

describe("V4-125 — Attaque sournoise : l'avantage, ou un allié au contact de la cible", () => {
  const SOURNOISE_AVANTAGE = activation({ ...SOURNOISE, trigger: { on: "roll", roll: "damage", subject: "self", when: "rolled", edge: true } });
  const degats = (edge?: boolean): PendingRoll => ({ ...attaque(), kind: "damage", roller: "lia", natural: null, total: 6, ac: null, damage: { base: 6, multiplier: 1 }, ...(edge !== undefined ? { edge } : {}) });
  const avec = (roll: PendingRoll) => eligibleReactions({ roll, candidates: [candidat("lia", SOURNOISE_AVANTAGE)], ctx, teams: equipes, stamp: "1:0", rng: des() });

  it("avec l'avantage ou un allié au contact : proposée ; sans : écartée ; inconnu : proposée (la table tranche)", () => {
    expect(avec(degats(true)).choices).toHaveLength(1);
    expect(avec(degats(false)).choices).toHaveLength(0);
    expect(avec(degats()).choices).toHaveLength(1);
  });

  it("le déclencheur ne prend « avantage ou allié » que sur une attaque ou ses dégâts", () => {
    expect(zActivationBlockData.safeParse({ activations: [SOURNOISE_AVANTAGE], durable_effects: [] }).success).toBe(true);
    const surUnTest = activation({ id: "x", trigger: { on: "roll", roll: "check", subject: "self", when: "rolled", edge: true } });
    expect(zActivationBlockData.safeParse({ activations: [surUnTest], durable_effects: [] }).success).toBe(false);
  });
});

describe("V4-125 — Esquive instinctive : « un assaillant que vous voyez »", () => {
  const ESQUIVE_VUE = activation({ ...ESQUIVE, trigger: { on: "roll", roll: "damage", subject: "attack_against_self", when: "rolled", sees_roller: true } });
  const degats: PendingRoll = { ...attaque(), kind: "damage", natural: null, total: 8, ac: null, damage: { base: 8, multiplier: 1 } };
  const avec = (lia: string[], gobelin: string[] | null) =>
    eligibleReactions({
      roll: degats,
      candidates: [candidat("lia", ESQUIVE_VUE)],
      ctx: { actors: { lia: { ...acteur(), conditions: lia }, ...(gobelin ? { gobelin: { ...acteur(), conditions: gobelin } } : {}) } },
      teams: equipes,
      stamp: "1:0",
      rng: des(),
    });

  it("proposée quand elle voit l'assaillant ; écartée si elle est Aveuglée, ou s'il est Invisible ou Caché", () => {
    expect(avec([], []).choices).toHaveLength(1);
    expect(avec(["blinded"], []).choices).toHaveLength(0);
    expect(avec([], ["invisible"]).choices).toHaveLength(0);
    expect(avec([], ["hidden"]).choices).toHaveLength(0);
  });

  it("l'assaillant hors de la scène connue : proposée (rien ne dit qu'elle ne le voit pas)", () => {
    expect(avec([], null).choices).toHaveLength(1);
  });
});

describe("V4-133 — Visée infaillible (Faveur de prouesse martiale) : un raté devient une touche", () => {
  const PROUESSE = activation({
    id: "peerless-aim",
    trigger: { on: "roll", roll: "attack", subject: "self", when: "failed" },
    roll_operations: [{ op: "force_hit" }],
    limit: { per: "round" },
  });
  const ratee = (p: Partial<PendingRoll> = {}) => attaque({ roller: "lia", target: "gobelin", natural: 6, total: 11, ac: 15, ...p });

  it("proposée sur sa propre attaque ratée, et le moteur sait qu'elle change l'issue", () => {
    const r = eligibles(ratee(), [candidat("lia", PROUESSE)]);
    expect(r.choices).toHaveLength(1);
    expect(r.choices[0]?.changesOutcome).toBe(true);
    expect(eligibles(ratee({ natural: 15, total: 20 }), [candidat("lia", PROUESSE)]).choices).toHaveLength(0);
  });

  it("le total monte à la CA (bonus de CA compris) : l'attaque touche, sans devenir un critique", () => {
    const { roll } = applyRollOperations(ratee({ acBonus: 5 }), [{ actorId: "lia", operations: [{ op: "force_hit" }], numbers: {} }], des());
    expect(roll.total).toBe(20);
    expect(roll.natural).toBe(6);
    expect(outcomeOf(roll)).toBe("hit");
  });

  it("un 1 naturel touche aussi : le dé gardé passe à 2, seul véhicule commun du solo et de la table", () => {
    const { roll } = applyRollOperations(ratee({ natural: 1, total: 6 }), [{ actorId: "lia", operations: [{ op: "force_hit" }], numbers: {} }], des());
    expect(roll.natural).toBe(2);
    expect(outcomeOf(roll)).toBe("hit");
  });

  it("CA inconnue : la touche est forcée", () => {
    const { roll } = applyRollOperations(ratee({ ac: null }), [{ actorId: "lia", operations: [{ op: "force_hit" }], numbers: {} }], des());
    expect(roll.forcedHit).toBe(true);
  });
});

describe("V4-145 — Mots cinglants sur un test réussi d'une créature vue", () => {
  const MOTS_TEST = activation({
    id: "cutting-words-check",
    cost: { action: "reaction", resources: [{ key: "bardic-inspiration", amount: n(1) }] },
    trigger: { on: "roll", roll: "check", subject: "enemy", when: "succeeded", sees_roller: true, range: { value: 18, unit: "m" } },
    roll_operations: [{ op: "add_die", count: n(1), faces: n(8), sign: -1 }],
  });
  const test = (p: Partial<PendingRoll> = {}): PendingRoll => attaque({ kind: "check", target: null, natural: 12, total: 16, ac: null, dc: 15, ...p });
  const res = [{ key: "bardic-inspiration", max: 3 }];

  it("proposés sur le test RÉUSSI d'un ennemi ; pas sur un test raté, ni sur celui d'un allié", () => {
    expect(eligibles(test(), [candidat("barde", MOTS_TEST, res)]).choices).toHaveLength(1);
    expect(eligibles(test({ total: 12 }), [candidat("barde", MOTS_TEST, res)]).choices).toEqual([]);
    expect(eligibles(test({ roller: "lia" }), [candidat("barde", MOTS_TEST, res)]).choices).toEqual([]);
  });

  it("« réussi » se dit d'une sauvegarde, d'un test ou d'un d20 (une attaque qui touche compte), jamais de dégâts", () => {
    expect(zActivationBlockData.safeParse({ activations: [MOTS_TEST] }).success).toBe(true);
    const surD20 = { ...MOTS_TEST, trigger: { ...MOTS_TEST.trigger!, roll: "d20" as const } };
    expect(eligibles(attaque(), [candidat("barde", surD20, res)]).choices).toHaveLength(1);
    const surDegats = { ...MOTS_TEST, trigger: { on: "roll" as const, roll: "damage" as const, subject: "enemy" as const, when: "succeeded" as const } };
    expect(zActivationBlockData.safeParse({ activations: [surDegats] }).success).toBe(false);
  });
});

describe("V4-145 — Contre-charme : relancer avec l'Avantage une sauvegarde ratée contre Charmé ou Effrayé", () => {
  const CONTRE = activation({
    id: "countercharm",
    trigger: { on: "roll", roll: "save", subject: "any", when: "failed", against_conditions: ["charmed", "frightened"], range: { value: 9, unit: "m" } },
    roll_operations: [{ op: "reroll", advantage: true }],
  });
  const sauvegarde = (p: Partial<PendingRoll> = {}): PendingRoll =>
    attaque({ kind: "save", roller: "lia", target: null, natural: 5, total: 7, ac: null, dc: 14, conditions: ["frightened"], ...p });

  it("proposé sur la sauvegarde ratée contre un effet qui effraie ou charme ; ni contre un autre effet, ni quand l'effet est inconnu", () => {
    expect(eligibles(sauvegarde(), [candidat("barde", CONTRE)]).choices).toHaveLength(1);
    expect(eligibles(sauvegarde({ roller: "barde" }), [candidat("barde", CONTRE)]).choices).toHaveLength(1);
    expect(eligibles(sauvegarde({ conditions: ["poisoned"] }), [candidat("barde", CONTRE)]).choices).toEqual([]);
    expect(eligibles(sauvegarde({ conditions: undefined }), [candidat("barde", CONTRE)]).choices).toEqual([]);
    expect(eligibles(sauvegarde({ total: 15 }), [candidat("barde", CONTRE)]).choices).toEqual([]);
  });

  it("la relance avec l'Avantage lance deux d20 et garde le meilleur", () => {
    const { roll, steps } = applyRollOperations(sauvegarde(), [{ actorId: "barde", operations: CONTRE.roll_operations!, numbers: {} }], des(3, 15));
    expect(roll.natural).toBe(16);
    expect(roll.total).toBe(18);
    expect(steps[0]?.dice).toEqual([4, 16]);
  });

  it("le schéma : « contre un état » ne se dit que d'une sauvegarde ; l'Avantage, seulement sur une relance", () => {
    expect(zActivationBlockData.safeParse({ activations: [CONTRE] }).success).toBe(true);
    const surTest = { ...CONTRE, trigger: { ...CONTRE.trigger!, roll: "check" as const } };
    expect(zActivationBlockData.safeParse({ activations: [surTest] }).success).toBe(false);
  });
});

describe("V4-146 — Châtiment divin : les dégâts en plus à la touche, doublés au critique, contre un Fiélon ou un Mort-vivant", () => {
  const d8 = (count: ReturnType<typeof n> | { op: "add"; args: [ReturnType<typeof n>, ReturnType<typeof ref>] }) => ({ op: "dice" as const, count, faces: n(8) });
  const CHATIMENT = activation({
    id: "divine-smite",
    cost: { action: "bonus", resources: [], slot: { level: 1 } },
    trigger: { on: "roll", roll: "damage", subject: "self", when: "rolled" },
    when: { wielding: "melee" },
    roll_operations: [{ op: "add_damage", formula: d8({ op: "add", args: [n(1), ref("slot.level")] }), damage_type: "radiant", extra_vs: { creature_types: ["fiend", "undead"], formula: d8(n(1)) } }],
  });
  const degats = (p: Partial<PendingRoll> = {}): PendingRoll => ({ ...attaque(), kind: "damage", roller: "lia", natural: null, total: 6, ac: null, damage: { base: 6, multiplier: 1 }, ...p });
  const appliquer = (roll: PendingRoll, rng: Rng, slot = 1) =>
    applyRollOperations(roll, [{ actorId: "lia", operations: CHATIMENT.roll_operations!, numbers: { "slot.level": slot } }], rng).roll.total;

  it("emplacement de niveau 1 : 2d8 ; de niveau 3 : 4d8", () => {
    expect(appliquer(degats(), des(7, 7))).toBe(6 + 16);
    expect(appliquer(degats(), des(0, 0, 0, 0), 3)).toBe(6 + 4);
  });

  it("au critique, les dés du Châtiment sont doublés (4d8 au niveau 1)", () => {
    expect(appliquer(degats({ critical: true }), des(0, 0, 0, 0, 7))).toBe(6 + 4);
  });

  it("contre un Mort-vivant, 1d8 de plus ; contre un humanoïde ou un type inconnu, rien", () => {
    expect(appliquer(degats({ targetCreatureType: "undead" }), des(0, 0, 4))).toBe(6 + 2 + 5);
    expect(appliquer(degats({ targetCreatureType: "humanoid" }), des(0, 0, 4))).toBe(6 + 2);
    expect(appliquer(degats(), des(0, 0, 4))).toBe(6 + 2);
    expect(appliquer(degats({ targetCreatureType: "fiend", critical: true }), des(0, 0, 0, 0, 0, 0))).toBe(6 + 6);
  });

  it("une arme de corps à corps ou les mains nues : proposé ; une arme à distance : écarté", () => {
    const avec = (roll: PendingRoll) => eligibleReactions({ roll, candidates: [candidat("lia", CHATIMENT)], ctx, teams: equipes, stamp: null, rng: des() }).choices;
    expect(avec(degats({ weaponProperties: ["versatile", "melee"] }))).toHaveLength(1);
    expect(avec(degats())).toHaveLength(1);
    expect(avec(degats({ weaponProperties: ["ammunition", "ranged"] }))).toHaveLength(0);
  });

  it("l'action Bonus déjà dépensée ce tour : écarté ; encore libre, ou hors combat : proposé, et la réponse dit qu'elle la coûte", () => {
    const tour = "1:2";
    const usage = (bonus: number) => ({ ...EMPTY_TURN_USAGE, budget: { at: tour, action: 1, bonus, attacks: 0, extraNotMagic: 0 } });
    const avec = (bonus: number | null, stamp: string | null) =>
      eligibleReactions({ roll: degats(), candidates: [{ ...candidat("lia", CHATIMENT), ...(bonus === null ? {} : { usage: usage(bonus) }) }], ctx, teams: equipes, stamp, rng: des() }).choices;
    expect(avec(0, tour)).toHaveLength(0);
    expect(avec(1, tour)).toEqual([expect.objectContaining({ bonus: true, reaction: false })]);
    expect(avec(null, tour)).toHaveLength(1);
    expect(avec(0, null)).toHaveLength(1);
  });

  it("le radiant reste à part de la somme de l'arme, et le facteur (½) vaut pour les deux", () => {
    const apres = applyRollOperations(degats(), [{ actorId: "lia", operations: CHATIMENT.roll_operations!, numbers: { "slot.level": 1 } }], des(7, 7)).roll;
    expect(apres.total).toBe(22);
    expect(partsDesDegats(apres)).toEqual({ base: 6, extras: [{ damageType: "radiant", total: 16 }] });
    const moitie = applyRollOperations(apres, [{ actorId: "x", operations: [{ op: "damage_multiplier", factor: 0.5 }], numbers: {} }], des()).roll;
    expect(partsDesDegats(moitie)).toEqual({ base: 3, extras: [{ damageType: "radiant", total: 8 }] });
    expect(moitie.total).toBe(11);
    expect(partsDesDegats({ damage: null, total: 14 })).toEqual({ base: 14, extras: [] });
  });

  it("un candidat par emplacement libre : un choix par niveau, chacun dit l'emplacement qu'il dépense", () => {
    const parNiveau = [1, 3].map((slotLevel) => ({ ...candidat("lia", CHATIMENT), slotLevel }));
    const choix = eligibleReactions({ roll: degats(), candidates: parNiveau, ctx, teams: equipes, stamp: null, rng: des() }).choices;
    expect(choix.map((c) => c.slotLevel)).toEqual([1, 3]);
    expect(parNiveau.filter((c) => memeCandidat(c, choix[1]!)).map((c) => c.slotLevel)).toEqual([3]);
    expect(cleDesNombres("divine-smite", 3)).toBe("divine-smite@3");
    expect(cleDesNombres("lucky")).toBe("lucky");
  });

  it("le schéma accepte « en plus contre un type de créature » sur des dégâts ajoutés", () => {
    expect(zActivationBlockData.safeParse({ activations: [CHATIMENT], durable_effects: [] }).success).toBe(true);
  });
});

describe("V4-197 — Frappes élémentaires : les dégâts du coup changent de type (`convert_damage`)", () => {
  const degats = (p: Partial<PendingRoll> = {}): PendingRoll => ({ ...attaque(), kind: "damage", roller: "mo", natural: null, total: 7, ac: null, damage: { base: 7, multiplier: 1 }, damageType: "bludgeoning", ...p });
  const convertir = { actorId: "mo", operations: [{ op: "convert_damage" as const, damage_type: "fire" }], numbers: {} };

  it("la somme du coup passe au type choisi, à part, et le type du jet le dit", () => {
    const apres = applyRollOperations(degats(), [convertir], des()).roll;
    expect(apres.total).toBe(7);
    expect(partsDesDegats(apres)).toEqual({ base: 0, extras: [{ damageType: "fire", total: 7 }] });
    expect(apres.damageType).toBe("fire");
  });

  it("des dégâts sans type ajoutés après (Frappes renforcées) suivent le type choisi ; ajoutés avant, ils sont convertis avec la somme", () => {
    const renfort = { actorId: "mo", operations: [{ op: "add_damage" as const, formula: n(4) }], numbers: {} };
    expect(partsDesDegats(applyRollOperations(degats(), [convertir, renfort], des()).roll)).toEqual({ base: 0, extras: [{ damageType: "fire", total: 4 + 7 }] });
    expect(partsDesDegats(applyRollOperations(degats(), [renfort, convertir], des()).roll)).toEqual({ base: 0, extras: [{ damageType: "fire", total: 11 }] });
  });

  it("des dégâts déjà typés à part ne changent pas ; le facteur (½) vaut toujours pour tout", () => {
    const radiant = { actorId: "x", operations: [{ op: "add_damage" as const, formula: n(3), damage_type: "radiant" }], numbers: {} };
    const moitie = { actorId: "x", operations: [{ op: "damage_multiplier" as const, factor: 0.5 }], numbers: {} };
    expect(partsDesDegats(applyRollOperations(degats(), [radiant, convertir, moitie], des()).roll)).toEqual({
      base: 0,
      extras: [
        { damageType: "radiant", total: 1 },
        { damageType: "fire", total: 3 },
      ],
    });
  });

  it("n'a de sens que sur des dégâts", () => {
    expect(rollOperationProblems({ on: "roll", roll: "attack", subject: "self", when: "hit" }, [{ op: "convert_damage", damage_type: "fire" }])).toHaveLength(1);
    expect(rollOperationProblems({ on: "roll", roll: "damage", subject: "self", when: "rolled" }, [{ op: "convert_damage", damage_type: "fire" }])).toHaveLength(0);
  });
});

describe("V4-197 — Égide projetée : la garde de celui qui réagit prend les dégâts (`reservoir_takes`)", () => {
  const degats = (): PendingRoll => ({ ...attaque(), kind: "damage", roller: "orc", natural: null, total: 9, ac: null, damage: { base: 9, multiplier: 1 }, damageType: "slashing" });
  const garde = { actorId: "mage", operations: [{ op: "reservoir_takes" as const, key: "egide-arcanique" }], numbers: {} };

  it("le jet ne change pas ; il dit quelle garde prend les dégâts", () => {
    const apres = applyRollOperations(degats(), [garde], des()).roll;
    expect(apres.total).toBe(9);
    expect(apres.damage?.prisPar).toEqual({ who: "mage", key: "reservoir:egide-arcanique" });
  });

  it("n'a de sens que sur des dégâts", () => {
    expect(rollOperationProblems({ on: "roll", roll: "attack", subject: "self", when: "hit" }, [{ op: "reservoir_takes", key: "garde" }])).toHaveLength(1);
    expect(rollOperationProblems({ on: "roll", roll: "damage", subject: "self", when: "rolled" }, [{ op: "reservoir_takes", key: "garde" }])).toHaveLength(0);
  });
});

describe("V4-197 — Présage : un dé noté remplace le d20 (`replace_natural`)", () => {
  const presage = (valeur: number) => ({ actorId: "devin", operations: [{ op: "replace_natural" as const, value: { op: "ref" as const, name: "resource.presage-1.value" } }], numbers: { "resource.presage-1.value": valeur } });

  it("le d20 devient le dé noté ; le total suit", () => {
    const r = applyRollOperations(attaque(), [presage(2)], des()).roll;
    expect(r.natural).toBe(2);
    expect(r.total).toBe(attaque().total - attaque().natural! + 2);
  });

  it("un dé absent (0) ne change rien", () => {
    expect(applyRollOperations(attaque(), [presage(0)], des()).roll).toEqual(attaque());
  });
});

describe("V4-197 — Calque illusoire : l'attaque qui touche rate (`force_miss`)", () => {
  const calque = { actorId: "illusionniste", operations: [{ op: "force_miss" as const }], numbers: {} };
  it("une touche devient un raté", () => {
    const touche = attaque({ natural: 15, total: 25, ac: 14 });
    expect(outcomeOf(touche)).toBe("hit");
    expect(outcomeOf(applyRollOperations(touche, [calque], des()).roll)).toBe("miss");
  });
  it("un coup critique aussi", () => {
    expect(outcomeOf(applyRollOperations(attaque({ natural: 20, total: 30, ac: 14 }), [calque], des()).roll)).toBe("miss");
  });
});
