import { describe, expect, it } from "vitest";
import { castingCost, checkSpellCast, spellDurationRounds, concentrationCheck, concentrationSaveDc, slotLevelsAvailable, spellGenre, spellNeedsTarget, spellSummary, defaultSlotLevel, ciblesAuNiveau } from "./spellCast";
import { clearedSpellSlots } from "./restEffects";
import type { EffectNode } from "./triggers";
import type { EffectsBlockData } from "../schemas/rule-blocks/spellBlocks";

/** Une formule « 1d10 » telle que le parser fermé la rend : seule sa présence compte ici. */
const FORMULE = { op: "dice", count: 1, faces: 10 } as const;

const payload = (effects: EffectNode[], extra: Partial<EffectsBlockData> = {}): EffectsBlockData => ({ targets: { kind: "creature" }, effects, durable_effects: [], variants: null, ...extra });

describe("spellGenre — ce que le moteur sait jouer d'un sort, d'après son premier effet (V4-55 : la charge d'effets v2)", () => {
  it("une sauvegarde de la cible, avec la moitié sur une réussite", () => {
    const p = payload([
      { action: "saving_throw", who: "target", ability: "dex", dc: { op: "ref", name: "spell_save_dc" }, on_fail: [{ action: "deal_damage", who: "target", amount: FORMULE, damage_type: "fire" }], on_pass: [{ action: "deal_damage", who: "target", amount: FORMULE, damage_type: "fire" }] },
    ]);
    expect(spellGenre(p)).toBe("save");
    expect(spellSummary(p)).toMatchObject({ save: { ability: "dex", half: true }, formula: FORMULE, damageType: "fire" });
  });

  it("un soin, des PV temporaires, des dégâts sans jet, un effet décrit", () => {
    expect(spellGenre(payload([{ action: "heal", who: "target", amount: FORMULE }]))).toBe("heal");
    expect(spellGenre(payload([{ action: "temp_hp", who: "self", amount: FORMULE }]))).toBe("temp_hp");
    expect(spellGenre(payload([{ action: "deal_damage", who: "target", amount: FORMULE, damage_type: "force" }]))).toBe("damage");
    expect(spellSummary(payload([{ action: "narrate_hint", text: "Répare un objet." }]))).toMatchObject({ genre: "described", described: "Répare un objet." });
  });

  it("les états imposés par un effet qui dure, et la sauvegarde répétée", () => {
    const p = payload([{ action: "saving_throw", who: "target", ability: "wis", dc: { op: "num", value: 13 }, on_fail: [{ action: "apply_effect", who: "target", effect: "held" }] }], {
      durable_effects: [{ id: "held", label: { fr: "Immobilisé" }, conditions: ["paralyzed"], modifiers: [], duration: { unit: "minute", amount: 1 }, concentration: true, ends_on: [], token: null, repeat_save: { ability: "wis", dc: { op: "num", value: 13 } } }],
    });
    expect(spellSummary(p)).toMatchObject({ genre: "save", conditions: ["paralyzed"], repeatSave: true, formula: null });
  });

  it("V4-113 — une téléportation (Foulée brumeuse), et une sauvegarde qui repousse (Vague tonnante)", () => {
    expect(spellSummary(payload([{ action: "teleport", who: "self", range_m: 9 }], { targets: { kind: "self" } }))).toMatchObject({ genre: "teleport", teleport: { range_m: 9, to: "seen", companions: 0 } });
    const vague = payload([
      { action: "saving_throw", who: "target", ability: "con", dc: { op: "ref", name: "spell_save_dc" }, on_fail: [{ action: "deal_damage", who: "target", amount: FORMULE, damage_type: "thunder" }, { action: "move", who: "target", forced: { metres: 3, direction: "away", from: "self" } }] },
    ]);
    expect(spellSummary(vague)).toMatchObject({ genre: "save", push: { metres: 3, direction: "away" } });
    expect(spellSummary(payload([{ action: "heal", who: "target", amount: FORMULE }])).push).toBeNull();
    expect(spellNeedsTarget("teleport")).toBe(false);
  });

  it("rien de tout cela : l'effet est laissé au récit", () => {
    expect(spellGenre(payload([]))).toBe("narrative");
    expect(spellGenre(undefined)).toBe("narrative");
  });
});

