import { describe, expect, it } from "vitest";
import { zStatblockBlockData, type StatblockBlockData } from "../schemas/blocks/statblock";
import { JEU_D_ESSAI } from "./naissanceEssai";
import type { JeuDeNaissance } from "./naitre";
import { modificateurJetPnj, npcAttacks } from "./npcRolls";
import { ageDuPnj, ficheDUnPnj, naitrePnj, passerLesAnnees, traitsDesDons, type PnjANaitre } from "./pnjSansClasse";
import { niveauDe } from "./pratique";

const JEU: JeuDeNaissance = {
  ...JEU_D_ESSAI,
  competences: [
    ...JEU_D_ESSAI.competences.map((c) => (c.key === "t-fer" ? { ...c, trades: ["forger"] } : c)),
    { key: "t-vif", name: "Vif", family: "fond", core: "reflexes" },
    { key: "t-tete", name: "Tête", family: "fond", core: "will" },
    { key: "t-lance", name: "Lances", family: "armes", trains: "power", weapons: ["spear"] },
    { key: "t-oeil", name: "Œil", family: "sens", checks: ["perception"] },
  ],
  origines: [
    ...JEU_D_ESSAI.origines.map((o) => (o.key === "o-forge" ? { ...o, trades: ["forger", "artisan"] } : o)),
    { key: "o-armes", name: "Armes", milieu: "town", skills: [{ choose: { families: ["armes"] }, level: 4 }, { skill: "t-oeil", level: 3 }], literate: "no", trades: ["garde", "capitain"] },
  ],
};
const GARDE: StatblockBlockData = {
  __v: 1, size: "Moyenne", creature_type: "Humanoïde", ac: { value: 16 }, hp: { value: 11, hit_dice: "2d8" }, speed: "9 m",
  abilities: { str: 13, dex: 12, con: 12, int: 10, wis: 11, cha: 10 }, senses: "passive_perception 12", traits: [], reactions: [], legendary_actions: [],
  actions: [{ name: "Spear", text: "Melee or Ranged Attack Roll: +3, reach 5 ft. or range 20/60 ft. Hit: 4 (1d6 + 1) Piercing damage." }],
  based_on: { source: "srd-2024", key: "guard" },
};
const ROTURIER: StatblockBlockData = { ...GARDE, ac: { value: 10 }, abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, actions: [], based_on: { source: "srd-2024", key: "commoner" } };
const LIBELLES = { test: (s: string) => s };
const graines = Array.from({ length: 150 }, (_, i) => i * 7919 + 3);
const niveau = (p: PnjANaitre, cle: string) => niveauDe(naitrePnj(p, JEU)!.practice.hours[cle] ?? 0);

describe("un PNJ naît de sa vie (V5-47)", () => {
  it("une forgeronne de 50 ans a une Forge plus haute qu'un apprenti de 16 ans", () => {
    for (const graine of graines) {
      const qui = { graine, metier: "forgeronne", archetype: "artisan", fiche: ROTURIER };
      expect(niveau({ ...qui, age: 50 }, "t-fer")).toBeGreaterThan(niveau({ ...qui, age: 16 }, "t-fer"));
      expect(niveau({ ...qui, age: 16 }, "t-fer")).toBeGreaterThan(0);
    }
  });
  it("à graine fixe, la même personne ; à une autre graine, une autre", () => {
    const p = { graine: 11, archetype: "garde", fiche: GARDE };
    expect(naitrePnj(p, JEU)).toEqual(naitrePnj(p, JEU));
    expect(naitrePnj(p, JEU)).not.toEqual(naitrePnj({ ...p, graine: 12 }, JEU));
  });
  it("chaque archétype naît, d'un âge plausible, avec une fiche valide", () => {
    for (const archetype of ["artisan", "garde", "enfant", "vieillard", "refugie", "figure_general", undefined]) {
      for (const graine of graines) {
        const vie = naitrePnj({ graine, archetype, fiche: GARDE }, JEU)!;
        expect(archetype === "enfant" ? vie.age < 18 : vie.age >= 18).toBe(true);
        expect(Object.values(vie.work).reduce((a, b) => a + b.share, 0)).toBeCloseTo(1);
        zStatblockBlockData.parse(ficheDUnPnj(GARDE, vie, JEU, LIBELLES));
      }
    }
  });
  it("la garde s'exerce à l'arme que porte sa fiche, et la magie ne vient à personne en passant", () => {
    for (const graine of graines) {
      const vie = naitrePnj({ graine, archetype: "garde", age: 35, fiche: GARDE }, JEU)!;
      expect(vie.craft).toBe("t-lance");
      expect(vie.practice.hours["t-feu"]).toBeUndefined();
    }
  });
  it("une garde ordinaire s'exerce, elle ne devient pas maître d'armes ; qui a fait la guerre, si", () => {
    const lance = (cle: string) => graines.map((graine) => niveau({ graine, archetype: "garde", age: 45, fiche: { ...GARDE, based_on: { source: "srd-2024", key: cle } } }, "t-lance"));
    expect(Math.max(...lance("guard"))).toBeLessThan(Math.min(...lance("veteran")));
  });
  it("la moitié des gens n'a aucun don acheté ; l'enfant d'une lignée peut hériter du sien", () => {
    const sans = graines.filter((graine) => naitrePnj({ graine, fiche: ROTURIER }, JEU)!.gifts.length === 0).length / graines.length;
    expect(sans).toBeGreaterThan(0.35);
    expect(sans).toBeLessThan(0.75);
    const parents = [{ species: null, gifts: [{ key: "d-sang", of: "t-feu" }] }, { species: null, gifts: [{ key: "d-sang", of: "t-feu" }] }];
    expect(graines.some((graine) => naitrePnj({ graine, fiche: ROTURIER, parents }, JEU)!.gifts.some((g) => g.key === "d-sang"))).toBe(true);
  });
  it("des règles sans origine ne font naître personne", () => expect(naitrePnj({ graine: 1, fiche: ROTURIER }, { ...JEU, origines: [] })).toBeNull());
});

