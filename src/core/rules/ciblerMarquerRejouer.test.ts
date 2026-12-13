import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { zActivationBlockData, type ActivationBlockData } from "../schemas/rule-blocks/playable";
import { zModifier } from "../schemas/rule-blocks/primitives";
import { zEffectTargets } from "../schemas/rule-blocks/effectVocabulary";
import { planActivation, requirementMet } from "./activation";
import { resolveTypedBonusDice, separerDesTypes } from "./action";
import { activeEffectsForSheet, consumeToken, desEnSituationDuPorteur, effectFromRow, effectToRow, grantedActivations, transfererEffet, withTokenValues, type ActiveDurableEffect } from "./durableEffects";
import { exclureChoisies, filtreDeCible, isValidTarget, type TargetProfile } from "./targetRestriction";
import { conditionVaut, lisLesMarques, marquesDe, passiveEnSituation } from "./situation";
import { protegesFaconneur } from "./magicien";
import { epargnerAllies } from "./npcSpells";
import { characterSheet, resolveDeclaredModifiers, rollBonus, type CharacterBuild, type ResolvedRuleset } from "./sheet";
import { zCondition, type TriggerContext } from "./triggers";
import { advanceTurnSkipping, CLE_PLACEMENT_OBJET, estObjetDeSort, objetDeSortDe, vitesseDeLObjetDeSort } from "./targeting";
import { zEffectRange } from "../schemas/rule-blocks/effectVocabulary";

/**
 * V4-107 — les trois briques du ticket, sur des règles du SRD : B3 le filtre
 * de cible (Immobilisation de personne, Façonneur de sorts, Tueur de colosses),
 * B5 la marque (Marque du chasseur), D7 l'activation qui se rejoue tant que
 * l'effet dure et le transfert d'un effet (Arme spirituelle, Marque du chasseur).
 */

const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
const CIBLES_DES_SORTS = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-targets.json"), "utf-8")) as Record<string, Record<string, { creature_types?: string[]; immune_conditions_block?: string[] }>>;

function bloc(cle: string): ActivationBlockData {
  return zActivationBlockData.parse(PLAYABLE[cle]?.activation);
}

function des(...faces: number[]): Rng {
  let i = 0;
  return {
    nextInt(max: number) {
      if (i >= faces.length) throw new Error("plus de dé prévu dans le test");
      const face = faces[i++]!;
      if (face < 1 || face > max) throw new Error(`face ${face} hors du dé ${max}`);
      return face - 1;
    },
  };
}

const RODEUR = "rodeuse";
const nombres = { level: 5, proficiency: 3, spell_attack_bonus: 6, spell_ability_mod: 3, spell_save_dc: 14 };
function scene(extra: Record<string, { numbers?: Record<string, number> }> = {}): TriggerContext {
  return {
    actors: {
      [RODEUR]: { conditions: [], features: [], numbers: nombres },
      ...Object.fromEntries(Object.entries(extra).map(([id, a]) => [id, { conditions: [], features: [], numbers: a.numbers ?? { ac: 12 } }])),
    },
  };
}
const base = { actorId: RODEUR, resources: [], used: {}, budget: null, currentTurn: RODEUR, round: 1, locale: "fr" };

const humanoide: TargetProfile = { creatureType: "humanoid", conditionImmunities: [] };
const loup: TargetProfile = { creatureType: "beast", conditionImmunities: [], size: "medium" };