describe("spellNeedsTarget", () => {
  it("une attaque, une sauvegarde et des dégâts visent quelqu'un ; un soin peut se lancer sur soi", () => {
    expect(spellNeedsTarget("attack")).toBe(true);
    expect(spellNeedsTarget("save")).toBe(true);
    expect(spellNeedsTarget("damage")).toBe(true);
    expect(spellNeedsTarget("heal")).toBe(false);
    expect(spellNeedsTarget("narrative")).toBe(false);
  });
});

describe("slotLevelsAvailable — les niveaux d'emplacement où lancer un sort", () => {
  const base = { slots: { 1: 4, 2: 3, 3: 2 }, used: {}, pact: null, pactUsed: 0 };

  it("un sort mineur ne demande aucun emplacement", () => {
    expect(slotLevelsAvailable({ ...base, spellLevel: 0 })).toEqual([]);
  });

  it("tous les niveaux égaux ou supérieurs au sort, avec ce qu'il en reste", () => {
    expect(slotLevelsAvailable({ ...base, spellLevel: 2 })).toEqual([
      { level: 2, remaining: 3, pool: "slots" },
      { level: 3, remaining: 2, pool: "slots" },
    ]);
  });

  it("un niveau épuisé disparaît de la liste", () => {
    expect(slotLevelsAvailable({ ...base, used: { "1": 4 }, spellLevel: 1 }).map((s) => s.level)).toEqual([2, 3]);
  });

  it("la réserve de pacte s'ajoute à son niveau, jamais mélangée aux emplacements ordinaires", () => {
    const sorcier = { slots: {}, used: {}, pact: { count: 2, slotLevel: 2 }, pactUsed: 1, spellLevel: 1 };
    expect(slotLevelsAvailable(sorcier)).toEqual([{ level: 2, remaining: 1, pool: "pact" }]);
    expect(slotLevelsAvailable({ ...sorcier, pactUsed: 2 })).toEqual([]);
  });

  it("un repos long rend les emplacements dépensés (V3.2-26)", () => {
    const epuise = { ...base, used: { "1": 4, "2": 3, "3": 2 }, spellLevel: 1 };
    expect(slotLevelsAvailable(epuise)).toEqual([]);
    expect(slotLevelsAvailable({ ...epuise, used: clearedSpellSlots(epuise.used) }).map((s) => s.level)).toEqual([1, 2, 3]);
  });

  it("le niveau proposé d'office est le plus bas encore disponible", () => {
    expect(defaultSlotLevel(slotLevelsAvailable({ ...base, used: { "1": 4 }, spellLevel: 1 }), 1)).toBe(2);
    expect(defaultSlotLevel([], 0)).toBe(0);
    // Plus rien : le niveau du sort, que le serveur refusera avec sa raison.
    expect(defaultSlotLevel([], 3)).toBe(3);
  });
});

describe("checkSpellCast — un sort refusé l'est avant tout dé, avec sa raison", () => {
  const dispo = [
    { level: 1, remaining: 1, pool: "slots" as const },
    { level: 3, remaining: 1, pool: "slots" as const },
  ];

  it("un sort que la fiche ne permet pas", () => {
    expect(checkSpellCast({ castable: false, spellLevel: 1, slotLevel: 1, available: dispo })).toEqual({ ok: false, reason: "spell_not_known" });
  });

  it("un sort mineur passe toujours, au niveau 0", () => {
    expect(checkSpellCast({ castable: true, spellLevel: 0, slotLevel: 0, available: [] })).toEqual({ ok: true });
  });

  it("un emplacement plus bas que le sort", () => {
    expect(checkSpellCast({ castable: true, spellLevel: 3, slotLevel: 1, available: dispo })).toEqual({ ok: false, reason: "slot_too_low" });
  });

  it("plus aucun emplacement de ce niveau", () => {
    expect(checkSpellCast({ castable: true, spellLevel: 1, slotLevel: 2, available: dispo })).toEqual({ ok: false, reason: "no_slot_available" });
  });

  it("un emplacement libre, au niveau du sort ou au-dessus", () => {
    expect(checkSpellCast({ castable: true, spellLevel: 1, slotLevel: 1, available: dispo })).toEqual({ ok: true });
    expect(checkSpellCast({ castable: true, spellLevel: 1, slotLevel: 3, available: dispo })).toEqual({ ok: true });
  });
});

