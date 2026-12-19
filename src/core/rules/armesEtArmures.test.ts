import { armeMagique } from "./sheet";
import { describe, expect, it } from "vitest";
import {
  assommeDemande,
  cleDeMunition,
  degatsSurLObjet,
  desavantageSousLEau,
  effetsDeLArmure,
  frapperUnObjet,
  modificateurDeRouille,
  ARME_IMPROVISEE,
  munitionsRecuperees,
  porteeEnMetres,
  porteeDuTir,
  profilDObjet,
  proprietesDeJetLourdes,
  tirLanceDemande,
  attaquesSelonChargement,
  rendreLesMunitions,
  retirerUneMunition,
  allongeDesArmesTenues,
  armeImprovisee,
  armeImproviseeNommee,
  armureSansGeneDuMithral,
  coupAuContactDemande,
  lancerUnExemplaire,
  maitriseDeLArme,
  MARQUE_ASSOMME,
  reveilDeLAssomme,
  avecUneMunitionTiree,
  munitionsTireesDesUsages,
  sansMunitionsTirees,
} from "./armesEtArmures";
import { applyHealing } from "./deathSaves";
import type { InventoryBlockData } from "../schemas/blocks/inventory";
import { applyEffects, type TurnState } from "./turn";
import { characterSheet, rollBonus, type CharacterBuild, type EquippedItem, type ResolvedRuleset } from "./sheet";
import { weaponRollProperties } from "./srdMapping";

describe("V4-93 — l'armure portée", () => {
  const harnois = { categorie: "heavy" as const, forceMinimale: 15, desavantageDiscretion: true };

  it("un harnois avec 13 en Force : vitesse réduite de 3 m, désavantage en Discrétion", () => {
    const r = effetsDeLArmure({ armure: harnois, bouclier: false, formations: new Set(["heavy"]), formationsConnues: true, force: 13, label: "Harnois", source: "item:h" });
    expect(r.modificateurs).toContainEqual(expect.objectContaining({ target: "speed", op: "add", value: -10 }));
    expect(r.modificateurs).toContainEqual(expect.objectContaining({ target: "skill.stealth", op: "disadvantage" }));
    expect(r.sansFormation).toBe(false);
  });

  it("avec 15 en Force, la vitesse reste ; la Discrétion garde son désavantage", () => {
    const r = effetsDeLArmure({ armure: harnois, bouclier: false, formations: new Set(["heavy"]), formationsConnues: true, force: 15, label: "Harnois", source: "item:h" });
    expect(r.modificateurs.some((m) => m.target === "speed")).toBe(false);
    expect(r.modificateurs.some((m) => m.target === "skill.stealth")).toBe(true);
  });

  it("sans formation : désavantage à tout d20 de Force et de Dextérité, et pas de sorts", () => {
    const r = effetsDeLArmure({ armure: { categorie: "medium" }, bouclier: false, formations: new Set(["light"]), formationsConnues: true, force: 10, label: "Cuirasse", source: "item:c" });
    expect(r.sansFormation).toBe(true);
    const cibles = r.modificateurs.filter((m) => m.op === "disadvantage").map((m) => m.target);
    for (const c of ["save.str", "save.dex", "check.str", "check.dex", "attack.weapon.str", "attack.weapon.dex", "skill.athletics", "skill.stealth", "skill.acrobatics", "skill.sleight_of_hand"]) expect(cibles).toContain(c);
    expect(cibles).not.toContain("save.con");
  });

  it("un bouclier sans formation ne donne pas sa CA ; formations inconnues (PNJ sans classe) : rien n'est retiré", () => {
    expect(effetsDeLArmure({ armure: null, bouclier: true, formations: new Set(), formationsConnues: true, force: 10, label: "", source: "" }).bouclierSansFormation).toBe(true);
    const inconnu = effetsDeLArmure({ armure: { categorie: "heavy" }, bouclier: true, formations: new Set(), formationsConnues: false, force: 10, label: "", source: "" });
    expect(inconnu.sansFormation).toBe(false);
    expect(inconnu.bouclierSansFormation).toBe(false);
  });

  it("sans armure, rien", () => {
    expect(effetsDeLArmure({ armure: null, bouclier: false, formations: new Set(), formationsConnues: true, force: 8, label: "", source: "" }).modificateurs).toEqual([]);
  });
});

