import { describe, expect, it } from "vitest";
import {
  artsMartiauxPermis,
  gesteLibreDuMoine,
  PLENITUDE_PHYSIQUE,
  choixDuMoineALaPose,
  ARTS_MARTIAUX,
  CREDO,
  FRAPPE_ETOURDISSANTE,
  PAUME_VIBRATOIRE,
  TECHNIQUE_DE_LA_PAUME,
  estArmeDeMoine,
  frappeDuMoine,
  frappeSansArtsMartiaux,
  marqueDOuverture,
  renvoiPossible,
  emporteeParLeVent,
  marquesDuMoineEteintes,
  MARQUE_HESITATION,
  sourceDOuverture,
  frappesDuDeluge,
  frappesRestantes,
  frapperDuDeluge,
  gestesDeLaPhrase,
  gestesPermis,
  ouvrirLeDeluge,
  sousArtsMartiaux,
  CREDO_ACCRU,
  ONCE_DELUGE,
  PROPRIETE_ARTS_MARTIAUX,
} from "./moine";
import { weaponAttackAbility } from "./action";
import type { WeaponData } from "./srdMapping";

const baton: WeaponData = { damageDice: "1d6", damageType: "bludgeoning", versatileDamageDice: "1d8", properties: ["versatile"], isRanged: false, masteryKey: "topple", category: "simple" };
const epeeCourte: WeaponData = { damageDice: "1d6", damageType: "piercing", versatileDamageDice: null, properties: ["finesse", "light"], isRanged: false, masteryKey: "vex", category: "martial" };
const epeeLongue: WeaponData = { damageDice: "1d8", damageType: "slashing", versatileDamageDice: "1d10", properties: ["versatile"], isRanged: false, masteryKey: "sap", category: "martial" };
const arcCourt: WeaponData = { damageDice: "1d6", damageType: "piercing", versatileDamageDice: null, properties: ["ammunition"], isRanged: true, masteryKey: "vex", category: "simple" };

describe("armes de Moine (V4-172)", () => {
  it("courantes de corps à corps et de guerre Légères, jamais à distance", () => {
    expect(estArmeDeMoine(baton)).toBe(true);
    expect(estArmeDeMoine(epeeCourte)).toBe(true);
    expect(estArmeDeMoine(epeeLongue)).toBe(false);
    expect(estArmeDeMoine(arcCourt)).toBe(false);
  });

  it("le dé d'Arts martiaux remplace les dégâts quand il fait mieux, et la Dextérité est permise", () => {
    const b = sousArtsMartiaux(baton, 8);
    expect(b.damageDice).toBe("1d8");
    expect(b.versatileDamageDice).toBe("1d8");
    expect(b.properties).toContain(PROPRIETE_ARTS_MARTIAUX);
    expect(sousArtsMartiaux(baton, 6).damageDice).toBe("1d6");
    expect(weaponAttackAbility(b.properties, false, 1, 4)).toBe("dex");
    expect(weaponAttackAbility(b.properties, false, 4, 1)).toBe("str");
  });

  it("une arme qui n'est pas de Moine reste telle quelle", () => {
    expect(sousArtsMartiaux(epeeLongue, 10)).toEqual(epeeLongue);
  });

  it("les Arts martiaux ne valent qu'avec des armes de Moine en main (ou rien)", () => {
    expect(artsMartiauxPermis([])).toBe(true);
    expect(artsMartiauxPermis([baton])).toBe(true);
    expect(artsMartiauxPermis([baton, epeeLongue])).toBe(false);
  });

  it("la frappe à mains nues du moine : le dé, contondant ou de force", () => {
    expect(frappeDuMoine(6, false)).toMatchObject({ damageDice: "1d6", damageType: "bludgeoning", isRanged: false });
    expect(frappeDuMoine(12, true).damageType).toBe("force");
  });
});

