import { describe, expect, it } from "vitest";
import { armeDePacteDemandee, deDeVieADepenser, armeDePacteLiee, attaquesParActionAvec, avecLePacte, PROPRIETE_PACTE } from "./pacteDeLaLame";
import { weaponAttackAbility, weaponAttackAbilityMod } from "./action";

const epee = { damageDice: "1d8", damageType: "slashing", versatileDamageDice: "1d10", properties: ["versatile"], isRanged: false, masteryKey: "sap" };
const effet = (effectId: string, item: string) => ({ effectId, item, bearer: "pj" });

describe("V4-137 — l'arme de pacte", () => {
  it("l'arme liée se lit sur l'effet posé (son type de dégâts au choix, sinon le sien)", () => {
    expect(armeDePacteLiee([effet("pact-weapon", "item:e1")], "e1")).toEqual({ damageType: null });
    expect(armeDePacteLiee([effet("pact-weapon-necrotic", "item:e1")], "e1")).toEqual({ damageType: "necrotic" });
    expect(armeDePacteLiee([effet("pact-weapon", "item:e1")], "e2")).toBeNull();
    expect(armeDePacteLiee([effet("sacred-weapon", "item:e1")], "e1")).toBeNull();
  });

  it("liée, l'arme porte la propriété « pact » et le type choisi", () => {
    expect(avecLePacte(epee, { damageType: "radiant" })).toMatchObject({ damageType: "radiant", properties: ["versatile", PROPRIETE_PACTE] });
    expect(avecLePacte(epee, { damageType: null }).damageType).toBe("slashing");
    expect(avecLePacte(epee, null)).toBe(epee);
  });

  it("le Charisme à l'attaque et aux dégâts quand il vaut mieux (« vous pouvez »)", () => {
    expect(weaponAttackAbility(["versatile", PROPRIETE_PACTE], false, 1, 2, 5)).toBe("cha");
    expect(weaponAttackAbility(["versatile", PROPRIETE_PACTE], false, 4, 2, 3)).toBe("str");
    expect(weaponAttackAbility(["versatile"], false, 1, 2, 5)).toBe("str");
    expect(weaponAttackAbilityMod(["finesse", PROPRIETE_PACTE], false, 1, 2, 5)).toBe(5);
    expect(weaponAttackAbilityMod(["finesse"], false, 1, 2, 5)).toBe(2);
  });

  it("Lame assoiffée / dévorante : les attaques en plus avec l'arme de pacte seulement", () => {
    const fiche = { attacksPerAction: 1, pactAttacksPerAction: 3 };
    expect(attaquesParActionAvec(fiche, ["versatile", PROPRIETE_PACTE])).toBe(3);
    expect(attaquesParActionAvec(fiche, ["versatile"])).toBe(1);
    expect(attaquesParActionAvec({ attacksPerAction: 2, pactAttacksPerAction: 0 }, [PROPRIETE_PACTE])).toBe(2);
  });
});

describe("V4-137 — la phrase du solo", () => {
  const sac = [{ id: "r1", noms: ["Rapière de flamme", "Rapière"] }];
  it("invoquer une arme nommée, avec le type choisi", () => {
    expect(armeDePacteDemandee("J'invoque une épée longue de pacte, nécrotique", sac)).toEqual({ invoquer: "longsword", type: "necrotic" });
    expect(armeDePacteDemandee("Je fais apparaître mon arme de pacte : un marteau de guerre", sac)).toEqual({ invoquer: "warhammer", type: null });
  });
  it("lier une arme du sac", () => {
    expect(armeDePacteDemandee("Je lie ma rapière de flamme à mon pacte, dégâts radiants", sac)).toEqual({ lier: "r1", type: "radiant" });
  });
  it("rien de nommé, ou pas de pacte", () => {
    expect(armeDePacteDemandee("J'invoque mon arme de pacte", sac)).toEqual({ type: null });
    expect(armeDePacteDemandee("J'invoque un familier", sac)).toBeNull();
    expect(armeDePacteDemandee("Je respecte notre pacte", sac)).toBeNull();
  });
});

describe("deDeVieADepenser (Buveuse de vie)", () => {
  it("prend le plus gros dé qui reste et compte tous les dés", () => {
    expect(deDeVieADepenser({ d8: 3, d10: 1 })).toEqual({ cle: "d10", faces: 10, restants: 4 });
    expect(deDeVieADepenser({ d8: 2, d10: 0 })).toEqual({ cle: "d8", faces: 8, restants: 2 });
  });
  it("rend null sans dé", () => {
    expect(deDeVieADepenser({ d8: 0 })).toBeNull();
    expect(deDeVieADepenser({})).toBeNull();
  });
});
