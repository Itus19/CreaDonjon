import { describe, expect, it } from "vitest";
import { zActivationBlockData, type Activation, type EventOperation, type EventTrigger } from "../schemas/rule-blocks/playable";
import { annulationParSauvegarde, caracDeLaSauvegardeDAnnulation, decisionDeChute, declencheurRepond, distanceDeZone, initiativeUtile, offresDeReaction, pnjContreLeSort, poserOffreDeReaction, reactionsAUnEvenement, retirerOffreDeReaction, robustesseDesTraits } from "./reactionsAuxEvenements";
import { EMPTY_TURN_USAGE } from "./rollWindow";
import { rechargeAtInitiative, rechargeTrackers } from "./resourceRecharge";
import { applyEffects, type TurnState } from "./turn";

const num = (value: number) => ({ op: "num" as const, value });
function operation<K extends EventOperation["op"]>(a: Activation, op: K): Extract<EventOperation, { op: K }> {
  const o = (a.event_operations ?? []).find((x) => x.op === op);
  if (!o) throw new Error(`opération ${op} absente`);
  return o as Extract<EventOperation, { op: K }>;
}
function declencheur(a: Activation): EventTrigger {
  if (a.trigger?.on !== "event") throw new Error("pas un événement");
  return a.trigger;
}

/** Contresort (SRD 5.2.1, sort de niveau 3) : réaction quand une créature à 18 m lance un sort ; sauvegarde de Con contre le DD de sorts, échec : le sort se dissipe. */
const contresort = zActivationBlockData.parse({
  activations: [
    {
      id: "counterspell",
      label: { fr: "Contresort" },
      cost: { action: "reaction", resources: [], slot: { level: 3 } },
      targets: { kind: "self" },
      effects: [],
      variants: null,
      trigger: { on: "event", event: "spell_cast", subject: "any", range: { value: 18, unit: "m" } },
      event_operations: [{ op: "cancel", save: { ability: "con", dc: { op: "ref", name: "spell_save_dc" } } }],
    },
  ],
}).activations[0]!;

/** Représailles (Berserker 14) : subir des dégâts d'une créature à 1,5 m ; une attaque au corps à corps contre elle. */
const represailles = zActivationBlockData.parse({
  activations: [
    {
      id: "retaliation",
      label: { fr: "Représailles" },
      cost: { action: "reaction", resources: [] },
      targets: { kind: "self" },
      effects: [],
      variants: null,
      trigger: { on: "event", event: "damaged", subject: "self", range: { value: 1.5, unit: "m" } },
      event_operations: [{ op: "weapon_attack", reach: "melee" }],
    },
  ],
}).activations[0]!;

/** Acharnement (orc) : tomber à 0 PV sans être tué ; rester à 1 PV, une fois par repos long. */
const acharnement = zActivationBlockData.parse({
  activations: [
    {
      id: "relentless-endurance",
      label: { fr: "Acharnement" },
      cost: { action: "none", resources: [{ key: "relentless-endurance", amount: num(1) }] },
      targets: { kind: "self" },
      effects: [],
      variants: null,
      trigger: { on: "event", event: "drops_to_zero", subject: "self", automatic: true },
      event_operations: [{ op: "stay_at_1" }],
    },
  ],
}).activations[0]!;

/** Rage persistante (Barbare 15) : au jet d'Initiative, toutes les Rages reviennent, une fois par repos long. */
const ragePersistante: Activation = zActivationBlockData.parse({
  activations: [
    {
      id: "persistent-rage",
      label: { fr: "Rage persistante" },
      cost: { action: "none", resources: [{ key: "persistent-rage", amount: num(1) }] },
      targets: { kind: "self" },
      effects: [{ action: "restore_resource", who: "self", key: "rage", all: true }],
      variants: null,
      trigger: { on: "event", event: "initiative", subject: "self", automatic: true },
    },
  ],
}).activations[0]!;

