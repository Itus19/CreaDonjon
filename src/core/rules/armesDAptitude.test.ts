import { describe, expect, it } from "vitest";
import { zModifiersBlockData } from "../schemas/rule-blocks/blocks";
import { armeDAptitude, armesDAptitude, ouvreUneAttaqueEnPlus } from "./armesDAptitude";

// V4-197 — une arme donnée par une règle. Données inventées (aucune règle hors SRD dans le dépôt).
const LAME = {
  id: "lame-inventee",
  label: { fr: "Lame inventée" },
  damage_dice: "1d6",
  damage_type: "psychic",
  properties: ["finesse", "thrown"],
  category: "simple" as const,
  thrown_m: { normal: 12, long: 36 },
  mastery: "vex",
  mastery_free: true as const,
  extra: { label: { fr: "Seconde lame inventée" }, damage_dice: "1d4" },
};
const features = [{ weapons: [LAME] }];

describe("armes d'aptitude", () => {
  it("le bloc de modificateurs les accepte ; des dés composés sont refusés", () => {
    expect(zModifiersBlockData.safeParse({ modifiers: [], weapons: [LAME] }).success).toBe(true);
    expect(zModifiersBlockData.safeParse({ modifiers: [], weapons: [{ ...LAME, damage_dice: "1d6+2" }] }).success).toBe(false);
  });

  it("l'arme et son attaque en plus, sous leurs identifiants, portée en pieds, botte jouée sans maîtrise", () => {
    const [lame, seconde] = armesDAptitude(features);
    expect(lame).toMatchObject({ id: "aptitude:lame-inventee", label: "Lame inventée", botteLibre: true });
    expect(lame!.weapon).toMatchObject({ damageDice: "1d6", damageType: "psychic", properties: ["finesse", "thrown"], isRanged: false, masteryKey: "vex", category: "simple", range: { normalFt: 40, longFt: 120 } });
    expect(seconde).toMatchObject({ id: "aptitude:lame-inventee:bonus", label: "Seconde lame inventée", bonus: { de: "aptitude:lame-inventee" } });
    expect(seconde!.weapon.damageDice).toBe("1d4");
  });

  it("une attaque avec l'arme ouvre l'attaque en plus ; pas l'attaque en plus elle-même, ni un objet du sac", () => {
    expect(ouvreUneAttaqueEnPlus(features, "aptitude:lame-inventee")).toBe(true);
    expect(ouvreUneAttaqueEnPlus(features, "aptitude:lame-inventee:bonus")).toBe(false);
    expect(ouvreUneAttaqueEnPlus(features, "objet-1")).toBe(false);
    expect(armeDAptitude([], "aptitude:lame-inventee")).toBeNull();
  });
});
