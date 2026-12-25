import { describe, expect, it } from "vitest";
import { applyPatches } from "./patches";
import { partagerLesPv } from "./effectList";
import { garderLaVitesseDAura, vitesseDAuraGardee } from "./auras";
import { onceAJouer, onceApresLaRegle } from "./activation";
import { optionEnBonusDuSolo } from "./sortsRapides";
import { aurasDeLaLanceuseSur, saveRuleOutcome } from "./forcedSaveFailure";
import { figerZone } from "./zones";
import { runEffectList } from "./effectList";
import { demiDeplacementRestant, pasSurLeDemiDeplacement, placesDuDemiDeplacement, placesParZones, poserDemiDeplacement, suiteDeLOpportunite } from "./vengeurImplacable";
import { distance } from "./geometry";
import type { SpacePlan } from "../worldgen/spacePlan";
import type { ResolvedFeature } from "./sheet";
import { applyRollOperations, attaquesEnRetour, EMPTY_TURN_USAGE, eligibleReactions, outcomeOf, type PendingRoll } from "./rollWindow";
import type { Activation } from "../schemas/rule-blocks/playable";

/** V4-197 — les briques des serments du Manuel, sur des données inventées (jamais le texte personnel). */
const feature = (key: string, extra: Partial<ResolvedFeature> = {}): ResolvedFeature => ({ key, label: key, source: "test", modifiers: [], ...extra });

describe("V4-197 — une aura qui suit le rayon d'une autre", () => {
  const protection = feature("aura-test", { auras: [{ radius: 3, affects: "allies", self: false, modifiers: [] }] });
  const suiveuse = feature("aura-suiveuse", { auras: [{ radius: 3, radius_of: "aura-test", affects: "allies", self: false, modifiers: [] }] });
  const zone = feature("zone-suiveuse", {
    activation: {
      activations: [],
      durable_effects: [
        {
          id: "ange",
          label: { fr: "Ange" },
          conditions: [],
          modifiers: [],
          duration: { unit: "minute", amount: 10 },
          concentration: false,
          ends_on: [],
          token: null,
          zone: { area: { shape: "emanation", size: 3, origin: "self" }, size_of: "aura-test", anchor: "bearer", affects: "enemies", aura: true },
        },
      ],
    },
  });
  const etendue = feature("etendue", { patches: [{ rule: "aura-test", field: "aura.radius", value: 9 }] });

  it("sans retouche : le rayon écrit", () => {
    const [, s] = applyPatches([protection, suiveuse]);
    expect(s!.auras![0]!.radius).toBe(3);
  });

  it("l'aura suivie retouchée à 9 m : l'aura et la zone suiveuses aussi", () => {
    const out = applyPatches([protection, suiveuse, zone, etendue]);
    expect(out[1]!.auras![0]!.radius).toBe(9);
    expect(out[2]!.activation!.durable_effects[0]!.zone!.area.size).toBe(9);
  });

  it("la règle suivie absente : le rayon écrit reste", () => {
    const [s] = applyPatches([suiveuse, etendue]);
    expect(s!.auras![0]!.radius).toBe(3);
  });
});

describe("V4-197 — une réaction au jet d'une créature qui porte son effet", () => {
  const activation: Activation = {
    id: "riposte-test",
    label: { fr: "Riposte d'essai" },
    cost: { action: "reaction", resources: [] },
    targets: { kind: "self" },
    effects: [],
    variants: null,
    trigger: { on: "roll", roll: "attack", subject: "enemy", when: "rolled", roller_bears_effect: "voeu-test" },
  };
  const jet: PendingRoll = { kind: "attack", roller: "orc", target: "brann", natural: 12, total: 17, critRange: 20, ac: 16, dc: null, acBonus: 0, damage: null };
  const offres = (marks: { effect: string; source: string }[]) =>
    eligibleReactions({
      roll: jet,
      candidates: [{ actorId: "aldric", ruleKey: "serment-test", activation, resources: [], used: {}, usage: EMPTY_TURN_USAGE, ownTurnIndex: 0 }],
      ctx: { actors: { aldric: { conditions: [], features: [], numbers: {} }, orc: { conditions: [], features: [], numbers: {}, marks } } },
      teams: { aldric: "pj", brann: "pj", orc: "mj" },
      stamp: null,
      rng: { nextInt: () => 0 },
    }).choices.length;

  it("l'assaillant porte l'effet posé par celui qui réagit : offerte", () => expect(offres([{ effect: "voeu-test", source: "aldric" }])).toBe(1));
  it("posé par un autre, ou absent : non", () => {
    expect(offres([{ effect: "voeu-test", source: "brann" }])).toBe(0);
    expect(offres([])).toBe(0);
  });
});

