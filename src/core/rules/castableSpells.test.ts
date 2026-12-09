import { describe, expect, it } from "vitest";
import { canCastSpell, castingMinutes, ritualRequested, slotCastMode } from "./castableSpells";

describe("un sort que le personnage peut lancer", () => {
  const known = [{ ref: { kind: "rule" as const, key: "vicious-mockery" } }];
  const granted = [{ key: "charm-person" }];

  it("un sort connu", () => {
    expect(canCastSpell(known, granted, "vicious-mockery")).toBe(true);
  });

  it("un sort accordé par une aptitude (toujours préparé), même absent des sorts connus", () => {
    expect(canCastSpell(known, granted, "charm-person")).toBe(true);
    expect(canCastSpell(undefined, granted, "charm-person")).toBe(true);
  });

  it("ni connu ni accordé : refusé", () => {
    expect(canCastSpell(known, granted, "fireball")).toBe(false);
  });
});


describe("V3.2-219 — le grimoire, les sorts préparés et les rituels", () => {
  const livre = (cle: string) => ({ ref: { kind: "rule" as const, key: cle }, origin: "spellbook" });
  const grimoire = { known: [livre("detect-magic"), livre("shield"), livre("sleep")], prepared: ["shield"] };

  it("ritualRequested : « en rituel », « rituellement », « comme un rituel »", () => {
    expect(ritualRequested("je lance Détection de la magie en rituel")).toBe(true);
    expect(ritualRequested("je lance rituellement Appel de familier")).toBe(true);
    expect(ritualRequested("détection de la magie comme un rituel")).toBe(true);
    expect(ritualRequested("je lance Détection de la magie")).toBe(false);
  });

  it("un sort préparé part avec un emplacement", () => {
    expect(slotCastMode({ spellcasting: grimoire, key: "shield", spellLevel: 1, ritualTag: false, ritualAdept: true, wantsRitual: false })).toEqual({ ok: true, ritual: false });
  });

  it("un sort du grimoire non préparé ne part pas avec un emplacement", () => {
    expect(slotCastMode({ spellcasting: grimoire, key: "sleep", spellLevel: 1, ritualTag: false, ritualAdept: true, wantsRitual: false })).toEqual({ ok: false, reason: "not_prepared" });
  });

  it("Savoir rituel : un rituel du grimoire part sans être préparé", () => {
    expect(slotCastMode({ spellcasting: grimoire, key: "detect-magic", spellLevel: 1, ritualTag: true, ritualAdept: true, wantsRitual: true })).toEqual({ ok: true, ritual: true });
  });

  it("sans Savoir rituel, un rituel doit être préparé", () => {
    expect(slotCastMode({ spellcasting: grimoire, key: "detect-magic", spellLevel: 1, ritualTag: true, ritualAdept: false, wantsRitual: true })).toEqual({ ok: false, reason: "not_prepared" });
    expect(slotCastMode({ spellcasting: { ...grimoire, prepared: ["detect-magic"] }, key: "detect-magic", spellLevel: 1, ritualTag: true, ritualAdept: false, wantsRitual: true })).toEqual({ ok: true, ritual: true });
  });

  it("un sort sans étiquette Rituel, ou un sort mineur, ne se lance pas en rituel", () => {
    expect(slotCastMode({ spellcasting: grimoire, key: "shield", spellLevel: 1, ritualTag: false, ritualAdept: true, wantsRitual: true })).toEqual({ ok: false, reason: "not_a_ritual" });
    expect(slotCastMode({ spellcasting: grimoire, key: "light", spellLevel: 0, ritualTag: false, ritualAdept: true, wantsRitual: true })).toEqual({ ok: false, reason: "not_a_ritual" });
  });

  it("un sort mineur, un sort hors grimoire (classe, don) ou une fiche sans préparés partent comme avant", () => {
    expect(slotCastMode({ spellcasting: grimoire, key: "light", spellLevel: 0, ritualTag: false, ritualAdept: true, wantsRitual: false })).toEqual({ ok: true, ritual: false });
    expect(slotCastMode({ spellcasting: { known: [{ ref: { kind: "rule", key: "bless" }, origin: "class" }], prepared: [] }, key: "bless", spellLevel: 1, ritualTag: false, ritualAdept: false, wantsRitual: false })).toEqual({ ok: true, ritual: false });
    expect(slotCastMode({ spellcasting: { known: [livre("sleep")], prepared: [] }, key: "sleep", spellLevel: 1, ritualTag: false, ritualAdept: false, wantsRitual: false })).toEqual({ ok: true, ritual: false });
    expect(slotCastMode({ spellcasting: undefined, key: "hex", spellLevel: 1, ritualTag: false, ritualAdept: false, wantsRitual: false })).toEqual({ ok: true, ritual: false });
  });

  it("castingMinutes : le temps d'incantation en minutes de jeu, dix de plus en rituel", () => {
    expect(castingMinutes({ unit: "action", amount: 1 }, false)).toBe(0);
    expect(castingMinutes({ unit: "action", amount: 1 }, true)).toBe(10);
    expect(castingMinutes({ unit: "minute", amount: 1 }, false)).toBe(1);
    expect(castingMinutes({ unit: "hour", amount: 1 }, true)).toBe(70);
    expect(castingMinutes({ unit: "minute", amount: 10 }, false)).toBe(10);
  });
});