describe("sa fiche ne dit que ses heures", () => {
  const vie = naitrePnj({ graine: 5, archetype: "garde", age: 35, fiche: GARDE }, JEU)!;
  const fiche = ficheDUnPnj(GARDE, vie, JEU, LIBELLES);
  const n = (cle: string) => niveauDe(vie.practice.hours[cle] ?? 0);
  it("chaque nombre est celui d'un niveau", () => {
    expect(fiche.saving_throws).toMatchObject({ con: n("t-corps"), dex: n("t-vif"), str: n("t-force"), wis: n("t-tete") });
    expect(fiche.senses).toBe(`passive_perception ${10 + n("t-oeil")}`);
    expect(modificateurJetPnj(fiche, { kind: "skill", key: "perception", label: "" })).toBe(n("t-oeil"));
    expect(modificateurJetPnj(fiche, { kind: "skill", key: "arcana", label: "" })).toBe(0);
    expect(fiche.skills?.["Lances"]).toBe(n("t-lance"));
    const [lance] = npcAttacks(fiche.actions);
    expect(lance).toMatchObject({ attackBonus: n("t-lance"), damage: [{ count: 1, faces: 6, bonus: Math.floor(n("t-force") / 2) }] });
    expect(fiche.ac.value).toBe(10 + 5 + Math.floor(Math.max(n("t-lance"), n("t-vif")) / 2));
  });
  it("sans heures, aucun niveau : personne ne reçoit un nombre qui n'en vienne pas", () => {
    const nue = ficheDUnPnj(GARDE, { ...vie, practice: { hours: {} }, gifts: [] }, JEU, LIBELLES);
    expect(new Set([...Object.values(nue.saving_throws!), ...Object.values(nue.skills!)])).toEqual(new Set([0]));
    expect(nue).toMatchObject({ hp: { value: 10 }, ac: { value: 15 } });
    expect(npcAttacks(nue.actions)[0]).toMatchObject({ attackBonus: 0, damage: [{ bonus: 0 }] });
  });
  it("la recalculer ne change rien", () => expect(ficheDUnPnj(fiche, vie, JEU, LIBELLES)).toEqual(fiche));
  it("ses dons se lisent en traits", () => expect(traitsDesDons(JEU, [{ key: "d-roc" }, { key: "parti" }], (k) => k)).toEqual([{ name: "Roc", text: "gift" }]));
});

describe("ses années (V5-28)", () => {
  const nee = naitrePnj({ graine: 9, metier: "forgeron", age: 25, fiche: ROTURIER }, JEU)!;
  const temps = { id: "p", graine: 4, joursParAn: 365 };
  it("la première rencontre note le jour, une année pleine l'instruit, moins d'un an ne change rien", () => {
    const vue = passerLesAnnees(nee, { ...temps, jour: 100 }, JEU)!;
    expect(vue).toMatchObject({ ans: 0, mort: null, vie: { practice: { hours: nee.practice.hours, aged: { age: 25, day: 100 } } } });
    expect(passerLesAnnees(vue.vie, { ...temps, jour: 300 }, JEU)).toBeNull();
    const apres = passerLesAnnees(vue.vie, { ...temps, jour: 100 + 365 * 10 }, JEU)!;
    expect(ageDuPnj(apres.vie)).toBe(35);
    expect(niveauDe(apres.vie.practice.hours["t-fer"]!)).toBeGreaterThan(niveauDe(nee.practice.hours["t-fer"]!));
  });
  it("le grand âge use le corps et finit par emporter", () => {
    const vieux = naitrePnj({ graine: 9, metier: "forgeron", age: 80, fiche: ROTURIER }, JEU)!;
    const vue = passerLesAnnees(vieux, { ...temps, jour: 0 }, JEU)!.vie;
    expect(passerLesAnnees(vue, { ...temps, jour: 365 * 200 }, JEU)!.mort).not.toBeNull();
  });
  it("sans vieillesse, le grand âge n'emporte personne, le travail instruit toujours, et on naît sans rien avoir perdu", () => {
    const ne = { graine: 9, metier: "forgeron", age: 80, fiche: ROTURIER };
    const vieux = naitrePnj({ ...ne, vieillesse: false }, JEU)!;
    const somme = (v: typeof vieux) => Object.values(v.practice.hours).reduce((s, h) => s + h, 0);
    expect(somme(vieux)).toBeGreaterThan(somme(naitrePnj(ne, JEU)!));
    const vue = passerLesAnnees(vieux, { ...temps, jour: 0 }, JEU)!.vie;
    const apres = passerLesAnnees(vue, { ...temps, jour: 365 * 200, vieillesse: false }, JEU)!;
    expect([apres.mort, apres.pertes, ageDuPnj(apres.vie)]).toEqual([null, [], 280]);
    expect(somme(apres.vie)).toBeGreaterThan(somme(vue));
  });
  it("une personne pétrifiée n'apprend ni ne vieillit", () => {
    const vue = passerLesAnnees(nee, { ...temps, jour: 0 }, JEU)!.vie;
    const figee = passerLesAnnees(vue, { ...temps, jour: 3650, suspendu: true }, JEU)!;
    expect(figee.vie.practice.hours).toEqual(nee.practice.hours);
    expect(ageDuPnj(figee.vie)).toBe(25);
  });
});
