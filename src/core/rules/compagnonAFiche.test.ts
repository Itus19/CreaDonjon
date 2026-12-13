import { describe, expect, it } from "vitest";
import { characterSheet, resolveDeclaredModifiers, type CharacterBuild, type DeclaredModifier, type ResolvedRuleset } from "./sheet";
import { activationsDeRelance, activationsDeSoin, activationsOffensives, attaqueDeLArme, garderPourSoigner, meilleureVisee, reserveDeSoin, cleDEmplacement, emplacementsDuPassage, profilDuCompagnon } from "./compagnonAFiche";
import { resoudreAttaquePnj } from "./npcRolls";
import playable from "../../../data/srd/playable-2024.json";
import type { WeaponData } from "./srdMapping";

/** V4-177 — un compagnon bâti comme un personnage, traduit pour le tour des PNJ du solo. */

const ruleset = (features: Record<string, DeclaredModifier[]>, classe: "fighter" | "cleric"): ResolvedRuleset => ({
  classes:
    classe === "fighter"
      ? { fighter: { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: ["str", "con"] } }
      : { cleric: { key: "cleric", label: "Clerc", hitDie: 8, savingThrowProficiencies: ["wis", "cha"], spellcasting: { ability: "wis", casterWeight: { fraction: "full", rounding: "down" }, slotsByLevel: { 3: { 1: 4, 2: 2 } } } } },
  features: Object.fromEntries(Object.entries(features).map(([key, m]) => [key, { key, label: key, source: `class:${classe}`, modifiers: resolveDeclaredModifiers(m, key, key, 3) }])),
});
const build = (classe: "fighter" | "cleric", level: number, featureKeys: string[] = []): CharacterBuild => ({
  species: "human",
  classes: [{ key: classe, level }],
  abilities: { assigned: { str: 16, dex: 12, con: 14, int: 10, wis: 16, cha: 10 } },
  featureKeys,
});
const epee: WeaponData = { damageDice: "1d8", damageType: "slashing", versatileDamageDice: "1d10", properties: ["versatile"], isRanged: false, masteryKey: "sap", category: "martial" };
const masse: WeaponData = { damageDice: "1d6", damageType: "bludgeoning", versatileDamageDice: null, properties: [], isRanged: false, masteryKey: "sap", category: "simple" };

describe("emplacementsDuPassage (V4-177)", () => {
  it("le maximum moins ce que la fiche a dépensé hors de ce combat (la ligne recopie les siennes sur la fiche)", () => {
    const r = emplacementsDuPassage({ slots: { 1: 4, 2: 2 }, pacte: null, usesFiche: { 1: 3, 2: 1 }, pacteFiche: 0, usesLigne: { [cleDEmplacement(1)]: 2 } });
    expect(r).toEqual({ slots: { 1: 3, 2: 1 }, pacte: 0 });
    expect(emplacementsDuPassage({ slots: {}, pacte: { count: 2, slotLevel: 3 }, usesFiche: {}, pacteFiche: 2, usesLigne: {} }).pacte).toBe(0);
  });
});

