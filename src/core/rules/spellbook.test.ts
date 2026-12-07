import { describe, expect, it } from "vitest";
import { checkPreparation, hasSpellbook, spellbookKeys, spellbookSize } from "./spellbook";
import type { SpellcastingBlockData } from "../schemas/blocks/spellcasting";

const k = (key: string, origin: string) => ({ ref: { kind: "rule" as const, key }, origin });

const sc: Pick<SpellcastingBlockData, "known" | "prepared"> = {
  known: [
    k("fire-bolt", "class"),
    k("light", "class"),
    k("shield", "spellbook"),
    k("magic-missile", "spellbook"),
    k("false-life", "spellbook"),
    k("detect-magic", "spellbook"),
    k("chromatic-orb", "spellbook"),
    k("mage-armor", "spellbook"),
  ],
  prepared: ["fire-bolt", "light", "shield", "magic-missile", "false-life", "detect-magic"],
};

const meta = {
  light: { level: 0, lists: ["wizard", "cleric"] },
  "mage-hand": { level: 0, lists: ["wizard"] },
  "sacred-flame": { level: 0, lists: ["cleric"] },
  shield: { level: 1, lists: ["wizard"] },
};

describe("le grimoire du magicien (V3.2-219)", () => {
  it("compte 6 sorts au niveau 1, deux de plus par niveau", () => {
    expect(spellbookSize(1)).toBe(6);
    expect(spellbookSize(3)).toBe(10);
    expect(spellbookSize(0)).toBe(0);
  });

  it("reconnaît les sorts du grimoire", () => {
    expect(spellbookKeys(sc)).toHaveLength(6);
    expect(hasSpellbook(sc)).toBe(true);
    expect(hasSpellbook({ known: [k("fire-bolt", "class")] })).toBe(false);
  });

  it("change la liste des préparés en gardant les sorts mineurs", () => {
    const r = checkPreparation({ spellcasting: sc, prepared: ["shield", "chromatic-orb", "mage-armor", "detect-magic"], budget: 4 });
    expect(r).toEqual({ ok: true, known: sc.known, prepared: ["fire-bolt", "light", "shield", "chromatic-orb", "mage-armor", "detect-magic"] });
  });

  it("refuse un sort hors du grimoire, un doublon, un budget dépassé", () => {
    expect(checkPreparation({ spellcasting: sc, prepared: ["fireball"], budget: 4 })).toEqual({ ok: false, reason: "not_in_spellbook" });
    expect(checkPreparation({ spellcasting: sc, prepared: ["fire-bolt"], budget: 4 })).toEqual({ ok: false, reason: "not_in_spellbook" });
    expect(checkPreparation({ spellcasting: sc, prepared: ["shield", "shield"], budget: 4 })).toEqual({ ok: false, reason: "duplicate" });
    expect(checkPreparation({ spellcasting: sc, prepared: ["shield", "magic-missile", "false-life", "detect-magic", "mage-armor"], budget: 4 })).toEqual({
      ok: false,
      reason: "too_many",
    });
  });

  it("remplace un sort mineur par un autre de la liste du magicien", () => {
    const r = checkPreparation({ spellcasting: sc, prepared: ["shield"], budget: 4, cantripSwap: { from: "light", to: "mage-hand" }, meta, spellList: "wizard" });
    expect(r.ok && r.known.some((x) => x.ref.kind === "rule" && x.ref.key === "mage-hand")).toBe(true);
    expect(r.ok && r.known.some((x) => x.ref.kind === "rule" && x.ref.key === "light")).toBe(false);
    expect(r.ok && r.prepared).toEqual(["fire-bolt", "mage-hand", "shield"]);
  });

  it("refuse un échange de sort mineur douteux", () => {
    const base = { spellcasting: sc, prepared: [], budget: 4, meta, spellList: "wizard" };
    expect(checkPreparation({ ...base, cantripSwap: { from: "light", to: "sacred-flame" } })).toEqual({ ok: false, reason: "bad_cantrip" });
    expect(checkPreparation({ ...base, cantripSwap: { from: "shield", to: "mage-hand" } })).toEqual({ ok: false, reason: "bad_cantrip" });
    expect(checkPreparation({ ...base, cantripSwap: { from: "light", to: "light" } })).toEqual({ ok: false, reason: "bad_cantrip" });
    expect(checkPreparation({ ...base, cantripSwap: { from: "light", to: "inconnu" } })).toEqual({ ok: false, reason: "bad_cantrip" });
  });
});