describe("V4-93 — la portée", () => {
  const arcCourt = porteeEnMetres({ normalFt: 80, longFt: 320 });

  it("80/320 pieds font 24/96 m", () => {
    expect(arcCourt).toEqual({ normale: 24, longue: 96 });
  });

  it("à 30 m, désavantage ; à 100 m, refus ; à 20 m, rien", () => {
    expect(porteeDuTir({ distanceM: 30, portee: arcCourt, ennemiAuContact: false })).toEqual({ refus: null, rateDOffice: false, desavantages: ["longue portée"] });
    expect(porteeDuTir({ distanceM: 100, portee: arcCourt, ennemiAuContact: false }).refus).toBe("hors_de_portee");
    expect(porteeDuTir({ distanceM: 20, portee: arcCourt, ennemiAuContact: false }).desavantages).toEqual([]);
  });

  it("au contact d'un ennemi, désavantage, même à courte portée", () => {
    expect(porteeDuTir({ distanceM: 1.5, portee: arcCourt, ennemiAuContact: true }).desavantages).toEqual(["un ennemi au contact"]);
  });

  it("distance inconnue : seul le contact compte", () => {
    expect(porteeDuTir({ distanceM: null, portee: arcCourt, ennemiAuContact: false })).toEqual({ refus: null, rateDOffice: false, desavantages: [] });
  });

  it("sous l'eau : au-delà de la portée normale le tir rate d'office ; en deçà, désavantage", () => {
    expect(porteeDuTir({ distanceM: 30, portee: arcCourt, ennemiAuContact: false, sousLEau: true })).toEqual({ refus: null, rateDOffice: true, desavantages: [] });
    expect(porteeDuTir({ distanceM: 10, portee: arcCourt, ennemiAuContact: false, sousLEau: true }).desavantages).toEqual(["sous l'eau"]);
  });

  it("le lancer se lit dans la phrase", () => {
    expect(tirLanceDemande("je lance ma dague sur le gobelin")).toBe(true);
    expect(tirLanceDemande("Je jette mon javelot")).toBe(true);
    expect(tirLanceDemande("je frappe avec ma dague")).toBe(false);
  });
});

describe("V4-93 — les munitions", () => {
  it("vingt flèches tirées : dix se retrouvent ; une impaire s'arrondit en dessous", () => {
    expect(munitionsRecuperees(20)).toBe(10);
    expect(munitionsRecuperees(7)).toBe(3);
    expect(munitionsRecuperees(0)).toBe(0);
  });

  it("la munition d'une arme : celle de sa fiche, sinon celle du SRD, sinon aucune", () => {
    expect(cleDeMunition("shortbow", ["ammunition"], undefined)).toBe("arrows");
    expect(cleDeMunition("arc-maison", ["ammunition"], "bolts")).toBe("bolts");
    expect(cleDeMunition("arc-maison", ["ammunition"], undefined)).toBeNull();
    expect(cleDeMunition("dagger", ["thrown"], undefined)).toBeNull();
  });
});

describe("V4-93 — arme lourde, improvisée", () => {
  it("lourde : une propriété de jet selon qu'elle frappe au corps à corps ou à distance", () => {
    expect(proprietesDeJetLourdes({ properties: ["heavy", "two-handed"], isRanged: false })).toEqual(["heavy-melee"]);
    expect(proprietesDeJetLourdes({ properties: ["heavy", "ammunition"], isRanged: true })).toEqual(["heavy-ranged"]);
    expect(proprietesDeJetLourdes({ properties: ["light"], isRanged: false })).toEqual([]);
  });

  it("improvisée : 1d4, sans maîtrise, lancée à 6/18 m", () => {
    expect(ARME_IMPROVISEE).toEqual({ des: "1d4", maitrise: false, portee: { normale: 6, longue: 18 } });
  });
});

describe("V4-93 — assommer", () => {
  it("la phrase le demande", () => {
    expect(assommeDemande("je l'assomme d'un coup de pommeau")).toBe(true);
    expect(assommeDemande("Je veux l'assommer")).toBe(true);
    expect(assommeDemande("je le frappe sans le tuer")).toBe(true);
    expect(assommeDemande("je le tue")).toBe(false);
  });
});

