import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { zActivationBlockData, zRuleResource, type ActivationBlockData, type RuleResource } from "../schemas/rule-blocks/playable";
import { planActivation } from "./activation";
import { aubesEntre, DAWN_HOUR, jetDeDerniereCharge, rechargerALAube } from "./chargesObjet";
import { rechargeTrackers, trackersForRest } from "./resourceRecharge";
import type { TriggerContext } from "./triggers";

/**
 * V4-111 (brique A5) — les charges d'un objet : une ressource que l'aube
 * rend en nombre tiré (« 1d6 + 1 »), jamais au-delà du maximum, et dont la
 * dernière charge dépensée fait lancer un d20 (« sur un 1, l'objet est
 * détruit »). Tous les dés viennent du `Rng` injecté : en jeu, le serveur
 * (règle 8). Exemples : trois objets du SRD 2024.
 */

/** Rend les faces données dans l'ordre (1 à N), en vérifiant le dé attendu. */
function des(...lancers: [faces: number, face: number][]): Rng {
  let i = 0;
  return {
    nextInt(max: number) {
      const l = lancers[i++];
      if (!l) throw new Error("plus de dé prévu dans le test");
      if (l[0] !== max) throw new Error(`d${l[0]} attendu, d${max} lancé`);
      return l[1] - 1;
    },
  };
}

const plus = (count: number, faces: number, bonus: number) => ({ op: "add" as const, args: [{ op: "dice" as const, count, faces }, { op: "num" as const, value: bonus }] });

/** Baguette de projectiles magiques : 7 charges, 1d6 + 1 à l'aube, sur un 1 au d20 elle tombe en cendres. */
const BAGUETTE: RuleResource = zRuleResource.parse({
  key: "wand-of-magic-missiles",
  label: { fr: "Charges de la baguette" },
  max: { op: "num", value: 7 },
  recharge: "dawn",
  recharge_amount: plus(1, 6, 1),
  last_charge: { faces: 20, at_most: 1, outcome: "destroyed" },
});

/** Bâton de guérison : 10 charges, 1d6 + 4 à l'aube, sur un 1 il disparaît dans un éclair. */
const BATON_GUERISON: RuleResource = zRuleResource.parse({
  key: "staff-of-healing",
  label: { fr: "Charges du bâton" },
  max: { op: "num", value: 10 },
  recharge: "dawn",
  recharge_amount: plus(1, 6, 4),
  last_charge: { faces: 20, at_most: 1, outcome: "destroyed" },
});

/** Bâton de feu : 10 charges, 1d6 + 4 à l'aube, sur un 1 il noircit, tombe en cendres et est détruit. */
const BATON_FEU: RuleResource = zRuleResource.parse({
  key: "staff-of-fire",
  label: { fr: "Charges du bâton" },
  max: { op: "num", value: 10 },
  recharge: "dawn",
  recharge_amount: plus(1, 6, 4),
  last_charge: { faces: 20, at_most: 1, outcome: "destroyed" },
});

/** Bâton de frappe : sur un 1, il devient un bâton de combat ordinaire. */
const BATON_FRAPPE: RuleResource = zRuleResource.parse({
  key: "staff-of-striking",
  label: { fr: "Charges du bâton" },
  max: { op: "num", value: 10 },
  recharge: "dawn",
  recharge_amount: plus(1, 6, 4),
  last_charge: { faces: 20, at_most: 1, outcome: "mundane", becomes: "quarterstaff" },
});

const maxDe = (r: RuleResource) => ({ ...r, max: (r.max as { value: number }).value });

