import { describe, expect, it } from "vitest";
import { ligneVueParLeJoueur } from "../rules/identification";
import type { ArmorData, WeaponData } from "../rules/srdMapping";
import type { InventoryItem } from "../schemas/blocks/inventory";
import type { ObjetFait } from "./recette";
import { lignePorteeAComparer, lireLOrigine, vueDeLObjet, type DonneesDeLaBase } from "./vue";

const HACHETTE: WeaponData = { damageDice: "1d6", damageType: "slashing", versatileDamageDice: null, properties: ["light", "thrown"], isRanged: false, masteryKey: "vex", range: { normalFt: 20, longFt: 60 } };
const EPEE: WeaponData = { damageDice: "1d8", damageType: "slashing", versatileDamageDice: "1d10", properties: ["versatile"], isRanged: false, masteryKey: "sap" };
const HARNOIS: ArmorData = { category: "Heavy", base: 18, dexBonus: false, strengthMinimum: 15, stealthDisadvantage: true };
const arme = (a: WeaponData, prixCp = 500): DonneesDeLaBase => ({ arme: a, armure: null, prixCp, poidsLb: 2 });
const ligne = (cle: string, made?: Partial<ObjetFait>, reste: Partial<InventoryItem> = {}): InventoryItem =>
  ({ id: cle, qty: 1, ref: { kind: "rule", key: cle }, ...(made ? { made: { material: "iron", craft: "common", seed: 1, ...made } } : {}), ...reste }) as InventoryItem;

const VEILLE = ligne("longsword", {
  material: "silver",
  craft: "master",
  traits: ["keen", "ornate:ev-12"],
  props: [
    { key: "strike_radiant", set: { tier: 2 }, known: true },
    { key: "bane_undead", set: { tier: 1 }, known: true, awakened: true },
    { key: "bound" },
  ],
  flaws: [{ key: "noisy", known: true }],
  origin: "town:orsenne@412",
  name: "Veille-des-Cendres",
});

describe("V4-406 — la vue d'un objet assemblé", () => {
  it("la hachette de fer soignée, ordinaire", () => {
    const v = vueDeLObjet(ligne("handaxe", { craft: "careful", traits: ["keen"] }), arme(HACHETTE))!;
    expect(v).toMatchObject({ facture: "careful", rarete: null, liens: 0, employee: 0, capacite: 4, magie: [], inconnu: false, valeurCp: 1000, poidsLb: 2, origine: null });
    expect(v.arme).toMatchObject({ des: "1d6", type: "slashing", attaque: 0, degats: 0, enPlus: [], porteeFt: { normalFt: 20, longFt: 60 } });
    expect(v.traits).toEqual([{ nom: "acérée", texte: expect.stringContaining("1"), repere: null }]);
  });

  it("l'objet complexe : chiffres propres, éveil, défaut, provenance", () => {
    const v = vueDeLObjet(VEILLE, arme(EPEE, 1500))!;
    expect(v.arme).toMatchObject({ attaque: 1, degats: 1, desADeuxMains: "1d10", enPlus: [{ des: "1d6", type: "radiant" }] });
    // Contre une créature seulement : sur la ligne de la propriété, jamais dans les chiffres de l'arme.
    expect(v.arme!.enPlus).toHaveLength(1);
    expect(v.magie.map((l) => l.genre)).toEqual(["magie", "eveil", "magie", "defaut"]);
    expect(v.magie[0]).toMatchObject({ element: "light", intention: "harm", poids: 3 });
    expect(v.magie[3]!.poids).toBeLessThan(0);
    expect(v.traits.find((t) => t.nom === "ornée")!.repere).toBe("ev-12");
    expect(v.origine).toEqual({ ville: "orsenne", annee: 412 });
    expect(v.matiere).toMatchObject({ nom: "argent", affinites: ["light"] });
  });

  it("le bonus de facture et celui de la magie ne s'ajoutent pas", () => {
    const v = vueDeLObjet(ligne("longsword", { material: "steel", craft: "master", props: [{ key: "might", set: { tier: 2 }, known: true }] }), arme(EPEE))!;
    expect(v.arme).toMatchObject({ attaque: 2, degats: 2 });
    expect(v.bonusDeFacture).toEqual({ attaque: 1, degats: 1, ca: 0 });
  });

  it("une armure : sa CA, la Force et la Discrétion", () => {
    const v = vueDeLObjet(ligne("plate-armor", { material: "mithral", craft: "master" }), { arme: null, armure: HARNOIS, prixCp: 150000, poidsLb: 65 })!;
    expect(v.armure).toEqual({ base: 18, bonus: 1, dexterite: false, bouclier: false, forceMinimale: null, discretionGenee: false });
    expect(v.arme).toBeNull();
    expect(v.matiere.faits).toEqual(["unbreakable", "light"]);
  });

  it("la ligne que le serveur envoie ne contient rien d'une propriété non reconnue, ni son nom, ni d'où elle vient", () => {
    const envoyee = ligneVueParLeJoueur({ ...VEILLE, identified: false }, new Map());
    expect(JSON.stringify(envoyee)).not.toMatch(/bound|fidélité|Veille|orsenne|seed":1/);
    const v = vueDeLObjet(envoyee, arme(EPEE))!;
    expect(v.inconnu).toBe(true);
    expect(v.origine).toBeNull();
    expect(v.magie.map((l) => l.nom)).not.toContain("fidélité");
  });

  it("une ligne d'avant garde son affichage", () => {
    expect(vueDeLObjet(ligne("longsword"), arme(EPEE))).toBeNull();
  });

  it("une provenance illisible se tait", () => {
    expect(lireLOrigine("figure:12")).toBeNull();
    expect(lireLOrigine("town:abc")).toEqual({ ville: "abc", annee: null });
  });

  it("se compare à ce qu'on porte et qui sert à la même chose", () => {
    const donnees: Record<string, DonneesDeLaBase> = { longsword: arme(EPEE), handaxe: arme(HACHETTE), "plate-armor": { arme: null, armure: HARNOIS, prixCp: 1, poidsLb: 1 } };
    const portee = ligne("longsword", undefined, { equipped: true });
    const harnois = ligne("plate-armor", undefined, { equipped: true });
    const sac = [harnois, portee, ligne("handaxe")];
    const lire = (l: InventoryItem) => donnees[l.id] ?? null;
    expect(lignePorteeAComparer(sac[2]!, sac, lire)?.id).toBe("longsword");
    expect(lignePorteeAComparer(portee, sac, lire)).toBeNull();
    expect(lignePorteeAComparer(ligne("torch"), sac, lire)).toBeNull();
  });
});