describe("A8 — réagir à un événement", () => {
  it("Contresort se propose quand une créature à 18 m lance un sort, pas au-delà", () => {
    const t = declencheur(contresort);
    expect(declencheurRepond(t, { event: "spell_cast", relation: "enemy", distanceM: 9 })).toBe(true);
    expect(declencheurRepond(t, { event: "spell_cast", relation: "enemy", distanceM: 18 })).toBe(true);
    expect(declencheurRepond(t, { event: "spell_cast", relation: "enemy", distanceM: 24 })).toBe(false);
    // Sans plan, la distance n'est pas connue : la zone l'a déjà estimée, ou l'on fait confiance.
    expect(declencheurRepond(t, { event: "spell_cast", relation: "enemy", distanceM: null })).toBe(true);
    // Son propre sort ne se contre pas.
    expect(declencheurRepond(t, { event: "spell_cast", relation: "self", distanceM: 0 })).toBe(false);
    expect(declencheurRepond(t, { event: "damaged", relation: "self", distanceM: 0 })).toBe(false);
  });

  it("Représailles répond aux dégâts d'une créature au contact, pas d'un archer à 9 m", () => {
    const t = declencheur(represailles);
    expect(declencheurRepond(t, { event: "damaged", relation: "self", distanceM: 1.5 })).toBe(true);
    expect(declencheurRepond(t, { event: "damaged", relation: "self", distanceM: 9 })).toBe(false);
  });

  it("trie les réactions d'une fiche : seules celles de l'événement, jamais celles d'un jet", () => {
    const bouclier = { ...contresort, id: "shield", trigger: { on: "roll" as const, roll: "attack" as const, subject: "attack_against_self" as const, when: "hit" as const }, event_operations: undefined };
    const r = reactionsAUnEvenement(
      [
        { ruleKey: "counterspell", activation: contresort },
        { ruleKey: "shield", activation: bouclier },
        { ruleKey: "berserker-retaliation", activation: represailles },
      ],
      { event: "spell_cast", relation: "enemy", distanceM: 12 }
    );
    expect(r.map((x) => x.ruleKey)).toEqual(["counterspell"]);
  });

  it("annule l'action sur une sauvegarde ratée, la laisse sur une réussite", () => {
    const op = operation(contresort, "cancel");
    expect(annulationParSauvegarde(op, { dc: 15, d20: 8, bonus: 1 })).toEqual({ annule: true, jet: { d20: 8, total: 9, dd: 15 } });
    expect(annulationParSauvegarde(op, { dc: 15, d20: 14, bonus: 1 })).toEqual({ annule: false, jet: { d20: 14, total: 15, dd: 15 } });
    expect(annulationParSauvegarde({ op: "cancel" }, { dc: 15, d20: 20, bonus: 5 })).toEqual({ annule: true, jet: null });
  });

  it("refuse une opération sans rapport avec l'événement, et un sujet impossible", () => {
    const mauvais = zActivationBlockData.safeParse({ activations: [{ ...contresort, event_operations: [{ op: "stay_at_1" }] }] });
    expect(mauvais.success).toBe(false);
    // V4-197 (Revitalisation) : la chute d'un allié se rattrape désormais ; celle d'un ennemi, non.
    const sujet = zActivationBlockData.safeParse({ activations: [{ ...acharnement, trigger: { on: "event", event: "drops_to_zero", subject: "enemy" } }] });
    expect(sujet.success).toBe(false);
  });
});

