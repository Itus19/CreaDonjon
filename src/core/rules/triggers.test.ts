import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import {
  TRIGGER_EVENTS,
  TRIGGER_LIMITS,
  resolveEffectList,
  runTriggers,
  zEffect,
  zTrigger,
  type Trigger,
  type TriggerActorState,
  type TriggerContext,
} from "./triggers";

/** RNG deterministe : meme convention que `tables/roll.test.ts`, jamais Math.random(). */
function fixedRng(values: number[]): Rng {
  let i = 0;
  return { nextInt: () => values[i++ % values.length] };
}

function ctxWith(overrides: Partial<TriggerActorState> = {}): TriggerContext {
  return {
    actors: {
      self: {
        conditions: ["concentrating"],
        features: [],
        numbers: { "save.con": 3 },
        zone: "engaged",
        ...overrides,
      },
      attaquant: { conditions: [], features: [], numbers: {}, zone: "engaged" },
    },
  };
}

describe("vocabulaire ferme", () => {
  it("compte les 24 evenements du vocabulaire, ni plus ni moins", () => {
    // 18 a la spec §4, plus `check_passed`/`check_failed` (ADR 0028), plus
    // `drops_to_zero`/`reduces_to_zero` (ADR 0153), plus `action_taken` (ADR 0161), plus `forced_save` (ADR 0180).
    // C'est ce nombre qui rend un ajout a la volee impossible : le changer exige un ADR.
    expect(TRIGGER_EVENTS).toHaveLength(24);
    expect(TRIGGER_EVENTS).toContain("forced_save");
    expect(TRIGGER_EVENTS).toContain("action_taken");
    expect(TRIGGER_EVENTS).toContain("drops_to_zero");
    expect(TRIGGER_EVENTS).toContain("damage_taken");
    expect(TRIGGER_EVENTS).toContain("dies");
  });

  it("refuse un evenement hors vocabulaire — un ajout passe par un ADR, jamais par la donnee", () => {
    const parsed = zTrigger.safeParse({
      id: "maison",
      when: { event: "le_joueur_eternue" },
      then: [{ action: "narrate_hint", text: "atchoum" }],
    });
    expect(parsed.success).toBe(false);
  });

  it("refuse plus de 8 effets sur un declencheur", () => {
    const parsed = zTrigger.safeParse({
      id: "trop",
      when: { event: "turn_start" },
      then: Array.from({ length: 9 }, () => ({ action: "narrate_hint", text: "x" })),
    });
    expect(parsed.success).toBe(false);
  });
});

/**
 * CAS DORE N° 1 (V3-A1) — la concentration rompue par les degats, exprimee
 * ENTIEREMENT en donnees. Aucune ligne de `triggers.ts` ne connait le mot
 * "concentration" : si ce test passe, le mecanisme est le bon.
 */
