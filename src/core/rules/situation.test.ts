import { etiquettesDeCreature } from "./targetRestriction";
import { describe, expect, it } from "vitest";
import { zModifier, type ModifierCondition } from "../schemas/rule-blocks/primitives";
import { characterSheet, resolveDeclaredModifiers, rollBonus, type CharacterBuild, type DeclaredModifier, type ResolvedRuleset } from "./sheet";
import { allieAuContact, conditionVaut, defensesEnSituation, etatsEnJeuDeLaSauvegarde, faitsDeSauvegarde, issueAvecSituation, jetEnSituation, lisLeTypeDeLaCible, modificateursDesTraits, sauvegardeEnSituation, type ModificateurEnSituation } from "./situation";

// V4-106 — briques E6 (la sauvegarde contre une source) et E7 (l'avantage selon la situation),
// sur des règles du SRD 5.2.1.

const RESISTANCE_A_LA_MAGIE = modificateursDesTraits([{ name: "Magic Resistance" }]);
const TACTIQUE_DE_MEUTE = modificateursDesTraits([{ name: "Tactique de meute" }]);
const SENSIBILITE_AU_SOLEIL = modificateursDesTraits([{ name: "Sunlight Sensitivity" }]);

/** Résistance naine (`data/srd/modifiers-2024.json`) : l'avantage aux sauvegardes pour éviter ou finir l'état Empoisonné. */
const RESISTANCE_NAINE: ModificateurEnSituation[] = [{ target: "save", op: "advantage", if: { op: "save_vs_condition", key: "poisoned" }, label: "Résistance naine" }];
/** Ascendance féerique : l'avantage contre l'état Charmé. */
const ASCENDANCE_FEERIQUE: ModificateurEnSituation[] = [{ target: "save", op: "advantage", if: { op: "save_vs_condition", key: "charmed" }, label: "Ascendance féerique" }];
/** Brave : l'avantage contre l'état Effrayé. */
const BRAVE: ModificateurEnSituation[] = [{ target: "save", op: "advantage", if: { op: "save_vs_condition", key: "frightened" }, label: "Brave" }];
/** Sens du danger (barbare) : l'avantage aux sauvegardes de Dextérité, sauf Neutralisé. */
const SENS_DU_DANGER: ModificateurEnSituation[] = [{ target: "save.dex", op: "advantage", if: { op: "not", args: [{ op: "has_condition", who: "self", key: "incapacitated" }] }, label: "Sens du danger" }];