describe("V4-197 — l'attaque en retour de la même réaction", () => {
  const attaque: PendingRoll = { kind: "attack", roller: "participant:orc", target: "brann", natural: 12, total: 17, critRange: 20, ac: 16, dc: null, acBonus: 0, damage: null };
  const defense = { actorId: "aldric", operations: [{ op: "ac_bonus" as const, value: { op: "num" as const, value: 3 } }, { op: "weapon_attack" as const, against: "roller" as const, if_missed: true as const }] };

  it("« si elle rate » : la CA relevée fait rater, l'attaque en retour part contre l'assaillant", () => {
    const { roll } = applyRollOperations(attaque, [{ ...defense, numbers: {} }], { nextInt: () => 0 });
    expect(outcomeOf(roll)).toBe("miss");
    expect(attaquesEnRetour(roll, [defense])).toEqual([{ actorId: "aldric", cible: "participant:orc", melee: false }]);
  });

  it("l'attaque touche malgré tout : pas d'attaque en retour", () => {
    const { roll } = applyRollOperations({ ...attaque, total: 25 }, [{ ...defense, numbers: {} }], { nextInt: () => 0 });
    expect(attaquesEnRetour(roll, [defense])).toEqual([]);
  });

  it("sans condition, au contact : toujours (Esprit de la vengeance)", () => {
    const esprit = { actorId: "aldric", operations: [{ op: "weapon_attack" as const, against: "roller" as const, reach: "melee" as const }] };
    expect(attaquesEnRetour({ ...attaque, total: 25 }, [esprit])).toEqual([{ actorId: "aldric", cible: "participant:orc", melee: true }]);
  });
});

describe("V4-197 — l'état d'un coup de zone qui tombe aux dégâts et ouvre l'Avantage", () => {
  it("figé avec la zone : la tenue garde « jusqu'à des dégâts » et les attaques avec l'Avantage", () => {
    const zone = figerZone(
      {
        area: { shape: "emanation", size: 3, origin: "self" },
        anchor: "bearer",
        affects: "enemies",
        aura: true,
        hits: [{ when: ["turn_start"], save: { ability: "wis", dc: { op: "ref", name: "spell_save_dc" } }, conditions: ["frightened"], hold: { rounds: 10, ends_on_damage: true, attacks_against: [{ roll: "advantage", range: "any" }] } }],
      },
      { spell_save_dc: 17 },
    );
    expect(zone.hits![0]!.save!.dc).toBe(17);
    expect(zone.hits![0]!.hold).toEqual({ rounds: 10, ends_on_damage: true, attacks_against: [{ roll: "advantage", range: "any" }] });
  });
});

describe("V4-197 — l'attaque d'Opportunité qui arrête la cible", () => {
  it("les deux drapeaux : la marque Vitesse 0 et la moitié de la Vitesse en mètres", () => {
    expect(suiteDeLOpportunite({ surLaTouche: { speedZero: true, moveHalf: true, vitesseMetres: 9 }, assaillant: "Aldric", cible: "l'orc" })).toEqual({
      marque: "immobilise",
      phrase: "Vengeur implacable : la Vitesse de l'orc tombe à 0 jusqu'à la fin du tour ; Aldric peut se déplacer de 4,5 m sans provoquer d'attaque d'Opportunité.",
    });
  });
  it("sans la règle : rien", () => expect(suiteDeLOpportunite({ surLaTouche: undefined, assaillant: "Aldric", cible: "l'orc" })).toEqual({ marque: null, phrase: null }));
});