describe("V4-93 — sous l'eau", () => {
  it("corps à corps sans vitesse de nage : désavantage, sauf dégâts perforants", () => {
    expect(desavantageSousLEau({ vitesseDeNage: 0, typeDeDegats: "slashing" })).toBe(true);
    expect(desavantageSousLEau({ vitesseDeNage: 0, typeDeDegats: "piercing" })).toBe(false);
    expect(desavantageSousLEau({ vitesseDeNage: 30, typeDeDegats: "slashing" })).toBe(false);
  });
});

describe("V4-93 — briser un objet", () => {
  it("une porte de bois (grande, résistante) : CA 15, 27 PV, immunisée au poison et au psychique", () => {
    const porte = profilDObjet({ matiere: "wood", taille: "large", solidite: "resilient" });
    expect(porte).toEqual({ ac: 15, hp: 27, immune: ["poison", "psychic"], vulnerable: [], seuil: null });
  });

  it("un seuil de dégâts : un coup sous le seuil ne fait rien ; au seuil, il compte en entier", () => {
    const porte = profilDObjet({ matiere: "wood", taille: "large", solidite: "resilient", seuil: 5 })!;
    expect(degatsSurLObjet(porte, "bludgeoning", 4)).toBe(0);
    expect(degatsSurLObjet(porte, "bludgeoning", 5)).toBe(5);
    expect(degatsSurLObjet(porte, "poison", 30)).toBe(0);
  });

  it("une corde (tissu) est vulnérable au feu ; matière inconnue : pas de profil", () => {
    const corde = profilDObjet({ matiere: "cloth", taille: "tiny", solidite: "fragile" });
    expect(corde).toMatchObject({ ac: 11, hp: 2 });
    expect(degatsSurLObjet(corde!, "fire", 3)).toBe(6);
    expect(profilDObjet({ matiere: "verre-de-dragon", taille: "tiny", solidite: "fragile" })).toBeNull();
  });

  it("frapper : les dégâts s'additionnent, l'objet cède à 0 PV", () => {
    const porte = profilDObjet({ matiere: "wood", taille: "large", solidite: "resilient", seuil: 5 })!;
    const a = frapperUnObjet(porte, 0, [{ type: "slashing", montant: 3 }]);
    expect(a).toEqual({ subis: 0, degats: 0, restants: 27, cede: false });
    const b = frapperUnObjet(porte, 20, [{ type: "bludgeoning", montant: 9 }]);
    expect(b).toEqual({ subis: 7, degats: 27, restants: 0, cede: true });
  });
});

describe("V4-93 — la fiche calculée lit l'armure (rien n'est stocké)", () => {
  const FIGHTER = { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: ["str", "con"] as const };
  const WIZARD = { key: "wizard", label: "Magicien", hitDie: 6, savingThrowProficiencies: ["int", "wis"] as const };
  const build = (classe: string, str: number): CharacterBuild => ({
    species: "human",
    classes: [{ key: classe, level: 1 }],
    abilities: { assigned: { str, dex: 10, con: 12, int: 10, wis: 10, cha: 10 } },
    featureKeys: [],
  });
  const harnois: EquippedItem = { key: "h", label: "Harnois", equipped: true, modifiers: [{ target: "ac", op: "set", value: 18, layer: 6, source: "item:h", label: "Harnois" }], armorCategory: "Heavy", strengthMinimum: 15, stealthDisadvantage: true };
  const bouclier: EquippedItem = { key: "b", label: "Bouclier", equipped: true, modifiers: [{ target: "ac", op: "add", value: 2, layer: 6, source: "item:b", label: "Bouclier" }], armorCategory: "Shield" };
  const guerrier: ResolvedRuleset = { classes: { fighter: FIGHTER }, features: {}, proficiencyKeys: ["all-armor", "shields"] };
  const magicien: ResolvedRuleset = { classes: { wizard: WIZARD }, features: {}, proficiencyKeys: ["simple-weapons"] };

  it("un guerrier en harnois avec 13 en Force : vitesse 20, désavantage en Discrétion, rien d'autre", () => {
    const s = characterSheet(build("fighter", 13), guerrier, [harnois], []);
    expect(s.speed.value).toBe(20);
    expect(s.skills.stealth.rollState).toBe("disadvantage");
    expect(s.skills.athletics.rollState).toBe("normal");
    expect(s.armureSansFormation).toBeUndefined();
  });

  it("avec 15 en Force, la vitesse reste 30", () => {
    expect(characterSheet(build("fighter", 15), guerrier, [harnois], []).speed.value).toBe(30);
  });

  it("un magicien en harnois et bouclier : désavantage en Force et Dextérité, pas de sorts, le bouclier ne compte pas", () => {
    const s = characterSheet(build("wizard", 15), magicien, [harnois, bouclier], []);
    expect(s.armureSansFormation).toEqual({ label: "Harnois" });
    expect(s.savingThrows.dex.rollState).toBe("disadvantage");
    expect(s.abilityChecks.str.rollState).toBe("disadvantage");
    expect(s.savingThrows.con.rollState).toBe("normal");
    expect(s.ac.value).toBe(18);
    expect(rollBonus(s, { roll: "attack", kind: "weapon", ability: "str" }).rollState).toBe("disadvantage");
  });

  it("une arme lourde sous 13 en Force : désavantage au corps à corps", () => {
    const s = characterSheet(build("fighter", 12), guerrier, [], []);
    const grandeHache = weaponRollProperties({ properties: ["heavy", "two-handed"], isRanged: false });
    expect(rollBonus(s, { roll: "attack", kind: "weapon", ability: "str", properties: grandeHache }).rollState).toBe("disadvantage");
    expect(rollBonus(characterSheet(build("fighter", 13), guerrier, [], []), { roll: "attack", kind: "weapon", ability: "str", properties: grandeHache }).rollState).toBe("normal");
  });
});

