import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseFormula } from "../formula/parser";
import { zEffectsBlockData, zSpellCastingBlockData } from "../schemas/rule-blocks/spellBlocks";
import { imposedConditions } from "../schemas/rule-blocks/spellBlocks";
import { formatCastingTime, formatDuration, formatRange } from "./spellText";
import { spellNeedsTarget, spellSummary } from "./spellCast";
import {
  areaFromSrd,
  effectsV1ToV2,
  halfOf,
  parseCastingTime,
  parseDuration,
  parseMaterial,
  parseRange,
  spellCastingV1ToV2,
  spellMeta,
  upgradeSpellBlockList,
} from "./spellForm";

/** V4-55 — relire la forme 1 d'un sort (textes du SRD, en anglais ; des fiches personnelles, en français). */

type Raw = Record<string, unknown>;
const base = JSON.parse(readFileSync(new URL("../../../data/srd/srd-2014.json", import.meta.url), "utf8")) as { Spells: Raw[] };
const over = JSON.parse(readFileSync(new URL("../../../data/srd/srd-2024.json", import.meta.url), "utf8")) as { Spells: Raw[] };
const SPELLS = new Map<string, Raw>(base.Spells.map((s) => [String(s.index), s]));
for (const s of over.Spells) SPELLS.set(String(s.index), { ...(SPELLS.get(String(s.index)) ?? {}), ...s });

describe("les textes de la forme 1", () => {
  it("le temps d'incantation", () => {
    expect(parseCastingTime("1 action")).toEqual({ unit: "action", amount: 1 });
    expect(parseCastingTime("Action")).toEqual({ unit: "action", amount: 1 });
    expect(parseCastingTime("1 bonus action")).toEqual({ unit: "bonus_action", amount: 1 });
    expect(parseCastingTime("Bonus Action, which you take immediately after hitting a creature with a weapon")).toEqual({
      unit: "bonus_action",
      amount: 1,
      trigger: { en: "which you take immediately after hitting a creature with a weapon" },
    });
    expect(parseCastingTime("Action Bonus, juste après avoir touché une créature")).toEqual({ unit: "bonus_action", amount: 1, trigger: { fr: "juste après avoir touché une créature" } });
    expect(parseCastingTime("1 reaction")).toEqual({ unit: "reaction", amount: 1 });
    expect(parseCastingTime("10 minutes")).toEqual({ unit: "minute", amount: 10 });
    expect(parseCastingTime("8 hours")).toEqual({ unit: "hour", amount: 8 });
    expect(parseCastingTime("Action ou Rituel")).toEqual({ unit: "action", amount: 1 });
    expect(parseCastingTime("")).toEqual({ unit: "action", amount: 1 });
  });

  it("la portée, en mètres comme le SRD français", () => {
    expect(parseRange("150 feet")).toEqual({ kind: "distance", value: 45, unit: "m" });
    expect(parseRange("5 feet")).toEqual({ kind: "distance", value: 1.5, unit: "m" });
    expect(parseRange("1 mile")).toEqual({ kind: "distance", value: 1500, unit: "m" });
    expect(parseRange("1,50 m")).toEqual({ kind: "distance", value: 1.5, unit: "m" });
    expect(parseRange("18 m")).toEqual({ kind: "distance", value: 18, unit: "m" });
    expect(parseRange("Self")).toEqual({ kind: "self" });
    expect(parseRange("Personnelle")).toEqual({ kind: "self" });
    expect(parseRange("Contact")).toEqual({ kind: "touch" });
    expect(parseRange("Illimitée")).toEqual({ kind: "unlimited" });
    expect(parseRange("Sight")).toEqual({ kind: "sight" });
    expect(parseRange("Special")).toEqual({ kind: "special" });
  });

  it("la durée", () => {
    expect(parseDuration("Instantaneous")).toEqual({ unit: "instantaneous" });
    expect(parseDuration("Instantanée")).toEqual({ unit: "instantaneous" });
    expect(parseDuration("Up to 1 minute")).toEqual({ unit: "minute", amount: 1 });
    expect(parseDuration("Concentration, jusqu'à 1 heure")).toEqual({ unit: "hour", amount: 1 });
    expect(parseDuration("Concentration, up to 6 rounds")).toEqual({ unit: "round", amount: 6 });
    expect(parseDuration("10 days")).toEqual({ unit: "day", amount: 10 });
    expect(parseDuration("Until dispelled")).toEqual({ unit: "until_dispelled" });
    expect(parseDuration("Until dispelled or triggered")).toEqual({ unit: "until_dispelled", or_triggered: true });
    expect(parseDuration("Special")).toEqual({ unit: "special" });
  });

  it("la composante matérielle : prix et consommation", () => {
    expect(parseMaterial("a diamond worth 300+ GP, which the spell consumes")).toEqual({ text: "a diamond worth 300+ GP, which the spell consumes", cost_gp: 300, consumed: true });
    expect(parseMaterial("une fleur dorée valant au moins 1 000 po")).toEqual({ text: "une fleur dorée valant au moins 1 000 po", cost_gp: 1000, consumed: false });
    expect(parseMaterial("a bit of fleece")).toEqual({ text: "a bit of fleece", consumed: false });
    expect(parseMaterial(null)).toBeUndefined();
  });

  it("la zone du SRD, en mètres, et d'où elle part", () => {
    expect(areaFromSrd({ type: "sphere", size: 20 }, { kind: "distance", value: 45, unit: "m" })).toEqual({ shape: "sphere", size: 6, origin: "point" });
    expect(areaFromSrd({ type: "cone", size: 15 }, { kind: "self" })).toEqual({ shape: "cone", size: 4.5, origin: "self" });
    expect(areaFromSrd({ type: "line", size: 100 }, { kind: "self" })).toEqual({ shape: "line", size: 30, width: 1.5, origin: "self" });
    expect(areaFromSrd(undefined, { kind: "self" })).toBeUndefined();
  });

  it("tout le SRD se relit sans portée, durée ni coût illisible, sauf ce que le SRD dit « spécial »", () => {
    for (const s of SPELLS.values()) {
      const range = parseRange(String(s.range));
      if (range.kind === "special") expect(s.range).toBe("Special");
      const duration = parseDuration(String(s.duration));
      if (duration.unit === "special") expect(s.duration).toBe("Special");
      const cost = parseCastingTime(String(s.casting_time));
      if (/minute|hour/.test(String(s.casting_time))) expect(["minute", "hour"]).toContain(cost.unit);
    }
  });
});

