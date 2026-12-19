import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { validateBlockData } from "../schemas/rule-blocks/blocks";
import { zActivationBlockData, type ActivationBlockData } from "../schemas/rule-blocks/playable";
import type { ChoiceGrant } from "../schemas/rule-blocks/choices";
import { planActivation } from "./activation";
import { applyPatches } from "./patches";
import { resolveChoices, type ChoiceSource } from "./choices";
import { clesDesAptitudes, rollBonus, type ResolvedFeature } from "./sheet";
import { applyRollOperations, eligibleReactions, EMPTY_TURN_USAGE, type PendingRoll } from "./rollWindow";
import { filtreDeCible } from "./targetRestriction";
import { MODIFIER_TARGET_OPTIONS } from "./modifierTargets";
import type { TriggerContext } from "./triggers";
import {
  AUCUN_SOIN_RENFORCE,
  bonusDeDisciple,
  ciblesDeSurvivance,
  enPeril,
  etincelleDemandee,
  interventionDemandee,
  interventionPermise,
  nommeDansLaPhrase,
  sortMineurDeClerc,
  renvoiInterrompu,
  renvoiDemande,
  repartirSurvivance,
  soinDuGuerisseurBeni,
  survivanceDemandee,
  usureDeLIntervention,
} from "./clerc";

/**
 * V4-171 — le clerc complet : les fonctions pures du clerc, puis ses fiches
 * saisies à la main, lues comme le moteur les lira après l'import (`ingest-srd.ts`).
 */