describe("E6 — la sauvegarde contre une source", () => {
  it("Résistance à la magie : l'avantage contre un sort, pas contre un piège ordinaire", () => {
    const sort = faitsDeSauvegarde({ sort: true });
    const piege = faitsDeSauvegarde({});
    expect(jetEnSituation(RESISTANCE_A_LA_MAGIE, ["save", "save.dex"], sort)).toMatchObject({ avantage: "advantage", raisons: ["Magic Resistance"] });
    expect(jetEnSituation(RESISTANCE_A_LA_MAGIE, ["save", "save.dex"], piege)).toMatchObject({ avantage: "normal", raisons: [] });
  });

  it("Résistance à la magie vaut aussi contre un effet magique qui n'est pas un sort (le souffle d'un objet)", () => {
    expect(jetEnSituation(RESISTANCE_A_LA_MAGIE, ["save", "save.con"], faitsDeSauvegarde({ magique: true })).avantage).toBe("advantage");
  });

  it("Résistance naine : l'avantage contre le poison qui empoisonne, pas contre un sort qui charme", () => {
    expect(jetEnSituation(RESISTANCE_NAINE, ["save", "save.con"], faitsDeSauvegarde({ etats: ["Poisoned"] })).avantage).toBe("advantage");
    expect(jetEnSituation(RESISTANCE_NAINE, ["save", "save.wis"], faitsDeSauvegarde({ sort: true, etats: ["charmed"] })).avantage).toBe("normal");
  });

  it("Ascendance féerique et Brave : chacun contre son état seulement (le nom français compte aussi)", () => {
    expect(jetEnSituation(ASCENDANCE_FEERIQUE, ["save", "save.wis"], faitsDeSauvegarde({ sort: true, etats: ["Charmé"] })).avantage).toBe("advantage");
    expect(jetEnSituation(ASCENDANCE_FEERIQUE, ["save", "save.wis"], faitsDeSauvegarde({ etats: ["frightened"] })).avantage).toBe("normal");
    expect(jetEnSituation(BRAVE, ["save", "save.wis"], faitsDeSauvegarde({ etats: ["Effrayé"] })).avantage).toBe("advantage");
  });

  it("une caractéristique précise ne vaut que pour elle ; un désavantage par ailleurs annule l'avantage", () => {
    const etats = faitsDeSauvegarde({}, ["prone"]);
    expect(jetEnSituation(SENS_DU_DANGER, ["save", "save.dex"], etats).avantage).toBe("advantage");
    expect(jetEnSituation(SENS_DU_DANGER, ["save", "save.str"], etats).avantage).toBe("normal");
    expect(jetEnSituation(SENS_DU_DANGER, ["save", "save.dex"], faitsDeSauvegarde({}, ["stunned"])).avantage).toBe("normal");
    const malus: ModificateurEnSituation = { target: "save", op: "disadvantage", if: { op: "situation", key: "save_vs_magic" }, label: "Malédiction" };
    expect(jetEnSituation([...RESISTANCE_A_LA_MAGIE, malus], ["save", "save.dex"], faitsDeSauvegarde({ sort: true })).avantage).toBe("normal");
  });

  it("un bonus chiffré en situation s'additionne", () => {
    const m: ModificateurEnSituation = { target: "save", op: "add", value: 2, if: { op: "situation", key: "save_vs_spell" }, label: "Pierre de chance" };
    expect(jetEnSituation([m], ["save", "save.int"], faitsDeSauvegarde({ sort: true })).bonus).toBe(2);
    expect(jetEnSituation([m], ["save", "save.int"], faitsDeSauvegarde({})).bonus).toBe(0);
  });

  it("les états en jeu d'une sauvegarde : ceux que pose son échec, branches imbriquées comprises", () => {
    expect(
      etatsEnJeuDeLaSauvegarde({
        on_fail: [
          { action: "apply_condition", who: "target", key: "poisoned" },
          { action: "saving_throw", who: "target", ability: "con", dc: { op: "num", value: 13 }, on_fail: [{ action: "apply_condition", who: "target", key: "unconscious" }] },
        ],
      })
    ).toEqual(["poisoned", "unconscious"]);
    expect(etatsEnJeuDeLaSauvegarde({})).toEqual([]);
  });
});