describe("V4-197 — des PV temporaires partagés entre les cibles", () => {
  const acteurs = { actors: { aldric: { conditions: [], features: [], numbers: { "class.level": 5 } }, brann: { conditions: [], features: [], numbers: {} }, lyra: { conditions: [], features: [], numbers: {} } } };
  it("2d8 + niveau lancés une fois, à parts égales, le reste aux premières cibles", () => {
    const r = runEffectList({
      effects: [{ action: "temp_hp", who: "target", amount: { op: "add", args: [{ op: "dice", count: { op: "num", value: 2 }, faces: 8 }, { op: "ref", name: "class.level" }] }, split: true }],
      durableEffects: [],
      actorId: "aldric",
      targetIds: ["aldric", "brann", "lyra"],
      ctx: acteurs,
      originId: "exaltation",
      currentTurn: null,
      round: 1,
      rng: { nextInt: () => 2 },
    });
    // Deux d8 à 3 (nextInt 2 → 3) + 5 = 11 : 4, 4, 3.
    if (!r.ok) throw new Error(r.detail);
    expect(r.effects.filter((e) => e.action === "temp_hp").map((e) => (e.action === "temp_hp" ? [e.who, e.amount] : null))).toEqual([["aldric", 4], ["brann", 4], ["lyra", 3]]);
  });
  it("le total déjà tiré et les parts choisies (esquisse A) : aucun dé relancé", () => {
    const r = runEffectList({
      effects: [{ action: "temp_hp", who: "target", amount: { op: "dice", count: { op: "num", value: 2 }, faces: 8 }, split: true, chosen: true }],
      durableEffects: [],
      actorId: "aldric",
      targetIds: ["aldric", "brann", "lyra"],
      ctx: acteurs,
      originId: "exaltation",
      currentTurn: null,
      round: 1,
      rng: { nextInt: () => { throw new Error("aucun dé"); } },
      partage: { total: 14, parts: { aldric: 2, brann: 8, lyra: 4 } },
    });
    if (!r.ok) throw new Error(r.detail);
    expect(r.effects.filter((e) => e.action === "temp_hp").map((e) => (e.action === "temp_hp" ? e.amount : null))).toEqual([2, 8, 4]);
  });
});

describe("V4-197 — Adversité diminuée (sauvegardes contre la lanceuse dans son aura)", () => {
  const regle = { caster_effect: "forme-ancienne", within_own_aura: "aura-x", channel_divinity: true as const, imposed_by_caster: false, outcome: "disadvantage" as const };
  const base = { spellKey: "eclair", casterId: "pj", targetConditions: [] };
  it("désavantage seulement si la lanceuse porte l'effet et que la cible est dans l'aura", () => {
    expect(saveRuleOutcome([regle], { ...base, casterConditions: [], casterEffects: ["forme-ancienne"], withinAurasOf: ["aura-x"] })).toBe("disadvantage");
    expect(saveRuleOutcome([regle], { ...base, casterConditions: [], casterEffects: [], withinAurasOf: ["aura-x"] })).toBeNull();
    expect(saveRuleOutcome([regle], { ...base, casterConditions: [], casterEffects: ["forme-ancienne"], withinAurasOf: [] })).toBeNull();
  });
  it("vaut contre une option de Conduit divin seulement si la règle le dit", () => {
    const cd = { ...base, spellKey: "courroux", casterConditions: [], casterEffects: ["forme-ancienne"], withinAurasOf: ["aura-x"], channelDivinity: true };
    expect(saveRuleOutcome([regle], cd)).toBe("disadvantage");
    expect(saveRuleOutcome([{ ...regle, channel_divinity: undefined }], cd)).toBeNull();
  });
  it("l'aura couvre une adversaire à son rayon (agrandi), ou dite à la main sans plan", () => {
    const aptitudes = [{ key: "aura-x", auras: [{ radius: 9 }] }];
    const lanceuse = { id: "l1", pos: { x: 0, y: 0 }, team: "pj" };
    expect(aurasDeLaLanceuseSur({ regles: [regle], aptitudes, lanceuse, cible: { pos: { x: 6, y: 0 }, team: "adv" } })).toEqual(["aura-x"]);
    expect(aurasDeLaLanceuseSur({ regles: [regle], aptitudes, lanceuse, cible: { pos: { x: 12, y: 0 }, team: "adv" } })).toEqual([]);
    expect(aurasDeLaLanceuseSur({ regles: [regle], aptitudes, lanceuse, cible: { pos: { x: 3, y: 0 }, team: "pj" } })).toEqual([]);
    expect(aurasDeLaLanceuseSur({ regles: [regle], aptitudes, lanceuse, cible: { pos: null, team: "adv", declared: ["l1"] } })).toEqual(["aura-x"]);
  });
});

