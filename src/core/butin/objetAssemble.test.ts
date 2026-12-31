import { describe, expect, it } from "vitest";
import { nomAssemble } from "../../i18n/butinFr";
import { attaquesSelonChargement } from "../rules/armesEtArmures";
import { totalCarriedWeight } from "../rules/encumbrance";
import { characterSheet, leMeilleurSeul, rollBonus, type CharacterBuild, type EquippedItem, type Modifier, type ResolvedRuleset } from "../rules/sheet";
import type { ArmorData, WeaponData } from "../rules/srdMapping";
import { zInventoryItem, type InventoryItem } from "../schemas/blocks/inventory";
import { armeDuSac, armureDeLaLigne, bonusDeCachette, briserUnExemplaire, capaciteDe, factureDuJet, facteurDEnfilage, objetAssemble, rouille, seBrise, traitConvient, valeurDe } from "./objetAssemble";
import type { ObjetFait } from "./recette";
import { famillesDeBase, matiereConvient, matiereCourante, MATIERES, TABLES_DU_BUTIN, TRAITS_DE_FACTURE } from "./tables";

const EPEE: WeaponData = { damageDice: "1d8", damageType: "Slashing", versatileDamageDice: "1d10", properties: ["versatile"], isRanged: false, masteryKey: null };
const ligne = (cle: string, made?: Partial<ObjetFait>): InventoryItem => ({
  id: "x", qty: 1, equipped: true, ref: { kind: "rule", key: cle }, ...(made ? { made: { material: "iron", craft: "common", seed: 1, ...made } } : {}),
});
const lue = (item: InventoryItem, arme: WeaponData | null = EPEE, armure = false) => objetAssemble(item, { source: "item:x", label: "l'objet", arme, armure });

const FIGHTER = { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: ["str", "con"] as const };
const build: CharacterBuild = { species: "human", classes: [{ key: "fighter", level: 1 }], abilities: { assigned: { str: 14, dex: 10, con: 12, int: 10, wis: 10, cha: 10 } }, featureKeys: [] };
const ruleset: ResolvedRuleset = { classes: { fighter: FIGHTER }, features: {}, proficiencyKeys: ["all-armor", "shields"] };
const feuille = (modifiers: Modifier[]) => characterSheet(build, ruleset, [{ key: "x", label: "Épée", equipped: true, modifiers } satisfies EquippedItem], []);
const attaque = (modifiers: Modifier[], item = "item:x") => rollBonus(feuille(modifiers), { roll: "attack", kind: "weapon", ability: "str", item });
const degats = (modifiers: Modifier[], item = "item:x") => rollBonus(feuille(modifiers), { roll: "damage", kind: "weapon", ability: "str", item });
const magie = (target: string, value: number): Modifier => ({ target, op: "add", value, layer: 6, source: "item:x", label: "Arme +", when: { this_item: true } });

describe("V4-401 — les tables", () => {
  it("n'écrivent que des nombres, et des clés uniques", () => {
    const declares = [...MATIERES.flatMap((m) => Object.values(m.modifiers ?? {}).flat()), ...TRAITS_DE_FACTURE.flatMap((t) => t.modifiers ?? [])];
    expect(declares.length).toBeGreaterThan(0);
    for (const m of declares) expect(typeof m!.value).toBe("number");
    expect(TABLES_DU_BUTIN.matieres.size).toBe(MATIERES.length);
    expect(TABLES_DU_BUTIN.traits.size).toBe(TRAITS_DE_FACTURE.length);
  });

  it("la matière courante de chaque base existe et lui convient", () => {
    for (const cle of ["longsword", "plate-armor", "shield", "shortbow", "leather-armor", "padded-armor", "amulet", "thieves-tools", "hand-crossbow", "inconnu"]) {
      const m = TABLES_DU_BUTIN.matieres.get(matiereCourante(cle));
      expect(m, cle).toBeDefined();
      expect(matiereConvient(m!, cle), cle).toBe(true);
    }
    expect(famillesDeBase("shield")).toEqual(["metal_armor", "wood"]);
    expect(matiereConvient(TABLES_DU_BUTIN.matieres.get("crystal")!, "longbow")).toBe(false);
    expect(matiereConvient(TABLES_DU_BUTIN.matieres.get("crystal")!, "wand")).toBe(true);
  });
});

describe("V4-401 — le schéma de la recette", () => {
  it("refuse `made` avec `magic`, et une recette sans base du ruleset", () => {
    expect(zInventoryItem.safeParse(ligne("longsword", { craft: "fine" })).success).toBe(true);
    expect(zInventoryItem.safeParse({ ...ligne("longsword", {}), magic: { kind: "rule", key: "weapon-1" } }).success).toBe(false);
    expect(zInventoryItem.safeParse({ id: "x", qty: 1, label: "Caillou", made: { material: "iron", craft: "fine", seed: 1 } }).success).toBe(false);
  });

  it("garde la recette telle quelle", () => {
    const l = ligne("longsword", { material: "steel", craft: "master", traits: ["keen", "ornate:ev-12"], origin: "town:4@812" });
    expect(zInventoryItem.parse(l)).toEqual(l);
  });
});