describe("cas dore 1 : la concentration, en donnees seulement", () => {
  const concentration: Trigger = {
    id: "concentration",
    when: { event: "damage_taken", subject: "self" },
    if: {
      op: "and",
      args: [
        { op: "has_condition", who: "self", key: "concentrating" },
        { op: "gte", args: [{ op: "ref", name: "event.damage" }, { op: "num", value: 1 }] },
      ],
    },
    then: [
      {
        action: "saving_throw",
        who: "self",
        ability: "con",
        dc: {
          op: "max",
          args: [
            { op: "num", value: 10 },
            {
              op: "floor",
              args: [{ op: "div", args: [{ op: "ref", name: "event.damage" }, { op: "num", value: 2 }] }],
            },
          ],
        },
        on_fail: [{ action: "remove_condition", who: "self", key: "concentrating" }],
      },
    ],
  };

  it("est une donnee valide", () => {
    expect(zTrigger.safeParse(concentration).success).toBe(true);
  });

  it("22 degats -> DD 11 ; un jet rate retire la concentration", () => {
    // nextInt(20) = 1 -> d20 = 2 ; 2 + 3 (save.con) = 5 < 11.
    const out = runTriggers({
      event: { event: "damage_taken", subject: "self", data: { "event.damage": 22 } },
      triggers: [concentration],
      ctx: ctxWith(),
      rng: fixedRng([1]),
    });
    expect(out.error).toBeUndefined();
    expect(out.effects.find((e) => e.action === "saving_throw")).toMatchObject({ dc: 11, passed: false });
    expect(out.effects).toContainEqual(
      expect.objectContaining({ action: "remove_condition", key: "concentrating" }),
    );
  });

  it("V3.1-156 : les dés de bonus de la sauvegarde (Bénédiction) s'ajoutent, lancés par le moteur", () => {
    // d20 = 2, + 3 (save.con), + 1d4 = 4 (nextInt(4) = 3) : 9 < 11, raté ; avec 2d4 = 8 : 13, réussi.
    const rate = runTriggers({
      event: { event: "damage_taken", subject: "self", data: { "event.damage": 22 } },
      triggers: [concentration],
      ctx: ctxWith({ saveDice: { con: [{ count: 1, faces: 4 }] } }),
      rng: fixedRng([1, 3]),
    });
    expect(rate.effects.find((e) => e.action === "saving_throw")).toMatchObject({ total: 9, passed: false });
    const reussi = runTriggers({
      event: { event: "damage_taken", subject: "self", data: { "event.damage": 22 } },
      triggers: [concentration],
      ctx: ctxWith({ saveDice: { con: [{ count: 2, faces: 4 }] } }),
      rng: fixedRng([1, 3, 3]),
    });
    expect(reussi.effects.find((e) => e.action === "saving_throw")).toMatchObject({ total: 13, passed: true });
  });

  it("un jet reussi ne retire rien", () => {
    // nextInt(20) = 19 -> d20 = 20 ; 20 + 3 = 23 >= 11.
    const out = runTriggers({
      event: { event: "damage_taken", subject: "self", data: { "event.damage": 22 } },
      triggers: [concentration],
      ctx: ctxWith(),
      rng: fixedRng([19]),
    });
    expect(out.effects.find((e) => e.action === "saving_throw")).toMatchObject({ passed: true });
    expect(out.effects.some((e) => e.action === "remove_condition")).toBe(false);
  });

  it("sans la condition `concentrating`, le declencheur ne part pas du tout", () => {
    const out = runTriggers({
      event: { event: "damage_taken", subject: "self", data: { "event.damage": 22 } },
      triggers: [concentration],
      ctx: ctxWith({ conditions: [] }),
      rng: fixedRng([1]),
    });
    expect(out.effects).toHaveLength(0);
  });

  it("0 degat ne rompt pas la concentration (la borne `gte 1` du cas reel)", () => {
    const out = runTriggers({
      event: { event: "damage_taken", subject: "self", data: { "event.damage": 0 } },
      triggers: [concentration],
      ctx: ctxWith(),
      rng: fixedRng([1]),
    });
    expect(out.effects).toHaveLength(0);
  });
});

/**
 * CAS DORE N° 2 (V3-A1) — deux declencheurs qui se repondent s'arretent a la
 * profondeur 4 avec une erreur EXPLICITE, jamais une boucle. C'est la
 * propriete que Lua ne pouvait pas offrir (specs/moteur-de-jeu.md §3).
 */
describe("cas dore 2 : deux declencheurs qui se repondent", () => {
  const pingPong: Trigger[] = [
    {
      id: "ping",
      when: { event: "damage_taken", subject: "self" },
      then: [{ action: "deal_damage", who: "self", amount: { op: "num", value: 1 } }],
    },
    {
      id: "pong",
      when: { event: "damage_taken", subject: "self" },
      then: [{ action: "deal_damage", who: "self", amount: { op: "num", value: 1 } }],
    },
  ];

  it("s'arrete, et le dit", () => {
    const out = runTriggers({
      event: { event: "damage_taken", subject: "self", data: { "event.damage": 1 } },
      triggers: pingPong,
      ctx: ctxWith(),
      rng: fixedRng([10]),
    });
    expect(out.error?.code).toBe("chain_depth_exceeded");
    expect(out.error?.message).toContain(String(TRIGGER_LIMITS.maxChainDepth));
  });

  it("ne boucle pas : le nombre d'effets reste borne", () => {
    const out = runTriggers({
      event: { event: "damage_taken", subject: "self", data: { "event.damage": 1 } },
      triggers: pingPong,
      ctx: ctxWith(),
      rng: fixedRng([10]),
    });
    // Borne lache mais suffisante : ce qui compte est que ca TERMINE et reste fini.
    expect(out.effects.length).toBeLessThanOrEqual(64);
  });

  it("rejette au-dela de 32 declencheurs sur un meme evenement", () => {
    const foule: Trigger[] = Array.from({ length: 33 }, (_, i) => ({
      id: `t${i}`,
      when: { event: "turn_start" as const },
      then: [{ action: "narrate_hint" as const, text: "x" }],
    }));
    const out = runTriggers({
      event: { event: "turn_start", subject: "self" },
      triggers: foule,
      ctx: ctxWith(),
      rng: fixedRng([10]),
    });
    expect(out.error?.code).toBe("too_many_triggers");
  });
});