describe("V4-197 — Sorts rapides en solo", () => {
  const features = [
    {
      activation: {
        activations: [
          {
            id: "rapides",
            label: { fr: "Sorts rapides" },
            requires: { op: "bears_effect" as const, who: "self" as const, key: "forme" },
            cost: { action: "none" as const, resources: [] },
            targets: { kind: "self" as const },
            effects: [],
            variants: null,
            cast_options: [{ id: "r", label: { fr: "Sort rapide" }, cost: { resources: [] }, changes: { action: "bonus" as const }, only_action_spells: true as const }],
          },
        ],
      },
    },
  ] as unknown as Parameters<typeof optionEnBonusDuSolo>[0]["features"];
  it("se lance en action Bonus pendant la forme, pour un sort d'une action que la phrase demande ainsi", () => {
    expect(optionEnBonusDuSolo({ features, effetsPortes: ["forme"], coutDuSort: "action", phrase: "je lance Éclair en action bonus" })).toBe("Sort rapide");
    expect(optionEnBonusDuSolo({ features, effetsPortes: [], coutDuSort: "action", phrase: "je lance Éclair en action bonus" })).toBeNull();
    expect(optionEnBonusDuSolo({ features, effetsPortes: ["forme"], coutDuSort: "action", phrase: "je lance Éclair" })).toBeNull();
    expect(optionEnBonusDuSolo({ features, effetsPortes: ["forme"], coutDuSort: "reaction", phrase: "en action bonus" })).toBeNull();
  });
});

describe("V4-197 — une activation qui suit une autre règle (after_rule)", () => {
  it("date la règle suivie seulement quand une règle du personnage dit la suivre", () => {
    const features = [{ activation: { activations: [{ after_rule: ["chatiment"] }] } }];
    expect(onceAJouer("chatiment", features)).toEqual([onceApresLaRegle("chatiment")]);
    expect(onceAJouer("autre", features)).toEqual([]);
    expect(onceAJouer("chatiment", [{}])).toEqual([]);
  });

  it("`<règle>#<activation>` ne date que cette activation de la règle (Foulée destructrice après Porté par le vent)", () => {
    const features = [{ activation: { activations: [{ after_rule: ["credo#vent", "credo#vent-credo"] }] } }];
    expect(onceAJouer("credo", features, "vent")).toEqual([onceApresLaRegle("credo#vent")]);
    expect(onceAJouer("credo", features, "deluge")).toEqual([]);
    expect(onceAJouer("credo", features)).toEqual([]);
  });
});

describe("V4-197 — Aura d'entrain jusqu'à la fin du tour suivant", () => {
  it("le bonus gagné à son tour 3 vaut encore à son tour 4, plus au 5", () => {
    const once = garderLaVitesseDAura({}, 10, "3:1");
    expect(vitesseDAuraGardee(once, "3:1")).toBe(10);
    expect(vitesseDAuraGardee(once, "4:1")).toBe(10);
    expect(vitesseDAuraGardee(once, "5:1")).toBe(0);
  });
  it("un bonus tombé est retiré quand on en garde un nouveau", () => {
    const once = garderLaVitesseDAura({ "aura-de-vitesse:10": "1:0", autre: "1:0" }, 10, "4:0");
    expect(once).toEqual({ autre: "1:0", "aura-de-vitesse:10": "4:0" });
  });
});

describe("V4-197 — Châtiment d'exaltation, le partage choisi (esquisse A)", () => {
  it("les parts choisies passent dans l'ordre, bornées par ce qui reste ; sans parts, parts égales", () => {
    expect(partagerLesPv(14, ["a", "b", "c"], { a: 2, b: 8, c: 4 })).toEqual([2, 8, 4]);
    expect(partagerLesPv(14, ["a", "b", "c"], { a: 10, b: 10 })).toEqual([10, 4, 0]);
    expect(partagerLesPv(14, ["a", "b", "c"])).toEqual([5, 5, 4]);
  });
});

describe("V4-197 — Vengeur implacable : le demi-déplacement se compte", () => {
  it("pose les mètres au tour en cours, les retire pas à pas, et signale le dépassement", () => {
    const once = poserDemiDeplacement({}, "r2t1", 4.5);
    expect(demiDeplacementRestant(once, "r2t1")).toBe(4.5);
    expect(demiDeplacementRestant(once, "r2t2")).toBeNull();
    const pas = pasSurLeDemiDeplacement(once, "r2t1", 3);
    expect(pas).toEqual({ reste: 1.5, over: false, moved: 3 });
    expect(pasSurLeDemiDeplacement(poserDemiDeplacement(once, "r2t1", pas!.reste), "r2t1", 3)?.over).toBe(true);
    expect(pasSurLeDemiDeplacement({}, "r2t1", 3)).toBeNull();
  });
});