describe("profilDuCompagnon (V4-177)", () => {
  it("un guerrier : son épée avec Force et maîtrise, deux attaques avec Attaque supplémentaire", () => {
    const rs = ruleset({ extra: [{ target: "attacks_per_action", op: "set", value: 2 }] }, "fighter");
    const sheet = characterSheet(build("fighter", 5, ["extra"]), rs, [], []);
    const p = profilDuCompagnon({ sheet, niveau: 5, armes: [{ id: "i1", label: "Épée longue", weapon: epee }], sorts: [] });
    expect(p.attaques).toEqual([{ name: "Épée longue", melee: true, ranged: false, attackBonus: 3 + 3, damage: [{ count: 1, faces: 8, bonus: 3, type: "slashing" }] }]);
    expect(p.multiattaque).toEqual({ options: [{ steps: [{ attacks: ["Épée longue"], count: 2 }] }] });
    expect(p.incantation).toBeNull();
    expect(p.statblock.challenge_rating).toBe("5");
    expect(p.statblock.abilities.str).toBe(16);
    expect(p.statblock.saving_throws?.str).toBe(sheet.savingThrows.str.mod);
    expect(p.statblock.hp.value).toBe(sheet.hitPoints.max);
  });

  it("un clerc : sorts mineurs à volonté, sorts de niveau sur une réserve commune d'emplacements, action bonus gardée", () => {
    const sheet = characterSheet(build("cleric", 3), ruleset({}, "cleric"), [], []);
    expect(sheet.spellcasting).toBeDefined();
    const p = profilDuCompagnon({
      sheet,
      niveau: 3,
      armes: [{ id: "i2", label: "Masse d'armes", weapon: masse }],
      sorts: [
        { key: "sacred-flame", label: "Flamme sacrée", level: 0, cost: "action" },
        { key: "cure-wounds", label: "Soins", level: 1, cost: "action" },
        { key: "healing-word", label: "Mot de guérison", level: 1, cost: "bonus" },
        { key: "find-traps", label: "Détection des pièges", level: 2, cost: "other" },
      ],
    });
    expect(sheet.spellcasting!.slots).toEqual({ 1: 4, 2: 2 });
    expect(p.incantation).toMatchObject({ caracteristique: "wis", dd: sheet.spellcasting!.saveDc, bonusAttaque: sheet.spellcasting!.attackBonus });
    expect(p.incantation!.sansMateriel).toBeUndefined();
    expect(p.incantation!.sorts).toEqual([
      { key: "sacred-flame", nom: "Flamme sacrée", usages: null, niveauLance: null },
      { key: "cure-wounds", nom: "Soins", usages: 4, niveauLance: 1, cleUsage: "emplacement:1" },
      { key: "healing-word", nom: "Mot de guérison", usages: 4, niveauLance: 1, cleUsage: "emplacement:1", cout: "bonus" },
    ]);
    expect(p.multiattaque).toBeNull();
    expect(p.medecine).toBe(sheet.skills.medicine.mod);
  });

  it("les emplacements du niveau du sort épuisés, il le lance plus haut ; plus rien, il ne le propose plus", () => {
    const sheet = characterSheet(build("cleric", 3), ruleset({}, "cleric"), [], []);
    const soins = [{ key: "cure-wounds", label: "Soins", level: 1, cost: "action" as const }];
    const haut = profilDuCompagnon({ sheet, niveau: 3, armes: [], sorts: soins, capacite: { slots: { 1: 0, 2: 1 }, pacte: 0 } });
    expect(haut.incantation!.sorts).toEqual([{ key: "cure-wounds", nom: "Soins", usages: 1, niveauLance: 2, cleUsage: "emplacement:2" }]);
    expect(profilDuCompagnon({ sheet, niveau: 3, armes: [], sorts: soins, capacite: { slots: { 1: 0, 2: 0 }, pacte: 0 } }).incantation).toBeNull();
  });

  it("ses activations de soin : Second souffle sur soi en action Bonus, Survivance sur des alliés en action Magie ; pas une réaction", () => {
    const heal = { action: "heal" as const, who: "self", amount: { op: "num" as const, value: 5 } };
    const act = (id: string, action: "bonus" | "magic" | "reaction", kind: "self" | "creature") => ({
      id, label: { fr: id }, cost: { action, resources: [] }, targets: { kind }, effects: [heal], variants: null,
    });
    const features = [
      { key: "fighter-second-wind", activation: { activations: [act("second-wind", "bonus", "self")], durable_effects: [] } },
      { key: "life-preserve-life", activation: { activations: [act("preserve-life", "magic", "creature")], durable_effects: [] } },
      { key: "x", activation: { activations: [act("riposte", "reaction", "self")], durable_effects: [] } },
    ] as unknown as Parameters<typeof activationsDeSoin>[0];
    expect(activationsDeSoin(features)).toEqual([
      { ruleKey: "fighter-second-wind", activationId: "second-wind", variantId: null, label: "second-wind", cout: "bonus", surSoi: true, ressources: [] },
      { ruleKey: "life-preserve-life", activationId: "preserve-life", variantId: null, label: "preserve-life", cout: "action", surSoi: false, ressources: [] },
    ]);
  });

  /** Les fiches du SRD telles qu'importées : Conduit divin du clerc, Fougue du guerrier. */
  const duSrd = (key: "cleric-channel-divinity" | "fighter-action-surge") =>
    [{ key, activation: (playable as unknown as Record<string, { activation: unknown }>)[key]!.activation }] as unknown as Parameters<typeof activationsDeSoin>[0];

  it("Conduit divin : l'Étincelle divine soigne (variante « Soin ») ou blesse (nécrotique, radiant) ; le Renvoi vise les morts-vivants autour de lui", () => {
    const cd = duSrd("cleric-channel-divinity");
    expect(activationsDeSoin(cd)).toEqual([{ ruleKey: "cleric-channel-divinity", activationId: "divine-spark", variantId: "heal", label: "Étincelle divine (soin)", cout: "action", surSoi: false, ressources: ["channel-divinity"] }]);
    expect(activationsOffensives(cd)).toEqual([
      { ruleKey: "cleric-channel-divinity", activationId: "divine-spark", zone: false, aire: null, typesDeCreature: null, portee: 9, variantId: "necrotic", label: "Étincelle divine (nécrotique)", typeDeDegats: "necrotic", ressources: ["channel-divinity"] },
      { ruleKey: "cleric-channel-divinity", activationId: "divine-spark", zone: false, aire: null, typesDeCreature: null, portee: 9, variantId: "radiant", label: "Étincelle divine (radiant)", typeDeDegats: "radiant", ressources: ["channel-divinity"] },
      { ruleKey: "cleric-channel-divinity", activationId: "turn-undead", zone: true, aire: { shape: "emanation", size: 9, origin: "self" }, typesDeCreature: ["undead"], portee: null, variantId: null, label: "Renvoi des morts-vivants", typeDeDegats: null, ressources: ["channel-divinity"] },
    ]);
    // La dernière utilisation du Conduit divin reste pour soigner ; une ressource qu'aucun soin ne dépense part toujours.
    const [necrotique] = activationsOffensives(cd);
    expect(garderPourSoigner(necrotique!, activationsDeSoin(cd), { "channel-divinity": 1 })).toBe(true);
    expect(garderPourSoigner(necrotique!, activationsDeSoin(cd), { "channel-divinity": 2 })).toBe(false);
    expect(garderPourSoigner(necrotique!, [], { "channel-divinity": 1 })).toBe(false);
    // Deux alliés à ses côtés : deux utilisations gardées.
    expect(reserveDeSoin(0)).toBe(1);
    expect(reserveDeSoin(2)).toBe(2);
    expect(garderPourSoigner(necrotique!, activationsDeSoin(cd), { "channel-divinity": 2 }, reserveDeSoin(2))).toBe(true);
    expect(garderPourSoigner(necrotique!, activationsDeSoin(cd), { "channel-divinity": 3 }, reserveDeSoin(2))).toBe(false);
    expect(activationsDeRelance(cd)).toEqual([]);
  });

  it("Fougue donne une action de plus ; ce n'est ni un soin ni une attaque", () => {
    const fougue = duSrd("fighter-action-surge");
    expect(activationsDeRelance(fougue)).toEqual([{ ruleKey: "fighter-action-surge", activationId: "action-surge", label: "Fougue" }]);
    expect(activationsOffensives(fougue)).toEqual([]);
    expect(activationsDeSoin(fougue)).toEqual([]);
  });

  it("les dés de bonus de la fiche : Bénédiction au jet, Marque du chasseur aux dégâts contre la proie marquée seulement", () => {
    const rs = ruleset({}, "fighter");
    const benie = characterSheet(build("fighter", 3), rs, [], [
      { key: "e1", label: "Bénédiction", modifiers: resolveDeclaredModifiers([{ target: "attack", op: "add", value: { op: "dice", count: 1, faces: 4 } }], "effect:e1", "Bénédiction", 7) },
    ]);
    const a = attaqueDeLArme(benie, { id: "i1", label: "Épée longue", weapon: epee });
    expect(a.attackDice).toEqual([{ count: 1, faces: 4, label: "Bénédiction" }]);
    expect(a.attackBonus).toBe(3 + 2);
    // Le d4 se lance avec le d20 : chaque dé fait son maximum.
    expect(resoudreAttaquePnj(a, 30, { nextInt: (max) => max - 1 }).total).toBe(20 + 5 + 4);

    const marque = characterSheet(build("fighter", 3), rs, [], [
      {
        key: "e2",
        label: "Marque du chasseur",
        modifiers: resolveDeclaredModifiers([{ target: "damage", op: "add", value: { op: "dice", count: 1, faces: 6 }, if: { op: "target_bears_effect", key: "hunters-mark" }, damage_type: "force" }], "effect:e2", "Marque du chasseur", 7),
      },
    ]);
    const sansProie = attaqueDeLArme(marque, { id: "i1", label: "Épée longue", weapon: epee });
    expect(sansProie.damage).toHaveLength(1);
    const surLaProie = attaqueDeLArme(marque, { id: "i1", label: "Épée longue", weapon: epee }, { situations: [], marques: ["hunters-mark"] });
    expect(surLaProie.damage).toEqual([
      { count: 1, faces: 8, bonus: 3, type: "slashing" },
      { count: 1, faces: 6, bonus: 0, type: "force" },
    ]);
  });

  it("une arme sans dé (frappe à mains nues) inflige au moins 1", () => {
    const sheet = characterSheet({ ...build("fighter", 1), abilities: { assigned: { str: 8, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } } }, ruleset({}, "fighter"), [], []);
    const a = attaqueDeLArme(sheet, { id: "unarmed", label: "Frappe", weapon: { damageDice: "1", damageType: "bludgeoning", versatileDamageDice: null, properties: [], isRanged: false, masteryKey: null } });
    expect(a.damage[0]).toEqual({ count: 0, faces: 0, bonus: 1, type: "bludgeoning" });
  });
});

