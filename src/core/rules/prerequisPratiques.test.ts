import { describe, expect, it } from "vitest";
import { heuresPour } from "./pratique";
import { characterSheet, rollBonus, type EquippedItem, type Modifier, type ResolvedRuleset } from "./sheet";
import { MAGIE_D_ESSAI } from "./magieEssai";
import type { CatalogueDeCompetences } from "./competences";
import { objetAssemble } from "../butin/objetAssemble";
import type { InventoryItem } from "../schemas/blocks/inventory";
import type { ObjetFait } from "../butin/recette";
import type { WeaponData } from "./srdMapping";

// Des compétences inventées pour les tests : les vraies listes sont des données du ruleset de l'auteur.
const JEU: CatalogueDeCompetences = [
  { key: "t-force", name: "Puissance d'essai", family: "fond", core: "power" },
  { key: "t-vif", name: "Réflexes d'essai", family: "fond", core: "reflexes" },
  { key: "t-volonte", name: "Volonté d'essai", family: "fond", core: "will" },
  { key: "t-lames", name: "Lames d'essai", family: "armes", weapons: ["longsword"] },
  { key: "t-armure", name: "Armures d'essai", family: "corps", roles: ["armor"] },
  { key: "t-arcanes", name: "Arcanes d'essai", family: "savoirs", checks: ["arcana"] },
  ...MAGIE_D_ESSAI,
];
const EPEE: WeaponData = { damageDice: "1d8", damageType: "slashing", versatileDamageDice: "1d10", properties: ["versatile"], isRanged: false, masteryKey: null };
const fiche = (niveaux: Record<string, number>, objets: EquippedItem[], plus: Partial<ResolvedRuleset> = {}) =>
  characterSheet(
    { species: "", classes: [], abilities: { assigned: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, featureKeys: [], heures: Object.fromEntries(Object.entries(niveaux).map(([k, n]) => [k, heuresPour(n)])) },
    { classes: {}, features: {}, competences: JEU, ...plus },
    objets,
    [],
  );
const ligne = (cle: string, made: Partial<ObjetFait>): InventoryItem => ({ id: "obj", qty: 1, equipped: true, ref: { kind: "rule", key: cle }, made: { material: "steel", craft: "common", seed: 1, ...made } }) as InventoryItem;
const epee = (made: Partial<ObjetFait>): EquippedItem => {
  const o = objetAssemble(ligne("longsword", made), { source: "item:obj", label: "Belle épée", arme: EPEE, armure: false })!;
  return { key: "obj", label: "Belle épée", equipped: true, weaponKey: "longsword", modifiers: o.modifiers, ...o.equipement };
};
const attaque = (f: ReturnType<typeof fiche>) => rollBonus(f, { roll: "attack", kind: "weapon", properties: [], item: "item:obj" });

describe("le bonus de facture", () => {
  it("sans le niveau demandé, il ne joue pas et la fiche dit pourquoi", () => {
    const sans = fiche({ "t-lames": 5 }, [epee({ craft: "master" })]);
    expect(attaque(sans).value).toBe(0);
    expect(sans.warnings).toContainEqual({ kind: "skill_requirement", source: "item:obj", message: "Belle épée : la qualité de l'ouvrage ne sert qu'à partir de Lames d'essai 6 (tu as 5)." });
    const avec = fiche({ "t-lames": 6 }, [epee({ craft: "master" })]);
    expect(attaque(avec).value).toBe(1);
    expect(avec.warnings.some((w) => w.kind === "skill_requirement")).toBe(false);
  });
  it("trois paliers : 3, 6 et 9", () => {
    const premier = (craft: ObjetFait["craft"]) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((n) => attaque(fiche({ "t-lames": n }, [epee({ craft })])).value > 0);
    expect([premier("fine"), premier("master"), premier("masterpiece")]).toEqual([3, 6, 9]);
  });
  it("une facture grossière gêne tout le monde", () => {
    expect(attaque(fiche({ "t-lames": 1 }, [epee({ craft: "crude" })])).value).toBe(-1);
  });
  it("avec des classes, rien ne change", () => {
    const f = characterSheet({ species: "", classes: [], abilities: { assigned: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, featureKeys: [] }, { classes: {}, features: {} }, [epee({ craft: "masterpiece" })], []);
    expect(attaque(f).value).toBe(2);
    expect(f.attunementSlots).toBe(3);
  });
});

describe("les armes lourdes et les armures", () => {
  const lourde = (f: ReturnType<typeof fiche>) => rollBonus(f, { roll: "attack", kind: "weapon", properties: ["heavy-melee"] }).rollState;
  it("une arme lourde demande Puissance 6", () => {
    expect(lourde(fiche({ "t-force": 5 }, []))).toBe("disadvantage");
    expect(lourde(fiche({ "t-force": 6 }, []))).toBe("normal");
  });
  const harnois = (plus: Partial<EquippedItem> = {}): EquippedItem => ({ key: "h", label: "Harnois", equipped: true, armorCategory: "Heavy", strengthMinimum: 15, modifiers: [{ target: "ac", op: "set", value: 18, source: "item:h", label: "Harnois", layer: 6 } as Modifier], ...plus });
  it("une armure lourde demande Port d'armure 8, 7 de belle facture, et jamais de Force minimale", () => {
    const sansFormation = (niveau: number, plus?: Partial<EquippedItem>) => fiche({ "t-armure": niveau }, [harnois(plus)]).armureSansFormation !== undefined;
    expect([7, 8].map((n) => sansFormation(n))).toEqual([true, false]);
    expect([6, 7].map((n) => sansFormation(n, { allegement: 1 }))).toEqual([true, false]);
    expect(fiche({ "t-armure": 8 }, [harnois()]).speed).toEqual(fiche({ "t-armure": 8 }, []).speed);
  });
  it("la facture fine d'une armure allège son palier", () => {
    const o = objetAssemble(ligne("plate-armor", { craft: "fine" }), { source: "item:obj", label: "Harnois", arme: null, armure: true })!;
    expect(o.equipement.allegement).toBe(1);
  });
});

describe("activer un sort enclos", () => {
  // Mains brûlantes : poids 2 du sort, plus ses charges.
  const objet = epee({ props: [{ key: "stored_spell", set: { spell: "burning-hands" }, known: true }] });
  const epreuve = (niveaux: Record<string, number>) => fiche(niveaux, [{ ...objet, attuned: true }]).grantedSpells.find((g) => g.key === "burning-hands")?.epreuve;
  const poids = objet.spells![0]!.enclos!.poids;
  it("Arcanes ou l'élément à la moitié du poids suffisent ; en dessous, un jet", () => {
    const demande = Math.ceil(poids / 2);
    expect(epreuve({ "t-arcanes": demande })).toBeUndefined();
    expect(epreuve({ "e-feu": demande })).toBeUndefined();
    expect(epreuve({ "t-arcanes": demande - 1 })).toEqual({ dc: 10 + poids, bonus: demande - 1, competence: demande > 1 ? "Arcanes d'essai" : expect.any(String), demande });
  });
});

describe("la limite de liens suit le réglage et la Volonté", () => {
  it("quatre à Volonté 8 sans réglage, le nombre fixé sinon, aucune limite à `none`", () => {
    expect(fiche({ "t-volonte": 7 }, []).attunementSlots).toBe(3);
    expect(fiche({ "t-volonte": 8 }, []).attunementSlots).toBe(4);
    expect(fiche({ "t-volonte": 8 }, [], { harmonisation: { limit: "fixed", count: 2, bond: "short_rest" } }).attunementSlots).toBe(2);
    expect(fiche({}, [], { harmonisation: { limit: "none", count: 3, bond: "short_rest" } }).attunementSlots).toBeNull();
  });
});