const lire = (fichier: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${fichier}`), "utf-8")) as Record<string, Record<string, unknown>>;
const PLAYABLE = lire("playable-2024.json");
const MODIFIERS = lire("modifiers-2024.json");
const CHOICES = lire("choices-2024.json");

const bloc = (cle: string) => zActivationBlockData.parse((PLAYABLE[cle] as { activation: unknown }).activation);
const choix = (cle: string) => validateBlockData("choices", { grants: CHOICES[cle]!.grants }) as { grants: ChoiceGrant[] };
const source = (cle: string): ChoiceSource => ({ key: cle, label: cle, layer: 3, grants: choix(cle).grants, classKey: "cleric" });
const des = (...valeurs: number[]): Rng => {
  let i = 0;
  return { nextInt: (max: number) => Math.min(max - 1, (valeurs[i++] ?? 1) - 1) };
};
const VIE = { slotBonus: 2, selfOnOthers: 2, maxDice: true };

describe("les soins du Domaine de la Vie", () => {
  it("Disciple de la Vie : 2 + niveau de l'emplacement, seulement si un emplacement a payé", () => {
    expect(bonusDeDisciple(VIE, { niveauEmplacement: 1, emplacementDepense: true })).toBe(3);
    expect(bonusDeDisciple(VIE, { niveauEmplacement: 5, emplacementDepense: true })).toBe(7);
    expect(bonusDeDisciple(VIE, { niveauEmplacement: 3, emplacementDepense: false })).toBe(0);
    expect(bonusDeDisciple(VIE, { niveauEmplacement: 0, emplacementDepense: true })).toBe(0);
    expect(bonusDeDisciple(AUCUN_SOIN_RENFORCE, { niveauEmplacement: 3, emplacementDepense: true })).toBe(0);
  });

  it("Guérisseur béni : le lanceur regagne 2 + niveau quand il soigne AUTRUI par un emplacement", () => {
    expect(soinDuGuerisseurBeni(VIE, { niveauEmplacement: 2, emplacementDepense: true, autruiSoigne: true })).toBe(4);
    expect(soinDuGuerisseurBeni(VIE, { niveauEmplacement: 2, emplacementDepense: true, autruiSoigne: false })).toBe(0);
    expect(soinDuGuerisseurBeni(VIE, { niveauEmplacement: 2, emplacementDepense: false, autruiSoigne: true })).toBe(0);
  });

  it("les cibles « heal.* » sont au catalogue fermé des modificateurs", () => {
    expect(MODIFIER_TARGET_OPTIONS.filter((o) => o.category === "heal").map((o) => o.target)).toEqual(["heal.slot_bonus", "heal.self_on_others", "heal.max_dice", "heal.received_max"]);
  });
});

describe("Survivance", () => {
  it("la réserve se répartit dans l'ordre, chacune jusqu'à la moitié de son maximum ; le reste est perdu", () => {
    expect(
      repartirSurvivance(100, [
        { id: "brann", current: 8, max: 54 },
        { id: "lia", current: 20, max: 66 },
        { id: "garde", current: 30, max: 40 },
      ]),
    ).toEqual([
      { id: "brann", soin: 19 },
      { id: "lia", soin: 13 },
      { id: "garde", soin: 0 },
    ]);
    expect(repartirSurvivance(15, [{ id: "a", current: 0, max: 40 }, { id: "b", current: 0, max: 40 }])).toEqual([
      { id: "a", soin: 15 },
      { id: "b", soin: 0 },
    ]);
  });

  it("En péril : à la moitié de ses PV ou moins ; le solo prend les plus blessés d'abord", () => {
    expect(enPeril(27, 54)).toBe(true);
    expect(enPeril(28, 54)).toBe(false);
    expect(ciblesDeSurvivance([{ id: "a", current: 20, max: 40 }, { id: "b", current: 2, max: 40 }, { id: "c", current: 39, max: 40 }]).map((c) => c.id)).toEqual(["b", "a"]);
  });

  it("le filtre « En péril » refuse une créature au-dessus de la moitié", () => {
    const zombie = { creatureType: "undead", conditionImmunities: [] };
    expect(filtreDeCible({ bloodied: true }, { ...zombie, hp: { current: 11, max: 22 } }).ok).toBe(true);
    expect(filtreDeCible({ bloodied: true }, { ...zombie, hp: { current: 12, max: 22 } })).toMatchObject({ ok: false, reason: "not_bloodied" });
  });

  it("l'activation : un Conduit divin, la réserve de 5 × niveau partagée dans l'ordre, au plus la moitié du maximum", () => {
    const b = bloc("life-preserve-life");
    const ctx: TriggerContext = {
      actors: {
        lia: { conditions: [], features: [], numbers: { "class.level": 20 } },
        brann: { conditions: [], features: [], numbers: { "hp.current": 8, "hp.max": 54 } },
        moi: { conditions: [], features: [], numbers: { "hp.current": 20, "hp.max": 66 } },
        garde: { conditions: [], features: [], numbers: { "hp.current": 0, "hp.max": 200 } },
      },
    };
    const plan = planActivation({ block: b, activationId: "preserve-life", actorId: "lia", targetIds: ["brann", "moi", "garde"], ctx, resources: [{ key: "channel-divinity", max: 4 }], used: {}, budget: null, currentTurn: null, round: null, rng: des() });
    if (!plan.ok) throw new Error(plan.reason);
    expect(plan.plan.spend).toEqual([{ key: "channel-divinity", amount: 1 }]);
    // 100 PV : Brann +19 (27/54), Lia +13 (33/66), le garde reçoit le reste, 68, sous sa moitié (100).
    expect(plan.plan.effects).toEqual([
      { action: "heal", who: "brann", amount: 19 },
      { action: "heal", who: "moi", amount: 13 },
      { action: "heal", who: "garde", amount: 68 },
    ]);
  });
});

describe("Conduit divin du clerc", () => {
  const cd = bloc("cleric-channel-divinity");
  const ctxClerc = (niveau: number, sag: number): TriggerContext => ({
    actors: {
      lia: { conditions: [], features: [], numbers: { "class.level": niveau, "ability.wis": sag, spell_save_dc: 15 } },
      zombie: { conditions: [], features: [], numbers: { "save.wis": -2, "save.con": 3, "hp.current": 5, "hp.max": 22 } },
    },
  });

  it("Étincelle divine soigne de 1d8 + Sagesse ; un d8 de plus aux niveaux 7, 13 et 18", () => {
    const au1 = planActivation({ block: cd, activationId: "divine-spark", variantId: "heal", actorId: "lia", targetIds: ["zombie"], ctx: ctxClerc(2, 3), resources: [{ key: "channel-divinity", max: 2 }], used: {}, budget: null, currentTurn: null, round: null, rng: des(5) });
    if (!au1.ok) throw new Error(au1.reason);
    expect(au1.plan.effects).toEqual([{ action: "heal", who: "zombie", amount: 8 }]);
    const au18 = planActivation({ block: cd, activationId: "divine-spark", variantId: "heal", actorId: "lia", targetIds: ["zombie"], ctx: ctxClerc(18, 3), resources: [{ key: "channel-divinity", max: 4 }], used: {}, budget: null, currentTurn: null, round: null, rng: des(1, 1, 1, 1) });
    if (!au18.ok) throw new Error(au18.reason);
    expect(au18.plan.effects).toEqual([{ action: "heal", who: "zombie", amount: 4 + 3 }]);
  });

  it("Guérison suprême : les dés du soin de l'Étincelle valent leur maximum", () => {
    const p = planActivation({ block: cd, activationId: "divine-spark", variantId: "heal", actorId: "lia", targetIds: ["zombie"], ctx: ctxClerc(18, 5), resources: [{ key: "channel-divinity", max: 4 }], used: {}, budget: null, currentTurn: null, round: null, rng: des(1, 1, 1, 1), maxHealDice: true });
    if (!p.ok) throw new Error(p.reason);
    expect(p.plan.effects).toEqual([{ action: "heal", who: "zombie", amount: 32 + 5 }]);
  });

  it("Étincelle divine radiante : JS de Constitution, moitié sur une réussite", () => {
    const rate = planActivation({ block: cd, activationId: "divine-spark", variantId: "radiant", actorId: "lia", targetIds: ["zombie"], ctx: ctxClerc(2, 3), resources: [{ key: "channel-divinity", max: 2 }], used: {}, budget: null, currentTurn: null, round: null, rng: des(2, 6) });
    if (!rate.ok) throw new Error(rate.reason);
    expect(rate.plan.effects.find((e) => e.action === "deal_damage")).toMatchObject({ amount: 9, damage_type: "radiant" });
  });

  it("Renvoi des morts-vivants : Émanation de 9 m, Morts-vivants seuls, JS de Sagesse, Effrayé et Neutralisé 1 minute, fin aux dégâts", () => {
    const renvoi = cd.activations.find((a) => a.id === "turn-undead")!;
    expect(renvoi.targets).toMatchObject({ kind: "area", area: { shape: "emanation", size: 9, origin: "self" }, filter: { creature_types: ["undead"] } });
    const tourne = cd.durable_effects.find((d) => d.id === "turned")!;
    expect(tourne.conditions).toEqual(["frightened", "incapacitated"]);
    expect(tourne.ends_on).toContainEqual({ event: "damage_taken", subject: "bearer" });
    expect(tourne.ends_on).toContainEqual({ event: "dismissed" });
    const p = planActivation({ block: cd, activationId: "turn-undead", actorId: "lia", targetIds: ["zombie"], ctx: ctxClerc(5, 3), resources: [{ key: "channel-divinity", max: 2 }], used: {}, budget: null, currentTurn: null, round: null, rng: des(4), profiles: { zombie: { creatureType: "undead", conditionImmunities: [] } } });
    if (!p.ok) throw new Error(p.reason);
    expect(p.plan.applied.map((a) => [a.bearer, a.effectId])).toEqual([["zombie", "turned"]]);
    // Un humanoïde dans l'émanation n'est pas touché.
    const garde = planActivation({ block: cd, activationId: "turn-undead", actorId: "lia", targetIds: ["zombie"], ctx: ctxClerc(5, 3), resources: [{ key: "channel-divinity", max: 2 }], used: {}, budget: null, currentTurn: null, round: null, rng: des(4), profiles: { zombie: { creatureType: "humanoid", conditionImmunities: [] } } });
    if (!garde.ok) throw new Error(garde.reason);
    expect(garde.plan.effects).toEqual([]);
  });

  it("Calcination de Mort-vivant : une variante du Renvoi, Sagesse en d8 radiants AVANT l'état", () => {
    const feature = (key: string, extra: Partial<ResolvedFeature>): ResolvedFeature => ({ key, label: key, source: "class:cleric", modifiers: [], ...extra }) as ResolvedFeature;
    const [renvoi] = applyPatches([
      feature("cleric-channel-divinity", { activation: cd }),
      feature("cleric-sear-undead", { patches: (MODIFIERS["cleric-sear-undead"] as { patches: ResolvedFeature["patches"] }).patches }),
    ]);
    const blocPatche = renvoi!.activation as ActivationBlockData;
    const p = planActivation({ block: blocPatche, activationId: "turn-undead", variantId: "sear", actorId: "lia", targetIds: ["zombie"], ctx: ctxClerc(5, 3), resources: [{ key: "channel-divinity", max: 2 }], used: {}, budget: null, currentTurn: null, round: null, rng: des(4, 2, 3, 4) });
    if (!p.ok) throw new Error(p.reason);
    expect(p.plan.effects.filter((e) => e.action === "deal_damage")).toEqual([{ action: "deal_damage", who: "zombie", amount: 9, damage_type: "radiant" }]);
    expect(p.plan.applied.map((a) => a.effectId)).toEqual(["turned"]);
  });
});

describe("Ordre divin et Impacts bénis", () => {
  it("Ordre divin : Protecteur (armes de guerre, armures lourdes) ou Thaumaturge (un sort mineur, Sagesse au moins +1 en Arcanes et Religion)", () => {
    const protecteur = resolveChoices({ sources: [source("cleric-divine-order")], choices: { "cleric-divine-order.order": ["protector"] }, characterLevel: 1, classLevels: { cleric: 1 } });
    expect(protecteur.features.find((f) => f.option === "protector")!.modifiers.map((m) => m.target)).toEqual(["prof.weapon.martial", "prof.armor.heavy"]);
    const thaumaturge = resolveChoices({ sources: [source("cleric-divine-order")], choices: { "cleric-divine-order.order": ["thaumaturge"], "cleric-divine-order.order.thaumaturge.cantrip": ["guidance"] }, characterLevel: 1, classLevels: { cleric: 1 } });
    expect(thaumaturge.features.find((f) => f.option === "thaumaturge")!.modifiers.map((m) => m.target)).toEqual(["skill.arcana", "skill.religion"]);
    expect(thaumaturge.features.some((f) => f.spells?.some((s) => s.key === "guidance"))).toBe(true);
  });

  const impacts = (option: string) => resolveChoices({ sources: [source("cleric-blessed-strikes")], choices: { "cleric-blessed-strikes.strikes": [option] }, characterLevel: 7, classLevels: { cleric: 7 } });

  it("Incantation puissante : la Sagesse aux dégâts des sorts mineurs", () => {
    expect(impacts("potent-spellcasting").features[0]!.modifiers).toMatchObject([{ target: "damage.spell.cantrip.cleric", op: "add" }]);
  });

  it("Impact divin : offert seulement avec l'option, une fois par tour sur une attaque d'arme, 1d8 (2d8 au niveau 14)", () => {
    const a = bloc("cleric-blessed-strikes").activations[0]!;
    const degats: PendingRoll = { kind: "damage", roller: "lia", target: "zombie", natural: null, total: 6, critRange: 20, ac: null, dc: null, acBonus: 0, damage: { base: 6, multiplier: 1 }, weaponProperties: ["melee"] };
    const candidat = { actorId: "lia", ruleKey: "cleric-blessed-strikes", activation: a, resources: [], used: {}, usage: EMPTY_TURN_USAGE, ownTurnIndex: 0 };
    const pour = (features: string[]) => eligibleReactions({ roll: degats, candidates: [candidat], ctx: { actors: { lia: { conditions: [], features, numbers: {} } } }, teams: { lia: "pj" }, stamp: null, rng: des() }).choices;
    expect(pour([])).toEqual([]);
    expect(pour(clesDesAptitudes(impacts("divine-strike").features)).map((c) => c.ruleKey)).toEqual(["cleric-blessed-strikes"]);
    const radiant = a.variants!.find((v) => v.id === "radiant")!;
    expect(applyRollOperations(degats, [{ actorId: "lia", operations: radiant.roll_operations!, numbers: { "class.level": 7 } }], des(7, 7)).roll.total).toBe(6 + 7);
    expect(applyRollOperations(degats, [{ actorId: "lia", operations: radiant.roll_operations!, numbers: { "class.level": 14 } }], des(7, 7)).roll.total).toBe(6 + 14);
  });

  it("Impacts bénis améliorés : après un sort mineur de clerc qui a blessé ce tour, deux fois la Sagesse en PV temporaires, à soi ou à une créature à 18 m", () => {
    const b = bloc("cleric-improved-blessed-strikes");
    const a = b.activations[0]!;
    expect(a.trigger).toBeUndefined();
    expect(a.targets).toMatchObject({ kind: "creature", range: { value: 18, unit: "m" } });
    const cles = clesDesAptitudes(impacts("potent-spellcasting").features);
    const jouer = (features: string[], blesse: number) =>
      planActivation({
        block: b,
        activationId: "potent-vitality",
        actorId: "lia",
        targetIds: ["brann"],
        ctx: { actors: { lia: { conditions: [], features, numbers: { "ability.wis": 4, "turn.cantrip_damage": blesse } }, brann: { conditions: [], features: [], numbers: {} } } },
        resources: [],
        used: {},
        budget: null,
        currentTurn: null,
        round: null,
        rng: des(),
      });
    const ok = jouer(cles, 1);
    if (!ok.ok) throw new Error(ok.reason);
    expect(ok.plan.effects).toEqual([{ action: "temp_hp", who: "brann", amount: 8 }]);
    expect(jouer(cles, 0).ok).toBe(false);
    expect(jouer([], 1).ok).toBe(false);
    expect(sortMineurDeClerc({ level: 0, lists: ["cleric", "wizard"] })).toBe(true);
    expect(sortMineurDeClerc({ level: 0, lists: ["wizard"] })).toBe(false);
    expect(sortMineurDeClerc({ level: 1, lists: ["cleric"] })).toBe(false);
  });
});

describe("Intervention divine", () => {
  const base = { aptitude: true, supreme: false, disponible: true, cle: "revivify", niveauDuSort: 3, listes: ["cleric", "paladin"], reaction: false };

  it("un sort de clerc du 5e niveau ou moins, pas une réaction, une fois par repos long", () => {
    expect(interventionPermise(base)).toEqual({ ok: true, souhait: false });
    expect(interventionPermise({ ...base, niveauDuSort: 6 })).toEqual({ ok: false, reason: "level_too_high" });
    expect(interventionPermise({ ...base, listes: ["wizard"] })).toEqual({ ok: false, reason: "not_cleric_spell" });
    expect(interventionPermise({ ...base, reaction: true })).toEqual({ ok: false, reason: "reaction_spell" });
    expect(interventionPermise({ ...base, disponible: false })).toEqual({ ok: false, reason: "intervention_spent" });
    expect(interventionPermise({ ...base, aptitude: false })).toEqual({ ok: false, reason: "no_divine_intervention" });
  });

  it("Souhait au niveau 20 seulement ; il use la ressource de 2d4 repos longs", () => {
    const souhait = { ...base, cle: "wish", niveauDuSort: 9, listes: ["sorcerer", "wizard"] };
    expect(interventionPermise(souhait)).toEqual({ ok: false, reason: "not_cleric_spell" });
    expect(interventionPermise({ ...souhait, supreme: true })).toEqual({ ok: true, souhait: true });
    expect(usureDeLIntervention(false, des())).toBe(1);
    expect(usureDeLIntervention(true, des(3, 4))).toBe(7);
  });

  it("la ressource : 1, un cran rendu par repos long", () => {
    const r = (validateBlockData("resources", (PLAYABLE["cleric-divine-intervention"] as { resources: unknown }).resources) as { resources: { key: string; recharge: string; recharge_amount?: unknown }[] }).resources[0]!;
    expect(r).toMatchObject({ key: "divine-intervention", recharge: "long_rest", recharge_amount: { op: "num", value: 1 } });
  });
});

describe("les phrases du solo", () => {
  it("lit l'Intervention divine, le Renvoi, l'Étincelle et Survivance", () => {
    expect(interventionDemandee("J'invoque une intervention divine : Rappel à la vie sur Brann")).toBe(true);
    expect(interventionDemandee("je lance Soins sur Brann")).toBe(false);
    expect(renvoiDemande("Je renvoie les morts-vivants")).toEqual({ calcination: false });
    expect(renvoiDemande("je renvoie les morts-vivants en les calcinant")).toEqual({ calcination: true });
    expect(renvoiDemande("je renvoie la balle")).toBeNull();
    expect(etincelleDemandee("étincelle divine sur Brann pour le soigner")).toBe("heal");
    expect(etincelleDemandee("Étincelle divine radiante sur le zombie")).toBe("radiant");
    expect(etincelleDemandee("étincelle divine nécrotique")).toBe("necrotic");
    expect(etincelleDemandee("étincelle divine sur le zombie")).toBe("degats");
    expect(etincelleDemandee("je frappe le zombie")).toBeNull();
    expect(survivanceDemandee("Je libère Survivance")).toBe(true);
  });
});

describe("nommeDansLaPhrase", () => {
  it("trouve le nom entier, le plus long d'abord, puis un mot du nom", () => {
    const noms = ["Zombie", "Zombie ogre", "Brann le Roux"];
    expect(nommeDansLaPhrase("étincelle divine radiante sur le zombie ogre", noms)).toBe(1);
    expect(nommeDansLaPhrase("je soigne Brann avec une étincelle divine", noms)).toBe(2);
    expect(nommeDansLaPhrase("étincelle divine sur moi", noms)).toBeNull();
  });
});

describe("renvoiInterrompu", () => {
  it("prend fin si le clerc est Neutralisé (ou un état qui l'implique) ou à 0 PV", () => {
    expect(renvoiInterrompu({ conditions: [] })).toBe(false);
    expect(renvoiInterrompu({ conditions: ["stunned"] })).toBe(true);
    expect(renvoiInterrompu({ conditions: [], mort: true })).toBe(true);
  });
});

describe("Incantation puissante, seulement les sorts mineurs de clerc", () => {
  it("rollBonus compte la Sagesse pour Flamme sacrée, pas pour un sort mineur d'une autre liste", () => {
    const fiche = { rollModifiers: [{ target: "damage.spell.cantrip.cleric", op: "add" as const, value: 4, source: "feature:cleric-blessed-strikes", label: "Incantation puissante", layer: 5 as const }] };
    expect(rollBonus(fiche, { roll: "damage", kind: "spell", cantrip: true, lists: ["cleric"] }).value).toBe(4);
    expect(rollBonus(fiche, { roll: "damage", kind: "spell", cantrip: true, lists: ["wizard", "sorcerer"] }).value).toBe(0);
    expect(rollBonus(fiche, { roll: "damage", kind: "spell", lists: ["cleric"] }).value).toBe(0);
  });
});