describe("Déluge de coups (V4-172)", () => {
  it("deux frappes, trois avec Credo accru", () => {
    expect(frappesDuDeluge([])).toBe(2);
    expect(frappesDuDeluge([CREDO_ACCRU])).toBe(3);
  });

  it("ouvert ce tour, les frappes se comptent ; d'un autre tour, il n'en reste aucune", () => {
    let once = ouvrirLeDeluge({ autre: "1:0" }, "2:0", 2);
    expect(once.autre).toBe("1:0");
    expect(frappesRestantes(once, "2:0")).toBe(2);
    expect(frappesRestantes(once, "3:0")).toBe(0);
    let r = frapperDuDeluge(once, "2:0");
    expect(r.faite).toBe(true);
    once = r.once;
    r = frapperDuDeluge(once, "2:0");
    expect(r.faite).toBe(true);
    expect(frappesRestantes(r.once, "2:0")).toBe(0);
    expect(frapperDuDeluge(r.once, "2:0").faite).toBe(false);
    expect(r.once[ONCE_DELUGE]).toBe("2:0|0");
  });
});

describe("la phrase du solo (V4-172)", () => {
  const tout = gestesPermis(["monk-martial-arts", "monk-monks-focus", "monk-stunning-strike", "open-hand-technique", "open-hand-quivering-palm"]);

  it("nomme le Déluge, l'étourdissement et une seule Technique de la Paume", () => {
    expect(gestesDeLaPhrase("je lui donne un déluge de coups pour le renverser", tout)).toEqual(["flurry", "topple"]);
    expect(gestesDeLaPhrase("je frappe le garde pour l'étourdir", tout)).toEqual(["stunning"]);
    expect(gestesDeLaPhrase("déluge de coups : je le repousse puis le renverse", tout)).toEqual(["flurry", "push"]);
    expect(gestesDeLaPhrase("paume vibratoire sur le chef", tout)).toEqual(["quivering"]);
  });

  it("ne garde que ce que la fiche permet", () => {
    expect(gestesDeLaPhrase("déluge de coups pour l'étourdir", gestesPermis(["monk-martial-arts", "monk-monks-focus"]))).toEqual(["flurry"]);
  });
});

describe("Attaques lestes et la lutte (V4-172)", () => {
  it("le DD de lutte prend la Dextérité sous Arts martiaux", async () => {
    const { modDeLutte } = await import("./moine");
    expect(modDeLutte({ abilities: { str: { mod: 0 }, dex: { mod: 4 } }, martialArtsDie: 6 })).toBe(4);
    expect(modDeLutte({ abilities: { str: { mod: 0 }, dex: { mod: 4 } } })).toBe(0);
  });
});

describe("choixDuMoineALaPose", () => {
  const toutes = [ARTS_MARTIAUX, CREDO, FRAPPE_ETOURDISSANTE, TECHNIQUE_DE_LA_PAUME, PAUME_VIBRATOIRE];
  const mains = { mainsNues: true, armeDeMoine: false };

  it("Déluge et technique de la Paume, à mains nues", () => {
    expect(choixDuMoineALaPose("déluge de coups pour le renverser", toutes, mains)).toEqual({ frappe: "flurry", techniques: ["topple"], ecartes: [] });
  });

  it("la frappe d'action Bonus ; la technique sans Déluge est écartée", () => {
    const c = choixDuMoineALaPose("un second coup pour le repousser", toutes, mains)!;
    expect(c.frappe).toBe("bonus");
    expect(c.techniques).toEqual([]);
    expect(c.ecartes).toHaveLength(1);
  });

  it("à l'arme de Moine : Frappe étourdissante oui, Déluge et Paume vibratoire non", () => {
    const c = choixDuMoineALaPose("déluge, je l'étourdis et paume vibratoire", toutes, { mainsNues: false, armeDeMoine: true })!;
    expect(c.frappe).toBeNull();
    expect(c.techniques).toEqual(["stunning"]);
    expect(c.ecartes).toHaveLength(2);
  });

  it("rien sans arme de moine, rien sans geste nommé", () => {
    expect(choixDuMoineALaPose("je l'étourdis", toutes, { mainsNues: false, armeDeMoine: false })).toBeNull();
    expect(choixDuMoineALaPose("je le frappe", toutes, mains)).toBeNull();
  });
});

