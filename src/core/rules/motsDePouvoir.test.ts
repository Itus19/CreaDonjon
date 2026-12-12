import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { zEffectsBlockData } from "../schemas/rule-blocks/spellBlocks";
import { aLeVerbeParSesClasses, ciblesDuMot, releverParSaReaction, secondeCibleAPortee, VERBE_DE_LA_CREATION } from "./motsDePouvoir";
import { spellNeedsTarget, spellSummary } from "./spellCast";
import type { Rng } from "../dice/rng";
import { runEffectList } from "./effectList";
import { emptyScene, enterScene } from "./scene";
import { budgetForTurn } from "./actionBudget";
import { applyEffects, type TurnActor } from "./turn";
import { resolveEffectList, zEffect, type EffectNode, type TriggerContext } from "./triggers";

/**
 * V4-151 — la brique « selon les points de vie de la cible » (`hp_threshold`),
 * la mort sans jet (`kill`) et le soin de tous les points de vie (`heal.full`).
 * Exemples du SRD 5.2.1 : Mot de pouvoir mortel, étourdissant, guérisseur.
 */

function faces(...valeurs: number[]): Rng {
  let i = 0;
  return {
    nextInt(max: number) {
      if (i >= valeurs.length) throw new Error("plus de dé prévu dans le test");
      const v = valeurs[i++]!;
      if (v < 1 || v > max) throw new Error(`face ${v} hors du dé ${max}`);
      return v - 1;
    },
  };
}

const MORTEL: EffectNode[] = [
  {
    action: "hp_threshold",
    who: "target",
    max: { op: "num", value: 100 },
    on_under: [{ action: "kill", who: "target" }],
    on_over: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 12, faces: 12 }, damage_type: "psychic" }],
  },
];

const SCENE: TriggerContext = {
  actors: {
    barde: { conditions: [], features: [], numbers: { spell_save_dc: 19 } },
    gob1: { conditions: [], features: [], numbers: { "hp.current": 7, "hp.max": 7 } },
    gob2: { conditions: [], features: [], numbers: { "hp.current": 5, "hp.max": 7, "hp.temp": 3 } },
    dragon: { conditions: [], features: [], numbers: { "hp.current": 256, "hp.max": 256 } },
    inconnu: { conditions: [], features: [], numbers: {} },
    blesse: { conditions: ["paralyzed", "prone", "blinded"], features: [], numbers: { "hp.current": 12, "hp.max": 60 } },
  },
};

const base = { actorId: "barde", ctx: SCENE, originId: "power-word-kill", round: 1, currentTurn: "barde" };

describe("V4-151 — Mot de pouvoir mortel", () => {
  it("le schéma accepte la brique et ses branches", () => {
    expect(zEffect.safeParse(MORTEL[0]).success).toBe(true);
    expect(zEffect.safeParse({ action: "kill", who: "target" }).success).toBe(true);
    expect(zEffect.safeParse({ action: "heal", who: "target", amount: { op: "num", value: 0 }, full: true }).success).toBe(true);
  });

  it("deux gobelins (Verbe de la création) : tous deux meurent, sans dé", () => {
    const r = runEffectList({ ...base, effects: MORTEL, durableEffects: [], targetIds: ["gob1", "gob2"], rng: faces() });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.effects.filter((e) => e.action === "hp_threshold")).toEqual([
      { action: "hp_threshold", who: "gob1", max: 100, hp: 7, under: true },
      { action: "hp_threshold", who: "gob2", max: 100, hp: 5, under: true },
    ]);
    // La mort : de quoi vider PV temporaires et PV, et passer le maximum (mort sur le coup pour un PJ).
    expect(r.effects.filter((e) => e.action === "deal_damage")).toEqual([
      { action: "deal_damage", who: "gob1", amount: 14, lethal: true },
      { action: "deal_damage", who: "gob2", amount: 15, lethal: true },
    ]);
  });

  it("au-dessus de 100 PV : 12d12 psychiques", () => {
    const r = runEffectList({ ...base, effects: MORTEL, durableEffects: [], targetIds: ["dragon"], rng: faces(...Array(12).fill(6)) });
    expect(r.ok && r.effects).toEqual([
      { action: "hp_threshold", who: "dragon", max: 100, hp: 256, under: false },
      { action: "deal_damage", who: "dragon", amount: 72, damage_type: "psychic" },
    ]);
  });

  it("des PV inconnus : aucune branche, rien d'inventé", () => {
    const r = resolveEffectList(MORTEL.map((e) => ({ ...e, who: "inconnu" }) as EffectNode), SCENE, { event: "spell_cast", subject: "barde" }, faces());
    expect(r).toEqual([{ action: "hp_threshold", who: "inconnu", max: 100, hp: null, under: null }]);
  });

  it("la mort seule sur des PV inconnus : un fait pour la table, pas un nombre", () => {
    const r = resolveEffectList([{ action: "kill", who: "inconnu" }], SCENE, { event: "spell_cast", subject: "barde" }, faces());
    expect(r[0]?.action).toBe("narrate_hint");
  });
});