describe("V4-93 — les munitions dans le sac", () => {
  const sac = (qty: number): InventoryBlockData => ({ __v: 1, items: [{ id: "f", qty, ref: { kind: "rule", key: "arrows" } }, { id: "a", qty: 1, ref: { kind: "rule", key: "shortbow" }, equipped: true }], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });

  it("vingt flèches tirées une à une : le carquois se vide, puis dix reviennent après le combat", () => {
    let inv: InventoryBlockData | null = sac(20);
    for (let i = 0; i < 20; i++) inv = retirerUneMunition(inv!, "f");
    expect(inv!.items.find((i) => i.id === "f")).toBeUndefined();
    expect(retirerUneMunition(inv!, "f")).toBeNull();
    const { inventaire, rendues } = rendreLesMunitions(inv!, { f: { cle: "arrows", nombre: 20 } }, () => "neuve");
    expect(inventaire.items.find((i) => i.id === "neuve")).toEqual({ id: "neuve", qty: 10, ref: { kind: "rule", key: "arrows" } });
    expect(rendues).toEqual([{ cle: "arrows", tirees: 20, rendues: 10 }]);
  });

  it("la ligne encore là reçoit ce qui revient", () => {
    const { inventaire } = rendreLesMunitions(sac(5), { f: { cle: "arrows", nombre: 7 } }, () => "x");
    expect(inventaire.items.find((i) => i.id === "f")?.qty).toBe(8);
  });
});

describe("V4-93 — assommer, appliqué par le cœur commun du tour", () => {
  const scene = { __v: 4, locationId: "x", present: [], time: { day: 1, hour: 8, minute: 0 }, lighting: "bright", zones: {}, budgets: {} } as unknown as TurnState["scene"];
  const etat: TurnState = { scene, actors: { g: { hp: { current: 5, max: 7, temp: 0 }, conditions: [], resources: {}, budget: { action: 1, bonus: 1, reaction: 1, movement: 9, free: 1 } } } };

  it("« je l'assomme » sur le coup qui mettrait à 0 PV : 1 PV, Inconscient", () => {
    const r = applyEffects(etat, [{ action: "deal_damage", who: "g", amount: 8, knock_out: true }]);
    expect(r.state.actors.g).toMatchObject({ hp: { current: 1 }, conditions: ["unconscious", MARQUE_ASSOMME] });
    expect(r.changes).toContainEqual(expect.objectContaining({ kind: "condition", who: "g", key: "unconscious", added: true }));
  });

  it("un coup qui ne met pas à 0 : rien de plus ; sans assommer, 0 PV", () => {
    expect(applyEffects(etat, [{ action: "deal_damage", who: "g", amount: 3, knock_out: true }]).state.actors.g).toMatchObject({ hp: { current: 2 }, conditions: [] });
    expect(applyEffects(etat, [{ action: "deal_damage", who: "g", amount: 8 }]).state.actors.g!.hp.current).toBe(0);
  });
});