describe("V4-197 — une réaction au sort qui te vise (Voleur de sorts)", () => {
  const voleur: Activation = {
    id: "voler",
    label: { fr: "Voleur de sorts" },
    cost: { action: "reaction", resources: [{ key: "voleur", amount: { op: "num", value: 1 } }] },
    targets: { kind: "self" },
    variants: null,
    trigger: { on: "event", event: "spell_cast", subject: "enemy", targets_self: true },
    effects: [],
    event_operations: [{ op: "cancel", scope: "self", save: { ability: "spellcasting", dc: { op: "ref", name: "spell_save_dc" } }, steal_spell: { hours: 8 } }],
  } as unknown as Activation;

  it("le schéma l'accepte ; « te vise » n'a de sens que sur un sort, le vol seulement sur une annulation pour soi", () => {
    expect(zActivationBlockData.safeParse({ activations: [voleur] }).success).toBe(true);
    const ailleurs = { ...voleur, trigger: { on: "event", event: "damaged", subject: "self", targets_self: true }, event_operations: [] };
    expect(zActivationBlockData.safeParse({ activations: [ailleurs] }).success).toBe(false);
    const volSansSoi = { ...voleur, event_operations: [{ op: "cancel", steal_spell: { hours: 8 } }] };
    expect(zActivationBlockData.safeParse({ activations: [volSansSoi] }).success).toBe(false);
  });

  it("ne répond qu'au sort qui vise celui qui réagit (ou l'inclut dans sa zone) ; inconnu, on fait confiance", () => {
    const t = declencheur(voleur);
    expect(declencheurRepond(t, { event: "spell_cast", relation: "enemy", distanceM: null, viseCeluiQuiReagit: true })).toBe(true);
    expect(declencheurRepond(t, { event: "spell_cast", relation: "enemy", distanceM: null, viseCeluiQuiReagit: false })).toBe(false);
    expect(declencheurRepond(t, { event: "spell_cast", relation: "enemy", distanceM: null })).toBe(true);
    // Contresort, lui, répond aussi à un sort qui vise quelqu'un d'autre.
    expect(declencheurRepond(declencheur(contresort), { event: "spell_cast", relation: "enemy", distanceM: 9, viseCeluiQuiReagit: false })).toBe(true);
  });

  it("la sauvegarde se fait avec la caractéristique d'incantation du lanceur, ou celle que la règle nomme", () => {
    const op = operation(voleur, "cancel");
    expect(caracDeLaSauvegardeDAnnulation(op, "wis")).toBe("wis");
    expect(caracDeLaSauvegardeDAnnulation(op, null)).toBe("int");
    expect(caracDeLaSauvegardeDAnnulation(operation(contresort, "cancel"), "wis")).toBe("con");
  });
});

describe("A10 — tomber à 0 PV", () => {
  it("l'orc reste à 1 PV une fois : la ressource paie, puis manque", () => {
    const op = operation(acharnement, "stay_at_1");
    const base = { label: "Acharnement", qui: "Grosh", degats: 14, critique: false, types: ["slashing"] };
    expect(decisionDeChute(op, { ...base, ressource: { key: "relentless-endurance", disponible: true } })).toMatchObject({ reste: true, depense: "relentless-endurance" });
    expect(decisionDeChute(op, { ...base, ressource: { key: "relentless-endurance", disponible: false } })).toMatchObject({ reste: false, depense: null });
  });

  it("le zombi fait sa sauvegarde de Con contre 5 + les dégâts, sauf radiants ou coup critique", () => {
    const zombi = robustesseDesTraits([
      { name: "Undead Fortitude", text: "If damage reduces the zombie to 0 Hit Points, it makes a Constitution saving throw (DC 5 plus the damage taken) unless the damage is Radiant or from a Critical Hit. On a successful save, the zombie drops to 1 Hit Point instead." },
    ]);
    expect(zombi).not.toBeNull();
    const base = { label: zombi!.label, qui: "Le zombi", critique: false, types: ["slashing"] };
    // 7 dégâts : DD 12. Con +3 : 9 + 3 = 12, réussite.
    expect(decisionDeChute(zombi!.op, { ...base, degats: 7, sauvegarde: { d20: 9, bonus: 3 } })).toMatchObject({ reste: true, jet: { total: 12, dd: 12 } });
    expect(decisionDeChute(zombi!.op, { ...base, degats: 7, sauvegarde: { d20: 8, bonus: 3 } })).toMatchObject({ reste: false, jet: { total: 11, dd: 12 } });
    expect(decisionDeChute(zombi!.op, { ...base, degats: 7, types: ["radiant"], sauvegarde: { d20: 20, bonus: 3 } })).toMatchObject({ reste: false, jet: null });
    expect(decisionDeChute(zombi!.op, { ...base, degats: 7, critique: true, sauvegarde: { d20: 20, bonus: 3 } })).toMatchObject({ reste: false, jet: null });
  });

  it("lit aussi le texte français du bloc, et rien d'autre", () => {
    const fr = robustesseDesTraits([
      { name: "Ténacité des morts-vivants", text: "Si des dégâts font tomber le zombi à 0 point de vie, il effectue un jet de sauvegarde de Constitution (DD 5 + les dégâts subis), sauf si les dégâts sont radiants ou infligés par un coup critique. En cas de réussite, il tombe à 1 point de vie à la place." },
    ]);
    expect(fr?.op).toMatchObject({ op: "stay_at_1", save: { ability: "con" }, unless: { damage_types: ["radiant"], critical: true } });
    expect(robustesseDesTraits([{ name: "Pack Tactics", text: "The wolf has Advantage on an attack roll against a creature if at least one of the wolf's allies is within 5 feet." }])).toBeNull();
  });
});