describe("l'aube", () => {
  it(`se lève à ${DAWN_HOUR} h : une nuit entière en compte une`, () => {
    expect(aubesEntre({ day: 1, hour: 22, minute: 0 }, { day: 2, hour: 7, minute: 0 })).toBe(1);
  });

  it("ne se compte pas deux fois, ni avant de s'être levée", () => {
    expect(aubesEntre({ day: 2, hour: 6, minute: 0 }, { day: 2, hour: 18, minute: 0 })).toBe(0);
    expect(aubesEntre({ day: 2, hour: 1, minute: 0 }, { day: 2, hour: 5, minute: 59 })).toBe(0);
    expect(aubesEntre({ day: 2, hour: 5, minute: 59 }, { day: 2, hour: 6, minute: 0 })).toBe(1);
  });

  it("trois jours de voyage en comptent trois ; un temps qui recule, aucune", () => {
    expect(aubesEntre({ day: 1, hour: 8, minute: 0 }, { day: 4, hour: 8, minute: 0 })).toBe(3);
    expect(aubesEntre({ day: 4, hour: 8, minute: 0 }, { day: 1, hour: 8, minute: 0 })).toBe(0);
  });
});

describe("la recharge à l'aube, en nombre tiré", () => {
  it("la baguette regagne 1d6 + 1 charges, tirées par le serveur", () => {
    // 6 charges dépensées, le d6 fait 3 : 4 reviennent, 2 restent dépensées.
    const r = rechargerALAube([maxDe(BAGUETTE)], { "wand-of-magic-missiles": 6 }, 1, des([6, 3]));
    expect(r.used["wand-of-magic-missiles"]).toBe(2);
    expect(r.jets).toEqual([{ key: "wand-of-magic-missiles", tire: 4, rendu: 4 }]);
  });

  it("sans jamais dépasser son maximum", () => {
    // 2 dépensées, le d6 fait 6 : 7 tirées, 2 seulement reviennent.
    const r = rechargerALAube([maxDe(BAGUETTE)], { "wand-of-magic-missiles": 2 }, 1, des([6, 6]));
    expect(r.used["wand-of-magic-missiles"]).toBe(0);
    expect(r.jets).toEqual([{ key: "wand-of-magic-missiles", tire: 7, rendu: 2 }]);
  });

  it("un objet plein ne lance aucun dé", () => {
    const r = rechargerALAube([maxDe(BATON_FEU)], {}, 1, des());
    expect(r.jets).toEqual([]);
  });

  it("deux aubes, deux jets : le bâton de guérison vidé se remplit", () => {
    const r = rechargerALAube([maxDe(BATON_GUERISON)], { "staff-of-healing": 10 }, 2, des([6, 1], [6, 2]));
    expect(r.used["staff-of-healing"]).toBe(0);
    expect(r.jets.map((j) => j.rendu)).toEqual([5, 5]);
  });

  it("une ressource « à l'aube » sans formule revient en entier ; les autres n'y bougent pas", () => {
    const tout = { key: "luck", max: 3, recharge: "dawn" as const };
    const repos = { key: "rage", max: 3, recharge: "long_rest" as const };
    const r = rechargerALAube([tout, repos], { luck: 3, rage: 2 }, 1, des());
    expect(r.used).toEqual({ luck: 0, rage: 2 });
  });
});

describe("la recharge en formule, à un autre moment", () => {
  it("un repos long qui rend 1d4 ne rend que le tirage", () => {
    const ressource = { key: "pierre", recharge: "long_rest" as const, recharge_amount: { op: "dice" as const, count: 1, faces: 4 } };
    const trackers = trackersForRest([], [ressource]);
    expect(rechargeTrackers(trackers, { pierre: 4 }, "long", des([4, 3]))).toEqual({ pierre: 1 });
  });
});

