import { describe, expect, it } from "vitest";
import { cleDeSort, facetteSortReconnu, facetteSortVu, incantationDuPnj, moyenneFormule, sortAReconnaitre, sortDuTour, sortsReconnus, type SortJouable } from "./npcSpells";

const mage = {
  name: "Spellcasting",
  text: "The mage casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 14): At Will: Detect Magic, Light, Mage Armor (included in AC), Mage Hand, Prestidigitation 2/Day Each: Fireball (level 4 version), Invisibility 1/Day Each: Cone of Cold, Fly",
};
const fanatique = {
  name: "Spellcasting",
  text: "The cultist casts one of the following spells, using Wisdom as the spellcasting ability (spell save DC 12, +4 to hit with spell attacks): At Will: Light, Thaumaturgy 2/Day: Command 1/Day: Hold Person",
};

describe("incantationDuPnj — V3.2-161", () => {
  it("lit la caractéristique, le DD, les sorts et leurs usages par jour dans l'action du SRD 2024", () => {
    const lu = incantationDuPnj([{ name: "Arcane Burst", text: "Melee or Ranged Attack Roll: +6" }, mage]);
    expect(lu?.caracteristique).toBe("int");
    expect(lu?.dd).toBe(14);
    expect(lu?.bonusAttaque).toBeNull();
    expect(lu?.sorts).toEqual([
      { key: "detect-magic", nom: "Detect Magic", usages: null, niveauLance: null },
      { key: "light", nom: "Light", usages: null, niveauLance: null },
      { key: "mage-armor", nom: "Mage Armor", usages: null, niveauLance: null },
      { key: "mage-hand", nom: "Mage Hand", usages: null, niveauLance: null },
      { key: "prestidigitation", nom: "Prestidigitation", usages: null, niveauLance: null },
      { key: "fireball", nom: "Fireball", usages: 2, niveauLance: 4 },
      { key: "invisibility", nom: "Invisibility", usages: 2, niveauLance: null },
      { key: "cone-of-cold", nom: "Cone of Cold", usages: 1, niveauLance: null },
      { key: "fly", nom: "Fly", usages: 1, niveauLance: null },
    ]);
  });

  it("le bonus d'attaque des sorts, « N/Day » sans « Each », et le trait d'union cassé du SRD", () => {
    const lu = incantationDuPnj([fanatique]);
    expect(lu?.bonusAttaque).toBe(4);
    expect(lu?.sorts.map((s) => [s.key, s.usages])).toEqual([
      ["light", null],
      ["thaumaturgy", null],
      ["command", 2],
      ["hold-person", 1],
    ]);
    expect(cleDeSort("Long- strider")).toBe("longstrider");
  });

  it("sans action d'incantation : rien", () => {
    expect(incantationDuPnj([{ name: "Scimitar", text: "Melee Attack Roll: +4" }])).toBeNull();
  });
});

describe("moyenneFormule — V3.2-161", () => {
  it("la moyenne d'une formule de dés", () => {
    expect(moyenneFormule("8d6")).toBe(28);
    expect(moyenneFormule("2d8 + 3")).toBe(12);
    expect(moyenneFormule("narratif")).toBe(0);
  });
});

describe("sortDuTour — V3.2-161", () => {
  const boule: SortJouable = { key: "fireball", usages: 2, utilises: 0, moyenne: 31.5, impose: false };
  const cone: SortJouable = { key: "cone-of-cold", usages: 1, utilises: 0, moyenne: 36, impose: false };
  const immobiliser: SortJouable = { key: "hold-person", usages: 1, utilises: 0, moyenne: 0, impose: true };

  it("le sort le plus fort qui reste, s'il frappe plus fort que la meilleure arme à portée", () => {
    expect(sortDuTour({ sorts: [boule, cone], moyenneArme: 16.5 })).toBe("cone-of-cold");
    expect(sortDuTour({ sorts: [boule, { ...cone, utilises: 1 }], moyenneArme: 16.5 })).toBe("fireball");
    expect(sortDuTour({ sorts: [boule], moyenneArme: 40 })).toBeNull();
    expect(sortDuTour({ sorts: [boule], moyenneArme: null })).toBe("fireball");
  });

  it("un sort sans dégâts, ou qui impose un état, n'est pas encore joué par le moteur", () => {
    expect(sortDuTour({ sorts: [immobiliser, { ...boule, moyenne: 0 }], moyenneArme: null })).toBeNull();
    expect(sortDuTour({ sorts: [{ ...boule, impose: true }], moyenneArme: null })).toBeNull();
  });

  it("qui veut survivre ne gaspille pas ses sorts ; un sort à volonté ne passe que sans arme", () => {
    expect(sortDuTour({ sorts: [boule], moyenneArme: null, but: "survivre" })).toBeNull();
    const aVolonte: SortJouable = { key: "fire-bolt", usages: null, utilises: 0, moyenne: 5.5, impose: false };
    expect(sortDuTour({ sorts: [aVolonte], moyenneArme: 4 })).toBeNull();
    expect(sortDuTour({ sorts: [aVolonte], moyenneArme: null })).toBe("fire-bolt");
  });
});

describe("sortAReconnaitre — V3.2-147", () => {
  it("parmi les sorts vus et pas encore reconnus, le plus bas ; DD 15 + son niveau", () => {
    const niveaux = new Map([
      ["fireball", 4],
      ["command", 1],
    ]);
    expect(sortAReconnaitre({ known: new Set(["spell_seen:fireball", "spell_seen:command"]), niveaux })).toEqual({ key: "command", niveau: 1, dd: 16 });
    expect(sortAReconnaitre({ known: new Set(["spell_seen:fireball", "spell_seen:command", "spell:command"]), niveaux })).toEqual({ key: "fireball", niveau: 4, dd: 19 });
    expect(sortAReconnaitre({ known: new Set(["spell:command", "magic"]), niveaux })).toBeNull();
  });

  it("les clés de facette", () => {
    expect(facetteSortVu("fireball")).toBe("spell_seen:fireball");
    expect(facetteSortReconnu("fireball")).toBe("spell:fireball");
    expect(sortsReconnus(new Set(["spell:fireball", "spell_seen:command", "magic"]))).toEqual(["fireball"]);
  });
});