describe("B3 — le filtre de cible, une seule fonction", () => {
  it("Immobilisation de personne refuse ce qui n'est pas humanoïde (donnée du SRD), et un humanoïde immunisé à Paralysé", () => {
    const restriction = CIBLES_DES_SORTS.dnd_srd_52?.["hold-person"];
    expect(restriction?.creature_types).toEqual(["humanoid"]);
    expect(isValidTarget({ target: restriction }, humanoide)).toEqual({ ok: true });
    expect(isValidTarget({ target: restriction }, loup)).toEqual({ ok: false, reason: "creature_type_not_allowed", detail: "beast" });
    expect(isValidTarget({ target: restriction }, { creatureType: "humanoid", conditionImmunities: ["paralyzed"] })).toMatchObject({ ok: false, reason: "condition_immunity" });
  });

  it("le même filtre refuse la cible d'une activation, avant le moindre dé", () => {
    const immobiliser: ActivationBlockData = zActivationBlockData.parse({
      activations: [
        {
          id: "hold",
          label: { fr: "Immobilisation" },
          cost: { action: "magic", resources: [] },
          targets: { kind: "creature", filter: { creature_types: ["humanoid"] } },
          effects: [{ action: "saving_throw", who: "target", ability: "wis", dc: { op: "ref", name: "spell_save_dc" }, on_fail: [{ action: "apply_condition", who: "target", key: "paralyzed" }] }],
          variants: null,
        },
      ],
      durable_effects: [],
    });
    const refus = planActivation({ ...base, block: immobiliser, activationId: "hold", targetIds: ["loup"], ctx: scene({ loup: {} }), profiles: { loup }, rng: des() });
    expect(refus).toEqual({ ok: false, reason: "target_filtered", detail: "loup:creature_type_not_allowed" });
    const ok = planActivation({ ...base, block: immobiliser, activationId: "hold", targetIds: ["bandit"], ctx: scene({ bandit: { numbers: { "save.wis": 0 } } }), profiles: { bandit: humanoide }, rng: des(3) });
    expect(ok.ok).toBe(true);
    // Sans profil (saisie libre du MJ) : on ne refuse pas sans savoir.
    expect(planActivation({ ...base, block: immobiliser, activationId: "hold", targetIds: ["inconnu"], ctx: scene({ inconnu: { numbers: { "save.wis": 0 } } }), profiles: {}, rng: des(3) }).ok).toBe(true);
  });

  it("dans une zone, le filtre trie qui est touché au lieu de refuser", () => {
    const esprits: ActivationBlockData = zActivationBlockData.parse({
      activations: [
        {
          id: "zone",
          label: { fr: "Zone" },
          cost: { action: "magic", resources: [] },
          targets: { kind: "area", area: { shape: "sphere", size: 3, origin: "self" }, filter: { exclude_creature_types: ["construct"] } },
          effects: [{ action: "deal_damage", who: "target", amount: { op: "num", value: 4 } }],
          variants: null,
        },
      ],
      durable_effects: [],
    });
    const r = planActivation({ ...base, block: esprits, activationId: "zone", targetIds: ["golem", "bandit"], ctx: scene({ golem: {}, bandit: {} }), profiles: { golem: { creatureType: "construct", conditionImmunities: [] }, bandit: humanoide }, rng: des() });
    if (!r.ok) throw new Error(r.reason);
    expect(r.plan.effects.map((e) => ("who" in e ? e.who : null))).toEqual(["bandit"]);
  });

  it("taille maximale, « blessée », « a une tête », état porté ; un fait inconnu laisse passer", () => {
    expect(filtreDeCible({ max_size: "large" }, { ...loup, size: "huge" })).toEqual({ ok: false, reason: "size_too_large", detail: "huge" });
    expect(filtreDeCible({ max_size: "large" }, { ...loup, size: "large" })).toEqual({ ok: true });
    expect(filtreDeCible({ max_size: "large" }, { ...loup, size: null })).toEqual({ ok: true });
    expect(filtreDeCible({ wounded: true }, { ...loup, hp: { current: 11, max: 11 } })).toMatchObject({ ok: false, reason: "not_wounded" });
    expect(filtreDeCible({ wounded: true }, { ...loup, hp: { current: 4, max: 11 } })).toEqual({ ok: true });
    expect(filtreDeCible({ has_head: true }, { ...loup, hasHead: false })).toMatchObject({ ok: false, reason: "no_head" });
    expect(filtreDeCible({ has_head: true }, loup)).toEqual({ ok: true });
    expect(filtreDeCible({ conditions: ["charmed"] }, { ...humanoide, conditions: ["Charmé"] })).toEqual({ ok: true });
    expect(filtreDeCible({ conditions: ["charmed"] }, { ...humanoide, conditions: [] })).toMatchObject({ ok: false, reason: "condition_missing" });
  });

  it("le schéma du filtre est fermé dans ses valeurs (une taille inconnue est refusée)", () => {
    expect(zEffectTargets.safeParse({ kind: "creature", filter: { max_size: "enorme" } }).success).toBe(false);
    expect(zEffectTargets.safeParse({ kind: "creature", filter: { max_size: "large", wounded: true } }).success).toBe(true);
  });

  it("Façonneur de sorts : on épargne au plus 1 + le niveau du sort, parmi les créatures prises dans la zone", () => {
    expect(exclureChoisies(["a", "b", "c", "d"], ["b", "x", "c", "d"], 2)).toEqual({ gardees: ["a", "d"], epargnees: ["b", "c"] });
    // Les deux lectures du Façonneur passent par la même exclusion.
    expect(protegesFaconneur({ actif: true, ecole: "evocation", niveauDuSort: 1, choisies: ["b", "c", "d"] })).toEqual(["b", "c"]);
    expect(epargnerAllies({ cibles: ["a", "b", "c"], allies: new Set(["b", "c"]), sculpte: true, ecole: "Évocation", niveau: 0 })).toEqual(["b"]);
  });

  it("Tueur de colosses (Proie du chasseur) : la situation « cible blessée » se lit au jet", () => {
    const tueur = zModifier.parse({ target: "damage", op: "add", value: { op: "dice", count: 1, faces: 8 }, if: { op: "situation", key: "target_wounded" } });
    expect(conditionVaut(tueur.if!, { situations: ["target_wounded"] })).toBe(true);
    expect(conditionVaut(tueur.if!, { situations: [] })).toBe(false);
  });
});