describe("ordre d'execution", () => {
  it("priorite decroissante, puis ordre de declaration a egalite", () => {
    const t = (id: string, priority?: number): Trigger => ({
      id,
      when: { event: "turn_start" },
      priority,
      then: [{ action: "narrate_hint", text: id }],
    });
    const out = runTriggers({
      event: { event: "turn_start", subject: "self" },
      triggers: [t("a"), t("haut", 10), t("b"), t("bas", -5)],
      ctx: ctxWith(),
      rng: fixedRng([10]),
    });
    expect(out.effects.map((e) => (e.action === "narrate_hint" ? e.text : ""))).toEqual([
      "haut",
      "a",
      "b",
      "bas",
    ]);
  });
});

describe("in_range : trois zones abstraites, pas de grille", () => {
  const aura: Trigger = {
    id: "aura",
    when: { event: "turn_start", subject: "self" },
    if: { op: "in_range", who: "self", of: "attaquant", zone: "near" },
    then: [
      {
        action: "apply_modifier",
        who: "attaquant",
        modifier: {
          target: "save.con",
          op: "add",
          value: 2,
          source: "trigger:aura",
          label: "Aura",
          layer: 4,
        },
      },
    ],
  };

  it("s'applique quand les deux sont dans la bande", () => {
    const out = runTriggers({
      event: { event: "turn_start", subject: "self" },
      triggers: [aura],
      ctx: ctxWith(),
      rng: fixedRng([10]),
    });
    expect(out.effects).toHaveLength(1);
  });

  it("ne s'applique pas quand l'un est trop loin", () => {
    const base = ctxWith();
    const out = runTriggers({
      event: { event: "turn_start", subject: "self" },
      triggers: [aura],
      ctx: { actors: { ...base.actors, attaquant: { ...base.actors.attaquant, zone: "far" } } },
      rng: fixedRng([10]),
    });
    expect(out.effects).toHaveLength(0);
  });
});

/**
 * ADR 0029 — la Fougue du guerrier, ecrite en donnees : une aptitude qui
 * accorde une action bonus. Sans cet effet, le critere de V3-A3 « un
 * declencheur peut accorder ou retirer du budget » restait du texte.
 */
describe("grant_budget", () => {
  const fougue: Trigger = {
    id: "fougue",
    when: { event: "turn_start", subject: "self" },
    then: [{ action: "grant_budget", who: "self", kind: "bonus", amount: { op: "num", value: 1 } }],
  };

  it("est une donnee valide, et resout son montant", () => {
    expect(zTrigger.safeParse(fougue).success).toBe(true);
    const out = runTriggers({
      event: { event: "turn_start", subject: "self" },
      triggers: [fougue],
      ctx: ctxWith(),
      rng: fixedRng([10]),
    });
    expect(out.effects).toEqual([{ action: "grant_budget", who: "self", kind: "bonus", amount: 1 }]);
  });

  it("retire avec un montant negatif — un seul effet pour les deux sens", () => {
    const prive: Trigger = {
      ...fougue,
      id: "prive-de-reaction",
      then: [{ action: "grant_budget", who: "self", kind: "reaction", amount: { op: "num", value: -1 } }],
    };
    const out = runTriggers({
      event: { event: "turn_start", subject: "self" },
      triggers: [prive],
      ctx: ctxWith(),
      rng: fixedRng([10]),
    });
    expect(out.effects[0]).toMatchObject({ action: "grant_budget", amount: -1 });
  });

  it("refuse une categorie de budget inventee", () => {
    expect(
      zTrigger.safeParse({
        ...fougue,
        then: [{ action: "grant_budget", who: "self", kind: "telepathie", amount: { op: "num", value: 1 } }],
      }).success,
    ).toBe(false);
  });
});

describe("grant_inspiration (ADR 0050, V3.1-5)", () => {
  it("se valide et se resout tel quel sur l'evenement long_rest", () => {
    const trigger = zTrigger.parse({
      id: "resourceful-repos-long",
      when: { event: "long_rest" },
      then: [{ action: "grant_inspiration", who: "self" }],
    });
    const out = runTriggers({
      event: { event: "long_rest", subject: "self" },
      triggers: [trigger],
      ctx: { actors: { self: { conditions: [], features: [], numbers: {} } } },
      rng: { nextInt: () => 0 },
    });
    expect(out.effects).toEqual([{ action: "grant_inspiration", who: "self" }]);
    expect(out.failures).toEqual([]);
  });
});

