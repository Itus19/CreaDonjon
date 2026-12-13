import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { validateBlockData } from "../schemas/rule-blocks/blocks";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { zModifier, type Modifier } from "../schemas/rule-blocks/primitives";
import { resolveChoices, type ChoiceSource } from "./choices";
import { conditionVaut, figerAptitudes, jetEnSituation } from "./situation";
import { applyRollOperations, eligibleReactions, EMPTY_TURN_USAGE, varianteSelonLesDegats, type PendingRoll } from "./rollWindow";
import { instantiateDurableEffect } from "./durableEffects";
import { advantageFromMarkers, expiredMasteryMarkers } from "./weaponMastery";
import { EMPTY_TURN_BUDGET } from "./turnBudget";
import { lancerSansEmplacement } from "./magicien";
import { depenserGeste } from "./tourSolo";
import {
  briseurDeHordesPermis,
  cibleDeLaProieSuperieure,
  concentrationTenueSousLesCoups,
  depenserBriseurDeHordes,
  marqueDefenseMultiattaque,
  poserDefenseMultiattaque,
  savoirDuChasseur,
} from "./rodeur";
import type { ChoiceGrant } from "../schemas/rule-blocks/choices";
import type { Rng } from "../dice/rng";

/**
 * V4-173 — le rôdeur complet : les règles saisies à la main se lisent comme le
 * moteur les lira après l'import, et font ce que dit le SRD 5.2.1.
 */