describe("V4-401 — la facture et la matière", () => {
  it("le jet de fabrication donne le cran", () => {
    expect([9, 10, 15, 24, 25, 34, 35, 50].map(factureDuJet)).toEqual([null, "crude", "common", "careful", "fine", "master", "masterpiece", "masterpiece"]);
  });

  it("une ligne sans recette se lit comme avant", () => {
    const l = ligne("longsword");
    expect(lue(l)).toBeNull();
    expect(valeurDe(l, 1500)).toBe(1500);
    expect(armeDuSac({ longsword: EPEE }, l)).toBe(EPEE);
    expect(seBrise(l, 1)).toBe(false);
    expect(rouille(l)).toBe(true);
    expect(nomAssemble("Épée longue", l)).toBe("Épée longue");
  });

  it("une épée longue d'acier de facture fine : +1 à l'attaque, 7,5 fois la valeur de celle de fer", () => {
    const l = ligne("longsword", { material: "steel", craft: "fine" });
    expect(attaque(lue(l)!.modifiers).value).toBe(1);
    expect(attaque(lue(l)!.modifiers, "item:autre").value).toBe(0);
    expect(degats(lue(l)!.modifiers).value).toBe(0);
    expect(valeurDe(l, 1500)).toBe(7.5 * valeurDe(ligne("longsword", {}), 1500));
    expect(nomAssemble("Épée longue", l)).toBe("Épée longue d'acier (facture fine)");
  });

  it("la capacité est celle de la matière et de la facture ; un reste de bête suit son danger", () => {
    const made = (m: Partial<ObjetFait>) => ligne("longsword", m).made!;
    expect(capaciteDe(made({ material: "steel", craft: "fine" }), "longsword")).toBe(6);
    expect(capaciteDe(made({ material: "bone", craft: "crude" }), "longsword")).toBe(0);
    expect(capaciteDe(made({ material: "beast" }), "longsword", TABLES_DU_BUTIN, 3)).toBe(7);
    expect(capaciteDe(made({ material: "beast" }), "longsword", TABLES_DU_BUTIN, 9)).toBe(8);
  });

  it("la facture d'un tranchant de bronze compte un cran de moins", () => {
    expect(attaque(lue(ligne("longsword", { material: "bronze", craft: "fine" }))!.modifiers).value).toBe(0);
    expect(attaque(lue(ligne("longsword", { material: "bronze", craft: "masterpiece" }))!.modifiers).value).toBe(1);
  });

  it("une matière que la table ne connaît plus se lit comme la courante", () => {
    expect(lue(ligne("longsword", { material: "orichalcum" }))!.matiere.key).toBe("iron");
  });

  it("l'obsidienne critique sur 19, et seulement avec elle", () => {
    const m = lue(ligne("dagger", { material: "obsidian" }))!.modifiers;
    expect(attaque(m).critRange).toBe(19);
    expect(attaque(m, "item:autre").critRange).toBe(20);
  });
});

describe("V4-401 — facture et magie ne se cumulent pas", () => {
  it("le meilleur des deux bonus compte seul", () => {
    const fine = lue(ligne("longsword", { craft: "fine" }))!.modifiers;
    const chef = lue(ligne("longsword", { craft: "masterpiece" }))!.modifiers;
    expect(attaque([...fine, magie("attack.weapon", 2)]).value).toBe(2);
    expect(attaque([...chef, magie("attack.weapon", 1)]).value).toBe(2);
    // Les dégâts, à part : +1 de facture contre +1 magique.
    expect(degats([...chef, magie("damage.weapon", 1)]).value).toBe(1);
  });

  it("une pénalité de facture reste, comme un bonus venu d'ailleurs", () => {
    const grossiere = lue(ligne("longsword", { craft: "crude" }))!.modifiers;
    expect(attaque([...grossiere, magie("attack.weapon", 2)]).value).toBe(1);
    const fine = lue(ligne("longsword", { craft: "fine" }))!.modifiers;
    expect(attaque([...fine, { target: "attack.weapon", op: "add", value: 2, layer: 6, source: "feature:archerie", label: "Style" }]).value).toBe(3);
  });

  it("vaut aussi pour la CA d'une armure", () => {
    const maitre = lue(ligne("plate-armor", { craft: "master" }), null, true)!.modifiers;
    const plusDeux: Modifier = { target: "ac", op: "add", value: 2, layer: 6, source: "item:x", label: "Armure +2" };
    expect(leMeilleurSeul([...maitre, plusDeux], () => true)).toEqual([plusDeux]);
  });
});