describe("A13 — recharger à l'Initiative", () => {
  it("une ressource « initiative » revient en entier au jet d'Initiative, et à tout repos", () => {
    const trackers = [
      { id: "boon-of-fate", recharge: "initiative" as const },
      { id: "rage", recharge: "short_rest_one" as const },
    ];
    expect(rechargeAtInitiative(trackers, { "boon-of-fate": 1, rage: 2 })).toEqual({ "boon-of-fate": 0, rage: 2 });
    expect(rechargeTrackers(trackers, { "boon-of-fate": 1, rage: 2 }, "short")).toEqual({ "boon-of-fate": 0, rage: 1 });
  });

  it("Rage persistante ne se dépense que si une Rage manque, et une fois par repos long", () => {
    const max = [
      { key: "rage", max: 5 },
      { key: "persistent-rage", max: 1 },
    ];
    expect(initiativeUtile(ragePersistante, { rage: 2 }, max)).toBe(true);
    expect(initiativeUtile(ragePersistante, { rage: 0 }, max)).toBe(false);
    expect(initiativeUtile(ragePersistante, { rage: 2, "persistent-rage": 1 }, max)).toBe(false);
  });

  it("Inspiration supérieure : « jusqu'à en avoir deux » ne sert que sous deux", () => {
    const sup: Activation = { ...ragePersistante, id: "superior-inspiration", cost: { action: "none", resources: [] }, effects: [{ action: "restore_resource", who: "self", key: "bardic-inspiration", up_to: num(2) }] };
    const max = [{ key: "bardic-inspiration", max: 4 }];
    expect(initiativeUtile(sup, { "bardic-inspiration": 3 }, max)).toBe(true);
    expect(initiativeUtile(sup, { "bardic-inspiration": 2 }, max)).toBe(false);
  });
});