function v1Casting(s: Raw) {
  return {
    level: Number(s.level),
    school: String((s.school as Raw).name),
    casting_time: String(s.casting_time),
    range: String(s.range),
    components: s.components as ("V" | "S" | "M")[],
    ...(typeof s.material === "string" ? { material: s.material } : {}),
    duration: String(s.duration),
    concentration: Boolean(s.concentration),
    ritual: Boolean(s.ritual),
  };
}

function rawTable(s: Raw) {
  return { columns: ["field", "value"], rows: Object.entries(s).map(([field, value]) => ({ field, value: typeof value === "string" ? value : JSON.stringify(value) })) };
}

describe("spell_casting v1 → v2", () => {
  it("Boule de feu : classes et zone viennent du tableau brut", () => {
    const s = SPELLS.get("fireball")!;
    const v2 = spellCastingV1ToV2(v1Casting(s), new Map([["custom_table", rawTable(s)]]));
    expect(zSpellCastingBlockData.parse(v2)).toEqual(v2);
    expect(v2).toMatchObject({
      level: 3,
      school: "Evocation",
      classes: ["sorcerer", "wizard"],
      casting_time: { unit: "action", amount: 1 },
      range: { kind: "distance", value: 45, unit: "m" },
      area: { shape: "sphere", size: 6, origin: "point" },
      duration: { unit: "instantaneous" },
      concentration: false,
      ritual: false,
    });
  });

  it("chacun des 339 sorts du SRD se relit en une fiche v2 valide, avec ses classes", () => {
    for (const s of SPELLS.values()) {
      const v2 = spellCastingV1ToV2(v1Casting(s), new Map([["custom_table", rawTable(s)]]));
      expect(zSpellCastingBlockData.safeParse(v2).success, String(s.index)).toBe(true);
      expect(v2.classes.length, String(s.index)).toBeGreaterThan(0);
    }
  });

  it("spellMeta lit niveau, listes et école dans spell_casting, v1 comme v2", () => {
    const s = SPELLS.get("fireball")!;
    const attendu = { level: 3, classes: ["sorcerer", "wizard"], school: "evocation", castingAction: true, ritual: false };
    expect(spellMeta(new Map<string, unknown>([["spell_casting", v1Casting(s)], ["custom_table", rawTable(s)]]))).toEqual(attendu);
    const v2 = spellCastingV1ToV2(v1Casting(s), new Map([["custom_table", rawTable(s)]]));
    expect(spellMeta(new Map([["spell_casting", v2]]))).toEqual(attendu);
    expect(spellMeta(new Map())).toBeNull();
  });

  it("sans tableau brut, la fiche se relit quand même, sans classes ni zone", () => {
    const v2 = spellCastingV1ToV2(v1Casting(SPELLS.get("fireball")!));
    expect(v2.classes).toEqual([]);
    expect(v2.area).toBeUndefined();
  });
});