describe("castingCost — ce qu'un sort prend en combat (V3.2-97)", () => {
  it("l'action, l'action bonus ou la réaction de sa fiche ; une minute ou plus ne tient pas dans un round", () => {
    expect(castingCost({ unit: "action", amount: 1 })).toBe("action");
    expect(castingCost({ unit: "bonus_action", amount: 1 })).toBe("bonus");
    expect(castingCost({ unit: "reaction", amount: 1, trigger: { en: "when you are hit by an attack" } })).toBe("reaction");
    expect(castingCost({ unit: "minute", amount: 10 })).toBe("long");
    expect(castingCost({ unit: "hour", amount: 1 })).toBe("long");
  });
});

describe("concentrationSaveDc — le DD du jet de Constitution quand on est touché (règles 2024)", () => {
  it("10, ou la moitié des dégâts si c'est plus, au plus 30", () => {
    expect(concentrationSaveDc(7)).toBe(10);
    expect(concentrationSaveDc(22)).toBe(11);
    expect(concentrationSaveDc(23)).toBe(11);
    expect(concentrationSaveDc(100)).toBe(30);
  });
});

describe("concentrationCheck — le jet de Constitution du personnage touché", () => {
  /** Un dé truqué : rend les naturels dans l'ordre. */
  const des = (...naturels: number[]) => ({ nextInt: () => (naturels.shift() ?? 1) - 1 });

  it("d20 + modificateur contre le DD : réussi au DD, raté en dessous", () => {
    expect(concentrationCheck({ damage: 7, mod: 2, rollState: "normal" }, des(8))).toEqual({ dc: 10, natural: 8, total: 10, kept: true });
    expect(concentrationCheck({ damage: 30, mod: 2, rollState: "normal" }, des(12))).toEqual({ dc: 15, natural: 12, total: 14, kept: false });
  });

  it("avec l'avantage (Mage de guerre), le meilleur des deux dés ; avec le désavantage, le pire", () => {
    expect(concentrationCheck({ damage: 4, mod: 0, rollState: "advantage" }, des(3, 15)).natural).toBe(15);
    expect(concentrationCheck({ damage: 4, mod: 0, rollState: "disadvantage" }, des(3, 15)).natural).toBe(3);
  });

  it("ni le 20 ni le 1 ne décident seuls : c'est une sauvegarde (règles 2024)", () => {
    expect(concentrationCheck({ damage: 60, mod: 0, rollState: "normal" }, des(20)).kept).toBe(false);
    expect(concentrationCheck({ damage: 2, mod: 9, rollState: "normal" }, des(1)).kept).toBe(true);
  });
});

describe("spellDurationRounds — la durée d'un sort en rounds de combat (V3.2-118)", () => {
  it("une minute vaut 10 rounds, une heure 600 ; « jusqu'à » et la concentration n'y changent rien", () => {
    expect(spellDurationRounds({ unit: "minute", amount: 1 })).toBe(10);
    expect(spellDurationRounds({ unit: "round", amount: 1 })).toBe(1);
    expect(spellDurationRounds({ unit: "minute", amount: 10 })).toBe(100);
    expect(spellDurationRounds({ unit: "hour", amount: 1 })).toBe(600);
  });

  it("instantané, jusqu'à dissipation ou illisible : pas de durée chiffrée", () => {
    expect(spellDurationRounds({ unit: "instantaneous" })).toBeNull();
    expect(spellDurationRounds({ unit: "until_dispelled" })).toBeNull();
    expect(spellDurationRounds({ unit: "special" })).toBeNull();
  });
});

describe("V4-181 — le nombre de cibles qui croît avec l'emplacement", () => {
  it("Forme gazeuse : une cible au niveau 3, une de plus par niveau au-delà ; un nombre fixe reste fixe", () => {
    const croissant = spellSummary(payload([{ action: "apply_effect", who: "target", effect: "x" }], { targets: { kind: "creature", count: { op: "sub", args: [{ op: "ref", name: "slot.level" }, { op: "num", value: 2 }] } } }));
    expect(ciblesAuNiveau(croissant, 3)).toBe(1);
    expect(ciblesAuNiveau(croissant, 5)).toBe(3);
    const fixe = spellSummary(payload([{ action: "apply_effect", who: "target", effect: "x" }], { targets: { kind: "creature", count: { op: "num", value: 10 } } }));
    expect(ciblesAuNiveau(fixe, 7)).toBe(10);
  });
});