describe("V4-151 — Mot de pouvoir étourdissant", () => {
  const ETOURDISSANT: EffectNode[] = [
    {
      action: "hp_threshold",
      who: "target",
      max: { op: "num", value: 150 },
      on_under: [{ action: "apply_effect", who: "target", effect: "stunned" }],
      on_over: [{ action: "apply_effect", who: "target", effect: "speed_zero" }],
    },
  ];
  const DURABLES = [
    {
      id: "stunned",
      label: { fr: "Étourdi" },
      conditions: ["stunned"],
      modifiers: [],
      duration: { unit: "permanent" as const },
      concentration: false,
      ends_on: [],
      token: null,
      repeat_save: { ability: "con" as const, dc: { op: "ref" as const, name: "spell_save_dc" } },
    },
    {
      id: "speed_zero",
      label: { fr: "Vitesse 0" },
      conditions: [],
      modifiers: [{ target: "speed", op: "set" as const, value: 0 }],
      // Un round décompté au début du tour du lanceur : « jusqu'au début de votre prochain tour ».
      duration: { unit: "round" as const, amount: 1 },
      concentration: false,
      ends_on: [],
      token: null,
    },
  ];

  it("150 PV ou moins : Étourdi, sauvegarde de Constitution répétée au DD figé", () => {
    const r = runEffectList({ ...base, effects: ETOURDISSANT, durableEffects: DURABLES, targetIds: ["gob1"], rng: faces() });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.applied).toHaveLength(1);
    expect(r.applied[0]).toMatchObject({ bearer: "gob1", conditions: ["stunned"], repeatSave: { ability: "con", dc: 19 } });
  });

  it("au-delà : Vitesse 0 jusqu'au début du prochain tour du lanceur", () => {
    const r = runEffectList({ ...base, effects: ETOURDISSANT, durableEffects: DURABLES, targetIds: ["dragon"], rng: faces() });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.applied).toHaveLength(1);
    expect(r.applied[0]).toMatchObject({ bearer: "dragon", conditions: [], remainingRounds: 1, modifiers: [{ target: "speed", op: "set", value: 0 }] });
  });
});

describe("V4-151 — Mot de pouvoir guérisseur", () => {
  const GUERISSEUR: EffectNode[] = [
    { action: "heal", who: "target", amount: { op: "num", value: 0 }, full: true },
    ...["charmed", "frightened", "paralyzed", "poisoned", "stunned"].map((key): EffectNode => ({ action: "remove_condition", who: "target", key })),
  ];

  it("tous les points de vie rendus, les cinq états levés", () => {
    const r = runEffectList({ ...base, effects: GUERISSEUR, durableEffects: [], targetIds: ["blesse"], rng: faces() });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.effects[0]).toEqual({ action: "heal", who: "blesse", amount: 48 });
    expect(r.effects.filter((e) => e.action === "remove_condition")).toHaveLength(5);
  });

  it("PV inconnus : la formule écrite, sans deviner le maximum", () => {
    const r = resolveEffectList([{ action: "heal", who: "inconnu", amount: { op: "num", value: 0 }, full: true }], SCENE, { event: "spell_cast", subject: "barde" }, faces());
    expect(r[0]).toEqual({ action: "heal", who: "inconnu", amount: 0 });
  });
});

