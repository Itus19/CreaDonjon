import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { validateBlockData } from "../schemas/rule-blocks/blocks";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { resolveChoices, type ChoiceSource } from "./choices";
import { clesDesAptitudes, resolveChoiceTarget } from "./sheet";
import { initiativeUtile } from "./reactionsAuxEvenements";
import { applyRollOperations, eligibleReactions, EMPTY_TURN_USAGE, type PendingRoll } from "./rollWindow";
import { instantiateDurableEffect, expireEffects } from "./durableEffects";
import { freeCastKey, freeCastTrackers, lancerSansEmplacement } from "./magicien";
import { archidruide, EFFETS_QUI_TOMBENT_SI_NEUTRALISE, formeSauvageInterrompue, porteeDuSortMineur } from "./druide";
import { clesDesTypesDeDegats, resoudreAttaquePnj } from "./npcRolls";
import { degatsParPartsSelonLesDefenses, degatsSelonLesDefenses } from "./turn";
import { ageDuCorps, tirerLesMorts } from "./annees";
import { figerZone, modificateursDesZones, zonesPosees } from "./zones";
import { ABRI_PARTIEL, abriDesModificateurs } from "./abri";
import { DEPLACEMENT_DES_OBJETS_DE_SORT } from "./targeting";
import type { ChoiceGrant } from "../schemas/rule-blocks/choices";
import type { Rng } from "../dice/rng";

/**
 * V4-167 — le druide complet : les règles saisies à la main se lisent comme le
 * moteur les lira après l'import (`ingest-srd.ts`), et font ce que dit le SRD 5.2.1.
 */