describe("la dernière charge", () => {
  it("dépenser sa dernière charge la détruit sur un 1 au d20", () => {
    expect(jetDeDerniereCharge(maxDe(BAGUETTE), 6, 7, des([20, 1]))).toEqual({ key: "wand-of-magic-missiles", jet: 1, issue: "destroyed" });
  });

  it("au-dessus du seuil, elle reste entière, vide", () => {
    expect(jetDeDerniereCharge(maxDe(BATON_FEU), 7, 10, des([20, 2]))).toEqual({ key: "staff-of-fire", jet: 2, issue: "intact" });
  });

  it("une charge qui n'est pas la dernière ne lance rien", () => {
    expect(jetDeDerniereCharge(maxDe(BAGUETTE), 3, 5, des())).toBeNull();
  });

  it("un objet déjà vide ne relance pas (rien n'a été dépensé)", () => {
    expect(jetDeDerniereCharge(maxDe(BAGUETTE), 7, 7, des())).toBeNull();
  });

  it("le bâton de frappe devient un bâton de combat ordinaire", () => {
    expect(jetDeDerniereCharge(maxDe(BATON_FRAPPE), 9, 10, des([20, 1]))).toEqual({ key: "staff-of-striking", jet: 1, issue: "mundane", becomes: "quarterstaff" });
  });

  it("le seuil doit laisser une chance d'y échapper", () => {
    expect(() => zRuleResource.parse({ ...BAGUETTE, last_charge: { faces: 20, at_most: 20, outcome: "destroyed" } })).toThrow();
  });
});

describe("payer une activation d'objet en charges", () => {
  /**
   * « Dépensez jusqu'à 3 charges pour lancer Projectile magique. Pour 1 charge, le sort de niveau 1 ;
   * chaque charge de plus monte le sort d'un niveau. » Le coût en formule lit `slot.level`, et la
   * condition aussi : c'est le lien entre les deux qu'apporte V4-111.
   */
  const ACTIVATION: ActivationBlockData = zActivationBlockData.parse({
    activations: [
      {
        id: "magic-missile",
        label: { fr: "Projectile magique" },
        requires: { op: "lte", args: [{ op: "ref", name: "slot.level" }, { op: "num", value: 3 }] },
        cost: { action: "magic", slot: { level: 1 }, resources: [{ key: "wand-of-magic-missiles", amount: { op: "ref", name: "slot.level" } }] },
        targets: { kind: "creature", range: { value: 36, unit: "m" } },
        // Un seul projectile par cible ici : le nombre de projectiles (2 + niveau) se lit dans `slot.level`.
        effects: [{ action: "deal_damage", who: "target", amount: { op: "mul", args: [{ op: "add", args: [{ op: "ref", name: "slot.level" }, { op: "num", value: 2 }] }, { op: "num", value: 1 }] }, damage_type: "force" }],
        variants: null,
      },
    ],
    durable_effects: [],
  });
  const ctx: TriggerContext = { actors: { pj: { conditions: [], features: [], numbers: {} }, gobelin: { conditions: [], features: [], numbers: {} } } };
  const base = { block: ACTIVATION, activationId: "magic-missile", actorId: "pj", targetIds: ["gobelin"], ctx, resources: [{ key: "wand-of-magic-missiles", max: 7 }], budget: null, currentTurn: null, round: null };

  it("1 charge : le niveau 1 ; 3 charges : le niveau 3", () => {
    const n1 = planActivation({ ...base, used: {}, rng: des(), slotLevel: 1 });
    const n3 = planActivation({ ...base, used: {}, rng: des(), slotLevel: 3 });
    expect(n1.ok && n1.plan.spend).toEqual([{ key: "wand-of-magic-missiles", amount: 1 }]);
    expect(n3.ok && n3.plan.spend).toEqual([{ key: "wand-of-magic-missiles", amount: 3 }]);
    expect(n3.ok && n3.plan.effects[0]).toMatchObject({ action: "deal_damage", amount: 5 });
  });

  it("jamais plus de 3 charges à la fois", () => {
    expect(planActivation({ ...base, used: {}, rng: des(), slotLevel: 4 })).toEqual({ ok: false, reason: "requires_not_met" });
  });

  it("pas assez de charges : refusé, sans dé", () => {
    expect(planActivation({ ...base, used: { "wand-of-magic-missiles": 6 }, rng: des(), slotLevel: 2 })).toMatchObject({ ok: false, reason: "not_enough_resource" });
  });
});