describe("V4-151 — la mort appliquée au tour", () => {
  it("un PJ tué par le mot meurt sur le coup, sans jets contre la mort ni Rage implacable", () => {
    const pj: TurnActor = {
      hp: { current: 30, max: 40, temp: 0 },
      conditions: [],
      resources: {},
      budget: budgetForTurn(9),
      deathSaves: { success: 0, fail: 0 },
      chuteAZero: { op: "stay_at_1", label: "Rage implacable", nom: "Bram" } as unknown as TurnActor["chuteAZero"],
    };
    const scene = enterScene(emptyScene("salle"), { entityId: "bram", zone: "engaged" });
    const out = applyEffects({ scene, actors: { bram: pj } }, [{ action: "deal_damage", who: "bram", amount: 70, lethal: true }]);
    expect(out.state.actors.bram!.hp.current).toBe(0);
    expect(out.state.actors.bram!.deathSaves).toEqual({ success: 0, fail: 3 });
    expect(out.changes.some((c) => c.kind === "drop_to_zero")).toBe(false);
  });
});

describe("V4-151 — les fiches des trois mots et le Verbe de la création", () => {
  const DATA = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")) as Record<string, { payload?: unknown }>;
  const charge = (cle: string) => zEffectsBlockData.parse(DATA[cle]!.payload);

  it("les trois charges sont des fiches v2 valides, de genres jouables", () => {
    expect(spellSummary(charge("power-word-kill")).genre).toBe("threshold");
    expect(spellSummary(charge("power-word-stun")).genre).toBe("threshold");
    const soin = spellSummary(charge("power-word-heal"));
    expect(soin.genre).toBe("heal");
    expect(soin.healFull).toBe(true);
    expect(spellNeedsTarget("threshold")).toBe(true);
  });

  it("un barde de niveau 20 tue deux gobelins à 3 m l'un de l'autre", () => {
    const mortel = charge("power-word-kill");
    const n = ciblesDuMot({ features: [VERBE_DE_LA_CREATION], spellKey: "power-word-kill" });
    expect(n).toBe(2);
    expect(secondeCibleAPortee(3)).toBe(true);
    expect(secondeCibleAPortee(4.5)).toBe(false);
    const r = runEffectList({ ...base, effects: mortel.effects, durableEffects: mortel.durable_effects, targetIds: ["gob1", "gob2"].slice(0, n), rng: faces(...Array(12).fill(1)), sharedDice: true });
    expect(r.ok && r.effects.flatMap((e) => (e.action === "deal_damage" && e.lethal ? [e.who] : []))).toEqual(["gob1", "gob2"]);
  });

  it("l'écran de la table lit le Verbe sur les classes : barde de niveau 20", () => {
    expect(aLeVerbeParSesClasses([{ class: { kind: "rule", key: "bard" }, level: 20 }])).toBe(true);
    expect(aLeVerbeParSesClasses([{ class: { kind: "rule", key: "bard" }, level: 19 }])).toBe(false);
  });

  it("sans le Verbe, ou pour un autre mot, une seule cible", () => {
    expect(ciblesDuMot({ features: [], spellKey: "power-word-kill" })).toBe(1);
    expect(ciblesDuMot({ features: [VERBE_DE_LA_CREATION], spellKey: "power-word-stun" })).toBe(1);
  });
});

describe("V4-151 — se relever par sa Réaction (Mot de pouvoir guérisseur)", () => {
  it("à terre, Réaction libre : se relève", () => {
    expect(releverParSaReaction({ aLEtat: true, reactionLibre: true })).toBe("releve");
  });
  it("à terre, Réaction dépensée : reste à terre", () => {
    expect(releverParSaReaction({ aLEtat: true, reactionLibre: false })).toBe("reste");
  });
  it("debout : rien, la Réaction n'est pas dépensée", () => {
    expect(releverParSaReaction({ aLEtat: false, reactionLibre: true })).toBe("rien");
  });
});
