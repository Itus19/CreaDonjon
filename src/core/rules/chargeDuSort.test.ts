import { describe, expect, it } from "vitest";
import { zEffectsBlockData } from "../schemas/rule-blocks/blocks";
import { chargeDuSort, eclatsDuSort, sansEclats, sauvegardesALaTouche } from "./chargeDuSort";

/** V4-120 — la charge d'un sort au lancer : variante, énergie transmutée, montée en puissance. Exemples du SRD 5.2.1. */

const HUIT_D6 = { op: "dice" as const, count: 8, faces: 6 };
const BOULE_DE_FEU = zEffectsBlockData.parse({
  targets: { kind: "creature" },
  effects: [
    {
      action: "saving_throw",
      who: "target",
      ability: "dex",
      dc: { op: "ref", name: "spell_save_dc" },
      on_fail: [{ action: "deal_damage", who: "target", amount: HUIT_D6, damage_type: "fire" }],
      on_pass: [{ action: "deal_damage", who: "target", amount: { op: "floor", args: [{ op: "div", args: [HUIT_D6, { op: "num", value: 2 }] }] }, damage_type: "fire" }],
    },
  ],
  durable_effects: [],
  variants: null,
});
const SCALING = { axis: "slot_level" as const, base: 3, rule: null, table: { "3": "8d6", "4": "9d6", "5": "10d6" } };

describe("chargeDuSort", () => {
  it("monte la formule principale au niveau de l'emplacement, moitié de la réussite comprise", () => {
    const c = chargeDuSort({ effects: BOULE_DE_FEU, scaling: SCALING, level: 4 });
    const save = c.effects[0]!;
    if (save.action !== "saving_throw") throw new Error("sauvegarde attendue");
    const neuf = { op: "dice", count: 9, faces: 6 };
    expect(save.on_fail?.[0]).toMatchObject({ amount: neuf });
    expect(save.on_pass?.[0]).toMatchObject({ amount: { op: "floor", args: [{ op: "div", args: [neuf, { op: "num", value: 2 }] }] } });
  });

  it("Éruption ensorcelée : les dés montés au niveau du personnage gardent leur explosion", () => {
    const explose = { on: 8, max: { op: "ref", name: "spell_ability_mod" } };
    const eruption = zEffectsBlockData.parse({
      targets: { kind: "creature" },
      effects: [{ action: "attack", who: "target", reach: "ranged", source: "spell", bonus: { op: "ref", name: "spell_attack_bonus" }, on_hit: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 1, faces: 8, explode: explose }, damage_type: "fire" }] }],
      durable_effects: [],
      variants: null,
    });
    const c = chargeDuSort({ effects: eruption, scaling: { axis: "character_level", base: 1, rule: null, table: { "1": "1d8", "5": "2d8" } }, level: 5 });
    const attaque = c.effects[0]!;
    if (attaque.action !== "attack") throw new Error("attaque attendue");
    expect(attaque.on_hit?.[0]).toMatchObject({ amount: { op: "dice", count: 2, faces: 8, explode: explose } });
  });

  it("Sort transmuté : le type de dégâts du sort change partout", () => {
    const c = chargeDuSort({ effects: BOULE_DE_FEU, scaling: undefined, level: 3, damageType: "cold" });
    const save = c.effects[0]!;
    if (save.action !== "saving_throw") throw new Error("sauvegarde attendue");
    expect([save.on_fail?.[0], save.on_pass?.[0]].map((e) => (e?.action === "deal_damage" ? e.damage_type : null))).toEqual(["cold", "cold"]);
  });

  it("V4-197 (Sorts psychiques) : tous les dégâts passent dans le type, après la transmutation", () => {
    const c = chargeDuSort({ effects: BOULE_DE_FEU, scaling: undefined, level: 3, damageType: "cold", convertirEn: "psychic" });
    const save = c.effects[0]!;
    if (save.action !== "saving_throw") throw new Error("sauvegarde attendue");
    expect([save.on_fail?.[0], save.on_pass?.[0]].map((e) => (e?.action === "deal_damage" ? e.damage_type : null))).toEqual(["psychic", "psychic"]);
  });

  it("Orbe chromatique : l'énergie choisie prend sa variante", () => {
    const touche = (type: string) => [{ action: "attack", who: "target", reach: "ranged", source: "spell", bonus: { op: "ref", name: "spell_attack_bonus" }, on_hit: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 3, faces: 8 }, damage_type: type }] }];
    const orbe = zEffectsBlockData.parse({
      targets: { kind: "creature" },
      effects: touche("acid"),
      durable_effects: [],
      variants: [
        { id: "acid", label: { fr: "Acide" }, effects: touche("acid") },
        { id: "fire", label: { fr: "Feu" }, effects: touche("fire") },
      ],
    });
    const c = chargeDuSort({ effects: orbe, scaling: { axis: "slot_level", base: 1, rule: null, table: { "1": "3d8", "2": "4d8" } }, level: 2, damageType: "fire" });
    expect(c.effects[0]).toMatchObject({ on_hit: [{ damage_type: "fire", amount: { op: "dice", count: 4, faces: 8 } }] });
    expect(c.variants).toBeNull();
  });
});

describe("sauvegardesALaTouche (V4-144)", () => {
  it("les sauvegardes que la touche d'une attaque de sort impose, à toute profondeur", () => {
    const effets = {
      targets: { kind: "creature" as const },
      effects: [
        {
          action: "attack" as const,
          who: "target",
          reach: "ranged" as const,
          source: "spell" as const,
          bonus: { op: "ref" as const, name: "spell_attack_bonus" },
          on_hit: [{ action: "saving_throw" as const, who: "target", ability: "con", dc: { op: "ref" as const, name: "spell_save_dc" }, on_fail: [{ action: "apply_condition" as const, who: "target", key: "poisoned" }] }],
        },
      ],
      durable_effects: [],
      variants: null,
    };
    expect(sauvegardesALaTouche(effets)).toEqual(["con"]);
    expect(sauvegardesALaTouche({ ...effets, effects: [] })).toEqual([]);
  });
});

describe("eclatsDuSort (V4-195, Couteau de glace)", () => {
  const couteau = zEffectsBlockData.parse({
    targets: { kind: "creature" },
    effects: [
      { action: "attack", who: "target", reach: "ranged", source: "spell", bonus: { op: "ref", name: "spell_attack_bonus" }, on_hit: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 1, faces: 10 }, damage_type: "piercing" }] },
      { action: "saving_throw", who: "target", ability: "dex", dc: { op: "ref", name: "spell_save_dc" }, splash_m: 1.5, on_fail: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 2, faces: 6 }, damage_type: "cold" }] },
    ],
    durable_effects: [],
    variants: null,
  });

  it("sort la sauvegarde qui s'étend, sans son rayon, et la retire de l'attaque", () => {
    const e = eclatsDuSort(couteau);
    expect(e?.rayonM).toBe(1.5);
    expect(e?.effet).not.toHaveProperty("splash_m");
    expect(e?.effet.ability).toBe("dex");
    expect(sansEclats(couteau).effects.map((x) => x.action)).toEqual(["attack"]);
  });

  it("sans éclats : null, charge intacte", () => {
    const sans = sansEclats(couteau);
    expect(eclatsDuSort(sans)).toBeNull();
    expect(sansEclats(sans)).toEqual(sans);
  });
});