describe("meilleureVisee (V4-177)", () => {
  const cone = { shape: "cone" as const, size: 4.5, origin: "self" as const };
  const lanceur = { id: "moi", pos: { x: 0, y: 0 } };
  const loup1 = { id: "loup1", pos: { x: 1.5, y: 0 }, ennemi: true };
  const loup2 = { id: "loup2", pos: { x: 3, y: 0 }, ennemi: true };
  const loup3 = { id: "loup3", pos: { x: 0, y: 3 }, ennemi: true };
  const amie = { id: "amie", pos: { x: 0, y: 1.5 }, ennemi: false };

  it("vise l'angle qui prend le plus d'ennemis sans allié, même si ce n'est pas la cible du tour", () => {
    const v = meilleureVisee({ aire: cone, lanceur, autres: [loup1, loup2, loup3, amie], cibleDuTour: "loup3" });
    expect(v?.viseeId).toBe("loup1");
    expect(v?.ids.sort()).toEqual(["loup1", "loup2"]);
  });

  it("à égalité, la cible du tour ; aucun angle sans allié : rien", () => {
    expect(meilleureVisee({ aire: cone, lanceur, autres: [loup1, loup3], cibleDuTour: "loup3" })?.viseeId).toBe("loup3");
    expect(meilleureVisee({ aire: cone, lanceur, autres: [loup3, { ...amie, pos: { x: 0, y: 2 } }], cibleDuTour: "loup3" })).toBeNull();
  });

  it("un point entre deux ennemis les prend tous les deux, quand viser l'un ou l'autre n'en prend qu'un", () => {
    // Une sphère de 1,5 m de rayon posée à un point : les deux ennemis sont à 2,6 m l'un de l'autre.
    const sphere = { shape: "sphere" as const, size: 1.5, origin: "point" as const };
    const a = { id: "a", pos: { x: 10, y: 0 }, ennemi: true };
    const b = { id: "b", pos: { x: 12.6, y: 0 }, ennemi: true };
    const v = meilleureVisee({ aire: sphere, lanceur, autres: [a, b], cibleDuTour: "a" });
    expect(v?.point).toEqual({ x: 11.3, y: 0 });
    expect(v?.ids.sort()).toEqual(["a", "b"]);
  });

  it("un ennemi hors de portée du cône ne se vise pas", () => {
    expect(meilleureVisee({ aire: cone, lanceur, autres: [{ ...loup1, pos: { x: 12, y: 0 } }], cibleDuTour: null })).toBeNull();
  });
});
