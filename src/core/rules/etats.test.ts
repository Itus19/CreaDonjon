import { describe, expect, it } from "vitest";
import { zDurableEffect, type DurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import {
  approchesInterdites,
  CLE_ETAT_POSE,
  cleDEtat,
  demandeUneSource,
  ETATS_A_SOURCE,
  combinerTous,
  raisonsDeSauvegarde,
  empecheDAgir,
  estAuContact,
  ETATS_EN_ATTENTE,
  interditParEtats,
  peutSApprocher,
  profilDEtats,
  rompLaConcentration,
  sauvegardeSelonEtats,
  situationDAttaque,
  testSelonEtats,
  SRD_CONDITION_EFFECTS,
  SRD_CONDITION_KEYS,
} from "./etats";
import { EMPTY_TURN_BUDGET } from "./turnBudget";
import { npcAttackFromAction, resoudreAttaquePnj, resoudreJetPnj } from "./npcRolls";
import { briquesDeLEffet, effectFromRow, effectToRow, instantiateDurableEffect } from "./durableEffects";

/**
 * V4-105 — les états en briques : D8 (restrictions d'actions), D9 (jets
 * subis), D10 (lien à la source). Chaque test s'appuie sur une règle du SRD.
 */

const sans = (...keys: string[]) => keys.map((key) => ({ key, sourceId: null }));
const par = (sourceId: string, ...keys: string[]) => keys.map((key) => ({ key, sourceId }));

describe("les quinze états du SRD en briques", () => {
  it("chaque état s'écrit comme un effet qui dure,  l'Épuisement en état à niveaux (V4-118) ; Assourdi pose la capacité de monde `hearing.none` (V4-110)", () => {
    expect(SRD_CONDITION_KEYS).toHaveLength(15);
    for (const key of SRD_CONDITION_KEYS) {
      if (key in ETATS_EN_ATTENTE) {
        expect(SRD_CONDITION_EFFECTS[key]).toBeUndefined();
        continue;
      }
      const def = SRD_CONDITION_EFFECTS[key];
      expect(def, key).toBeDefined();
      expect(zDurableEffect.safeParse(def).success, key).toBe(true);
      expect(def!.id).toBe(key);
      // Un état n'est jamais vide : il pose au moins une brique ou un autre état.
      const briques = (def!.restrictions?.length ?? 0) + (def!.rolls ? 1 : 0) + (def!.source_link ? 1 : 0) + (def!.levels ? 1 : 0) + def!.modifiers.length + def!.conditions.length;
      expect(briques, key).toBeGreaterThan(0);
    }
    // V4-118 (H9) : l'Épuisement s'écrit aussi en briques (un état à niveaux).
    expect(Object.keys(ETATS_EN_ATTENTE)).toEqual([]);
    expect(SRD_CONDITION_EFFECTS.exhaustion?.levels).toEqual({ max: 6, d20_penalty: 2, speed_ft: 5, fatal: 6, long_rest_loss: 1 });
    expect(SRD_CONDITION_EFFECTS.deafened?.modifiers).toEqual([{ target: "hearing.none", op: "set", value: 1 }]);
  });

  it("Paralysé, Étourdi, Inconscient et Pétrifié incluent Neutralisé ; Inconscient inclut aussi À terre", () => {
    expect(profilDEtats({ conditions: sans("paralyzed") }).etats).toEqual(["paralyzed", "incapacitated"]);
    expect(profilDEtats({ conditions: sans("unconscious") }).etats).toEqual(["unconscious", "incapacitated", "prone"]);
    for (const k of ["stunned", "petrified"]) expect(profilDEtats({ conditions: sans(k) }).etats).toContain("incapacitated");
  });

  it("un état inconnu (posé à la main, maison) ne fait rien, sans faire tomber la lecture", () => {
    const p = profilDEtats({ conditions: sans("ensorcele-maison") });
    expect(p.restrictions).toEqual([]);
    expect(p.etats).toEqual(["ensorcele-maison"]);
  });
});

describe("D8 — les restrictions d'actions", () => {
  it("Neutralisé : ni action, ni action Bonus, ni réaction ; il ne parle pas et sa concentration se rompt", () => {
    const p = profilDEtats({ conditions: sans("incapacitated") });
    for (const geste of ["action", "attack", "magic", "bonus", "reaction"] as const) expect(interditParEtats(p, geste, EMPTY_TURN_BUDGET), geste).toBe("incapacitated");
    expect(rompLaConcentration(p)).toBe(true);
    expect(p.restrictions).toContain("no_speech");
    expect(empecheDAgir(["incapacitated"])).toBe("neutralisation");
  });

  it("Paralysé ne bouge plus (Vitesse 0) ; Empoigné et Entravé non plus, mais agissent", () => {
    expect(interditParEtats(profilDEtats({ conditions: sans("paralyzed") }), "movement", EMPTY_TURN_BUDGET)).toBe("paralyzed");
    const empoigne = profilDEtats({ conditions: sans("grappled") });
    expect(interditParEtats(empoigne, "movement", EMPTY_TURN_BUDGET)).toBe("grappled");
    expect(interditParEtats(empoigne, "action", EMPTY_TURN_BUDGET)).toBeNull();
    expect(empecheDAgir(["restrained"])).toBeNull();
  });

  it("Rage (effet qui dure d'une aptitude) : pas de sort, pas de concentration, mais l'attaque reste permise", () => {
    const p = profilDEtats({ conditions: [], effets: [{ sourceId: "barbare", restrictions: ["no_spellcasting", "no_concentration"] }] });
    expect(interditParEtats(p, "magic", EMPTY_TURN_BUDGET)).toBe("effect");
    expect(interditParEtats(p, "attack", EMPTY_TURN_BUDGET)).toBeNull();
    expect(rompLaConcentration(p)).toBe(true);
  });

  it("Lenteur : une seule chose par tour — l'action Bonus après l'action, ou l'inverse, est refusée", () => {
    const p = profilDEtats({ conditions: [], effets: [{ sourceId: "mage", restrictions: ["one_thing_per_turn"] }] });
    expect(interditParEtats(p, "bonus", EMPTY_TURN_BUDGET)).toBeNull();
    expect(interditParEtats(p, "bonus", { ...EMPTY_TURN_BUDGET, action: 0 })).toBe("effect");
    expect(interditParEtats(p, "action", { ...EMPTY_TURN_BUDGET, bonus: 0 })).toBe("effect");
    // Les attaques suivantes d'une action Attaque déjà ouverte restent de la même action.
    expect(interditParEtats(p, "attack", { ...EMPTY_TURN_BUDGET, action: 0, bonus: 0, attacks: 1 })).toBeNull();
  });

  it("Technique de la paume : pas de réaction jusqu'au début de son prochain tour", () => {
    const p = profilDEtats({ conditions: [], effets: [{ sourceId: "moine", restrictions: ["no_reaction"] }] });
    expect(interditParEtats(p, "reaction", EMPTY_TURN_BUDGET)).toBe("effect");
    expect(interditParEtats(p, "action", EMPTY_TURN_BUDGET)).toBeNull();
  });

  it("V4-181 — Forme gazeuse : aucune attaque, même la suivante d'une action Attaque ouverte ; l'action reste permise", () => {
    const p = profilDEtats({ conditions: [], effets: [{ sourceId: "mage", restrictions: ["no_attack"] }] });
    expect(interditParEtats(p, "attack", EMPTY_TURN_BUDGET)).toBe("effect");
    expect(interditParEtats(p, "attack", { ...EMPTY_TURN_BUDGET, attacks: 1 })).toBe("effect");
    expect(interditParEtats(p, "action", EMPTY_TURN_BUDGET)).toBeNull();
  });
});

describe("D9 — les jets subis", () => {
  const rien = profilDEtats({ conditions: [] });
  const contre = (cible: ReturnType<typeof profilDEtats>, auContact: boolean) =>
    situationDAttaque({ assaillant: rien, cible, cibleIds: ["cible"], auContact, jetsPropres: true });

  it("une attaque au contact contre une cible Paralysée a l'avantage et touche en critique ; de loin, l'avantage seul", () => {
    const paralyse = profilDEtats({ conditions: sans("paralyzed") });
    expect(contre(paralyse, true)).toMatchObject({ avantage: "advantage", critiqueAuContact: true });
    expect(contre(paralyse, false)).toMatchObject({ avantage: "advantage", critiqueAuContact: false });
  });

  it("À terre : avantage au contact, désavantage plus loin ; et ses propres attaques ont le désavantage", () => {
    const aTerre = profilDEtats({ conditions: sans("prone") });
    expect(contre(aTerre, true).avantage).toBe("advantage");
    expect(contre(aTerre, false).avantage).toBe("disadvantage");
    expect(situationDAttaque({ assaillant: aTerre, cible: rien, cibleIds: ["x"], auContact: true, jetsPropres: true }).avantage).toBe("disadvantage");
  });

  it("l'avantage et le désavantage s'annulent (Entravé attaque une cible Étourdie)", () => {
    const entrave = profilDEtats({ conditions: sans("restrained") });
    const etourdi = profilDEtats({ conditions: sans("stunned") });
    expect(situationDAttaque({ assaillant: entrave, cible: etourdi, cibleIds: ["x"], auContact: true, jetsPropres: true }).avantage).toBe("normal");
  });

  it("les jets propres de l'assaillant ne comptent pas quand sa fiche les porte déjà (un PJ)", () => {
    const empoisonne = profilDEtats({ conditions: sans("poisoned") });
    expect(situationDAttaque({ assaillant: empoisonne, cible: rien, cibleIds: ["x"], auContact: true, jetsPropres: false }).avantage).toBe("normal");
    expect(situationDAttaque({ assaillant: empoisonne, cible: rien, cibleIds: ["x"], auContact: true, jetsPropres: true }).avantage).toBe("disadvantage");
  });

  it("Aveuglé et Invisible relèvent de la perception quand elle est calculée : pas de double compte", () => {
    const aveugle = profilDEtats({ conditions: sans("blinded"), sansPerception: true });
    expect(contre(aveugle, true).avantage).toBe("normal");
    expect(contre(profilDEtats({ conditions: sans("blinded") }), true).avantage).toBe("advantage");
  });

  it("Armure en adamantium : un critique contre le porteur redevient un coup normal, même au contact d'un Paralysé", () => {
    const p = profilDEtats({ conditions: sans("paralyzed"), effets: [{ sourceId: "armure", rolls: { critical_against: "never" } }] });
    expect(contre(p, true)).toMatchObject({ critiqueAuContact: false, critiqueJamais: true });
  });

  it("Paralysé rate d'office ses sauvegardes de Force et de Dextérité ; Entravé a le désavantage en Dextérité", () => {
    const paralyse = profilDEtats({ conditions: sans("paralyzed") });
    expect(sauvegardeSelonEtats(paralyse, "str")).toBe("fail");
    expect(sauvegardeSelonEtats(paralyse, "dex")).toBe("fail");
    expect(sauvegardeSelonEtats(paralyse, "con")).toBeNull();
    expect(sauvegardeSelonEtats(profilDEtats({ conditions: sans("restrained") }), "dex")).toBe("disadvantage");
  });

  it("Témérité : les attaques contre le porteur ont l'avantage (un effet qui dure, pas un état)", () => {
    const p = profilDEtats({ conditions: [], effets: [{ sourceId: "barbare", rolls: { attacks_against: [{ roll: "advantage", range: "any" }] } }] });
    expect(contre(p, false).avantage).toBe("advantage");
  });
});

describe("au contact", () => {
  it("sur le plan, à 1,5 m ou moins ; sans plan, une attaque au corps à corps", () => {
    expect(estAuContact({ assaillant: { x: 0, y: 0 }, cible: { x: 1.5, y: 0 }, corpsACorps: false })).toBe(true);
    expect(estAuContact({ assaillant: { x: 0, y: 0 }, cible: { x: 3, y: 0 }, corpsACorps: true })).toBe(false);
    expect(estAuContact({ assaillant: null, cible: { x: 3, y: 0 }, corpsACorps: true })).toBe(true);
    expect(estAuContact({ corpsACorps: false })).toBe(false);
  });
});

describe("D10 — le lien à la source", () => {
  const rien = profilDEtats({ conditions: [] });

  it("un Effrayé ne peut s'approcher de sa source ; d'une autre créature, si", () => {
    const p = profilDEtats({ conditions: par("dragon", "frightened") });
    expect(peutSApprocher(p, ["dragon"])).toBe(false);
    expect(peutSApprocher(p, ["gobelin"])).toBe(true);
    // Source inconnue (posé à la main) : rien n'est interdit.
    expect(peutSApprocher(profilDEtats({ conditions: sans("frightened") }), ["dragon"])).toBe(true);
  });

  it("un Effrayé a le désavantage à ses attaques tant que la source est en vue", () => {
    const p = profilDEtats({ conditions: par("dragon", "frightened") });
    const vu = situationDAttaque({ assaillant: p, cible: rien, cibleIds: ["gobelin"], auContact: true, jetsPropres: false, sourceEnVue: () => true });
    const cache = situationDAttaque({ assaillant: p, cible: rien, cibleIds: ["gobelin"], auContact: true, jetsPropres: false, sourceEnVue: () => false });
    expect(vu.avantage).toBe("disadvantage");
    expect(cache.avantage).toBe("normal");
  });

  it("un Charmé ne peut attaquer celle qui le charme", () => {
    const p = profilDEtats({ conditions: par("vampire", "charmed") });
    expect(situationDAttaque({ assaillant: p, cible: rien, cibleIds: ["vampire"], auContact: true, jetsPropres: false }).interdite).toBe(true);
    expect(situationDAttaque({ assaillant: p, cible: rien, cibleIds: ["garde"], auContact: true, jetsPropres: false }).interdite).toBe(false);
  });

  it("un Empoigné a le désavantage contre toute autre cible que celle qui l'empoigne", () => {
    const p = profilDEtats({ conditions: par("ours", "grappled") });
    expect(situationDAttaque({ assaillant: p, cible: rien, cibleIds: ["ours"], auContact: true, jetsPropres: false }).avantage).toBe("normal");
    expect(situationDAttaque({ assaillant: p, cible: rien, cibleIds: ["loup"], auContact: true, jetsPropres: false }).avantage).toBe("disadvantage");
  });

  it("la source vient de l'effet qui pose l'état (Charme-personne posé par la lanceuse)", () => {
    const charme: DurableEffect = { ...SRD_CONDITION_EFFECTS.charmed!, id: "charme-personne", conditions: ["charmed"], source_link: undefined };
    const p = profilDEtats({ conditions: [], effets: [{ sourceId: "lanceuse", conditions: charme.conditions }] });
    expect(situationDAttaque({ assaillant: p, cible: rien, cibleIds: ["lanceuse"], auContact: true, jetsPropres: false }).interdite).toBe(true);
  });
});

describe("le moteur applique les briques : l'attaque, la sauvegarde, l'effet qui dure", () => {
  const masse = npcAttackFromAction({ name: "Mace", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Bludgeoning damage." })!;
  const des = (...valeurs: number[]) => {
    let i = 0;
    return { nextInt: (max: number) => Math.min(max - 1, valeurs[i++]! - 1) };
  };
  const rien = profilDEtats({ conditions: [] });
  const situation = (cible: ReturnType<typeof profilDEtats>, auContact: boolean) => {
    const s = situationDAttaque({ assaillant: rien, cible, cibleIds: ["pj"], auContact, jetsPropres: true });
    return { attacksAgainst: { advantage: s.avantage, critOnHit: s.critiqueAuContact, noCrit: s.critiqueJamais } };
  };

  it("une attaque au contact contre une cible Paralysée : deux d20 (le meilleur), et le coup qui touche est un critique", () => {
    const paralyse = profilDEtats({ conditions: [{ key: "paralyzed", sourceId: null }] });
    // d20 : 4 et 11 → 11 ; 11 + 4 = 15 contre CA 14 : touché, critique au contact, dés doublés (3 + 4).
    const jet = resoudreAttaquePnj(masse, 14, des(4, 11, 3, 4), {}, "normal", situation(paralyse, true));
    expect(jet).toMatchObject({ naturel: 11, touche: true, critique: true, degats: 9 });
    // De loin, pas de critique d'office.
    expect(resoudreAttaquePnj(masse, 14, des(4, 11, 3), {}, "normal", situation(paralyse, false))).toMatchObject({ naturel: 11, critique: false, degats: 5 });
  });

  it("À terre de loin : désavantage, le pire des deux d20", () => {
    const aTerre = profilDEtats({ conditions: [{ key: "prone", sourceId: null }] });
    expect(resoudreAttaquePnj(masse, 14, des(18, 5), {}, "normal", situation(aTerre, false))).toMatchObject({ naturel: 5, touche: false });
  });

  it("une sauvegarde de Dextérité ratée d'office par une cible Étourdie, sans dé", () => {
    const toile = npcAttackFromAction({ name: "Bite", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Piercing damage. Dexterity Saving Throw: DC 11. Failure: The target has the Restrained condition." });
    const etourdi = profilDEtats({ conditions: [{ key: "stunned", sourceId: null }] });
    const issue = sauvegardeSelonEtats(etourdi, "dex");
    const jet = resoudreAttaquePnj(toile!, 10, des(15, 3, 20), { dex: 5 }, "normal", { saveOutcomes: issue ? { dex: issue } : {} });
    expect(jet.sauvegardes).toEqual([{ ability: "dex", dc: 11, total: 0, roll: 0, automatic: true, passed: false }]);
  });

  it("un effet qui dure garde ses briques, de la pose à la ligne stockée et retour", () => {
    const rage: DurableEffect = {
      id: "rage",
      label: { fr: "Rage" },
      conditions: [],
      modifiers: [],
      duration: { unit: "minute", amount: 10 },
      concentration: false,
      ends_on: [],
      token: null,
      restrictions: ["no_spellcasting", "no_concentration"],
    };
    expect(zDurableEffect.safeParse(rage).success).toBe(true);
    const pose = instantiateDurableEffect(rage, { bearer: "pj", source: "pj", activationId: "rage", round: 1, currentTurn: "pj" });
    const relu = effectFromRow({ id: "ligne", ...effectToRow(pose, "barbarian-rage") }, "pj");
    expect(relu?.restrictions).toEqual(["no_spellcasting", "no_concentration"]);
    expect(rompLaConcentration(profilDEtats({ conditions: [], effets: [briquesDeLEffet(relu!)] }))).toBe(true);
  });

  it("une brique vide est refusée par le schéma", () => {
    expect(zDurableEffect.safeParse({ ...SRD_CONDITION_EFFECTS.charmed!, source_link: {} }).success).toBe(false);
    expect(zDurableEffect.safeParse({ ...SRD_CONDITION_EFFECTS.charmed!, rolls: { attacks_against: [] } }).success).toBe(false);
  });
});

describe("V4-105 (suite) — les états sur les tests et sauvegardes", () => {
  const profil = (...cles: string[]) => profilDEtats({ conditions: cles.map((key) => ({ key, sourceId: null })) });

  it("Empoisonné : désavantage à tout test de caractéristique, et donc à l'Initiative", () => {
    expect(testSelonEtats(profil("poisoned"), { ability: "str" })).toEqual({ avantage: "disadvantage", raisons: ["Empoisonné"] });
    expect(testSelonEtats(profil("poisoned"), { ability: "dex", initiative: true }).avantage).toBe("disadvantage");
  });

  it("Neutralisé : désavantage à l'Initiative seulement ; Invisible : avantage ; les deux s'annulent", () => {
    expect(testSelonEtats(profil("incapacitated"), { ability: "dex" }).avantage).toBe("normal");
    expect(testSelonEtats(profil("incapacitated"), { ability: "dex", initiative: true }).avantage).toBe("disadvantage");
    expect(testSelonEtats(profil("stunned"), { ability: "dex", initiative: true }).avantage).toBe("disadvantage");
    expect(testSelonEtats(profil("incapacitated", "invisible"), { ability: "dex", initiative: true }).avantage).toBe("normal");
  });

  it("Effrayé : désavantage aux tests tant que la source est en vue", () => {
    const effraye = profilDEtats({ conditions: [{ key: "frightened", sourceId: "dragon" }] });
    expect(testSelonEtats(effraye, { ability: "wis" })).toEqual({ avantage: "disadvantage", raisons: ["la source de sa peur est en vue"] });
    expect(testSelonEtats(effraye, { ability: "wis", sourceEnVue: () => false }).avantage).toBe("normal");
  });

  it("aucun état : rien ne change", () => {
    expect(testSelonEtats(profil(), { ability: "cha" })).toEqual({ avantage: "normal", raisons: [] });
  });

  it("un état écrit par son nom lisible est le même état", () => {
    expect(cleDEtat("Empoisonné")).toBe("poisoned");
    expect(cleDEtat("Poisoned")).toBe("poisoned");
    expect(cleDEtat(" entravé ")).toBe("restrained");
    expect(cleDEtat("Assourdi")).toBe("deafened");
    expect(cleDEtat("Maudit par la sorcière")).toBe("Maudit par la sorcière");
    expect(sauvegardeSelonEtats(profil("Entravé"), "dex")).toBe("disadvantage");
    expect(profil("Paralysé").etats).toEqual(["paralyzed", "incapacitated"]);
  });

  it("le jet d'un PNJ : raté d'office sans dé, ou deux d20", () => {
    const des = (...faces: number[]) => ({ nextInt: () => (faces.shift() ?? 1) - 1 });
    expect(resoudreJetPnj(5, 10, des(20), "fail")).toEqual({ naturel: 0, total: 0, reussi: false, automatique: true });
    expect(resoudreJetPnj(2, 15, des(4, 17), "advantage")).toEqual({ naturel: 17, total: 19, reussi: true });
    expect(resoudreJetPnj(2, 15, des(4, 17), "disadvantage")).toEqual({ naturel: 4, total: 6, reussi: false });
    expect(resoudreJetPnj(2, 15, des(13), null)).toEqual({ naturel: 13, total: 15, reussi: true });
  });
});

describe("V4-105 (suite) — combiner toutes les sources d'avantage", () => {
  it("un avantage et deux désavantages : un jet normal, jamais deux à deux", () => {
    expect(combinerTous("advantage", "disadvantage", "disadvantage")).toBe("normal");
    expect(combinerTous("normal", "disadvantage")).toBe("disadvantage");
    expect(combinerTous()).toBe("normal");
  });

  it("Effrayé et Empoisonné à la fois, et une raison de sauvegarde par état", () => {
    const p = profilDEtats({ conditions: [{ key: "poisoned", sourceId: null }, { key: "frightened", sourceId: "x" }] });
    expect(testSelonEtats(p, { ability: "str" })).toEqual({ avantage: "disadvantage", raisons: ["Empoisonné", "la source de sa peur est en vue"] });
    const paralyse = profilDEtats({ conditions: [{ key: "paralyzed", sourceId: null }, { key: "restrained", sourceId: null }] });
    expect(raisonsDeSauvegarde(paralyse, "dex")).toEqual(["Paralysé", "Entravé"]);
    expect(raisonsDeSauvegarde(paralyse, "wis")).toEqual([]);
  });
});

describe("V4-105 (suite) — s'approcher de ce qui l'effraie", () => {
  const effraye = profilDEtats({ conditions: [{ key: "frightened", sourceId: "dragon" }] });
  const dragon = { ids: ["l-dragon", "dragon"], pos: { x: 10, y: 0 } };
  const garde = { ids: ["l-garde"], pos: { x: 3, y: 0 } };

  it("un pas vers la source de sa peur est interdit ; vers une autre créature, non", () => {
    expect(approchesInterdites(effraye, { avant: { x: 0, y: 0 }, apres: { x: 3, y: 0 }, creatures: [dragon, garde] })).toEqual(["l-dragon"]);
  });

  it("s'éloigner ou tourner autour à même distance reste permis", () => {
    expect(approchesInterdites(effraye, { avant: { x: 4, y: 0 }, apres: { x: 1, y: 0 }, creatures: [dragon] })).toEqual([]);
    expect(approchesInterdites(effraye, { avant: { x: 10, y: 6 }, apres: { x: 10, y: -6 }, creatures: [dragon] })).toEqual([]);
  });

  it("sans source connue (posé à la main), rien n'est interdit", () => {
    const sansSource = profilDEtats({ conditions: [{ key: "frightened", sourceId: null }] });
    expect(approchesInterdites(sansSource, { avant: { x: 0, y: 0 }, apres: { x: 3, y: 0 }, creatures: [dragon] })).toEqual([]);
  });
});

describe("V4-105 (suite) — les états qui ont une source", () => {
  it("Charmé, Effrayé, Empoigné demandent par qui, sous leur clé ou leur nom ; les autres non", () => {
    expect([...ETATS_A_SOURCE].sort()).toEqual(["charmed", "frightened", "grappled"]);
    expect(demandeUneSource("Effrayé")).toBe(true);
    expect(demandeUneSource("grappled")).toBe(true);
    expect(demandeUneSource("À terre")).toBe(false);
    expect(CLE_ETAT_POSE("Effrayé")).toBe("etat_pose:frightened");
  });
});

describe("V4-192 — jets subis réservés à certains types de créature", () => {
  const rien = profilDEtats({ conditions: [] });
  const protege = profilDEtats({
    conditions: [],
    effets: [{ sourceId: "paladin", rolls: { attacks_against: [{ roll: "disadvantage", range: "any", from_creature_types: ["fiend", "undead"] }] } }],
  });
  const contre = (typeDeLAssaillant: string | null) =>
    situationDAttaque({ assaillant: rien, cible: protege, cibleIds: ["cible"], auContact: true, jetsPropres: true, typeDeLAssaillant });

  it("Protection contre le mal et le bien : un Fiélon attaque avec le désavantage, un Humanoïde non", () => {
    expect(contre("fiend")).toMatchObject({ avantage: "disadvantage" });
    expect(contre("fiend").raisons).toContain("la cible est protégée contre les créatures de ce type");
    expect(contre("humanoid").avantage).toBe("normal");
  });

  it("un assaillant de type inconnu n'est pas gêné", () => {
    expect(contre(null).avantage).toBe("normal");
  });
});

describe("V4-195 — Flou : les sens qui ne se fient pas à la vue n'y sont pas gênés", () => {
  const rien = profilDEtats({ conditions: [] });
  const floue = profilDEtats({ conditions: [], effets: [{ sourceId: "mage", rolls: { attacks_against: [{ roll: "disadvantage", range: "any", unless_attacker_senses: ["blindsight", "truesight"] }] } }] });
  const contre = (sensDeLAssaillant?: Record<string, number>) => situationDAttaque({ assaillant: rien, cible: floue, cibleIds: ["cible"], auContact: true, jetsPropres: true, ...(sensDeLAssaillant ? { sensDeLAssaillant } : {}) });

  it("un assaillant ordinaire a le Désavantage ; doté de vision aveugle ou véritable, non", () => {
    expect(contre().avantage).toBe("disadvantage");
    expect(contre({ darkvision: 18 }).avantage).toBe("disadvantage");
    expect(contre({ blindsight: 3 }).avantage).toBe("normal");
    expect(contre({ truesight: 36 }).avantage).toBe("normal");
  });
});

describe("V4-193 — immunité d'état contre une source de certains types", () => {
  const protege = { sourceId: "paladin", immuniteContre: { conditions: ["charmed", "frightened"], creature_types: ["fiend", "undead"] } };
  const typeDe = (id: string) => (id === "diablotin" ? "fiend" : id === "mage" ? "humanoid" : null);

  it("Charmé par un Fiélon n'a aucun effet ; Charmé par un mage, si", () => {
    const parLeFielon = profilDEtats({ conditions: [{ key: "charmed", sourceId: "diablotin" }], effets: [protege], typeDeLaSource: typeDe });
    expect(parLeFielon.etats).toEqual([]);
    expect(parLeFielon.liens).toEqual([]);
    const parLeMage = profilDEtats({ conditions: [{ key: "charmed", sourceId: "mage" }], effets: [protege], typeDeLaSource: typeDe });
    expect(parLeMage.etats).toEqual(["charmed"]);
  });

  it("sans source connue, l'état compte", () => {
    expect(profilDEtats({ conditions: [{ key: "frightened", sourceId: null }], effets: [protege], typeDeLaSource: typeDe }).etats).toEqual(["frightened"]);
  });
});

describe("V4-195 — Malédiction : le Désavantage aux attaques contre le seul lanceur", () => {
  const rien = profilDEtats({ conditions: [] });
  const maudit = profilDEtats({ conditions: [], effets: [{ sourceId: "clerc", source_link: { source_attack_disadvantage: true } }] });

  it("contre le lanceur, le désavantage ; contre une autre cible, rien", () => {
    const contreLeLanceur = situationDAttaque({ assaillant: maudit, cible: rien, cibleIds: ["clerc"], auContact: true, jetsPropres: false });
    expect(contreLeLanceur.avantage).toBe("disadvantage");
    expect(contreLeLanceur.raisons).toContain("une malédiction de sa cible le gêne");
    expect(situationDAttaque({ assaillant: maudit, cible: rien, cibleIds: ["guerriere"], auContact: true, jetsPropres: false }).avantage).toBe("normal");
  });
});