describe("effects v1 → v2", () => {
  const f = (t: string) => parseFormula(t);

  it("Boule de feu : sauvegarde de Dextérité, 8d6 de feu, la moitié sur une réussite", () => {
    const v2 = effectsV1ToV2({ effects: [{ id: "e1", damage_type: "Fire", formula: f("8d6"), save: { ability: "dex", effect_on_success: "half" } }] });
    expect(zEffectsBlockData.parse(v2)).toBeTruthy();
    expect(v2.targets).toEqual({ kind: "creature" });
    expect(v2.effects).toEqual([
      {
        action: "saving_throw",
        who: "target",
        ability: "dex",
        dc: { op: "ref", name: "spell_save_dc" },
        on_fail: [{ action: "deal_damage", who: "target", amount: f("8d6"), damage_type: "fire" }],
        on_pass: [{ action: "deal_damage", who: "target", amount: halfOf(f("8d6")), damage_type: "fire" }],
      },
    ]);
  });

  it("Immobilisation de personne : l'état tenu par la concentration, la sauvegarde répétée, le filtre", () => {
    const casting = { level: 2, school: "Enchantment", casting_time: "1 action", range: "60 feet", components: ["V", "S", "M"], duration: "Up to 1 minute", concentration: true, ritual: false };
    const v2 = effectsV1ToV2(
      { effects: [{ id: "e1", save: { ability: "wis" }, target: { creature_types: ["humanoid"], immune_conditions_block: ["paralyzed"] }, repeat_save: "turn_end" }] },
      new Map([["spell_casting", casting]])
    );
    expect(zEffectsBlockData.parse(v2)).toBeTruthy();
    expect(v2.targets).toEqual({ kind: "creature", filter: { creature_types: ["humanoid"] } });
    expect(v2.durable_effects[0]).toMatchObject({
      id: "spell_condition",
      conditions: ["paralyzed"],
      duration: { unit: "minute", amount: 1 },
      concentration: true,
      repeat_save: { ability: "wis", dc: { op: "ref", name: "spell_save_dc" } },
    });
    expect(imposedConditions(v2.effects, v2.durable_effects)).toEqual(["paralyzed"]);
  });

  it("Simulacre de vie, Soins, Projectile magique, un effet décrit", () => {
    expect(effectsV1ToV2({ effects: [{ id: "e1", formula: f("2d4 + 4"), grant: "temp_hp" }] })).toMatchObject({ targets: { kind: "self" }, effects: [{ action: "temp_hp", who: "self" }] });
    expect(effectsV1ToV2({ effects: [{ id: "e1", formula: f("2d8") }] })).toMatchObject({ effects: [{ action: "heal", who: "target" }] });
    expect(effectsV1ToV2({ effects: [{ id: "e1", formula: f("3d4 + 3"), damage_type: "Force" }] })).toMatchObject({ effects: [{ action: "deal_damage", damage_type: "force" }] });
    expect(effectsV1ToV2({ effects: [{ id: "e1", described: { fr: "Répare un objet." } }] })).toMatchObject({ targets: { kind: "point" }, effects: [{ action: "narrate_hint", text: "Répare un objet." }] });
  });

  it("V4-113 (C11) — Vague tonnante : sur un échec, 2d8 de tonnerre ET repoussé de 3 m depuis le lanceur", () => {
    const v2 = effectsV1ToV2({ effects: [{ id: "e1", damage_type: "Thunder", formula: f("2d8"), save: { ability: "con", effect_on_success: "half" }, push: { metres: 3, direction: "away" } }] });
    expect(zEffectsBlockData.parse(v2)).toBeTruthy();
    const save = v2.effects[0] as Extract<(typeof v2.effects)[number], { action: "saving_throw" }>;
    expect(save.on_fail).toEqual([
      { action: "deal_damage", who: "target", amount: f("2d8"), damage_type: "thunder" },
      { action: "move", who: "target", forced: { metres: 3, direction: "away", from: "self" } },
    ]);
    expect(save.on_pass).toEqual([{ action: "deal_damage", who: "target", amount: halfOf(f("2d8")), damage_type: "thunder" }]);
  });

  it("V4-113 (C12) — Foulée brumeuse et Porte dimensionnelle : l'effet `teleport` sur soi", () => {
    expect(effectsV1ToV2({ effects: [{ id: "e1", teleport: { range_m: 9 } }] })).toMatchObject({ targets: { kind: "self" }, effects: [{ action: "teleport", who: "self", range_m: 9 }] });
    const porte = effectsV1ToV2({ effects: [{ id: "e1", teleport: { range_m: 150, to: "described", companions: 1 } }] });
    expect(zEffectsBlockData.parse(porte)).toBeTruthy();
    expect(porte.effects).toEqual([{ action: "teleport", who: "self", range_m: 150, to: "described", companions: 1 }]);
  });

  it("un bloc vide se relit en une charge vide", () => {
    expect(zEffectsBlockData.parse(effectsV1ToV2({ effects: [] })).effects).toEqual([]);
  });

  it("la v2 refuse une portée ou une zone répétées dans les cibles", () => {
    expect(zEffectsBlockData.safeParse({ targets: { kind: "creature", range: { value: 9, unit: "m" } }, effects: [] }).success).toBe(false);
    expect(zEffectsBlockData.safeParse({ targets: { kind: "area", area: { shape: "sphere", size: 6, origin: "point" } }, effects: [] }).success).toBe(false);
  });
});