const lire = (fichier: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${fichier}`), "utf-8")) as Record<string, Record<string, unknown>>;
const PLAYABLE = lire("playable-2024.json");
const MODIFIERS = lire("modifiers-2024.json");
const CHOICES = lire("choices-2024.json");
const GRANTED = lire("granted-spells-2024.json");

const bloc = (cle: string) => zActivationBlockData.parse((PLAYABLE[cle] as { activation: unknown }).activation);
const modificateurs = (cle: string) => (MODIFIERS[cle]!.modifiers as unknown[]).map((m) => zModifier.parse(m));
const choix = (cle: string) => validateBlockData("choices", { grants: CHOICES[cle]!.grants }) as { grants: ChoiceGrant[] };
const source = (cle: string): ChoiceSource => ({ key: cle, label: cle, layer: 3, grants: choix(cle).grants, classKey: "ranger" });
const des = (...valeurs: number[]): Rng => {
  let i = 0;
  return { nextInt: () => valeurs[i++] ?? 0 };
};
const degats = (p: Partial<PendingRoll> = {}): PendingRoll => ({
  kind: "damage",
  roller: "ilyane",
  target: "loup",
  natural: null,
  total: 7,
  critRange: 20,
  ac: null,
  dc: null,
  acBonus: 0,
  damage: { base: 7, multiplier: 1 },
  weaponProperties: ["ranged"],
  ...p,
});
const MARQUE = { op: "target_bears_effect", key: "hunters-mark" } as const;

describe("les fiches du rôdeur se lisent", () => {
  it("Ennemi juré : Marque du chasseur toujours préparée, lancers gratuits lus dans la colonne de la classe", () => {
    const [marque] = GRANTED["ranger-favored-enemy"]!.spells as { key: string; always_prepared: boolean; free_cast: unknown }[];
    expect(marque).toEqual({ key: "hunters-mark", always_prepared: true, free_cast: { uses: { column: "class_specific_favored_enemies" }, refresh: "long_rest" } });
    // La fiche calculée remplace la colonne par le nombre (2 au niveau 1) : deux lancers, puis l'emplacement.
    const accorde = { key: "hunters-mark", freeCast: { uses: 2, refresh: "long_rest" as const } };
    const lancer = (utilises: number) => lancerSansEmplacement({ accorde, utilises, niveauDuSort: 1, niveauEmplacement: 1, emplacementDemande: false, maitrise: 2 });
    expect(lancer(1)).toEqual({ gratuit: true, ressource: "free-cast:hunters-mark" });
    expect(lancer(2).gratuit).toBe(false);
  });

  it("Fin explorateur : une Expertise et deux langues ; Expertise (9) : deux de plus", () => {
    const r = resolveChoices({ sources: [source("ranger-deft-explorer"), source("ranger-expertise")], choices: { "ranger-deft-explorer.expertise": ["survival"], "ranger-deft-explorer.languages": ["elvish", "sylvan"], "ranger-expertise.skills": ["perception", "stealth"] }, characterLevel: 9, classLevels: { ranger: 9 } });
    const cibles = r.features.flatMap((f) => f.modifiers.map((m) => `${m.op}:${m.target}`));
    expect(cibles).toEqual(expect.arrayContaining(["expertise:skill.survival", "expertise:skill.perception", "expertise:skill.stealth"]));
  });

  it("Style de combat : un don, ou Combattant druidique (deux sorts mineurs de druide)", () => {
    const r = resolveChoices({ sources: [source("ranger-fighting-style")], choices: { "ranger-fighting-style.style": ["druidic-warrior"], "ranger-fighting-style.style.druidic-warrior.cantrips": ["guidance", "starry-wisp"] }, characterLevel: 2, classLevels: { ranger: 2 } });
    expect(r.features.flatMap((f) => f.spells ?? []).map((s) => s.key)).toEqual(["guidance", "starry-wisp"]);
  });

  it("Arpenteur : +3 m hors armure lourde, escalade et nage égales à la Vitesse", () => {
    expect(modificateurs("ranger-roving").map((m) => `${m.target}:${m.op}`)).toEqual(["speed:add", "speed.climb:min", "speed.swim:min"]);
    expect(modificateurs("ranger-roving")[0]!.when).toEqual({ armor: ["none", "light", "medium"] });
  });

  it("Infatigable : action Magie, 1d8 + Sagesse PV temporaires, Sagesse fois par repos long ; l'Épuisement au repos court", () => {
    const b = bloc("ranger-tireless");
    expect(b.activations[0]!.cost.action).toBe("magic");
    expect(b.activations[0]!.effects[0]).toMatchObject({ action: "temp_hp", who: "self" });
    expect(modificateurs("ranger-tireless")).toEqual([{ target: "short_rest.exhaustion", op: "set", value: 1 }]);
  });

  it("Voile de la nature : action Bonus, Invisible jusqu'à la fin de son tour suivant", () => {
    const b = bloc("ranger-natures-veil");
    expect(b.activations[0]!.cost.action).toBe("bonus");
    const voile = instantiateDurableEffect(b.durable_effects[0]!, { activationId: "natures-veil", bearer: "ilyane", source: "ilyane", locale: "fr", round: 1, currentTurn: "ilyane" });
    expect(voile.conditions).toEqual(["invisible"]);
    expect(voile.untilTurnEnd).toEqual({ actor: "ilyane", left: 2 });
  });

  it("Sens sauvages : Vision aveugle 9 m ; Chasseur implacable : la Concentration sur la Marque tient", () => {
    expect(modificateurs("ranger-feral-senses")).toEqual([{ target: "sense.blindsight", op: "min", value: 9 }]);
    expect(modificateurs("ranger-relentless-hunter")).toEqual([{ target: "concentration_kept.hunters-mark", op: "set", value: 1 }]);
    expect(concentrationTenueSousLesCoups({ sortTenu: "hunters-mark", protegees: ["hunters-mark"] })).toBe(true);
    expect(concentrationTenueSousLesCoups({ sortTenu: "bless", protegees: ["hunters-mark"] })).toBe(false);
  });
});

describe("la Marque du chasseur au fil des niveaux", () => {
  const marque = bloc("hunters-mark").durable_effects.find((d) => d.id === "hunters-mark-hunter")!;
  const desDeLaMarque = (aptitudes: string[]) =>
    marque.modifiers
      .flatMap((m): Modifier[] => {
        if (!m.if) return [m];
        const reste = figerAptitudes(m.if, aptitudes);
        return reste === false ? [] : [reste === true ? { ...m, if: undefined } : { ...m, if: reste }];
      })
      .filter((m) => m.target === "damage" && (!m.if || conditionVaut(m.if, { situations: [], marques: ["hunters-mark"] })))
      .map((m) => (typeof m.value === "object" && m.value.op === "dice" ? m.value.faces : null));

  it("un d6 de force contre la proie ; un d10 avec Tueur implacable (Rôdeur 20)", () => {
    expect(desDeLaMarque([])).toEqual([6]);
    expect(desDeLaMarque(["ranger-foe-slayer"])).toEqual([10]);
  });

  it("un PNJ qui porte la Marque (sans fiche, `has_feature` non figé) garde le d6", () => {
    const vrais = marque.modifiers.filter((m) => m.target === "damage" && m.if && conditionVaut(m.if, { situations: [], marques: ["hunters-mark"] }));
    expect(vrais.map((m) => (typeof m.value === "object" && m.value.op === "dice" ? m.value.faces : null))).toEqual([6]);
  });

  it("Chasseur précis (17) : l'Avantage à l'attaque contre la proie, pas contre une autre", () => {
    const mods = modificateurs("ranger-precise-hunter");
    expect(jetEnSituation(mods, ["attack", "attack.weapon"], { situations: [], marques: ["hunters-mark"] }).avantage).toBe("advantage");
    expect(jetEnSituation(mods, ["attack", "attack.weapon"], { situations: [], marques: [] }).avantage).toBe("normal");
  });

  it("chercher ou pister (ex-V4-141) : l'Avantage en Perception et en Survie contre la proie seulement", () => {
    const mods = marque.modifiers.filter((m) => m.target.startsWith("skill."));
    expect(jetEnSituation(mods, ["skill.survival", "check.wis"], { situations: [], marques: ["hunters-mark"] }).avantage).toBe("advantage");
    expect(jetEnSituation(mods, ["skill.perception", "check.wis"], { situations: [], marques: [] }).avantage).toBe("normal");
  });

  it("figer les aptitudes : `and`, `or`, `not` se simplifient", () => {
    expect(figerAptitudes({ op: "has_feature", key: "x" }, ["x"])).toBe(true);
    expect(figerAptitudes({ op: "and", args: [MARQUE, { op: "has_feature", key: "x" }] }, [])).toBe(false);
    expect(figerAptitudes({ op: "and", args: [MARQUE, { op: "has_feature", key: "x" }] }, ["x"])).toEqual(MARQUE);
    expect(figerAptitudes({ op: "or", args: [MARQUE, { op: "has_feature", key: "x" }] }, ["x"])).toBe(true);
    expect(figerAptitudes({ op: "not", args: [MARQUE] }, [])).toEqual({ op: "not", args: [MARQUE] });
  });
});

describe("le Chasseur", () => {
  const goutDuSang = bloc("hunter-hunters-prey").activations[0]!;
  const candidat = (activation = goutDuSang) => ({ actorId: "ilyane", ruleKey: "hunter-hunters-prey", activation, resources: [], used: {}, usage: EMPTY_TURN_USAGE, ownTurnIndex: 0 });
  const ctx = (avecOption: boolean) => ({ actors: { ilyane: { conditions: [], features: avecOption ? ["choice:hunter-hunters-prey.option=colossus-slayer"] : [], numbers: {} } } });

  it("Goût du sang : 1d8 d'office une fois par tour contre une cible blessée, à l'arme, avec l'option", () => {
    const voir = (roll: PendingRoll, option = true) => eligibleReactions({ roll, candidates: [candidat()], ctx: ctx(option), teams: { ilyane: "a", loup: "b" }, stamp: "1:0", rng: des() });
    expect(voir(degats({ targetWounded: true })).automatic).toHaveLength(1);
    expect(voir(degats({ targetWounded: false })).automatic).toHaveLength(0);
    expect(voir(degats({ targetWounded: true }), false).automatic).toHaveLength(0);
    // Un sort (sans arme) ne le déclenche pas.
    expect(voir(degats({ targetWounded: true, weaponProperties: [] })).automatic).toHaveLength(0);
    const r = applyRollOperations(degats(), [{ actorId: "ilyane", operations: goutDuSang.roll_operations ?? [], numbers: {} }], des(4));
    expect(r.roll.total).toBe(12);
    expect(goutDuSang.limit).toEqual({ per: "turn" });
  });

  it("Briseur de hordes : une attaque de plus sans coût, une fois par tour, contre une autre créature à 1,5 m de la cible initiale", () => {
    const apres = { ...EMPTY_TURN_BUDGET, at: "1:0", action: 0, attacks: 0, derniereCible: "gobelin-1" };
    expect(briseurDeHordesPermis({ aLOption: true, budget: apres, cible: "gobelin-2", distanceM: 1.5 })).toBe(true);
    expect(briseurDeHordesPermis({ aLOption: true, budget: apres, cible: "gobelin-2", distanceM: null })).toBe(true);
    expect(briseurDeHordesPermis({ aLOption: true, budget: apres, cible: "gobelin-2", distanceM: 3 })).toBe(false);
    expect(briseurDeHordesPermis({ aLOption: true, budget: apres, cible: "gobelin-1", distanceM: 0 })).toBe(false);
    expect(briseurDeHordesPermis({ aLOption: false, budget: apres, cible: "gobelin-2", distanceM: 1 })).toBe(false);
    expect(briseurDeHordesPermis({ aLOption: true, budget: { ...apres, derniereCible: undefined }, cible: "gobelin-2", distanceM: 1 })).toBe(false);
    const fait = depenserBriseurDeHordes(apres, "gobelin-2");
    expect(fait).toMatchObject({ action: 0, attacks: 0, hordeBreaker: true, derniereCible: "gobelin-2" });
    expect(briseurDeHordesPermis({ aLOption: true, budget: fait, cible: "gobelin-3", distanceM: 1 })).toBe(false);
  });

  it("Briseur de hordes en solo : le geste d'attaque retient sa cible, et l'attaque en trop se joue gratuitement une fois", () => {
    const debut = { ...EMPTY_TURN_BUDGET, at: "1:0" };
    const horde = (cible: string, distanceM: number | null = null) => ({ kind: "attack" as const, horde: { aLOption: true, cible, distanceM } });
    const un = depenserGeste(debut, horde("gobelin-1"), 1);
    expect(un.over).toBe(false);
    expect(un.budget.derniereCible).toBe("gobelin-1");
    const deux = depenserGeste(un.budget, horde("gobelin-2", 1.5), 1);
    expect(deux).toMatchObject({ over: false, hordeBreaker: true });
    expect(deux.budget.hordeBreaker).toBe(true);
    // Une fois par tour : la suivante dépasse le compte.
    expect(depenserGeste(deux.budget, horde("gobelin-1", 1), 1).over).toBe(true);
    // Trop loin de la cible initiale, ou sans l'option : le compte habituel.
    expect(depenserGeste(un.budget, horde("gobelin-2", 4.5), 1).over).toBe(true);
    expect(depenserGeste(un.budget, { kind: "attack", horde: { aLOption: false, cible: "gobelin-2", distanceM: 1 } }, 1).over).toBe(true);
  });

  it("Cauchemar de la horde : le drapeau sur l'option ; Défense contre les attaques multiples : le Désavantage aux autres attaques de l'assaillant ce tour", () => {
    const options = (choix("hunter-defensive-tactics").grants[0]!.from as { options: { id: string; modifiers?: unknown[] }[] }).options;
    expect(options.find((o) => o.id === "escape-the-horde")!.modifiers).toEqual([{ target: "opportunity_attacks_against.disadvantage", op: "set", value: 1 }]);
    const marque = poserDefenseMultiattaque({ aLOption: true, touche: true, assaillant: "ogre", round: 2, etatsDuRodeur: [] })!;
    expect(marque).toBe(marqueDefenseMultiattaque("ogre", 2));
    expect(poserDefenseMultiattaque({ aLOption: true, touche: false, assaillant: "ogre", round: 2, etatsDuRodeur: [] })).toBeNull();
    expect(poserDefenseMultiattaque({ aLOption: true, touche: true, assaillant: "ogre", round: 2, etatsDuRodeur: [marque] })).toBeNull();
    expect(advantageFromMarkers({ attackerSource: "ogre", attackerConditions: [], targetConditions: [marque], chosen: "normal" }).advantage).toBe("disadvantage");
    expect(advantageFromMarkers({ attackerSource: "gobelin", attackerConditions: [], targetConditions: [marque], chosen: "normal" }).advantage).toBe("normal");
    // La marque tombe à la fin du tour de l'ogre, pas avant.
    expect(expiredMasteryMarkers([marque], { startingSource: null, endingSource: "gobelin", round: 2 })).toEqual([]);
    expect(expiredMasteryMarkers([marque], { startingSource: null, endingSource: "ogre", round: 2 })).toEqual([marque]);
  });

  it("Proie du chasseur supérieure : la créature nommée, sinon l'ennemi vu le plus proche de la proie, à 9 m, une fois par tour", () => {
    const candidats = [
      { id: "loup", distanceM: 0, vue: true, hostile: true, pv: 10 },
      { id: "gobelin", distanceM: 6, vue: true, hostile: true, pv: 5 },
      { id: "orc", distanceM: 3, vue: true, hostile: true, pv: 12 },
      { id: "cache", distanceM: 1, vue: false, hostile: true, pv: 3 },
      { id: "loin", distanceM: 12, vue: true, hostile: true, pv: 3 },
      { id: "ami", distanceM: 1, vue: true, hostile: false, pv: 8 },
    ];
    expect(cibleDeLaProieSuperieure({ dejaCeTour: false, proie: "loup", candidats })).toBe("orc");
    expect(cibleDeLaProieSuperieure({ dejaCeTour: false, proie: "loup", candidats, nommee: "gobelin" })).toBe("gobelin");
    expect(cibleDeLaProieSuperieure({ dejaCeTour: false, proie: "loup", candidats, nommee: "loin" })).toBe("orc");
    expect(cibleDeLaProieSuperieure({ dejaCeTour: true, proie: "loup", candidats })).toBeNull();
  });

  it("Défense de chasseur supérieure : Réaction aux dégâts d'une attaque, ce coup réduit de moitié, la Résistance au type jusqu'à la fin du tour en cours", () => {
    const b = bloc("hunter-superior-hunters-defense");
    const a = b.activations[0]!;
    expect(a.cost.action).toBe("reaction");
    expect(a.variants!.map((v) => v.id)).toContain("fire");
    const feu = b.durable_effects.find((d) => d.id === "superior-hunters-defense-fire")!;
    expect(feu.modifiers).toEqual([{ target: "resist.fire", op: "add", value: 1 }]);
    const pose = instantiateDurableEffect(feu, { activationId: "shd", bearer: "ilyane", source: "ilyane", locale: "fr", round: 2, currentTurn: "ogre" });
    expect(pose.untilTurnEnd).toEqual({ actor: "ogre", left: 1 });
    const r = applyRollOperations(degats({ total: 14, damage: { base: 14, multiplier: 1 } }), [{ actorId: "ilyane", operations: a.roll_operations ?? [], numbers: {} }], des());
    expect(r.roll.total).toBe(7);
    // La variante se choisit d'après le type des dégâts, quel qu'en soit l'auteur.
    expect(varianteSelonLesDegats(a, "fire")).toBe("fire");
    expect(varianteSelonLesDegats(a, "Slashing")).toBe("slashing");
    expect(varianteSelonLesDegats(a, undefined)).toBeNull();
    expect(varianteSelonLesDegats(a, "inconnu")).toBeNull();
  });

  it("Défense de chasseur supérieure : offerte contre tous les dégâts subis, dans leur type ; Esquive instinctive, contre une attaque seulement", () => {
    const defense = bloc("hunter-superior-hunters-defense").activations[0]!;
    const esquive = bloc("rogue-uncanny-dodge").activations[0]!;
    const candidats = [
      { actorId: "ilyane", ruleKey: "hunter-superior-hunters-defense", activation: defense, resources: [], used: {}, usage: EMPTY_TURN_USAGE, ownTurnIndex: 0 },
      { actorId: "ilyane", ruleKey: "rogue-uncanny-dodge", activation: esquive, resources: [], used: {}, usage: EMPTY_TURN_USAGE, ownTurnIndex: 0 },
    ];
    const ctxIlyane = { actors: { ilyane: { conditions: [], features: [], numbers: {} } } };
    const offertes = (roll: PendingRoll) => eligibleReactions({ roll, candidates: candidats, ctx: ctxIlyane, teams: { ilyane: "a", ogre: "b" }, stamp: "1:0", rng: des() }).choices.map((c) => c.ruleKey);
    // Le souffle d'un dragon : des dégâts sans attaque.
    expect(offertes(degats({ roller: "ogre", target: "ilyane", damageType: "fire", fromAttack: false }))).toEqual(["hunter-superior-hunters-defense"]);
    // Le coup de massue d'un ogre : les deux.
    expect(offertes(degats({ roller: "ogre", target: "ilyane", damageType: "bludgeoning" }))).toEqual(expect.arrayContaining(["hunter-superior-hunters-defense", "rogue-uncanny-dodge"]));
    // Un type qu'aucune variante ne couvre : pas de Défense.
    expect(offertes(degats({ roller: "ogre", target: "ilyane", damageType: "inconnu", fromAttack: false }))).toEqual([]);
  });

  it("Savoir du chasseur : ce que la rôdeuse sait de sa proie", () => {
    expect(savoirDuChasseur({ resist: ["cold"], vulnerable: ["fire"], immune: [] }, (t) => ({ cold: "froid", fire: "feu" })[t] ?? t)).toBe("résiste : froid · vulnérable : feu");
    expect(savoirDuChasseur({ resist: [], vulnerable: [], immune: [] })).toBe("aucune immunité, résistance ni vulnérabilité");
  });
});