/** La rôdeuse lance Marque du chasseur sur le gobelin : l'effet sur la cible, l'effet du chasseur sur elle (concentration). */
function marquer(cible = "gobelin"): ActiveDurableEffect[] {
  const r = planActivation({ ...base, block: bloc("hunters-mark"), activationId: "hunters-mark", targetIds: [cible], ctx: scene({ [cible]: {} }), slotLevel: 1, rng: des() });
  if (!r.ok) throw new Error(r.reason);
  return r.plan.applied.map((e) => ({ ...e, ruleKey: "hunters-mark" }));
}

/** La fiche calculée de la rôdeuse, avec les effets qu'elle porte (couche 7). */
function ficheDe(effets: readonly ActiveDurableEffect[], porteur: string) {
  const rs: ResolvedRuleset = { classes: { ranger: { key: "ranger", label: "Rôdeur", hitDie: 10, savingThrowProficiencies: ["str", "dex"] } }, features: {} };
  const build: CharacterBuild = { species: "human", classes: [{ key: "ranger", level: 5 }], abilities: { assigned: { str: 10, dex: 16, con: 14, int: 10, wis: 14, cha: 8 } }, featureKeys: [] };
  return characterSheet(build, rs, [], activeEffectsForSheet(effets, porteur));
}

describe("B5 — la marque : Marque du chasseur", () => {
  it("se pose : la marque sur la cible, le d6 en plus sur la rôdeuse, tous deux tenus par sa concentration", () => {
    const effets = marquer();
    expect(effets.map((e) => [e.effectId, e.bearer, e.source, e.concentration])).toEqual([
      ["hunters-mark", "gobelin", RODEUR, true],
      ["hunters-mark-hunter", RODEUR, RODEUR, true],
    ]);
  });

  it("ajoute 1d6 aux dégâts contre la cible marquée, et contre elle seulement", () => {
    const effets = marquer();
    const fiche = ficheDe(effets, RODEUR);
    expect(lisLesMarques(fiche.situationalModifiers)).toBe(true);
    const surLeGobelin = marquesDe(effets.filter((e) => e.bearer === "gobelin"), RODEUR);
    expect(surLeGobelin).toEqual({ marques: ["hunters-mark"], situations: ["target_marked_by_self"] });
    const contreLeGobelin = rollBonus(fiche, { roll: "damage", kind: "weapon", faits: { situations: surLeGobelin.situations, marques: surLeGobelin.marques } });
    expect(contreLeGobelin.dice).toEqual([expect.objectContaining({ count: 1, faces: 6, damageType: "force" })]);
    const contreUnAutre = rollBonus(fiche, { roll: "damage", kind: "weapon", faits: { situations: [], marques: [] } });
    expect(contreUnAutre.dice).toEqual([]);
    // Un sort aussi : « chaque fois que vous la touchez avec un jet d'attaque ».
    expect(rollBonus(fiche, { roll: "damage", kind: "spell", faits: { situations: [], marques: ["hunters-mark"] } }).dice).toHaveLength(1);
  });

  it("une marque posée par une autre ne compte pas", () => {
    const effets = marquer();
    expect(marquesDe(effets.filter((e) => e.bearer === "gobelin"), "autre").marques).toEqual([]);
  });

  it("un déclencheur ou un prérequis lit la marque (`bears_effect`), « self » lié à celui qui agit", () => {
    const condition = zCondition.parse({ op: "bears_effect", who: "gobelin", key: "hunters-mark", from: "self" });
    const ctx: TriggerContext = {
      actors: { ...scene({ gobelin: {} }).actors, gobelin: { conditions: [], features: [], numbers: {}, marks: [{ effect: "hunters-mark", source: RODEUR }] } },
    };
    expect(requirementMet({ requires: condition }, ctx, RODEUR, des())).toBe(true);
    expect(requirementMet({ requires: condition }, ctx, "autre", des())).toBe(false);
  });

  it("la forme stockée garde le jeton sans limite", () => {
    const chasseur = marquer()[1]!;
    const ligne = effectToRow(chasseur, "hunters-mark");
    const relu = effectFromRow({ id: "x", label: ligne.label, source_key: "hunters-mark", modifiers: ligne.modifiers, duration: ligne.duration, payload: ligne.payload }, RODEUR);
    expect(relu?.tokenUnlimited).toBe(true);
    // V4-173 : le d6, sauf avec Tueur implacable (le d10, au modificateur suivant).
    expect(relu?.modifiers[0]?.if).toEqual({ op: "and", args: [{ op: "target_bears_effect", key: "hunters-mark" }, { op: "not", args: [{ op: "has_feature", key: "ranger-foe-slayer" }] }] });
    expect(relu?.modifiers[1]?.if).toEqual({ op: "and", args: [{ op: "target_bears_effect", key: "hunters-mark" }, { op: "has_feature", key: "ranger-foe-slayer" }] });
  });
});