describe("E7 — l'avantage selon la situation", () => {
  it("Tactique de meute : l'avantage seulement quand un allié est au contact de la cible", () => {
    expect(jetEnSituation(TACTIQUE_DE_MEUTE, ["attack", "attack.weapon"], { situations: ["ally_adjacent_to_target"] }).avantage).toBe("advantage");
    expect(jetEnSituation(TACTIQUE_DE_MEUTE, ["attack", "attack.weapon"], { situations: [] }).avantage).toBe("normal");
  });

  it("Sensibilité au soleil : le désavantage aux attaques et aux tests en plein soleil seulement", () => {
    expect(jetEnSituation(SENSIBILITE_AU_SOLEIL, ["attack", "attack.weapon"], { situations: ["in_sunlight"] }).avantage).toBe("disadvantage");
    expect(jetEnSituation(SENSIBILITE_AU_SOLEIL, ["check", "check.wis"], { situations: ["in_sunlight"] }).avantage).toBe("disadvantage");
    expect(jetEnSituation(SENSIBILITE_AU_SOLEIL, ["attack", "attack.weapon"], { situations: [] }).avantage).toBe("normal");
  });

  it("une meute en plein soleil : l'avantage et le désavantage s'annulent", () => {
    const kobold = [...TACTIQUE_DE_MEUTE, ...SENSIBILITE_AU_SOLEIL];
    expect(jetEnSituation(kobold, ["attack", "attack.weapon"], { situations: ["ally_adjacent_to_target", "in_sunlight"] }).avantage).toBe("normal");
  });

  it("une cible À terre, une cible marquée : les conditions sur la cible se lisent avec ses états", () => {
    const aTerre: ModificateurEnSituation = { target: "attack", op: "advantage", if: { op: "has_condition", who: "target", key: "prone" }, label: "Lutteur" };
    expect(jetEnSituation([aTerre], ["attack"], { situations: [], cible: ["À terre"] }).avantage).toBe("advantage");
    expect(jetEnSituation([aTerre], ["attack"], { situations: [], cible: [] }).avantage).toBe("normal");
    // Sans la liste des états de la cible, on ne sait pas : le modificateur ne joue pas.
    expect(jetEnSituation([aTerre], ["attack"], { situations: [] }).avantage).toBe("normal");
    const marque: ModificateurEnSituation = { target: "attack", op: "advantage", if: { op: "situation", key: "target_marked_by_self" }, label: "Marque" };
    expect(jetEnSituation([marque], ["attack"], { situations: ["target_marked_by_self"] }).avantage).toBe("advantage");
  });

  it("Attaque sournoise : un allié au contact de la cible, sans désavantage, ou l'avantage", () => {
    const sournoise: ModifierCondition = { op: "or", args: [{ op: "situation", key: "ally_adjacent_to_target" }, { op: "situation", key: "unseen_by_target" }] };
    expect(conditionVaut(sournoise, { situations: ["ally_adjacent_to_target"] })).toBe(true);
    expect(conditionVaut(sournoise, { situations: ["unseen_by_target"] })).toBe(true);
    expect(conditionVaut(sournoise, { situations: [] })).toBe(false);
  });

  it("un modificateur sans situation n'est pas lu ici (la fiche l'applique toujours)", () => {
    expect(jetEnSituation([{ target: "attack", op: "advantage", label: "Toujours" }], ["attack"], { situations: [] }).avantage).toBe("normal");
  });
});

describe("allié au contact de la cible", () => {
  const cible = { x: 0, y: 0 };
  it("un allié debout à 1,5 m compte ; un allié Neutralisé ou trop loin, non", () => {
    expect(allieAuContact(cible, [{ pos: { x: 1.5, y: 0 }, conditions: [] }])).toBe(true);
    expect(allieAuContact(cible, [{ pos: { x: 1.5, y: 0 }, conditions: ["paralyzed"] }])).toBe(false);
    expect(allieAuContact(cible, [{ pos: { x: 4.5, y: 0 }, conditions: [] }])).toBe(false);
  });
  it("sans position de la cible : inconnu", () => {
    expect(allieAuContact(null, [{ pos: { x: 1.5, y: 0 }, conditions: [] }])).toBeNull();
  });
});

describe("le schéma d'un modificateur en situation", () => {
  it("accepte une situation sur un jet, la refuse sur la CA", () => {
    expect(zModifier.safeParse({ target: "save", op: "advantage", if: { op: "save_vs_condition", key: "poisoned" } }).success).toBe(true);
    expect(zModifier.safeParse({ target: "attack", op: "advantage", if: { op: "situation", key: "ally_adjacent_to_target" } }).success).toBe(true);
    expect(zModifier.safeParse({ target: "ac", op: "add", value: 1, if: { op: "situation", key: "in_sunlight" } }).success).toBe(false);
    expect(zModifier.safeParse({ target: "attack", op: "advantage", if: { op: "situation", key: "au_hasard" } }).success).toBe(false);
  });
});