const lire = (fichier: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${fichier}`), "utf-8")) as Record<string, Record<string, unknown>>;
const PLAYABLE = lire("playable-2024.json");
const MODIFIERS = lire("modifiers-2024.json");
const CHOICES = lire("choices-2024.json");
const GRANTED = lire("granted-spells-2024.json");

const bloc = (cle: string) => zActivationBlockData.parse((PLAYABLE[cle] as { activation: unknown }).activation);
const ressources = (cle: string) => (validateBlockData("resources", (PLAYABLE[cle] as { resources: unknown }).resources) as { resources: { key: string; recharge: string }[] }).resources;
const choix = (cle: string) => validateBlockData("choices", { grants: CHOICES[cle]!.grants }) as { grants: ChoiceGrant[] };
const source = (cle: string, classKey = "druid"): ChoiceSource => ({ key: cle, label: cle, layer: 3, grants: choix(cle).grants, classKey });
const des = (...valeurs: number[]): Rng => {
  let i = 0;
  return { nextInt: () => valeurs[i++] ?? 0 };
};
const degats = (p: Partial<PendingRoll> = {}): PendingRoll => ({
  kind: "damage",
  roller: "sylve",
  target: "loup",
  natural: null,
  total: 6,
  critRange: 20,
  ac: null,
  dc: null,
  acBonus: 0,
  damage: { base: 6, multiplier: 1 },
  weaponProperties: ["finesse", "melee"],
  ...p,
});

describe("les fiches du druide se lisent", () => {
  it("Druidique : Communication avec les animaux toujours préparé", () => {
    expect(GRANTED["druid-druidic"]!.spells).toEqual([{ key: "speak-with-animals", always_prepared: true }]);
  });

  it("Ordre primitif : Magicien (un sort mineur de plus, la Sagesse au moins +1 en Arcanes et Nature) ou Gardien (armes de guerre, armure intermédiaire)", () => {
    const magicien = resolveChoices({ sources: [source("druid-primal-order")], choices: { "druid-primal-order.order": ["magician"], "druid-primal-order.order.magician.cantrip": ["shillelagh"] }, characterLevel: 1, classLevels: { druid: 1 } });
    const option = magicien.features.find((f) => f.option === "magician")!;
    expect(option.modifiers.map((m) => m.target)).toEqual(["skill.arcana", "skill.nature"]);
    expect(magicien.features.some((f) => f.spells?.some((s) => s.key === "shillelagh"))).toBe(true);
    const gardien = resolveChoices({ sources: [source("druid-primal-order")], choices: { "druid-primal-order.order": ["warden"] }, characterLevel: 1, classLevels: { druid: 1 } });
    expect(gardien.features.find((f) => f.option === "warden")!.modifiers.map((m) => m.target)).toEqual(["prof.weapon.martial", "prof.armor.medium"]);
  });

  it("Compagnon sauvage : la forme au choix comme Appel de familier, jusqu'au repos LONG seulement", () => {
    const b = bloc("druid-wild-companion");
    for (const v of b.activations[0]!.variants!) expect(v.effects[0]).toMatchObject({ action: "summon", replaces: true, creature_choices: { keys: expect.arrayContaining(["owl", "cat"]) } });
    expect(b.durable_effects[0]!.duration).toEqual({ unit: "until_rest", rest: "long" });
    expect(PLAYABLE["druid-wild-companion"]!.coverage).toEqual({ gaps: [] });
    const familier = instantiateDurableEffect(b.durable_effects[0]!, { activationId: "wild-companion", bearer: "sylve", source: "sylve", locale: "fr", round: null, currentTurn: null });
    expect(familier.untilRest).toBe("long");
    expect(expireEffects([familier], { kind: "rest", rest: "short" }).kept).toHaveLength(1);
    expect(expireEffects([familier], { kind: "rest", rest: "long" }).expired.map((x) => x.reason)).toEqual(["rest"]);
  });

  it("Regain sauvage : un emplacement rend une Forme sauvage s'il n'en reste plus (une fois par tour) ; une Forme sauvage rend un emplacement de niveau 1 (repos long)", () => {
    const [versForme, versEmplacement] = bloc("druid-wild-resurgence").activations;
    expect(versForme!.cost).toEqual({ action: "none", resources: [], slot: { level: 1 } });
    expect(versForme!.limit).toEqual({ per: "turn" });
    expect(JSON.stringify(versForme!.requires)).toContain("resource.wild-shape.left");
    expect(versEmplacement!.cost.resources.map((r) => r.key)).toEqual(["wild-shape", "wild-resurgence"]);
    expect(versEmplacement!.effects[0]).toMatchObject({ action: "restore_resource", key: "spell_slot.1" });
    expect(ressources("druid-wild-resurgence")[0]).toMatchObject({ key: "wild-resurgence", recharge: "long_rest" });
  });

  it("Archidruide : à l'Initiative, une Forme sauvage revient seulement s'il n'en reste aucune ; Magicien de la nature, 2 niveaux d'emplacement par utilisation", () => {
    const [eternelle, magicienDeLaNature] = bloc("druid-archdruid").activations;
    const maxima = [{ key: "wild-shape", max: 4 }];
    expect(initiativeUtile(eternelle!, { "wild-shape": 4 }, maxima)).toBe(true);
    expect(initiativeUtile(eternelle!, { "wild-shape": 3 }, maxima)).toBe(false);
    expect(magicienDeLaNature!.variants!.map((v) => [v.cost!.resources[0]!.amount, (v.effects[0] as { key: string }).key])).toEqual([
      [{ op: "num", value: 1 }, "spell_slot.2"],
      [{ op: "num", value: 2 }, "spell_slot.4"],
      [{ op: "num", value: 3 }, "spell_slot.6"],
      [{ op: "num", value: 4 }, "spell_slot.8"],
    ]);
  });
});

describe("Fureur élémentaire (Druide 7 et 15)", () => {
  const fureur = (option: string) => resolveChoices({ sources: [source("druid-elemental-fury")], choices: { "druid-elemental-fury.fury": [option] }, characterLevel: 7, classLevels: { druid: 7 } });

  it("Incantation puissante : la Sagesse aux dégâts des sorts mineurs", () => {
    expect(fureur("potent-spellcasting").features[0]!.modifiers).toMatchObject([{ target: "damage.spell.cantrip.druid", op: "add" }]);
  });

  it("Attaques primitives : offerte seulement avec l'option, sur une attaque d'arme ou de bête, 1d8 du type choisi ; 2d8 au niveau 15", () => {
    const a = bloc("druid-elemental-fury").activations[0]!;
    const candidat = { actorId: "sylve", ruleKey: "druid-elemental-fury", activation: a, resources: [], used: {}, usage: EMPTY_TURN_USAGE, ownTurnIndex: 0 };
    const pour = (features: string[]) => eligibleReactions({ roll: degats(), candidates: [candidat], ctx: { actors: { sylve: { conditions: [], features, numbers: {} } } }, teams: { sylve: "pj" }, stamp: null, rng: des() }).choices;
    expect(pour([])).toEqual([]);
    expect(pour(clesDesAptitudes(fureur("primal-strike").features)).map((c) => c.ruleKey)).toEqual(["druid-elemental-fury"]);
    expect(a.variants!.map((v) => v.id)).toEqual(["cold", "fire", "lightning", "thunder"]);
    const feu = a.variants!.find((v) => v.id === "fire")!;
    const au7 = applyRollOperations(degats(), [{ actorId: "sylve", operations: feu.roll_operations!, numbers: { "class.level": 7 } }], des(7, 7)).roll;
    expect(au7.total).toBe(6 + 8);
    const au15 = applyRollOperations(degats(), [{ actorId: "sylve", operations: feu.roll_operations!, numbers: { "class.level": 15 } }], des(7, 7)).roll;
    expect(au15.total).toBe(6 + 16);
  });
});

describe("Cercle de la Terre", () => {
  it("Aval de la terre : une Forme sauvage, Sphère de 3 m à 18 m, JS Con, 2d6 nécrotiques (3d6 au 10, 4d6 au 14), puis un soin ouvert par le jeton", () => {
    const b = bloc("land-lands-aid");
    const [aide, soin] = b.activations;
    expect(aide!.cost).toEqual({ action: "magic", resources: [{ key: "wild-shape", amount: { op: "num", value: 1 } }] });
    expect(aide!.targets).toMatchObject({ kind: "area", area: { shape: "sphere", size: 3, origin: "point" }, range: { value: 18 } });
    expect(aide!.effects[0]).toMatchObject({ action: "saving_throw", ability: "con" });
    expect(b.durable_effects[0]!.token).toMatchObject({ grants: soin!.id, uses: 1 });
    expect(soin!.effects[0]).toMatchObject({ action: "heal", who: "target" });
  });

  it("Protégé de dame Nature : immunité au poison ; la Résistance suit le terrain choisi", () => {
    const mods = (validateBlockData("modifiers", { modifiers: MODIFIERS["land-natures-ward"]!.modifiers }) as { modifiers: { target: string }[] }).modifiers;
    expect(mods[0]!.target).toBe("immune_condition.poisoned");
    const t = mods[1]!.target;
    expect(resolveChoiceTarget(t, { "land-circle-of-the-land-spells.land": ["polar"] })).toBe("resist.cold");
    expect(resolveChoiceTarget(t, { "land-circle-of-the-land-spells.land": "arid" })).toBe("resist.fire");
    expect(resolveChoiceTarget(t, { "land-circle-of-the-land-spells.land": ["tropical"] })).toBe("resist.poison");
    expect(resolveChoiceTarget(t, {})).toBeNull();
  });

  it("Ressourcement : un seul lancer gratuit par repos long pour tous les sorts du cercle, à partir du niveau 6", () => {
    const terre = choix("land-circle-of-the-land-spells").grants[0]!;
    if (terre.from.kind !== "option") throw new Error("option attendue");
    const aride = terre.from.options.find((o) => o.id === "arid")!.spells!;
    expect(aride.find((s) => s.key === "fire-bolt")!.free_cast).toBeUndefined();
    const brut = aride.find((s) => s.key === "fireball")!.free_cast!;
    if (typeof brut.uses === "object") throw new Error("nombre attendu");
    const fc = { ...brut, uses: brut.uses };
    expect(fc).toEqual({ uses: 1, refresh: "long_rest", pool: "natural-recovery", from_level: 6 });
    expect(freeCastKey("fireball", fc)).toBe(freeCastKey("blur", fc));
    expect(freeCastTrackers([{ key: "blur", freeCast: fc }, { key: "fireball", freeCast: fc }])).toEqual([{ key: "free-cast:natural-recovery", recharge: "long_rest" }]);
    const lancer = (utilises: number) => lancerSansEmplacement({ accorde: { key: "fireball", freeCast: fc }, utilises, niveauDuSort: 3, niveauEmplacement: 3, emplacementDemande: false, maitrise: 3 });
    expect(lancer(0)).toEqual({ gratuit: true, ressource: "free-cast:natural-recovery" });
    expect(lancer(1).gratuit).toBe(false);
    expect(ressources("land-natural-recovery")[0]).toMatchObject({ key: "natural-recovery-slots", recharge: "long_rest" });
  });
});

describe("Les trois aptitudes partielles comblées (Compléter d'abord, 12 décembre)", () => {
  it("Aval de la terre : seules les créatures choisies dans la Sphère sont visées (la zone le dit)", () => {
    const [aide] = bloc("land-lands-aid").activations;
    expect(aide!.targets).toMatchObject({ kind: "area", area: { shape: "sphere", chosen: true } });
    expect((PLAYABLE["land-lands-aid"] as { coverage?: unknown }).coverage).toBeUndefined();
  });

  it("Fureur élémentaire améliorée : +90 m aux sorts mineurs d'une portée de 3 m ou plus", () => {
    const mods = (validateBlockData("modifiers", { modifiers: MODIFIERS["druid-improved-elemental-fury"]!.modifiers }) as { modifiers: { target: string; op: string; value: number }[] }).modifiers;
    expect(mods).toEqual([{ target: "spell_range.cantrip", op: "add", value: 90 }]);
    expect(porteeDuSortMineur(18, 90)).toBe(108);
    expect(porteeDuSortMineur(36, 90)).toBe(126);
    expect(porteeDuSortMineur(3, 90)).toBe(93);
    // Contact (1,50 m) ou personnelle : rien ne change.
    expect(porteeDuSortMineur(1.5, 90)).toBe(1.5);
    expect(porteeDuSortMineur(18, 0)).toBe(18);
    expect(PLAYABLE["druid-improved-elemental-fury"]).toBeUndefined();
  });

  it("Archidruide : le corps ne vieillit que d'un an par décennie, au niveau 20 de druide", () => {
    expect(archidruide([{ class: { kind: "rule", key: "druid" }, level: 20 }])).toBe(true);
    expect(archidruide([{ class: { kind: "rule", key: "druid" }, level: 19 }, { class: { kind: "rule", key: "fighter" }, level: 1 }])).toBe(false);
    expect(archidruide([])).toBe(false);
    expect(ageDuCorps(60, 120)).toBe(70);
    expect(ageDuCorps(60, 120, true)).toBe(61);
    expect((PLAYABLE["druid-archdruid"] as { coverage?: unknown }).coverage).toBeUndefined();
  });

  it("Archidruide : vingt ans d'absence ne vieillissent le corps que de deux ans", () => {
    // De 80 à 100 ans, le risque passe de 11 % à 40 % par an ; un corps qui ne prend que deux ans reste à 11 %.
    const personnes = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, age: 80, espece: "human" }));
    const morts = tirerLesMorts({ personnes, mois: 240, graine: 7, depuisJour: 1, max: 100 }).length;
    const mortsLentes = tirerLesMorts({ personnes: personnes.map((x) => ({ ...x, vieillitLentement: true })), mois: 240, graine: 7, depuisJour: 1, max: 100 }).length;
    expect(mortsLentes).toBeLessThan(morts);
  });
});

describe("Sanctuaire de dame Nature (Cercle de la Terre 14)", () => {
  const b = bloc("land-natures-sanctuary");
  const effet = b.durable_effects[0]!;

  it("action Magie et une Forme sauvage : le Cube de 4,50 m est l'objet du sort, 1 minute, déplacé par une action Bonus", () => {
    const [pose, deplacer] = b.activations;
    expect(pose!.cost).toEqual({ action: "magic", resources: [{ key: "wild-shape", amount: { op: "num", value: 1 } }] });
    expect(pose!.effects[0]).toMatchObject({ action: "summon", creature: "land-natures-sanctuary", replaces: true });
    expect(effet.zone).toMatchObject({ area: { shape: "cube", size: 4.5 }, anchor: "spell_object", affects: "allies", self: true });
    expect(effet.duration).toEqual({ unit: "minute", amount: 1 });
    expect(effet.token).toMatchObject({ unlimited: true, grants: deplacer!.id });
    expect(deplacer!.cost.action).toBe("bonus");
    expect(DEPLACEMENT_DES_OBJETS_DE_SORT["land-natures-sanctuary"]).toEqual({ placement: 36, parTour: 18 });
  });

  it("dedans, le druide et ses alliés ont un Abri partiel et la Résistance du terrain choisi ; un ennemi, ou un allié dehors, rien", () => {
    const fige = figerZone(effet.zone!, {}, undefined, (t) => resolveChoiceTarget(t, { "land-circle-of-the-land-spells.land": ["arid"] }));
    expect(fige.modifiers).toEqual([
      { target: "cover", op: "max", value: 2 },
      { target: "resist.fire", op: "add", value: 1 },
    ]);
    const zones = zonesPosees([{ instanceId: "s1", label: "Sanctuaire", source: "druide", bearer: "druide", zone: fige, ruleKey: "land-natures-sanctuary" }], () => ({ x: 10, y: 10 }));
    const camp = (id: string) => (id === "gobelin" ? "adversaires" : "allies");
    const allie = modificateursDesZones(zones, { id: "barde", team: "allies", pos: { x: 11, y: 10 } }, camp);
    expect(allie).toHaveLength(1);
    expect(abriDesModificateurs(allie[0]!.modifiers)).toBe(ABRI_PARTIEL);
    expect(modificateursDesZones(zones, { id: "druide", team: "allies", pos: { x: 10, y: 11 } }, camp)).toHaveLength(1);
    expect(modificateursDesZones(zones, { id: "gobelin", team: "adversaires", pos: { x: 10, y: 10 } }, camp)).toHaveLength(0);
    expect(modificateursDesZones(zones, { id: "barde", team: "allies", pos: { x: 20, y: 10 } }, camp)).toHaveLength(0);
    expect(modificateursDesZones(zones, { id: "barde", team: "allies", pos: null }, camp)).toHaveLength(0);
  });

  it("sans terrain choisi, seul l'abri reste", () => {
    const fige = figerZone(effet.zone!, {}, undefined, (t) => resolveChoiceTarget(t, {}));
    expect(fige.modifiers).toEqual([{ target: "cover", op: "max", value: 2 }]);
  });
});

describe("Les deux dernières limites (troisième « Compléter d'abord »)", () => {
  it("le Sanctuaire tombe comme la Forme sauvage quand le druide est Neutralisé", () => {
    expect(EFFETS_QUI_TOMBENT_SI_NEUTRALISE.map((e) => [e.ruleKey, e.effectId])).toEqual([
      ["druid-wild-shape", "wild-shape-form"],
      ["land-natures-sanctuary", "natures-sanctuary"],
    ]);
    expect(bloc("land-natures-sanctuary").durable_effects[0]!.id).toBe("natures-sanctuary");
    expect(formeSauvageInterrompue({ conditions: ["stunned"] })).toBe(true);
  });

  it("en solo, les dégâts d'un PNJ suivent les défenses du personnage : un seul type joue la règle", () => {
    const defenses = { resist: ["fire"], vulnerable: [], immune: ["poison"] };
    expect(clesDesTypesDeDegats("de feu")).toEqual(["fire"]);
    expect(clesDesTypesDeDegats("tranchants et de feu")).toEqual(["slashing", "fire"]);
    expect(clesDesTypesDeDegats("")).toEqual([]);
    expect(degatsSelonLesDefenses(9, ["fire"], defenses)).toEqual({ amount: 4, reason: "resist" });
    expect(degatsSelonLesDefenses(9, ["poison"], defenses)).toEqual({ amount: 0, reason: "immune" });
    expect(degatsSelonLesDefenses(9, ["slashing", "fire"], defenses)).toEqual({ amount: 9, reason: null });
    expect(degatsSelonLesDefenses(9, [], defenses)).toEqual({ amount: 9, reason: null });
  });
});

describe("Les dégâts de plusieurs types, répartis (quatrième « Compléter d'abord »)", () => {
  const defenses = { resist: ["fire"], vulnerable: [], immune: [] };

  it("chaque part suit sa défense : une épée de 7 tranchants et 6 de feu fait 7 + 3", () => {
    expect(degatsParPartsSelonLesDefenses(13, [{ type: "slashing", amount: 7 }, { type: "fire", amount: 6 }], defenses)).toEqual({ amount: 10, reasons: [{ type: "fire", reason: "resist" }] });
  });

  it("un total changé par une réaction se répartit au prorata avant les défenses", () => {
    // 13 ramenés à 9 : 7 → 4, 6 → 4, le reste (1) à la plus grosse part ; le feu (4) passe à 2.
    expect(degatsParPartsSelonLesDefenses(9, [{ type: "slashing", amount: 7 }, { type: "fire", amount: 6 }], defenses)).toEqual({ amount: 7, reasons: [{ type: "fire", reason: "resist" }] });
  });

  it("sans défense ni part, le total reste", () => {
    expect(degatsParPartsSelonLesDefenses(13, [{ type: "slashing", amount: 7 }], undefined)).toEqual({ amount: 13, reasons: [] });
    expect(degatsParPartsSelonLesDefenses(13, [], defenses)).toEqual({ amount: 13, reasons: [] });
  });

  it("le jet d'attaque d'un PNJ garde ses parts typées", () => {
    const attaque: Parameters<typeof resoudreAttaquePnj>[0] = { name: "Épée de flamme", attackBonus: 20, melee: true, ranged: false, damage: [{ count: 1, faces: 8, bonus: 0, type: "slashing" }, { count: 1, faces: 6, bonus: 0, type: "fire" }] };
    const jet = resoudreAttaquePnj(attaque, 10, { nextInt: () => 9 });
    expect(jet.parts.map((p) => p.type)).toEqual(["slashing", "fire"]);
    expect(jet.parts.reduce((s, p) => s + p.amount, 0)).toBe(jet.degats);
  });
});