describe("D7 — se rejouer tant que l'effet dure, et déplacer un effet", () => {
  it("Marque du chasseur se déplace quand la cible tombe, pas avant", () => {
    const effets = marquer();
    const debout = transfererEffet(effets, { effectId: "hunters-mark", source: RODEUR, to: "orc", whenBearer: "down", bearerDown: () => false });
    expect(debout).toEqual({ ok: false, reason: "bearer_standing" });
    const tombe = transfererEffet(effets, { effectId: "hunters-mark", source: RODEUR, to: "orc", whenBearer: "down", bearerDown: (id) => id === "gobelin" });
    if (!tombe.ok) throw new Error(tombe.reason);
    expect(tombe.from).toBe("gobelin");
    expect(tombe.moved).toMatchObject({ effectId: "hunters-mark", bearer: "orc", source: RODEUR, remainingRounds: 600, concentration: true });
    expect(tombe.kept.filter((e) => e.effectId === "hunters-mark").map((e) => e.bearer)).toEqual(["orc"]);
    // Une marque que la rôdeuse n'a pas posée ne se déplace pas.
    expect(transfererEffet(effets, { effectId: "hunters-mark", source: "autre", to: "orc", whenBearer: "any", bearerDown: () => true })).toEqual({ ok: false, reason: "no_effect" });
  });

  it("l'activation « déplacer la marque » est accordée par le jeton sans limite, et le reste après usage", () => {
    const effets = marquer();
    const accordees = grantedActivations(effets, RODEUR);
    expect(accordees.map((a) => [a.ruleKey, a.activationId])).toEqual([["hunters-mark", "hunters-mark-move"]]);
    const r = planActivation({ ...base, block: bloc("hunters-mark"), activationId: "hunters-mark-move", targetIds: ["orc"], ctx: scene({ orc: {} }), rng: des() });
    if (!r.ok) throw new Error(r.reason);
    expect(r.plan.effects).toEqual([{ action: "transfer_effect", who: "orc", effect: "hunters-mark", when_bearer: "down" }]);
    const apres = consumeToken(effets, { instanceId: accordees[0]!.instanceId, by: RODEUR });
    if (!apres.ok) throw new Error(apres.reason);
    expect(apres.expired).toEqual([]);
    expect(grantedActivations(apres.kept, RODEUR)).toHaveLength(1);
  });

  it("Arme spirituelle : attaque au lancer, puis se rejoue en action Bonus à chaque tour tant qu'elle dure", () => {
    const sort = bloc("spiritual-weapon");
    // Lancée au niveau 3 : 2d8 + 3. Le d20 (15) touche la CA 12, puis 4 et 5 aux d8.
    const lancer = planActivation({ ...base, block: sort, activationId: "spiritual-weapon", targetIds: ["gobelin"], ctx: scene({ gobelin: {} }), slotLevel: 3, rng: des(15, 4, 5) });
    if (!lancer.ok) throw new Error(lancer.reason);
    expect(lancer.plan.effects.find((e) => e.action === "deal_damage")).toMatchObject({ who: "gobelin", amount: 12, damage_type: "force" });
    let effets: ActiveDurableEffect[] = lancer.plan.applied.map((e) => ({ ...e, ruleKey: "spiritual-weapon" }));
    expect(effets[0]).toMatchObject({ effectId: "spiritual-weapon", bearer: RODEUR, concentration: true, tokenUnlimited: true, tokenValues: { dice: 2 } });

    for (const tour of [1, 2, 3]) {
      const [jeton] = grantedActivations(effets, RODEUR);
      expect(jeton?.activationId).toBe("spiritual-weapon-strike");
      const ctx: TriggerContext = { actors: { ...scene({ gobelin: {} }).actors, [RODEUR]: { conditions: [], features: [], numbers: withTokenValues(nombres, jeton!.values) } } };
      const frappe = planActivation({ ...base, block: sort, activationId: "spiritual-weapon-strike", targetIds: ["gobelin"], ctx, budget: { action: 1, bonus: 1, reaction: 1, free: 1, movement: 9 }, rng: des(18, 1, 2) });
      if (!frappe.ok) throw new Error(`tour ${tour} : ${frappe.reason}`);
      expect(frappe.plan.budget?.bonus).toBe(0);
      expect(frappe.plan.effects.find((e) => e.action === "deal_damage")).toMatchObject({ amount: 6 });
      const usage = consumeToken(effets, { instanceId: jeton!.instanceId, by: RODEUR });
      if (!usage.ok) throw new Error(usage.reason);
      effets = usage.kept;
    }
  });

  it("le jeton à usages comptés s'épuise toujours (Inspiration bardique)", () => {
    const de = { ...marquer()[1]!, tokenUnlimited: undefined, tokenUsesLeft: 1 };
    const r = consumeToken([de], { instanceId: de.instanceId, by: RODEUR });
    expect(r.ok && r.expired.length).toBe(1);
  });
});

