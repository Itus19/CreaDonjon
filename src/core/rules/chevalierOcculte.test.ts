import { describe, expect, it } from "vitest";
import { spendTurnBudget, EMPTY_TURN_BUDGET } from "./turnBudget";
import { coutDuSortDansLAttaque } from "./collegesDuBarde";
import { depenserGeste } from "./tourSolo";
import { saveRuleOutcome } from "./forcedSaveFailure";

// V4-197 — le lot du Chevalier occulte. Données inventées : aucune règle hors SRD dans le dépôt
// (specs/ruleset-personnel.md §3.4) ; seules les briques que le moteur lit y figurent.

describe("V4-197 — un sort à la place de deux attaques de l'action Attaque", () => {
  const neuf = { ...EMPTY_TURN_BUDGET, at: "1:0" };

  it("deux attaques prises d'un coup : la première ouvre l'action Attaque, la seconde en consomme une", () => {
    const r = spendTurnBudget(neuf, "attack", 3, { attaques: 2 });
    expect(r.over).toBe(false);
    expect(r.budget).toMatchObject({ action: 0, attacks: 1 });
  });

  it("une seule attaque restante : le sort déborde, signalé", () => {
    const r = spendTurnBudget({ ...neuf, action: 0, attacks: 1 }, "attack", 3, { attaques: 2 });
    expect(r.over).toBe(true);
  });

  it("le coût d'un sort : mineur → une attaque ; du niveau permis → deux attaques ; au-dessus, ou d'action Bonus : son coût", () => {
    const fiche = { cantripInAttack: true as const, spellInAttack: { maxLevel: 2 } };
    expect(coutDuSortDansLAttaque(fiche, { niveau: 0, cost: "action" })).toEqual({ kind: "attack" });
    expect(coutDuSortDansLAttaque(fiche, { niveau: 2, cost: "magic" })).toEqual({ kind: "attack", attaques: 2 });
    expect(coutDuSortDansLAttaque(fiche, { niveau: 3, cost: "magic" })).toEqual({ kind: "magic" });
    expect(coutDuSortDansLAttaque(fiche, { niveau: 1, cost: "bonus" })).toEqual({ kind: "bonus" });
    expect(coutDuSortDansLAttaque({}, { niveau: 1, cost: "action" })).toEqual({ kind: "action" });
  });

  it("en solo, le geste du sort prend deux attaques", () => {
    const r = depenserGeste({ ...neuf }, { kind: "attack", attaques: 2 }, 3);
    expect(r.budget).toMatchObject({ action: 0, attacks: 1, gestures: 1 });
  });
});

describe("V4-197 — une sauvegarde contre la lanceuse, désavantagée par un effet qu'elle a posé sur la cible", () => {
  const regle = [{ imposed_by_caster: true, outcome: "disadvantage" as const, target_effect: "marque-test" }];
  const save = (targetEffects: { effectId: string; source: string }[]) => saveRuleOutcome(regle, { spellKey: "un-sort", casterId: "ek", targetConditions: [], casterConditions: [], targetEffects });
  it("l'effet posé par elle : désavantage ; posé par une autre, ou absent : rien", () => {
    expect(save([{ effectId: "marque-test", source: "ek" }])).toBe("disadvantage");
    expect(save([{ effectId: "marque-test", source: "autre" }])).toBeNull();
    expect(save([])).toBeNull();
  });
});

describe("V4-197 — une arme liée qu'on ne peut arracher, sauf Neutralisé", async () => {
  const { gardeSonArme } = await import("./desarmement");
  const liee = { bonded_to: "ek" };
  it("liée et debout : gardée ; Neutralisé ou Étourdi : lâchée ; sans l'aptitude, ou une arme non liée : lâchée", () => {
    expect(gardeSonArme({ disarmImmune: true }, ["prone"], liee, "ek")).toBe(true);
    expect(gardeSonArme({ disarmImmune: true }, ["incapacitated"], liee, "ek")).toBe(false);
    expect(gardeSonArme({ disarmImmune: true }, ["stunned"], liee, "ek")).toBe(false);
    expect(gardeSonArme({}, [], liee, "ek")).toBe(false);
    expect(gardeSonArme({ disarmImmune: true }, [], {}, "ek")).toBe(false);
    expect(gardeSonArme({ disarmImmune: true }, [], { bonded_to: "autre" }, "ek")).toBe(false);
  });
});

describe("V4-197 — une réaction automatique sur les dégâts de sa propre arme, qui a une suite", async () => {
  const { EMPTY_TURN_USAGE, eligibleReactions } = await import("./rollWindow");
  const marque = {
    id: "marque",
    label: { fr: "Marque" },
    cost: { action: "none" as const, resources: [] },
    targets: { kind: "self" as const },
    effects: [],
    variants: null,
    trigger: { on: "roll" as const, roll: "damage" as const, subject: "self" as const, when: "rolled" as const, weapon_only: true as const, automatic: true },
    follow_up: "poser",
  };
  const jet = (weaponProperties?: string[]) =>
    eligibleReactions({
      roll: { kind: "damage", roller: "ek", target: "participant:orc", natural: null, total: 7, critRange: 20, ac: null, dc: null, acBonus: 0, damage: null, ...(weaponProperties ? { weaponProperties } : {}) },
      candidates: [{ actorId: "ek", ruleKey: "regle-test", activation: marque, resources: [], used: {}, usage: EMPTY_TURN_USAGE, ownTurnIndex: 0 }],
      ctx: { actors: { ek: { conditions: [], features: [], numbers: {} } } },
      teams: { ek: "pj", "participant:orc": "mj" },
      stamp: null,
      rng: { nextInt: () => 0 },
    });
  it("les dégâts d'une arme : jouée d'office, sans fenêtre ; ceux d'un sort : non", () => {
    expect(jet(["versatile"]).automatic.map((e) => e.activationId)).toEqual(["marque"]);
    expect(jet(["versatile"]).choices).toHaveLength(0);
    expect(jet().automatic).toHaveLength(0);
  });
});
