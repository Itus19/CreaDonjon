import { describe, expect, it } from "vitest";
import { myInitiativeSchema, playerTargetedRollSchema, rollInitiativeSchema, targetedRollSchema } from "./schemas";

/** V3.1-103 — ce qu'une joueuse peut envoyer pour son initiative. */
describe("myInitiativeSchema", () => {
  it("accepte « lancer » et un d20 naturel", () => {
    expect(myInitiativeSchema.safeParse({ mode: "roll" }).success).toBe(true);
    expect(myInitiativeSchema.safeParse({ mode: "die", natural: 14, modifierIncluded: false }).success).toBe(true);
  });

  it("un total déjà annoncé peut dépasser 20, dans les bornes de la base", () => {
    expect(myInitiativeSchema.safeParse({ mode: "die", natural: 23, modifierIncluded: true }).success).toBe(true);
    expect(myInitiativeSchema.safeParse({ mode: "die", natural: 41, modifierIncluded: true }).success).toBe(false);
  });

  it("refuse un d20 naturel hors de 1 à 20, un mode inconnu ou une valeur imposée au jet du serveur", () => {
    expect(myInitiativeSchema.safeParse({ mode: "die", natural: 23, modifierIncluded: false }).success).toBe(false);
    expect(myInitiativeSchema.safeParse({ mode: "die", natural: 0, modifierIncluded: false }).success).toBe(false);
    expect(myInitiativeSchema.safeParse({ mode: "set", value: 30 }).success).toBe(false);
    const roll = myInitiativeSchema.safeParse({ mode: "roll", natural: 20 });
    expect(roll.success && "natural" in roll.data).toBe(false);
  });
});

/** V4-134 — la Métamagie choisie au lancer d'un sort, à la table. */
describe("playerTargetedRollSchema — Métamagie", () => {
  const base = {
    kind: "spell_save",
    actor: { kind: "character", entityId: "11111111-1111-4111-8111-111111111111" },
    targetId: "22222222-2222-4222-8222-222222222222",
  };
  const sort = { kind: "spell", spellKey: "fireball", slotLevel: 3 };
  it("accepte deux options connues et un type de Sort transmuté", () => {
    expect(playerTargetedRollSchema.safeParse({ ...base, action: { ...sort, metamagic: ["heightened", "transmuted"], transmuteTo: "cold" } }).success).toBe(true);
  });
  it("refuse une option inconnue, trois options ou un type non transmutable", () => {
    expect(playerTargetedRollSchema.safeParse({ ...base, action: { ...sort, metamagic: ["maximized"] } }).success).toBe(false);
    expect(playerTargetedRollSchema.safeParse({ ...base, action: { ...sort, metamagic: ["careful", "distant", "subtle"] } }).success).toBe(false);
    expect(playerTargetedRollSchema.safeParse({ ...base, action: { ...sort, metamagic: ["transmuted"], transmuteTo: "radiant" } }).success).toBe(false);
  });
});

describe("V4-159 — le dé de la table dans les jets ciblés", () => {
  const base = {
    kind: "attack",
    actor: { kind: "character", entityId: "00000000-0000-4000-8000-000000000001" },
    action: { kind: "weapon", itemId: "i1" },
    targetId: "00000000-0000-4000-8000-000000000002",
  };
  it("accepte un ou deux d20 pour une attaque", () => {
    expect(targetedRollSchema.safeParse({ ...base, tableDice: [{ faces: 20, value: 14 }] }).success).toBe(true);
    expect(targetedRollSchema.safeParse({ ...base, tableDice: [{ faces: 20, value: 3 }, { faces: 20, value: 17 }] }).success).toBe(true);
    expect(playerTargetedRollSchema.safeParse({ ...base, tableDice: [{ faces: 20, value: 14 }] }).success).toBe(true);
  });
  it("refuse une valeur hors bornes, un troisième d20, un d20 aux dégâts, des dégâts avec l'attaque", () => {
    expect(targetedRollSchema.safeParse({ ...base, tableDice: [{ faces: 20, value: 21 }] }).success).toBe(false);
    expect(targetedRollSchema.safeParse({ ...base, tableDice: [{ faces: 20, value: 0 }] }).success).toBe(false);
    expect(targetedRollSchema.safeParse({ ...base, tableDice: [{ faces: 20, value: 2 }, { faces: 20, value: 3 }, { faces: 20, value: 4 }] }).success).toBe(false);
    expect(targetedRollSchema.safeParse({ ...base, kind: "damage", tableDice: [{ faces: 20, value: 4 }] }).success).toBe(false);
    expect(targetedRollSchema.safeParse({ ...base, tableDice: [{ faces: 20, value: 4 }, { faces: 6, value: 3 }] }).success).toBe(false);
    expect(playerTargetedRollSchema.safeParse({ ...base, tableDice: [{ faces: 20, value: 25 }] }).success).toBe(false);
  });
  it("accepte les dés de dégâts saisis", () => {
    expect(targetedRollSchema.safeParse({ ...base, kind: "damage", tableDice: [{ faces: 6, value: 4 }, { faces: 6, value: 6 }] }).success).toBe(true);
  });
});

describe("V4-166 — rollInitiativeSchema, le d20 de la table", () => {
  it("accepte un d20 de 1 à 20 pour un seul participant", () => {
    expect(rollInitiativeSchema.parse({ participantId: "p1", natural: 14 })).toEqual({ participantId: "p1", natural: 14 });
    expect(rollInitiativeSchema.parse({})).toEqual({ participantId: null, natural: null });
  });
  it("refuse un dé hors bornes, ou un dé sans participant", () => {
    expect(rollInitiativeSchema.safeParse({ participantId: "p1", natural: 21 }).success).toBe(false);
    expect(rollInitiativeSchema.safeParse({ natural: 12 }).success).toBe(false);
  });
});

/** V4-211 — les options au jet qui jouent une activation de leur fiche : cochées avec le jet, ou aux dégâts. */
describe("targetedRollSchema — options au jet", () => {
  const base = {
    kind: "attack",
    actor: { kind: "character", entityId: "11111111-1111-4111-8111-111111111111" },
    targetId: "22222222-2222-4222-8222-222222222222",
  };
  const arme = { kind: "weapon", itemId: "33333333-3333-4333-8333-333333333333" };
  const option = { rule: "lame-de-braise", option: "frappe" };
  it("accepte trois options au plus, au jet comme aux dégâts, à l'arme et au sort", () => {
    for (const schema of [targetedRollSchema, playerTargetedRollSchema]) {
      expect(schema.safeParse({ ...base, action: { ...arme, options: [option], damageOptions: [option, option, option] } }).success).toBe(true);
      expect(schema.safeParse({ ...base, kind: "spell_save", action: { kind: "spell", spellKey: "fireball", slotLevel: 3, options: [option] } }).success).toBe(true);
      expect(schema.safeParse({ ...base, action: { ...arme, options: [option, option, option, option] } }).success).toBe(false);
    }
  });
  it("refuse une option qui voudrait dire elle-même ce qu'elle joue", () => {
    expect(playerTargetedRollSchema.safeParse({ ...base, action: { ...arme, options: [{ ...option, activation: "boule-de-feu" }] } }).success).toBe(false);
  });
});