describe("A10 — dans l'application des effets du tour", () => {
  const scene = { __v: 4, locationId: "x", present: [], time: { day: 1, hour: 8, minute: 0 }, lighting: "bright", zones: {}, budgets: {} } as unknown as TurnState["scene"];
  const budget = { action: 1, bonus: 1, reaction: 1, movement: 9, free: 1 };
  const zombi = robustesseDesTraits([{ name: "Undead Fortitude", text: "If damage reduces the zombie to 0 Hit Points, it makes a Constitution saving throw (DC 5 plus the damage taken) unless the damage is Radiant or from a Critical Hit. On a successful save, the zombie drops to 1 Hit Point instead." }])!;

  it("le zombi reste à 1 PV, puis retombe au coup suivant s'il rate", () => {
    const etat: TurnState = {
      scene,
      actors: { z: { hp: { current: 5, max: 22, temp: 0 }, conditions: [], resources: {}, budget, chuteAZero: { label: zombi.label, nom: "Le zombi", op: zombi.op, sauvegarde: { bonus: 3, d20s: [15, 2] } } } },
    };
    const r = applyEffects(etat, [
      { action: "deal_damage", who: "z", amount: 7, damage_type: "slashing" },
      { action: "deal_damage", who: "z", amount: 4, damage_type: "slashing" },
    ]);
    expect(r.changes.filter((c) => c.kind === "drop_to_zero").map((c) => c.kind === "drop_to_zero" && c.stayed)).toEqual([true, false]);
    expect(r.state.actors.z!.hp.current).toBe(0);
  });

  it("l'orc PJ reste à 1 PV, conscient, sans jet contre la mort ; tué sur le coup, rien ne joue", () => {
    const orc = (): TurnState => ({
      scene,
      actors: {
        o: {
          hp: { current: 6, max: 20, temp: 0 },
          conditions: [],
          resources: {},
          budget,
          deathSaves: { success: 0, fail: 0 },
          chuteAZero: { label: "Acharnement", nom: "Grosh", op: { op: "stay_at_1" }, ressource: { key: "relentless-endurance", disponible: true } },
        },
      },
    });
    const r = applyEffects(orc(), [{ action: "deal_damage", who: "o", amount: 10 }]);
    expect(r.state.actors.o).toMatchObject({ hp: { current: 1 }, conditions: [], deathSaves: { success: 0, fail: 0 } });
    expect(r.changes.find((c) => c.kind === "drop_to_zero")).toMatchObject({ stayed: true, depense: "relentless-endurance" });
    // Deuxième chute dans le même lot : la ressource a déjà payé.
    const deux = applyEffects(orc(), [
      { action: "deal_damage", who: "o", amount: 10 },
      { action: "deal_damage", who: "o", amount: 3 },
    ]);
    expect(deux.state.actors.o!.hp.current).toBe(0);
    // Mort directe : les dégâts restants atteignent les PV max.
    const mort = applyEffects(orc(), [{ action: "deal_damage", who: "o", amount: 30 }]);
    expect(mort.changes.some((c) => c.kind === "drop_to_zero")).toBe(false);
  });

  it("V4-130 — Rage implacable : sauvegarde de Constitution réussie, deux fois le niveau en PV ; le compteur avance", () => {
    const etat: TurnState = {
      scene,
      actors: {
        b: {
          hp: { current: 4, max: 120, temp: 0 },
          conditions: [],
          resources: {},
          budget,
          deathSaves: { success: 0, fail: 0 },
          chuteAZero: {
            label: "Rage implacable",
            nom: "Brunhild",
            op: { op: "stay_at_1", save: { ability: "con", dc: { op: "num", value: 15 } } },
            pv: 24,
            ressource: { key: "relentless-rage", disponible: true },
            sauvegarde: { bonus: 6, d20s: [10] },
          },
        },
      },
    };
    const r = applyEffects(etat, [{ action: "deal_damage", who: "b", amount: 9 }]);
    expect(r.state.actors.b!.hp.current).toBe(24);
    expect(r.changes.find((c) => c.kind === "drop_to_zero")).toMatchObject({ stayed: true, depense: "relentless-rage", text: "Brunhild tombe à 0 PV : Rage implacable, sauvegarde de Constitution 16 contre DD 15, réussite. Reste à 24 PV." });
  });
});