describe("les modificateurs déclarés gardent leur condition de marque", () => {
  it("resolveDeclaredModifiers garde le `if`", () => {
    const [m] = resolveDeclaredModifiers([zModifier.parse({ target: "damage", op: "add", value: 2, if: { op: "target_bears_effect", key: "hex" } })], "effect:x", "Maléfice", 7);
    expect(m?.if).toEqual({ op: "target_bears_effect", key: "hex" });
  });
});

describe("les dégâts en plus d'un autre type (Marque du chasseur : force)", () => {
  const d6Force = { count: 1, faces: 6, label: "Marque du chasseur", source: "effect:x", damageType: "force" };
  const d4 = { count: 1, faces: 4, label: "Bénédiction", source: "effect:y" };

  it("un dé sans type ou du type du jet reste avec le jet ; un autre type se lance à part", () => {
    expect(separerDesTypes([d6Force, d4], "slashing")).toEqual({ avecLeJet: [d4], aPart: [d6Force] });
    expect(separerDesTypes([d6Force], "Force")).toEqual({ avecLeJet: [d6Force], aPart: [] });
  });

  it("lancé par le serveur, un total par type, doublé au critique", () => {
    expect(resolveTypedBonusDice([d6Force], false, des(4)).map((p) => [p.damageType, p.roll.total])).toEqual([["force", 4]]);
    expect(resolveTypedBonusDice([d6Force], true, des(4, 6)).map((p) => [p.damageType, p.roll.total])).toEqual([["force", 10]]);
  });

  it("le schéma refuse un type de dégâts hors d'une cible de dégâts", () => {
    expect(zModifier.safeParse({ target: "damage", op: "add", value: 1, damage_type: "force" }).success).toBe(true);
    expect(zModifier.safeParse({ target: "attack", op: "add", value: 1, damage_type: "force" }).success).toBe(false);
  });
});