describe("V4-197 — Vengeur implacable : les places du demi-déplacement en solo (esquisse A)", () => {
  const salle: SpacePlan = { width: 20, depth: 12, exits: [], furniture: [], unplaced: [] };
  const at = { pj: { x: 5, y: 5 }, orc: { x: 6, y: 5 }, gobelin: { x: 13, y: 5 }, lyra: { x: 5, y: 11 } };
  const places = placesDuDemiDeplacement({
    plan: salle,
    at,
    pjId: "pj",
    metres: 4.5,
    arrete: "orc",
    ennemis: [{ id: "orc", label: "l'orc" }, { id: "gobelin", label: "le gobelin" }],
    allies: [{ id: "lyra", label: "Lyra" }],
  });

  it("propose Rester d'abord, puis s'écarter, rejoindre un allié, aller vers un autre ennemi", () => {
    expect(places.map((p) => p.cle)).toEqual(["rester", "ecarter", "allie:lyra", "ennemi:gobelin"]);
    expect(places[0]!.point).toEqual({ x: 5, y: 5 });
  });

  it("chaque place tient dans le demi-déplacement, et s'écarter éloigne des ennemis", () => {
    for (const p of places) expect(distance(at.pj, p.point)).toBeLessThanOrEqual(4.5 + 1e-6);
    const ecart = places.find((p) => p.cle === "ecarter")!;
    expect(distance(ecart.point, at.orc)).toBeGreaterThan(distance(at.pj, at.orc));
    expect(places.find((p) => p.cle === "ennemi:gobelin")!.label).toBe("Aller vers le gobelin");
  });

  it("un sol difficile raccourcit chaque place (le mouvement compte double)", () => {
    const difficile = placesDuDemiDeplacement({
      plan: salle,
      at,
      pjId: "pj",
      metres: 4.5,
      arrete: "orc",
      ennemis: [{ id: "orc", label: "l'orc" }, { id: "gobelin", label: "le gobelin" }],
      allies: [{ id: "lyra", label: "Lyra" }],
      terrain: { facteur: () => 2 },
    });
    const ecart = difficile.find((p) => p.cle === "ecarter")!;
    expect(distance(at.pj, ecart.point)).toBeLessThanOrEqual(2.25 + 0.3);
    expect(ecart.metres).toBeLessThan(places.find((p) => p.cle === "ecarter")!.metres);
  });

  it("l'ennemi arrêté n'est pas une destination, et sans mètres rien que Rester", () => {
    expect(places.some((p) => p.cle === "ennemi:orc")).toBe(false);
    expect(placesDuDemiDeplacement({ plan: salle, at, pjId: "pj", metres: 0, arrete: "orc", ennemis: [], allies: [] }).map((p) => p.cle)).toEqual(["rester"]);
  });
});

describe("V4-197 — Vengeur implacable : les places sans plan, par zones", () => {
  const present = [
    { entityId: "orc", zone: "engaged" as const },
    { entityId: "gob", zone: "near" as const },
    { entityId: "lyra", zone: "near" as const },
    { entityId: "loin", zone: "far" as const },
    { entityId: "chat", zone: "engaged" as const, disposition: "familier" },
  ];
  const places = placesParZones({
    present,
    arrete: "orc",
    ennemis: [{ entityId: "orc", label: "l'orc" }, { entityId: "gob", label: "le gobelin" }, { entityId: "loin", label: "l'archer" }],
    allies: [{ entityId: "lyra", label: "Lyra" }],
  });

  it("rester, s'éloigner du contact, rejoindre un allié proche, aller vers un autre ennemi proche ; pas au loin", () => {
    expect(places.map((p) => p.cle)).toEqual(["rester", "ecarter", "allie:lyra", "ennemi:gob"]);
  });

  it("chaque place dit les zones qui changent ; le familier suit", () => {
    expect(places.find((p) => p.cle === "ecarter")!.zones).toEqual([{ entityId: "orc", zone: "near" }]);
    expect(places.find((p) => p.cle === "allie:lyra")!.zones).toEqual([
      { entityId: "orc", zone: "near" },
      { entityId: "lyra", zone: "engaged" },
    ]);
    expect(places[0]!.zones).toEqual([]);
  });

  it("personne au contact : pas de place pour s'éloigner", () => {
    expect(placesParZones({ present: [{ entityId: "gob", zone: "near" }], arrete: "orc", ennemis: [{ entityId: "gob", label: "le gobelin" }], allies: [] }).map((p) => p.cle)).toEqual(["rester", "ennemi:gob"]);
  });
});
