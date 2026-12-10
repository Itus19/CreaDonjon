import { describe, expect, it } from "vitest";
import { myInitiativeSchema, playerTargetedRollSchema } from "./schemas";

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