describe("l'Arme spirituelle sur le plan : un objet de sort, pas une créature", () => {
  const lanceur = { id: "l1", summoned_by: null, rule_key: null, source_rule_key: null };
  const arme = { id: "a1", summoned_by: "l1", rule_key: "spiritual-weapon", source_rule_key: "spiritual-weapon" };
  const dragon = { id: "d1", summoned_by: "l1", rule_key: "draconic-spirit", source_rule_key: "summon-dragon" };

  it("se reconnaît à la ligne : le sort s'est convoqué lui-même", () => {
    expect(estObjetDeSort(arme)).toBe(true);
    expect(estObjetDeSort(dragon)).toBe(false);
    expect(estObjetDeSort(lanceur)).toBe(false);
    expect(objetDeSortDe([lanceur, dragon, arme], "l1", "spiritual-weapon")?.id).toBe("a1");
    expect(objetDeSortDe([lanceur, dragon, arme], "autre", "spiritual-weapon")).toBeNull();
  });

  it("n'a pas de tour : le passage de tour la saute", () => {
    // Ordre : lanceur (0), arme (1), gobelin (2). Du tour du lanceur, on passe au gobelin.
    const hors = [false, true, false];
    expect(advanceTurnSkipping({ round: 1, turnIndex: 0 }, hors)).toEqual({ round: 1, turnIndex: 2 });
  });

  it("le sort la pose au lancer (une seule à la fois) et la frappe se mesure depuis elle, à 1,50 m", () => {
    const sort = bloc("spiritual-weapon");
    const lancer = sort.activations.find((a) => a.id === "spiritual-weapon")!;
    expect(lancer.effects).toContainEqual({ action: "summon", who: "self", creature: "spiritual-weapon", replaces: true });
    const frappe = sort.activations.find((a) => a.id === "spiritual-weapon-strike")!;
    expect(frappe.targets.range).toEqual({ value: 1.5, unit: "m", from: "spell_object" });
    expect(zEffectRange.safeParse({ value: 1.5, unit: "m", from: "ailleurs" }).success).toBe(false);
  });

  it("se pose à 18 m au plus au tour du lancer, puis parcourt 6 m par tour du lanceur", () => {
    const once = { [CLE_PLACEMENT_OBJET]: "2:0" };
    expect(vitesseDeLObjetDeSort("spiritual-weapon", once, "2:0")).toBe(18);
    expect(vitesseDeLObjetDeSort("spiritual-weapon", once, "3:0")).toBe(6);
    expect(vitesseDeLObjetDeSort("spiritual-weapon", {}, "3:0")).toBe(6);
    expect(vitesseDeLObjetDeSort("autre-sort", once, "2:0")).toBeNull();
  });
});