describe("V4-93 — chargement", () => {
  it("une arbalète légère ne tire qu'une fois par action, même avec Attaque supplémentaire ; le don l'ignore", () => {
    expect(attaquesSelonChargement(2, ["ammunition", "loading", "two-handed"], false)).toBe(1);
    expect(attaquesSelonChargement(2, ["ammunition", "loading"], true)).toBe(2);
    expect(attaquesSelonChargement(2, ["ammunition"], false)).toBe(2);
  });
});

describe("V4-184 — la rouille d'une arme (Antennes de l'oxydeur)", () => {
  it("−n aux jets d'attaque avec cette arme, sans la rendre magique", () => {
    const m = modificateurDeRouille(2, "item:e", "Épée longue");
    expect(m).toEqual({ target: "attack.weapon", op: "add", value: -2, layer: 6, source: "item:e", label: "Épée longue (rouillée)", when: { this_item: true } });
    expect(armeMagique({ rollModifiers: [m] } as unknown as Parameters<typeof armeMagique>[0], "e")).toBe(false);
  });
});

describe("V4-189 — l'allonge du personnage", () => {
  it("1,5 m les mains vides ou avec un arc, 3 m avec une arme Allonge", () => {
    expect(allongeDesArmesTenues([])).toBeCloseTo(1.5);
    expect(allongeDesArmesTenues([{ properties: ["ammunition", "two-handed"], isRanged: true }])).toBeCloseTo(1.5);
    expect(allongeDesArmesTenues([{ properties: ["finesse"], isRanged: false }, { properties: ["heavy", "reach", "two-handed"], isRanged: false }])).toBeCloseTo(3);
  });
});

describe("V4-189 — l'arme improvisée", () => {
  it("1d4 contondant, lancée à 6 m, sans maîtrise ; une arme ordinaire garde la sienne", () => {
    const a = armeImprovisee();
    expect(a).toMatchObject({ damageDice: "1d4", damageType: "bludgeoning", isRanged: false, range: { normalFt: 20, longFt: 60 } });
    expect(maitriseDeLArme(a)).toBe(false);
    expect(maitriseDeLArme({ properties: ["finesse"] })).toBe(true);
  });

  it("« je lui fracasse une chaise » nomme la chaise ; une épée n'est pas improvisée", () => {
    expect(armeImproviseeNommee("Je lui fracasse une chaise sur le crâne")).toBe("chaise");
    expect(armeImproviseeNommee("je le frappe avec le pied de table")).toBe("pied de table");
    expect(armeImproviseeNommee("je frappe le garde avec mon épée")).toBeNull();
  });

  it("frapper avec son arc est un coup au contact ; tirer ne l'est pas", () => {
    expect(coupAuContactDemande("je le cogne avec mon arc")).toBe(true);
    expect(coupAuContactDemande("je tire sur le gobelin avec mon arc")).toBe(false);
    expect(coupAuContactDemande("je frappe et je tire")).toBe(false);
  });
});

describe("V4-189 — l'armure de mithral", () => {
  const harnois = { strengthMinimum: 15, stealthDisadvantage: true, base: 18 };
  it("lève la Force minimale et le désavantage en Discrétion de sa base, rien d'autre", () => {
    expect(armureSansGeneDuMithral(harnois, ["mithral-armor", "plate-armor"])).toEqual({ base: 18 });
    expect(armureSansGeneDuMithral(harnois, [null, "plate-armor"])).toBe(harnois);
  });

  it("un harnois de mithral ne réduit pas la vitesse d'un personnage à 13 en Force", () => {
    const FIGHTER = { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: ["str", "con"] as const };
    const build: CharacterBuild = { species: "human", classes: [{ key: "fighter", level: 1 }], abilities: { assigned: { str: 13, dex: 10, con: 12, int: 10, wis: 10, cha: 10 } }, featureKeys: [] };
    const ruleset: ResolvedRuleset = { classes: { fighter: FIGHTER }, features: {}, proficiencyKeys: ["all-armor", "shields"] };
    const porte = (armure: { strengthMinimum?: number; stealthDisadvantage?: boolean }): EquippedItem => ({ key: "h", label: "Harnois", equipped: true, modifiers: [{ target: "ac", op: "set", value: 18, layer: 6, source: "item:h", label: "Harnois" }], armorCategory: "Heavy", ...armure });
    const ordinaire = characterSheet(build, ruleset, [porte({ strengthMinimum: 15, stealthDisadvantage: true })], []);
    const mithral = characterSheet(build, ruleset, [porte(armureSansGeneDuMithral({ strengthMinimum: 15, stealthDisadvantage: true }, ["mithral-armor"]))], []);
    expect(ordinaire.speed.value).toBe(20);
    expect(mithral.speed.value).toBe(30);
    expect(mithral.skills.stealth.rollState).toBe("normal");
    expect(mithral.ac.value).toBe(18);
  });
});