describe("le texte français de la v2 se relit à l'identique (formulaire maison)", () => {
  it("coût, portée, durée", () => {
    const couts = [{ unit: "action", amount: 1 }, { unit: "bonus_action", amount: 1 }, { unit: "reaction", amount: 1, trigger: { fr: "quand une créature vous touche" } }, { unit: "minute", amount: 10 }, { unit: "hour", amount: 1 }] as const;
    for (const c of couts) expect(parseCastingTime(formatCastingTime(c))).toEqual(c);
    const portees = [{ kind: "self" }, { kind: "touch" }, { kind: "sight" }, { kind: "unlimited" }, { kind: "special" }, { kind: "distance", value: 1.5, unit: "m" }, { kind: "distance", value: 45, unit: "m" }, { kind: "distance", value: 1500, unit: "m" }] as const;
    for (const r of portees) expect(parseRange(formatRange(r))).toEqual(r);
    const durees = [{ unit: "instantaneous" }, { unit: "round", amount: 1 }, { unit: "minute", amount: 10 }, { unit: "hour", amount: 8 }, { unit: "day", amount: 7 }, { unit: "until_dispelled" }, { unit: "until_dispelled", or_triggered: true }, { unit: "special" }] as const;
    for (const d of durees) {
      expect(parseDuration(formatDuration(d))).toEqual(d);
      expect(parseDuration(formatDuration(d, true))).toEqual(d);
    }
  });
});