describe("la marque lue pour un PNJ qui frappe (sans fiche de personnage)", () => {
  it("le PNJ qui porte la Marque gagne 1d6 de force contre sa proie, et rien contre une autre cible", () => {
    // Le PNJ « participant:p1 » a lancé la Marque sur le gobelin : mêmes effets, avec son porteur et sa source.
    const effets = marquer().map((e) => ({ ...e, bearer: e.bearer === RODEUR ? "participant:p1" : e.bearer, source: "participant:p1" }));
    const proie = marquesDe(effets.filter((e) => e.bearer === "gobelin"), "participant:p1");
    const des = desEnSituationDuPorteur(effets, "participant:p1", { situations: proie.situations, marques: proie.marques }, "weapon");
    expect(des).toEqual([expect.objectContaining({ count: 1, faces: 6, damageType: "force" })]);
    const autre = marquesDe([], "participant:p1");
    expect(desEnSituationDuPorteur(effets, "participant:p1", { situations: autre.situations, marques: autre.marques }, "weapon")).toEqual([]);
  });
});

describe("Marque du chasseur : trouver la proie, et la durée selon l'emplacement", () => {
  it("la Perception passive gagne +5 contre la proie seulement (avantage), sans compter deux fois", () => {
    const effets = marquer();
    const fiche = ficheDe(effets, RODEUR);
    const passive = fiche.passives.perception;
    const proie = marquesDe(effets.filter((e) => e.bearer === "gobelin"), RODEUR);
    expect(passiveEnSituation(passive, fiche.situationalModifiers, "perception", "wis", { situations: proie.situations, marques: proie.marques })).toBe(passive.value + 5);
    const autre = marquesDe([], RODEUR);
    expect(passiveEnSituation(passive, fiche.situationalModifiers, "perception", "wis", { situations: autre.situations, marques: autre.marques })).toBe(passive.value);
    expect(passiveEnSituation({ value: 17, rollState: "advantage" }, fiche.situationalModifiers, "perception", "wis", { situations: proie.situations, marques: proie.marques })).toBe(17);
  });

  it("la Concentration dure 1 h, 8 h avec un emplacement du 3e ou 4e niveau, 24 h à partir du 5e", () => {
    const duree = (niveau: number) => {
      const r = planActivation({ ...base, block: bloc("hunters-mark"), activationId: "hunters-mark", targetIds: ["gobelin"], ctx: scene({ gobelin: {} }), slotLevel: niveau, rng: des() });
      if (!r.ok) throw new Error(r.reason);
      return r.plan.applied.map((e) => e.remainingRounds);
    };
    expect(duree(1)).toEqual([600, 600]);
    expect(duree(3)).toEqual([4800, 4800]);
    expect(duree(4)).toEqual([4800, 4800]);
    expect(duree(5)).toEqual([14400, 14400]);
  });
});

