import { describe, expect, it } from "vitest";
import { castingCost, checkSpellCast, spellDurationRounds, concentrationCheck, concentrationSaveDc, slotLevelsAvailable, spellAreaFromRaw, spellGenre, spellSchoolFromRaw, spellNeedsTarget, defaultSlotLevel } from "./spellCast";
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

describe("castingCost — ce qu'un sort prend en combat (V3.2-97)", () => {
  it("l'action, l'action bonus ou la réaction que dit sa fiche, en anglais (SRD) comme en français", () => {
    expect(castingCost("1 action")).toBe("action");
    expect(castingCost("1 bonus action")).toBe("bonus");
    expect(castingCost("1 action bonus")).toBe("bonus");
    expect(castingCost("1 reaction, which you take when you are hit by an attack")).toBe("reaction");
    expect(castingCost("1 réaction")).toBe("reaction");
  });

  it("une minute ou plus : trop long pour un round", () => {
    expect(castingCost("1 minute")).toBe("long");
    expect(castingCost("10 minutes")).toBe("long");
    expect(castingCost("1 hour")).toBe("long");
    expect(castingCost("1 heure")).toBe("long");
  });

  it("un temps illisible compte comme une action, jamais deviné plus court", () => {
    expect(castingCost("")).toBe("action");
  });
});

describe("spellAreaFromRaw — la zone d'un sort, lue dans ses données brutes du SRD", () => {
  const brut = (value: string) => ({ columns: ["field", "value"], rows: [{ field: "range", value: "Self" }, { field: "area_of_effect", value }] });

  it("un cône, une sphère : le type et la taille", () => {
    expect(spellAreaFromRaw(brut('{"type":"cone","size":15}'))).toEqual({ type: "cone", size: 15 });
    expect(spellAreaFromRaw(brut('{"type":"sphere","size":20}'))).toEqual({ type: "sphere", size: 20 });
  });

  it("pas de zone, ou une donnée illisible : aucune zone", () => {
    expect(spellAreaFromRaw(undefined)).toBeNull();
    expect(spellAreaFromRaw({ columns: [], rows: [{ field: "range", value: "Touch" }] })).toBeNull();
    expect(spellAreaFromRaw(brut("pas du json"))).toBeNull();
  });
});

describe("spellSchoolFromRaw — V3.2-163, l'école d'un sort, lue dans ses données brutes du SRD", () => {
  it("l'index de l'école, ou null sans école lisible", () => {
    expect(spellSchoolFromRaw({ columns: ["field", "value"], rows: [{ field: "school", value: '{"index":"evocation","name":"Evocation"}' }] })).toBe("evocation");
    expect(spellSchoolFromRaw({ columns: [], rows: [{ field: "range", value: "Touch" }] })).toBeNull();
    expect(spellSchoolFromRaw({ columns: [], rows: [{ field: "school", value: "pas du json" }] })).toBeNull();
    expect(spellSchoolFromRaw(undefined)).toBeNull();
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
    expect(spellDurationRounds("Concentration, up to 1 minute")).toBe(10);
    expect(spellDurationRounds("1 round")).toBe(1);
    expect(spellDurationRounds("10 minutes")).toBe(100);
    expect(spellDurationRounds("Up to 1 hour")).toBe(600);
    expect(spellDurationRounds("Concentration, jusqu'à 1 minute")).toBe(10);
  });

  it("instantané, jusqu'à dissipation ou illisible : pas de durée chiffrée", () => {
    expect(spellDurationRounds("Instantaneous")).toBeNull();
    expect(spellDurationRounds("Until dispelled")).toBeNull();
    expect(spellDurationRounds("")).toBeNull();
  });
});