describe("l'alias « self » : le porteur de la regle", () => {
  const porteur: TriggerActorState = { conditions: ["raging"], features: [], numbers: { "save.con": 2 }, zone: "engaged" };
  const ctx: TriggerContext = { actors: { "entite-42": porteur, autre: { conditions: [], features: [], numbers: {}, zone: "engaged" } } };

  const rage = zTrigger.parse({
    id: "rage-soin",
    when: { event: "damage_taken", subject: "self" },
    if: { op: "has_condition", who: "self", key: "raging" },
    then: [{ action: "heal", who: "self", amount: { op: "num", value: 2 } }],
  });

  it("se lit comme le sujet de l'evenement initial quand rien d'autre n'est dit", () => {
    const out = runTriggers({ event: { event: "damage_taken", subject: "entite-42" }, triggers: [rage], ctx, rng: fixedRng([0]) });
    expect(out.failures).toEqual([]);
    expect(out.effects).toEqual([{ action: "heal", who: "entite-42", amount: 2 }]);
  });

  it("vise le porteur donne explicitement, pas le sujet d'un evenement qui le concerne pas", () => {
    const out = runTriggers({ event: { event: "damage_taken", subject: "autre" }, triggers: [rage], ctx, rng: fixedRng([0]), self: "entite-42" });
    // `when.subject: self` : le porteur n'a pas pris de degats, rien ne part.
    expect(out.effects).toEqual([]);
    expect(out.trace).toEqual([]);
  });

  it("resout aussi les branches d'un jet de sauvegarde", () => {
    const t = zTrigger.parse({
      id: "brulure",
      when: { event: "turn_start" },
      then: [
        {
          action: "saving_throw",
          who: "self",
          ability: "con",
          dc: { op: "num", value: 30 },
          on_fail: [{ action: "apply_condition", who: "self", key: "burning" }],
        },
      ],
    });
    const out = runTriggers({ event: { event: "turn_start", subject: "entite-42" }, triggers: [t], ctx, rng: fixedRng([0]) });
    expect(out.effects.map((e) => ("who" in e ? e.who : null))).toEqual(["entite-42", "entite-42"]);
  });

  it("laisse intact un contexte ou l'acteur s'appelle reellement « self »", () => {
    const out = runTriggers({ event: { event: "damage_taken", subject: "self" }, triggers: [rage], ctx: { actors: { self: porteur } }, rng: fixedRng([0]) });
    expect(out.effects).toEqual([{ action: "heal", who: "self", amount: 2 }]);
  });
});

describe("V4-197 — dégâts qui ignorent la Résistance", () => {
  it("« ignore_resistance » donne son propre type de dégâts à surmonter", () => {
    const [d] = resolveEffectList(
      [{ action: "deal_damage", who: "self", amount: { op: "num", value: 7 }, damage_type: "poison", ignore_resistance: true }],
      ctxWith(),
      { event: "attack_hit", subject: "attaquant" },
      fixedRng([0])
    );
    expect(d).toEqual({ action: "deal_damage", who: "self", amount: 7, damage_type: "poison", ignore_resistance: ["poison"] });
  });

  it("sans type de dégâts, rien à surmonter : la marque est refusée par le vocabulaire", () => {
    expect(zEffect.safeParse({ action: "deal_damage", who: "self", amount: { op: "num", value: 1 }, ignore_resistance: true }).success).toBe(false);
  });
});

describe("V4-197 — une téléportation à la portée lancée", () => {
  it("3 m × 1d8 : la portée lancée par le moteur, jamais au-delà du plafond écrit", () => {
    const sauter = (de: number) =>
      resolveEffectList(
        [{ action: "teleport", who: "self", range_m: 24, range_formula: { op: "mul", args: [{ op: "num", value: 3 }, { op: "dice", count: { op: "num", value: 1 }, faces: { op: "num", value: 8 } }] } }],
        ctxWith(),
        { event: "attack_hit", subject: "attaquant" },
        fixedRng([de])
      )[0];
    expect(sauter(4)).toEqual({ action: "teleport", who: "self", range_m: 15 });
    expect(sauter(7)).toEqual({ action: "teleport", who: "self", range_m: 24 });
  });

  it("sans formule, la portée écrite reste", () => {
    expect(resolveEffectList([{ action: "teleport", who: "self", range_m: 9 }], ctxWith(), { event: "attack_hit", subject: "attaquant" }, fixedRng([0]))[0]).toEqual({ action: "teleport", who: "self", range_m: 9 });
  });
});
