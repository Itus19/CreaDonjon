import { describe, expect, it } from "vitest";
import { checkSpellCast, slotLevelsAvailable, spellGenre, spellNeedsTarget, defaultSlotLevel } from "./spellCast";
import { clearedSpellSlots } from "./restEffects";

/** Une formule « 1d10 » telle que le parser fermé la rend : seule sa présence compte ici. */
const FORMULE = { op: "dice", count: 1, faces: 10 } as const;

describe("spellGenre — ce que le moteur sait jouer d'un sort, d'après son premier effet", () => {
  it("un jet d'attaque de sort", () => {
    expect(spellGenre({ effects: [{ id: "e", attack: { range: "ranged" }, formula: FORMULE, damage_type: "fire" }] })).toBe("attack");
  });

  it("une sauvegarde de la cible", () => {
    expect(spellGenre({ effects: [{ id: "e", save: { ability: "dex", effect_on_success: "half" }, formula: FORMULE, damage_type: "fire" }] })).toBe("save");
  });

  it("une formule sans type de dégâts : un soin", () => {
    expect(spellGenre({ effects: [{ id: "e", formula: FORMULE }] })).toBe("heal");
  });

  it("des dégâts typés sans jet (Projectile magique) : des dégâts automatiques", () => {
    expect(spellGenre({ effects: [{ id: "e", formula: FORMULE, damage_type: "force" }] })).toBe("damage");
  });

  it("rien de tout cela : l'effet est laissé au récit", () => {
    expect(spellGenre({ effects: [] })).toBe("narrative");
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