describe("la fiche d'un personnage et ses modificateurs en situation", () => {
  const rs = (mods: DeclaredModifier[]): ResolvedRuleset => ({
    classes: { fighter: { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: ["str", "con"] } },
    features: { r: { key: "r", label: "Résistance naine", source: "species:dwarf", modifiers: resolveDeclaredModifiers(mods, "r", "Résistance naine", 2) } },
  });
  const build: CharacterBuild = { species: "dwarf", classes: [{ key: "fighter", level: 3 }], abilities: { assigned: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 8 } }, featureKeys: ["r"] };

  it("Résistance naine : la fiche ne donne pas l'avantage d'office ; le jet contre l'état Empoisonné, si", () => {
    const fiche = characterSheet(build, rs([{ target: "save", op: "advantage", if: { op: "save_vs_condition", key: "poisoned" } }]), [], []);
    expect(fiche.savingThrows.con.rollState).toBe("normal");
    expect(fiche.situationalModifiers).toHaveLength(1);
    expect(sauvegardeEnSituation(fiche, "con", faitsDeSauvegarde({ etats: ["poisoned"] }))).toMatchObject({ avantage: "advantage", raisons: ["Résistance naine"] });
    expect(sauvegardeEnSituation(fiche, "con", faitsDeSauvegarde({ sort: true, etats: ["blinded"] })).avantage).toBe("normal");
  });

  it("un bonus d'attaque en situation n'entre au jet que quand la situation est établie", () => {
    const fiche = characterSheet(build, rs([{ target: "attack.weapon", op: "advantage", if: { op: "has_condition", who: "target", key: "prone" } }, { target: "damage", op: "add", value: 2, if: { op: "situation", key: "target_marked_by_self" } }]), [], []);
    expect(rollBonus(fiche, { roll: "attack", kind: "weapon" }).rollState).toBe("normal");
    expect(rollBonus(fiche, { roll: "attack", kind: "weapon", faits: { situations: [], cible: ["prone"] } }).rollState).toBe("advantage");
    expect(rollBonus(fiche, { roll: "damage", kind: "weapon" }).value).toBe(0);
    expect(rollBonus(fiche, { roll: "damage", kind: "weapon", faits: { situations: ["target_marked_by_self"] } }).value).toBe(2);
  });
});

describe("l'issue d'une sauvegarde, ses états puis sa situation", () => {
  it("l'échec d'office l'emporte ; un avantage et un désavantage s'annulent", () => {
    expect(issueAvecSituation("fail", "advantage")).toBe("fail");
    expect(issueAvecSituation(null, "advantage")).toBe("advantage");
    expect(issueAvecSituation("disadvantage", "advantage")).toBeNull();
    expect(issueAvecSituation("disadvantage", "normal")).toBe("disadvantage");
  });
});

describe("V4-133 — les défenses selon la situation (Faveur de l'esprit nocturne)", () => {
  const forme = (t: string) => ({ target: `resist.${t}`, op: "add" as const, value: 1, source: "feat:boon-of-the-night-spirit", label: "Forme ombreuse", layer: 4 as const, if: { op: "situation" as const, key: "in_shadow" as const } });
  const fiche = { damageDefenses: { resist: ["poison"], vulnerable: [], immune: [] }, situationalModifiers: [forme("fire"), forme("slashing")] };
  it("dans la pénombre ou les ténèbres, les Résistances en situation s'ajoutent à celles de la fiche", () => {
    expect(defensesEnSituation(fiche, { situations: ["in_shadow"] }).resist).toEqual(["fire", "poison", "slashing"]);
  });
  it("en pleine lumière, seules celles de la fiche", () => {
    expect(defensesEnSituation(fiche, { situations: [] })).toEqual(fiche.damageDefenses);
  });
  it("un modificateur en situation qui n'est pas une défense ne s'y mêle pas", () => {
    const autre = { ...fiche, situationalModifiers: [{ ...forme("fire"), target: "attack" }] };
    expect(defensesEnSituation(autre, { situations: ["in_shadow"] }).resist).toEqual(["poison"]);
  });
});

describe("V4-95 : la cible de l'attaque est un démon (Armure démoniaque)", () => {
  it("vraie quand le type ou un sous-type de la cible est visé ; fausse si inconnu", () => {
    const c = { op: "target_creature_type" as const, types: ["demon"] };
    expect(conditionVaut(c, { situations: [], typesDeCible: etiquettesDeCreature("Fiélon (démon)") })).toBe(true);
    expect(conditionVaut(c, { situations: [], typesDeCible: etiquettesDeCreature("Fiend (Devil)") })).toBe(false);
    expect(conditionVaut(c, { situations: [] })).toBe(false);
    expect(lisLeTypeDeLaCible([{ if: c }])).toBe(true);
  });
});