describe("A10 — une chute déjà tranchée par le tour des PNJ", () => {
  it("le tour suit la décision portée par l'effet, sans relire de règle", () => {
    const scene = { __v: 4, locationId: "x", present: [], time: { day: 1, hour: 8, minute: 0 }, lighting: "bright", zones: {}, budgets: {} } as unknown as TurnState["scene"];
    const etat: TurnState = { scene, actors: { o: { hp: { current: 4, max: 20, temp: 0 }, conditions: [], resources: {}, budget: { action: 1, bonus: 1, reaction: 1, movement: 9, free: 1 }, deathSaves: { success: 0, fail: 0 } } } };
    const r = applyEffects(etat, [{ action: "deal_damage", who: "o", amount: 9, at_zero: { stays: true, text: "Grosh tombe à 0 PV : Acharnement, reste à 1 PV.", depense: "relentless-endurance" } }]);
    expect(r.state.actors.o).toMatchObject({ hp: { current: 1 }, conditions: [] });
    expect(r.changes.find((c) => c.kind === "drop_to_zero")).toMatchObject({ stayed: true, depense: "relentless-endurance" });
  });
});

describe("A8 — un PNJ contre le sort du personnage (règle du moteur)", () => {
  const base = { peutAgir: true, reactionLibre: true, usagesRestants: 1, niveauDuSort: 3, composantes: ["V", "S"], distanceM: 9 };
  it("contre un sort de niveau 1 ou plus, à 18 m, avec sa réaction et un usage", () => {
    expect(pnjContreLeSort(base)).toBe(true);
    expect(pnjContreLeSort({ ...base, usagesRestants: null })).toBe(true);
  });
  it("laisse passer un sort mineur, un lanceur trop loin, sans réaction ni usage", () => {
    expect(pnjContreLeSort({ ...base, niveauDuSort: 0 })).toBe(false);
    expect(pnjContreLeSort({ ...base, distanceM: distanceDeZone("far") })).toBe(false);
    expect(pnjContreLeSort({ ...base, reactionLibre: false })).toBe(false);
    expect(pnjContreLeSort({ ...base, usagesRestants: 0 })).toBe(false);
    expect(pnjContreLeSort({ ...base, composantes: [] })).toBe(false);
  });
});

describe("V4-109 — l'offre de réaction à la table (esquisse A)", () => {
  it("se pose sur la ligne de qui peut réagir, datée du tour, et ne vaut que ce tour", () => {
    const u = poserOffreDeReaction(EMPTY_TURN_USAGE, { regle: "berserker-retaliation", sourceId: "orc-1" }, "2:3");
    expect(offresDeReaction(u.once, "2:3")).toEqual([{ regle: "berserker-retaliation", sourceId: "orc-1" }]);
    expect(offresDeReaction(u.once, "2:4")).toEqual([]);
  });
  it("une offre d'un autre tour tombe quand une nouvelle se pose ; les offres d'opportunité restent", () => {
    const vieille = poserOffreDeReaction({ ...EMPTY_TURN_USAGE, once: { "opportunite:x": "2:3" } }, { regle: "berserker-retaliation", sourceId: "orc-1" }, "2:3");
    const u = poserOffreDeReaction(vieille, { regle: "berserker-retaliation", sourceId: "orc-2" }, "3:0");
    expect(offresDeReaction(u.once, "3:0")).toEqual([{ regle: "berserker-retaliation", sourceId: "orc-2" }]);
    expect(u.once["opportunite:x"]).toBe("2:3");
  });
  it("la réponse retire l'offre et date la réaction quand on réagit", () => {
    const u = poserOffreDeReaction(EMPTY_TURN_USAGE, { regle: "berserker-retaliation", sourceId: "orc-1" }, "2:3");
    const reagi = retirerOffreDeReaction(u, { regle: "berserker-retaliation", sourceId: "orc-1" }, "2:3");
    expect(offresDeReaction(reagi.once, "2:3")).toEqual([]);
    expect(reagi.reaction_at).toBe("2:3");
    expect(retirerOffreDeReaction(u, { regle: "berserker-retaliation", sourceId: "orc-1" }).reaction_at).toBeNull();
  });
});