describe("upgradeSpellBlockList (conversion des fiches en base)", () => {
  it("passe incantation et effets en v2 avec leurs voisins, laisse le reste et ce qui est déjà en v2", () => {
    const s = SPELLS.get("fireball")!;
    const blocs = [
      { block_type: "description", data: { segments: [] } },
      { block_type: "spell_casting", data: v1Casting(s) },
      { block_type: "custom_table", data: rawTable(s) },
      { block_type: "effects", data: { effects: [{ id: "e1", damage_type: "Fire", formula: parseFormula("8d6"), save: { ability: "dex", effect_on_success: "half" } }] } },
    ];
    const r = upgradeSpellBlockList(blocs);
    expect(r.errors).toEqual([]);
    expect(r.changed).toBe(2);
    expect(r.blocks[0]).toBe(blocs[0]);
    expect(zSpellCastingBlockData.parse(r.blocks[1]!.data).classes).toEqual(["sorcerer", "wizard"]);
    expect(zEffectsBlockData.safeParse(r.blocks[3]!.data).success).toBe(true);
    expect(upgradeSpellBlockList(r.blocks).changed).toBe(0);
  });

  it("signale un bloc illisible sans le toucher", () => {
    const r = upgradeSpellBlockList([{ block_type: "effects", data: { n_importe: "quoi" } }]);
    expect(r.errors).toHaveLength(1);
    expect(r.blocks[0]!.data).toEqual({ n_importe: "quoi" });
  });
});

describe("V4-110 — un sort qui donne une capacité de monde", () => {
  it("Respiration aquatique : un effet de 24 heures, sans concentration, qui pose `breathe.water` ; genre `buff`", () => {
    const casting = { level: 3, school: "Transmutation", casting_time: "1 action", range: "30 feet", components: ["V", "S", "M"], duration: "24 hours", concentration: false, ritual: true };
    const v2 = effectsV1ToV2({ effects: [{ id: "e1", grant: "capability", capability: "breathe.water" }] }, new Map([["spell_casting", casting]]));
    expect(zEffectsBlockData.parse(v2)).toBeTruthy();
    expect(v2.effects).toEqual([{ action: "apply_effect", who: "target", effect: "spell_capability" }]);
    expect(v2.durable_effects[0]).toMatchObject({ id: "spell_capability", modifiers: [{ target: "breathe.water", op: "set", value: 1 }], duration: { unit: "hour", amount: 24 }, concentration: false });
    const resume = spellSummary(v2);
    expect(resume.genre).toBe("buff");
    expect(resume.buff?.modifiers[0]?.target).toBe("breathe.water");
    expect(spellNeedsTarget(resume.genre)).toBe(false);
    expect(resume.maxTargets).toBe(1);
  });

  it("jusqu'à dix cibles (`targets_max`) : le nombre passe dans `targets.count` et dans le résumé", () => {
    const v2 = effectsV1ToV2({ effects: [{ id: "e1", grant: "capability", capability: "walk.water", targets_max: 10 }] });
    expect(v2.targets.count).toEqual({ op: "num", value: 10 });
    expect(spellSummary(v2).maxTargets).toBe(10);
  });

  it("les trois sorts saisis dans spell-effects-2024.json sont des capacités de la liste fermée", () => {
    const saisis = JSON.parse(readFileSync(new URL("../../../data/srd/spell-effects-2024.json", import.meta.url), "utf8")) as Record<string, { effect?: { capability?: string } }>;
    expect(saisis["water-breathing"]?.effect?.capability).toBe("breathe.water");
    expect(saisis["feather-fall"]?.effect?.capability).toBe("fall.slow");
    expect(saisis["water-walk"]?.effect?.capability).toBe("walk.water");
  });
});