describe("V4-189 — l'assommé se réveille", () => {
  const scene = { __v: 4, locationId: "x", present: [], time: { day: 1, hour: 8, minute: 0 }, lighting: "bright", zones: {}, budgets: {} } as unknown as TurnState["scene"];
  const budget = { action: 1, bonus: 1, reaction: 1, movement: 9, free: 1 };

  it("dès qu'il regagne des PV (un PNJ)", () => {
    const etat: TurnState = { scene, actors: { g: { hp: { current: 5, max: 7, temp: 0 }, conditions: ["prone"], resources: {}, budget } } };
    const assomme = applyEffects(etat, [{ action: "deal_damage", who: "g", amount: 8, knock_out: true }]).state;
    const soigne = applyEffects(assomme, [{ action: "heal", who: "g", amount: 2 }]).state.actors.g!;
    expect(soigne).toMatchObject({ hp: { current: 3 }, conditions: ["prone"] });
  });

  it("dès qu'il regagne des PV (un personnage, avec ses jets contre la mort)", () => {
    const r = applyHealing({ hp: { current: 1, max: 10, temp: 0 }, conditions: ["unconscious", MARQUE_ASSOMME], deathSaves: { success: 0, fail: 0 } }, 3);
    expect(r.conditions).toEqual([]);
    expect(r.hp.current).toBe(4);
  });

  it("le réveil d'un repos court ; un Inconscient qui n'est pas assommé (Sommeil) n'en change pas", () => {
    expect(reveilDeLAssomme(["unconscious", MARQUE_ASSOMME, "poisoned"])).toEqual(["poisoned"]);
    expect(reveilDeLAssomme(["unconscious"])).toBeNull();
  });
});

describe("V4-189 — l'arme lancée quitte la main", () => {
  const sac = (qty: number): InventoryBlockData => ({ __v: 1, items: [{ id: "d", qty, ref: { kind: "rule", key: "dagger" }, equipped: true }], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });

  it("une dague seule n'est plus en main ; d'une pile, un exemplaire passe sur sa ligne, le reste en main", () => {
    expect(lancerUnExemplaire(sac(1), "d", () => "n")).toEqual({ inventaire: { ...sac(1), items: [{ id: "d", qty: 1, ref: { kind: "rule", key: "dagger" }, equipped: false }] }, auSol: "d" });
    const pile = lancerUnExemplaire(sac(3), "d", () => "n")!;
    expect(pile.auSol).toBe("n");
    expect(pile.inventaire.items).toEqual([
      { id: "d", qty: 2, ref: { kind: "rule", key: "dagger" }, equipped: true },
      { id: "n", qty: 1, ref: { kind: "rule", key: "dagger" }, equipped: false },
    ]);
    expect(lancerUnExemplaire(sac(1), "x", () => "n")).toBeNull();
  });
});

describe("V4-189 — les munitions tirées à la table, sur la ligne du tireur", () => {
  it("chaque tir s'ajoute aux usages ; la fin du combat les relit par ligne du sac", () => {
    const un = avecUneMunitionTiree({ "Souffle de feu": 1 }, "f", "arrows");
    const deux = avecUneMunitionTiree(un, "f", "arrows");
    expect(deux).toEqual({ "Souffle de feu": 1, "munitions:f:arrows": 2 });
    expect(munitionsTireesDesUsages(deux)).toEqual({ f: { cle: "arrows", nombre: 2 } });
    expect(munitionsTireesDesUsages(null)).toEqual({});
    expect(sansMunitionsTirees(deux)).toEqual({ "Souffle de feu": 1 });
  });
});