describe("V4-401 — la casse", () => {
  it("un objet grossier d'os se brise sur un 1 naturel, jamais sur un autre dé", () => {
    const os = ligne("dagger", { material: "bone", craft: "crude" });
    expect(seBrise(os, 1)).toBe(true);
    expect(seBrise(os, 2)).toBe(false);
  });

  it("une matière fragile ou une facture grossière suffit ; l'acier et le renforcé tiennent", () => {
    expect(seBrise(ligne("dagger", { material: "obsidian", craft: "master" }), 1)).toBe(true);
    expect(seBrise(ligne("dagger", { craft: "crude" }), 1)).toBe(true);
    expect(seBrise(ligne("dagger", {}), 1)).toBe(false);
    expect(seBrise(ligne("dagger", { material: "steel", craft: "crude" }), 1)).toBe(false);
    expect(seBrise(ligne("dagger", { material: "bone", traits: ["reinforced"] }), 1)).toBe(false);
  });

  it("l'arme brisée quitte le sac et son contenant ; d'une pile, un exemplaire", () => {
    const inv = { __v: 1 as const, items: [ligne("dagger", {}), { ...ligne("dart", {}), id: "y", qty: 3 }], containers: [{ id: "c", label: "Sac", contains: ["x", "y"] }], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
    const sans = briserUnExemplaire(inv, "x");
    expect(sans.items.map((i) => i.id)).toEqual(["y"]);
    expect(sans.containers[0]!.contains).toEqual(["y"]);
    expect(briserUnExemplaire(inv, "y").items[1]!.qty).toBe(2);
    expect(briserUnExemplaire(inv, "absent")).toBe(inv);
  });

  it("seuls le fer et l'acier rouillent", () => {
    expect(["iron", "steel", "bronze", "mithral", "star_iron"].map((m) => rouille(ligne("longsword", { material: m })))).toEqual([true, true, false, false, false]);
  });
});

describe("V4-401 — les traits de facture", () => {
  const arbalete: WeaponData = { damageDice: "1d10", damageType: "Piercing", versatileDamageDice: null, properties: ["ammunition", "heavy", "loading", "two-handed"], isRanged: true, masteryKey: null };
  const arme = (cle: string, w: WeaponData, ...traits: string[]) => armeDuSac({ [cle]: w }, ligne(cle, { material: matiereCourante(cle), traits }))!;

  it("changent les données de l'arme : lancer, Lourde, Chargement", () => {
    expect(arme("longsword", EPEE, "balanced")).toMatchObject({ properties: ["versatile", "thrown"], range: { normalFt: 20 } });
    expect(arme("heavy-crossbow", arbalete, "lightened").properties).not.toContain("heavy");
    expect(attaquesSelonChargement(3, arme("heavy-crossbow", arbalete, "sure_lock").properties, false)).toBe(2);
    expect(attaquesSelonChargement(3, arbalete.properties, false)).toBe(1);
  });

  it("un trait posé où il ne va pas reste muet", () => {
    expect(arme("heavy-crossbow", arbalete, "balanced").properties).toEqual(arbalete.properties);
    expect(traitConvient(TABLES_DU_BUTIN.traits.get("weighted")!, "longsword", EPEE, false)).toBe(false);
    expect(lue(ligne("longsword", { traits: ["weighted"] }))!.modifiers).toEqual([]);
  });

  it("acérée : un 1 aux dégâts compte 2, avec cette arme seulement", () => {
    const m = lue(ligne("longsword", { traits: ["keen"] }))!.modifiers;
    expect(degats(m).dieMin).toBe(2);
    expect(degats(m, "item:autre").dieMin).not.toBe(2);
  });

  it("le poids, la cachette, le temps d'enfiler et la valeur", () => {
    expect(totalCarriedWeight([ligne("longsword", { traits: ["travel"] }), ligne("longsword")], { longsword: 3 })).toBe(4.5);
    expect(bonusDeCachette(ligne("dagger", { traits: ["hidden"] }))).toBe(5);
    expect(facteurDEnfilage(ligne("plate-armor", { traits: ["quick"] }))).toBe(0.5);
    expect(valeurDe(ligne("longsword", { traits: ["ornate:ev-1"] }), 1500)).toBe(3000);
    expect(lue(ligne("longsword", { traits: ["socketed"] }))!.chatons).toBe(1);
  });
});

describe("V4-401 — l'armure", () => {
  const harnois: ArmorData = { category: "Heavy", base: 18, dexBonus: false, strengthMinimum: 15, stealthDisadvantage: true };
  it("facture fine : Force minimale −1 ; mithral : ni Force minimale ni bruit ; ajustée : pas de bruit", () => {
    expect(armureDeLaLigne(harnois, ligne("plate-armor", { craft: "fine" })).strengthMinimum).toBe(14);
    expect(armureDeLaLigne(harnois, ligne("plate-armor", { material: "mithral" }))).toEqual({ category: "Heavy", base: 18, dexBonus: false });
    expect(armureDeLaLigne(harnois, ligne("plate-armor", { traits: ["fitted"] })).stealthDisadvantage).toBeUndefined();
    expect(armureDeLaLigne(harnois, ligne("plate-armor"))).toBe(harnois);
  });

  it("l'adamantium met la fiche à l'abri des critiques, seulement portée", () => {
    const modifiers = lue(ligne("plate-armor", { material: "adamantine" }), null, true)!.modifiers;
    expect(feuille(modifiers).sansCritiqueSubi).toBe(true);
    expect(characterSheet(build, ruleset, [{ key: "x", label: "Harnois", equipped: false, modifiers }], []).sansCritiqueSubi).toBeUndefined();
  });
});