describe("gesteLibreDuMoine", () => {
  const toutes = [CREDO, PAUME_VIBRATOIRE, PLENITUDE_PHYSIQUE];
  it("lit la Patience et le Vent, avec ou sans Credo", () => {
    expect(gesteLibreDuMoine("patience défensive", toutes)?.activation).toBe("patient-defense");
    expect(gesteLibreDuMoine("patience défensive en dépensant du credo", toutes)?.activation).toBe("patient-defense-focus");
    expect(gesteLibreDuMoine("porté par le vent avec un point", toutes)?.activation).toBe("step-of-the-wind-focus");
  });
  it("la fin des vibrations et la Plénitude physique ; rien sans l'aptitude", () => {
    expect(gesteLibreDuMoine("je fais éclater les vibrations dans son corps", toutes)?.activation).toBe("quivering-palm-end");
    expect(gesteLibreDuMoine("plénitude physique", toutes)?.activation).toBe("wholeness-of-body");
    expect(gesteLibreDuMoine("patience défensive", [])).toBeNull();
    expect(gesteLibreDuMoine("je respire", toutes)).toBeNull();
  });
});

describe("frappeSansArtsMartiaux (V4-172, limite comblée)", () => {
  it("1 contondant sans dé, à la Force", () => {
    const w = frappeSansArtsMartiaux();
    expect(w).toMatchObject({ damageDice: "1", damageType: "bludgeoning", isRanged: false });
    expect(w.properties).not.toContain("martial-arts");
  });
});

describe("marques du moine (V4-172, limites comblées)", () => {
  it("l'ouverture s'éteint au début du tour du moine, l'hésitation au début du tour de son porteur", () => {
    const etats = [marqueDOuverture("m1"), MARQUE_HESITATION, "prone"];
    expect(marquesDuMoineEteintes(etats, { startingSource: "m1", bearer: "c1" })).toEqual([marqueDOuverture("m1")]);
    expect(marquesDuMoineEteintes(etats, { startingSource: "c1", bearer: "c1" })).toEqual([MARQUE_HESITATION]);
    expect(marquesDuMoineEteintes(etats, { startingSource: "x", bearer: "c1" })).toEqual([]);
    expect(sourceDOuverture(marqueDOuverture("m1"))).toBe("m1");
  });
});

describe("renvoiPossible (Déviation d'assaut)", () => {
  const o = { x: 0, y: 0 };
  it("au contact toujours, à distance 18 m sans abri total, sans plan oui", () => {
    expect(renvoiPossible({ moine: o, assaillant: { x: 1.5, y: 1.5 }, abriTotal: true })).toBe(true);
    expect(renvoiPossible({ moine: o, assaillant: { x: 12, y: 0 }, abriTotal: false })).toBe(true);
    expect(renvoiPossible({ moine: o, assaillant: { x: 12, y: 0 }, abriTotal: true })).toBe(false);
    expect(renvoiPossible({ moine: o, assaillant: { x: 19.5, y: 0 }, abriTotal: false })).toBe(false);
    expect(renvoiPossible({ moine: null, assaillant: o, abriTotal: false })).toBe(true);
  });
});

describe("emporteeParLeVent (Credo accru)", () => {
  const l = (id: string, x: number, allie = true, taille: string | null = null) => ({ id, allie, pv: 5, taille, place: { x, y: 0 } });
  it("la seule alliée au contact, de taille G au plus", () => {
    expect(emporteeParLeVent({ moineId: "m", depart: { x: 0, y: 0 }, lignes: [l("m", 0), l("a", 1.5), l("e", 1.5, false), l("loin", 6)] })).toBe("a");
    expect(emporteeParLeVent({ moineId: "m", depart: { x: 0, y: 0 }, lignes: [l("a", 1.5), l("b", -1.5)] })).toBeNull();
    expect(emporteeParLeVent({ moineId: "m", depart: { x: 0, y: 0 }, lignes: [l("g", 1.5, true, "huge")] })).toBeNull();
  });
});
