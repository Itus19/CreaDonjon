import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { validateBlockData } from "../schemas/rule-blocks/blocks";
import type { ActivationBlockData } from "../schemas/rule-blocks/playable";
import { planActivation } from "./activation";
import { aDesDegatsEpargnes, sansDegatsEpargnes } from "./effectList";
import { briquesDeLEffet } from "./durableEffects";
import { interditParEtats, profilDEtats } from "./etats";
import { EMPTY_TURN_BUDGET } from "./turnBudget";
import type { EffectNode, TriggerContext } from "./triggers";
import { playedByEngineCode } from "./coverage";

/**
 * V4-191 — les dernières aptitudes de classe, lues dans les fiches saisies à la
 * main comme le moteur les lira après l'import (`ingest-srd.ts`).
 */

const lire = (fichier: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${fichier}`), "utf-8")) as Record<string, Record<string, unknown>>;
const PLAYABLE = lire("playable-2024.json");
const MODIFIERS = lire("modifiers-2024.json");
const bloc = (cle: string) => validateBlockData("activation", PLAYABLE[cle]!.activation) as ActivationBlockData;
const des = (...valeurs: number[]): Rng => {
  let i = 0;
  return { nextInt: (max: number) => Math.min(max - 1, (valeurs[i++] ?? 1) - 1) };
};

describe("Traversée des enfers : un Fiélon ne subit pas les 8d10", () => {
  const hurl = bloc("fiend-patron-hurl-through-hell");
  const ctx: TriggerContext = {
    actors: {
      ilse: { conditions: [], features: [], numbers: { spell_save_dc: 17 } },
      diable: { conditions: [], features: [], numbers: { "save.cha": -5 } },
      bandit: { conditions: [], features: [], numbers: { "save.cha": -5 } },
    },
  };
  const jouer = (cible: string, creatureType: string | null) =>
    planActivation({ block: hurl, activationId: "hurl", actorId: "ilse", targetIds: [cible], ctx, resources: [{ key: "hurl-through-hell", max: 1 }], used: {}, budget: null, currentTurn: null, round: null, rng: des(2, 5, 5, 5, 5, 5, 5, 5, 5), profiles: { [cible]: { creatureType, conditionImmunities: [] } } });

  it("un diable est Neutralisé, sans dégâts", () => {
    const r = jouer("diable", "fiend");
    if (!r.ok) throw new Error(r.reason);
    expect(r.plan.effects.some((e) => e.action === "deal_damage")).toBe(false);
    expect(r.plan.applied.map((a) => a.bearer)).toEqual(["diable"]);
  });

  it("un humanoïde subit les 8d10 psychiques et est Neutralisé", () => {
    const r = jouer("bandit", "humanoid");
    if (!r.ok) throw new Error(r.reason);
    expect(r.plan.effects.find((e) => e.action === "deal_damage")).toMatchObject({ who: "bandit", damage_type: "psychic", amount: 40 });
    expect(r.plan.applied).toHaveLength(1);
  });

  it("un type inconnu ne retire rien : la table tranche", () => {
    const r = jouer("bandit", null);
    if (!r.ok) throw new Error(r.reason);
    expect(r.plan.effects.some((e) => e.action === "deal_damage")).toBe(true);
  });

  it("l'élagage descend dans les branches, et seulement pour le type exclu", () => {
    const liste: EffectNode[] = [{ action: "attack", who: "target", reach: "melee", source: "weapon", bonus: { op: "num", value: 5 }, on_hit: [{ action: "deal_damage", who: "target", amount: { op: "num", value: 4 }, except_creature_types: ["undead"] }] }];
    expect(aDesDegatsEpargnes(liste)).toBe(true);
    const zombie = sansDegatsEpargnes(liste, { creatureType: "undead", conditionImmunities: [] });
    expect(zombie[0]!.action === "attack" && zombie[0]!.on_hit).toEqual([]);
    expect(sansDegatsEpargnes(liste, { creatureType: "beast", conditionImmunities: [] })).toEqual(liste);
    expect(aDesDegatsEpargnes([{ action: "deal_damage", who: "target", amount: { op: "num", value: 1 } }])).toBe(false);
  });
});

describe("Abjuration d'ennemis : une seule chose à son tour", () => {
  const abjure = bloc("paladin-abjure-foes");
  it("l'effet Effrayé porte la restriction, et le moteur refuse l'action Bonus après l'action", () => {
    const r = planActivation({
      block: abjure,
      activationId: "abjure-foes",
      actorId: "aldric",
      targetIds: ["diable"],
      ctx: { actors: { aldric: { conditions: [], features: [], numbers: { spell_save_dc: 15, "ability.cha": 3 } }, diable: { conditions: [], features: [], numbers: { "save.wis": -5 } } } },
      resources: [{ key: "channel-divinity", max: 2 }],
      used: {},
      budget: null,
      currentTurn: null,
      round: 1,
      rng: des(2),
    });
    if (!r.ok) throw new Error(r.reason);
    const effet = r.plan.applied[0]!;
    expect(effet.conditions).toContain("frightened");
    const profil = profilDEtats({ conditions: [], effets: [briquesDeLEffet(effet)] });
    expect(interditParEtats(profil, "bonus", EMPTY_TURN_BUDGET)).toBeNull();
    expect(interditParEtats(profil, "bonus", { ...EMPTY_TURN_BUDGET, action: 0 })).not.toBeNull();
    expect(interditParEtats(profil, "action", { ...EMPTY_TURN_BUDGET, bonus: 0 })).not.toBeNull();
  });
});

describe("Perception divine", () => {
  it("une action Bonus et une utilisation de Conduit divin révèlent Célestes, Fiélons et Morts-vivants à 18 m", () => {
    const cd = bloc("paladin-channel-divinity");
    const r = planActivation({ block: cd, activationId: "divine-sense", actorId: "aldric", targetIds: [], ctx: { actors: { aldric: { conditions: [], features: [], numbers: {} } } }, resources: [{ key: "channel-divinity", max: 2 }], used: {}, budget: null, currentTurn: null, round: null, rng: des() });
    if (!r.ok) throw new Error(r.reason);
    expect(r.plan.spend).toEqual([{ key: "channel-divinity", amount: 1 }]);
    expect(r.plan.effects).toContainEqual({ action: "reveal", who: "aldric", what: "creatures", creature_types: ["celestial", "fiend", "undead"], range_m: 18 });
    expect(cd.activations[0]!.cost.action).toBe("bonus");
  });
});

describe("Vigilant, Utilisation d'objets magiques, Métamagie", () => {
  it("Vigilant : le bonus de maîtrise à l'Initiative", () => {
    expect(MODIFIERS["alert"]!.modifiers).toEqual([{ target: "initiative", op: "add", value: { op: "ref", name: "proficiency" } }, { target: "initiative.swap", op: "set", value: 1 }]);
  });
  it("Utilisation d'objets magiques n'a plus de lacune", () => {
    expect(PLAYABLE["thief-use-magic-device"]).toBeUndefined();
    expect(MODIFIERS["thief-use-magic-device"]!.modifiers).toBeDefined();
  });
  it("les huit fiches de Métamagie héritées sont jouées en code", () => {
    for (const k of ["careful", "distant", "empowered", "extended", "heightened", "quickened", "subtle", "twinned"]) expect(playedByEngineCode(`metamagic-${k}-spell`)).toBe(true);
  });
});
