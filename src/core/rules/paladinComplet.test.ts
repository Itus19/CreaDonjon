import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { validateBlockData } from "../schemas/rule-blocks/blocks";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { zAura, type Aura } from "../schemas/rule-blocks/primitives";
import { abriDesModificateurs, MARQUE_CHATIMENT_DE_PROTECTION } from "./abri";
import { applyPatches } from "./patches";
import { aurasCovering, immunitesDEtatRecues } from "./auras";
import { profilDEtats } from "./etats";
import { planActivation } from "./activation";
import { activeEffectsForSheet, effectFromRow, effectToRow, effetsLiesA, objetsQuiQuittentLaMain, type ActiveDurableEffect } from "./durableEffects";
import { applyRollOperations, eligibleReactions, EMPTY_TURN_USAGE, type PendingRoll } from "./rollWindow";
import type { ResolvedFeature } from "./sheet";
import type { Rng } from "../dice/rng";

/**
 * V4-131 et V4-146 — le paladin complet : les règles saisies à la main se lisent
 * comme le moteur les lira après l'import (`ingest-srd.ts`), et font ce que dit
 * le SRD 5.2.1.
 */

const lire = (fichier: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${fichier}`), "utf-8")) as Record<string, Record<string, unknown>>;
const PLAYABLE = lire("playable-2024.json");
const MODIFIERS = lire("modifiers-2024.json");
const CHOICES = lire("choices-2024.json");
const GRANTED = lire("granted-spells-2024.json");

const bloc = (cle: string) => zActivationBlockData.parse((PLAYABLE[cle] as { activation: unknown }).activation);
const modificateurs = (cle: string) =>
  validateBlockData("modifiers", { modifiers: MODIFIERS[cle]!.modifiers, ...(MODIFIERS[cle]!.auras ? { auras: MODIFIERS[cle]!.auras } : {}), ...(MODIFIERS[cle]!.patches ? { patches: MODIFIERS[cle]!.patches } : {}) }) as {
    modifiers: { target: string }[];
    auras?: Aura[];
    patches?: ResolvedFeature["patches"];
  };
const des = (...valeurs: number[]): Rng => {
  let i = 0;
  return { nextInt: () => valeurs[i++] ?? 0 };
};
const degats = (p: Partial<PendingRoll> = {}): PendingRoll => ({
  kind: "damage",
  roller: "aldric",
  target: "goule",
  natural: null,
  total: 7,
  critRange: 20,
  ac: null,
  dc: null,
  acBonus: 0,
  damage: { base: 7, multiplier: 1 },
  weaponProperties: ["versatile", "melee"],
  ...p,
});
const ctx = { actors: { aldric: { conditions: [], features: [], numbers: {} } } };
const candidat = (ruleKey: string) => ({ actorId: "aldric", ruleKey, activation: bloc(ruleKey).activations[0]!, resources: [{ key: "paladins-smite", max: 1 }], used: {}, usage: EMPTY_TURN_USAGE, ownTurnIndex: 0 });

describe("Châtiment du paladin et Châtiment divin (V4-146)", () => {
  it("le sort : action Bonus, emplacement de niveau 1, à la touche d'une arme de corps à corps ; 2d8 radiants, +1d8 par niveau, +1d8 contre un Fiélon ou un Mort-vivant", () => {
    const a = bloc("divine-smite").activations[0]!;
    expect(a.cost).toEqual({ action: "bonus", resources: [], slot: { level: 1 } });
    expect(a.trigger).toEqual({ on: "roll", roll: "damage", subject: "self", when: "rolled" });
    expect(a.when).toEqual({ wielding: "melee" });
    const roll = applyRollOperations(degats({ targetCreatureType: "undead" }), [{ actorId: "aldric", operations: a.roll_operations!, numbers: { "slot.level": 2 } }], des(0, 0, 0, 0)).roll;
    expect(roll.total).toBe(7 + 3 + 1);
  });

  it("le lancer sans emplacement : une fois par repos long, 2d8 ; toujours préparé au niveau 2", () => {
    expect((validateBlockData("resources", (PLAYABLE["paladin-paladins-smite"] as { resources: unknown }).resources) as { resources: { key: string; recharge: string }[] }).resources[0]).toMatchObject({ key: "paladins-smite", recharge: "long_rest" });
    const a = bloc("paladin-paladins-smite").activations[0]!;
    expect(a.cost.resources.map((r) => r.key)).toEqual(["paladins-smite"]);
    expect(applyRollOperations(degats({ critical: true }), [{ actorId: "aldric", operations: a.roll_operations!, numbers: {} }], des(7, 7, 7, 7)).roll.total).toBe(7 + 32);
    expect(GRANTED["paladin-paladins-smite"]!.spells).toEqual([{ key: "divine-smite", at_level: 2, always_prepared: true }]);
  });

  it("une arme à distance n'ouvre ni le Châtiment ni les Frappes radiantes", () => {
    const pour = (roll: PendingRoll) => eligibleReactions({ roll, candidates: [candidat("paladin-paladins-smite"), candidat("paladin-radiant-strikes")], ctx, teams: { aldric: "pj" }, stamp: null, rng: des() });
    expect(pour(degats()).choices.map((c) => c.ruleKey)).toEqual(["paladin-paladins-smite"]);
    expect(pour(degats()).automatic.map((c) => c.ruleKey)).toEqual(["paladin-radiant-strikes"]);
    const loin = pour(degats({ weaponProperties: ["ammunition", "ranged"] }));
    expect([...loin.choices, ...loin.automatic]).toEqual([]);
  });
});

describe("Frappes radiantes, Toucher réparateur, Fidèle destrier, Style de combat (V4-146)", () => {
  it("Frappes radiantes : 1d8 radiant d'office, sans coût", () => {
    const a = bloc("paladin-radiant-strikes").activations[0]!;
    expect(a.trigger).toMatchObject({ automatic: true });
    expect(a.cost).toEqual({ action: "none", resources: [] });
    expect(a.roll_operations).toEqual([{ op: "add_damage", formula: { op: "dice", count: { op: "num", value: 1 }, faces: { op: "num", value: 8 } }, damage_type: "radiant" }]);
  });

  it("Toucher réparateur : une retouche de l'Imposition des mains, six états à 5 points chacun, sans activation à part", () => {
    expect(PLAYABLE["paladin-restoring-touch"]).toBeUndefined();
    const patches = (MODIFIERS["paladin-restoring-touch"] as { patches: { rule: string; field: string; value: { keys: string[]; cost_each: number; resource: string } }[] }).patches;
    expect(patches).toHaveLength(1);
    expect(patches[0]).toMatchObject({ rule: "paladin-lay-on-hands", field: "activation.lay-on-hands.removable_conditions" });
    expect(patches[0]!.value).toMatchObject({ keys: ["blinded", "charmed", "deafened", "frightened", "paralyzed", "stunned"], cost_each: 5, resource: "lay-on-hands" });
  });

  it("Fidèle destrier : Appel de destrier toujours préparé au niveau 5, une fois sans emplacement par repos long", () => {
    expect(GRANTED["paladin-faithful-steed"]!.spells).toEqual([{ key: "find-steed", at_level: 5, always_prepared: true, free_cast: { uses: 1, refresh: "long_rest" } }]);
  });

  it("Style de combat : un don de Style de combat, ou Guerrier béni (deux sorts mineurs de clerc)", () => {
    const lu = validateBlockData("choices", { grants: CHOICES["paladin-fighting-style"]!.grants }) as { grants: { from: { kind: string; options: { id: string; grants: { count?: number; from: unknown }[] }[] } }[] };
    const options = lu.grants[0]!.from.options;
    expect(options.map((o) => o.id)).toEqual(["feat", "blessed-warrior"]);
    expect(options[0]!.grants[0]!.from).toEqual({ kind: "feat", category: "fighting-style" });
    expect(options[1]!.grants[0]).toMatchObject({ count: 2, from: { kind: "spell", list: "cleric", level: 0 } });
  });
});

describe("Aura de dévotion et Aura de courage (V4-131)", () => {
  it("le paladin est immunisé lui-même ; ses alliés dans l'aura de 3 m aussi, tant qu'il n'est pas Neutralisé", () => {
    for (const [cle, etat] of [["devotion-aura-of-devotion", "charmed"], ["paladin-aura-of-courage", "frightened"]] as const) {
      const m = modificateurs(cle);
      expect(m.modifiers.map((x) => x.target)).toEqual([`immune_condition.${etat}`]);
      const source = { id: "aldric", pos: { x: 0, y: 0 }, team: "pj", conditions: [] as string[], numbers: {}, label: cle, auras: m.auras! };
      expect(immunitesDEtatRecues({ target: { id: "lia", pos: { x: 3, y: 0 }, team: "pj" }, sources: [source] })).toEqual([etat]);
      expect(immunitesDEtatRecues({ target: { id: "lia", pos: { x: 3, y: 0 }, team: "pj" }, sources: [{ ...source, conditions: ["incapacitated"] }] })).toEqual([]);
    }
  });

  it("Aura étendue porte les trois auras à 9 m", () => {
    const f = (cle: string): ResolvedFeature => ({ key: cle, label: cle, source: "class:paladin", modifiers: [], ...(modificateurs(cle).auras ? { auras: modificateurs(cle).auras } : {}), ...(modificateurs(cle).patches ? { patches: modificateurs(cle).patches } : {}) });
    const r = applyPatches(["paladin-aura-of-protection", "devotion-aura-of-devotion", "paladin-aura-of-courage", "devotion-smite-of-protection", "paladin-aura-expansion"].map(f));
    expect(r.filter((x) => x.auras?.length).map((x) => x.auras![0]!.radius)).toEqual([9, 9, 9, 9]);
  });
});

describe("Châtiment de protection (V4-152)", () => {
  it("une aura d'abri partiel de 3 m, sur le paladin et ses alliés, allumée par la marque que pose Châtiment divin", () => {
    const a = zAura.parse(modificateurs("devotion-smite-of-protection").auras![0]);
    expect(a).toMatchObject({ radius: 3, affects: "allies", self: true, while_conditions: [MARQUE_CHATIMENT_DE_PROTECTION], modifiers: [{ target: "cover", op: "max", value: 2 }] });
    const source = { id: "aldric", pos: { x: 0, y: 0 }, team: "pj", conditions: [MARQUE_CHATIMENT_DE_PROTECTION], numbers: {}, label: "Châtiment de protection", auras: [a] };
    const recu = aurasCovering({ target: { id: "lia", pos: { x: 3, y: 0 }, team: "pj" }, sources: [source] }).flatMap((r) => r.modifiers);
    expect(abriDesModificateurs(recu)).toBe(2);
    expect(aurasCovering({ target: { id: "lia", pos: { x: 3, y: 0 }, team: "pj" }, sources: [{ ...source, conditions: [] }] })).toEqual([]);
    expect(PLAYABLE["devotion-smite-of-protection"]).toBeUndefined();
  });
});

describe("V4-146 — un état déjà posé ne compte plus sous l'Aura de dévotion ou de courage", () => {
  it("Charmé ou Effrayé déjà posés n'ont aucun effet pour qui en est immunisé ; les autres états, si", () => {
    const sans = profilDEtats({ conditions: [{ key: "frightened", sourceId: "dragon" }, { key: "poisoned", sourceId: null }] });
    const avec = profilDEtats({ conditions: [{ key: "frightened", sourceId: "dragon" }, { key: "poisoned", sourceId: null }], immunites: ["frightened"] });
    expect(sans.etats).toEqual(["frightened", "poisoned"]);
    expect(sans.liens).toHaveLength(1);
    expect(avec.etats).toEqual(["poisoned"]);
    expect(avec.liens).toHaveLength(0);
  });

  it("l'immunité lit le nom de l'état comme le reste du moteur (« Effrayé », « Frightened »)", () => {
    expect(profilDEtats({ conditions: [{ key: "Frightened", sourceId: null }], immunites: ["frightened"] }).etats).toEqual([]);
  });
});

describe("V4-146 — Toucher réparateur : l'Imposition des mains retire aussi des états, d'un seul geste", () => {
  const imposition = zActivationBlockData.parse((PLAYABLE["paladin-lay-on-hands"] as { activation: unknown }).activation);
  const avecToucher = (): ReturnType<typeof zActivationBlockData.parse> => {
    const [lay] = applyPatches([
      { key: "paladin-lay-on-hands", label: "Imposition", source: "class:paladin", modifiers: [], activation: imposition },
      { key: "paladin-restoring-touch", label: "Toucher", source: "class:paladin", modifiers: [], patches: (MODIFIERS["paladin-restoring-touch"] as { patches: NonNullable<ResolvedFeature["patches"]> }).patches },
    ]);
    return lay!.activation!;
  };
  const jouer = (block: ReturnType<typeof zActivationBlockData.parse>, amount: number, retraits: string[], used = 0) =>
    planActivation({
      block, activationId: "lay-on-hands", actorId: "aldric", targetIds: ["bram"],
      ctx: { actors: { aldric: { conditions: [], features: [], numbers: { "class.level": 14 } }, bram: { conditions: ["charmed", "frightened"], features: [], numbers: {} } } },
      resources: [{ key: "lay-on-hands", max: 70 }], used: { "lay-on-hands": used }, budget: null, currentTurn: null, round: null, rng: (() => 0) as unknown as Rng,
      amount, retraits,
    });

  it("10 PV et deux états : 20 points, un soin et deux retraits, une seule activation", () => {
    const r = jouer(avecToucher(), 10, ["charmed", "frightened"]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.used["lay-on-hands"]).toBe(20);
    expect(r.plan.effects).toEqual([
      { action: "heal", who: "bram", amount: 10 },
      { action: "remove_condition", who: "bram", key: "charmed" },
      { action: "remove_condition", who: "bram", key: "frightened" },
    ]);
  });

  it("retirer sans soigner : 0 PV permis avec un état, refusé sans", () => {
    const r = jouer(avecToucher(), 0, ["charmed"]);
    expect(r.ok && r.plan.used["lay-on-hands"]).toBe(5);
    expect(r.ok && r.plan.effects).toEqual([{ action: "remove_condition", who: "bram", key: "charmed" }]);
    expect(jouer(avecToucher(), 0, [])).toMatchObject({ ok: false, reason: "amount_out_of_range" });
  });

  it("un état que la cible ne porte pas n'est ni retiré ni payé", () => {
    const r = jouer(avecToucher(), 5, ["charmed", "stunned"]);
    expect(r.ok && r.plan.used["lay-on-hands"]).toBe(10);
    expect(r.ok && r.plan.effects.filter((e) => e.action === "remove_condition")).toEqual([{ action: "remove_condition", who: "bram", key: "charmed" }]);
  });

  it("sans Toucher réparateur, un état hors liste ou demandé deux fois : refusé ; la réserve compte les retraits", () => {
    expect(jouer(imposition, 5, ["charmed"])).toMatchObject({ ok: false, reason: "removal_not_allowed" });
    expect(jouer(avecToucher(), 5, ["poisoned"])).toMatchObject({ ok: false, reason: "removal_not_allowed" });
    expect(jouer(avecToucher(), 5, ["charmed", "charmed"])).toMatchObject({ ok: false, reason: "removal_not_allowed" });
    expect(jouer(avecToucher(), 65, ["charmed", "frightened"], 0)).toMatchObject({ ok: false, reason: "not_enough_resource" });
  });
});

describe("V4-146 — Arme sacrée liée à l'arme choisie", () => {
  const effet = (item?: string): ActiveDurableEffect => ({
    instanceId: "e1", effectId: "sacred-weapon", activationId: "sacred-weapon", label: "Arme sacrée", bearer: "aldric", source: "aldric",
    conditions: [], modifiers: [{ target: "attack.weapon", op: "add", value: 3, when: { this_item: true } }, { target: "light.bright", op: "add", value: 6 }],
    concentration: false, endsOn: [], remainingRounds: 100, untilTurnEnd: null, untilRest: false, tokenGrants: null, tokenUsesLeft: 0, startedRound: null,
    ...(item ? { item } : {}),
  });

  it("le bonus a pour source l'arme liée ; la lumière reste à l'effet", () => {
    const [a] = activeEffectsForSheet([effet("item:epee")], "aldric");
    expect(a!.modifiers.map((m) => m.source)).toEqual(["item:epee", "effect:e1"]);
  });

  it("l'objet lié survit à l'écriture en base ; l'effet tombe avec lui", () => {
    const ligne = effectToRow(effet("item:epee"), "devotion-sacred-weapon");
    const relu = effectFromRow({ id: "e1", ...ligne }, "aldric");
    expect(relu?.item).toBe("item:epee");
    expect(effetsLiesA([effet("item:epee"), effet()], "epee")).toHaveLength(1);
    expect(effetsLiesA([effet("item:epee")], "marteau")).toHaveLength(0);
  });

  it("la fiche : +Charisme à l'attaque avec l'épée seulement", () => {
    const sac = PLAYABLE["devotion-sacred-weapon"] as { activation: unknown; coverage?: unknown };
    const bloc = zActivationBlockData.parse(sac.activation);
    expect(bloc.durable_effects[0]!.modifiers[0]).toMatchObject({ target: "attack.weapon", when: { this_item: true } });
    expect(sac.coverage).toBeUndefined();
  });
});

describe("V4-146 — l'arme qui quitte la main", () => {
  it("déséquipée ou retirée du sac : elle compte ; restée en main, ou jamais tenue : non", () => {
    expect(
      objetsQuiQuittentLaMain(
        [{ id: "epee", equipped: true }, { id: "marteau", equipped: true }, { id: "dague", equipped: true }, { id: "corde" }],
        [{ id: "epee", equipped: false }, { id: "dague", equipped: true }, { id: "corde" }]
      )
    ).toEqual(["item:epee", "item:marteau"]);
  });
});
