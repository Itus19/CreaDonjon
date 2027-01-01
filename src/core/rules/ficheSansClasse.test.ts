import { describe, expect, it } from "vitest";
import { parseFormula } from "../formula";
import { modDeLutte } from "./moine";
import { attaquesParActionAvec } from "./pacteDeLaLame";
import { botteParLaPratique, lecteurDeCompetences, nombresDUnSort, nombresDuCoup, plancherDuD20DuTest, proprieteDeCompetence, techniquesAtteintes, type CatalogueDeCompetences } from "./competences";
import type { DurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import { composer, zComposition } from "./composer";
import { resolveDeclaredModifiers } from "./modificateursDeclares";
import { MAGIE_D_ESSAI } from "./magieEssai";
import { niveauDeMetier, testAvecOutilDe } from "./outils";
import { heuresPour } from "./pratique";
import { characterSheet, rollBonus, type CharacterBuild, type EquippedItem, type Modifier, type ResolvedFeature, type ResolvedRuleset } from "./sheet";
import { techniqueEnAptitudes } from "./techniques";

// Des compétences et des techniques inventées pour les tests : les vraies listes sont des données du ruleset de l'auteur.
const JEU: CatalogueDeCompetences = [
  { key: "t-corps", name: "Corps d'essai", family: "fond", core: "vigor" },
  { key: "t-vif", name: "Vif d'essai", family: "fond", core: "reflexes" },
  { key: "t-force", name: "Force d'essai", family: "fond", core: "power" },
  { key: "t-ame", name: "Âme d'essai", family: "fond", core: "will" },
  { key: "t-nage", name: "Nage", family: "corps", checks: ["athletics"] },
  { key: "t-ombre", name: "Ombre", family: "corps", checks: ["stealth"], techniques: [{ feature: "coup-bas", tiers: [{ level: 3, class_level: 1 }, { level: 5, class_level: 3 }] }] },
  { key: "t-hache", name: "Haches", family: "armes", weapons: ["handaxe"], techniques: [{ feature: "deux-coups", tiers: [{ level: 7, class_level: 5 }] }, { feature: "tranchant", tiers: [{ level: 5, class_level: 3 }] }] },
  { key: "t-arc", name: "Arcs", family: "tir", weapons: ["longbow"], techniques: [{ feature: "tranchant", tiers: [{ level: 9, class_level: 9 }] }] },
  { key: "t-mur", name: "Mur", family: "armes", roles: ["shield"] },
  { key: "t-fer", name: "Fer", family: "corps-de-fer", roles: ["armor"] },
  { key: "t-poing", name: "Poings", family: "mains", roles: ["unarmed"] },
  { key: "t-enclume", name: "Enclume", family: "metiers", tools: ["smiths-tools", "tinkers-tools"] },
  { key: "t-ficelle", name: "Ficelle", family: "metiers", tools: ["weavers-tools"] },
];
const heures = (niveaux: Record<string, number>) => Object.fromEntries(Object.entries(niveaux).map(([k, n]) => [k, heuresPour(n)]));
const SANS: ResolvedRuleset = { classes: {}, features: {}, competences: JEU };
const build = (niveaux: Record<string, number>, featureKeys: string[] = []): CharacterBuild => ({ species: "", classes: [], abilities: { assigned: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, featureKeys, heures: heures(niveaux) });
const ca = (value: number, op: "set" | "add"): Modifier => ({ target: "ac", op, value, layer: 6, source: "item:x", label: "Objet" });
const harnois: EquippedItem = { key: "plate", label: "Harnois", equipped: true, requiresAttunement: false, attuned: false, modifiers: [ca(18, "set")], armorCategory: "Heavy" };
const hache: EquippedItem = { key: "h", label: "Hache", equipped: true, requiresAttunement: false, attuned: false, modifiers: [], weaponKey: "handaxe" };
const fiche = (niveaux: Record<string, number>, equipement: EquippedItem[] = [], ruleset = SANS, featureKeys: string[] = []) => characterSheet(build(niveaux, featureKeys), ruleset, equipement, []);

describe("la fiche sans classe (specs/regles-sans-classes.md §2 et §6)", () => {
  it("V5-31 : l'armure magique donne une base de 13 et compte la maîtrise de Protéger, jamais sous une armure", () => {
    const jeu = { ...SANS, competences: [...JEU, ...MAGIE_D_ESSAI] };
    const sort = composer(MAGIE_D_ESSAI, zComposition.parse({ intention: "i-protect", elements: ["e-tout"], pouvoir: "armor", duree: "hour" }), "Essai");
    if (!sort.ok) throw new Error("refusé");
    const pose = (m: DurableEffect["modifiers"]) => [{ key: "essai", label: "Armure magique", modifiers: resolveDeclaredModifiers(m, "effect:essai", "Armure magique", 7) }];
    const sous = (n: Record<string, number>, mods: ReturnType<typeof pose> | [], equipement: EquippedItem[] = []) => characterSheet(build(n), jeu, equipement, mods).ac.value;
    const armure = pose(sort.sort.effects.durable_effects![0]!.modifiers);
    expect([3, 7, 12].map((n) => sous({ "i-protect": n }, armure))).toEqual([14, 16, 19]);
    // La meilleure défense seule compte : Réflexes 8 l'emporte sur Protéger 3.
    expect(sous({ "i-protect": 3, "t-vif": 8 }, armure)).toBe(17);
    expect(sous({ "i-protect": 12 }, [])).toBe(10);
    expect(sous({ "i-protect": 12 }, armure, [harnois])).toBe(18);
    // Armure du mage (« 13 + Dex ») : Réflexes ne compte qu'une fois.
    expect(sous({ "t-vif": 12 }, pose([{ target: "ac.unarmored", op: "set", value: parseFormula("13 + {ability.dex}") }]))).toBe(19);
  });
  it("sans Nage mais avec Ombre 8, on nage à +4", () => {
    const f = fiche({ "t-ombre": 8 });
    expect(f.skills.athletics).toMatchObject({ mod: 4, sources: [{ label: "Ombre (moitié)", value: 4 }] });
    expect(f.skills.stealth.mod).toBe(8);
    expect(f.competences?.find((c) => c.key === "t-nage")).toEqual({ key: "t-nage", name: "Nage", family: "corps", level: 0, roll: 4, borrowedFrom: "Ombre" });
  });
  it("les six sauvegardes se jouent sur les quatre compétences de fond, sans plafond", () => {
    const f = fiche({ "t-corps": 9, "t-vif": 4, "t-force": 2, "t-ame": 27 });
    expect(Object.fromEntries(Object.entries(f.savingThrows).map(([a, s]) => [a, s.mod]))).toEqual({ con: 9, dex: 4, str: 2, int: 27, wis: 27, cha: 27 });
    expect(f.savingThrows.con.sources[0]).toMatchObject({ value: 9 });
    expect(f.initiative.mod).toBe(4);
    expect(f.proficiencyBonus).toBe(0);
  });
  it("V5-50 : un outil se maîtrise par la compétence qui l'apprend, et son niveau fait seul le test", () => {
    const f = fiche({ "t-enclume": 5, "t-vif": 9, "t-nage": 3 });
    expect(f.toolProficiencies).toEqual(["smiths-tools", "tinkers-tools"]);
    expect(niveauDeMetier(f, "smiths-tools")).toBe(5);
    expect(niveauDeMetier(f, "weavers-tools")).toBe(0);
    expect(testAvecOutilDe(f, { outil: "tinkers-tools", ability: "dex", skill: null })).toMatchObject({ bonus: 5, avantage: false });
    expect(testAvecOutilDe(f, { outil: "smiths-tools", ability: "str", skill: "athletics" })).toMatchObject({ bonus: 5, avantage: true });
    expect(testAvecOutilDe(f, { outil: "weavers-tools", ability: "dex", skill: "athletics" })).toMatchObject({ bonus: 0, avantage: false });
  });
  it("V5-50 : un trait d'espèce compte ses usages et ses dés au niveau auquel la personne se compare", () => {
    const souffle: ResolvedFeature = { key: "souffle", source: "species:t", resources: [{ key: "souffle", label: "Souffle", max: parseFormula("{proficiency}"), recharge: "long_rest" }], modifiers: [{ target: "hp.max", op: "add", value: parseFormula("{level}"), layer: 2, source: "species:t", label: "Trait" }] } as unknown as ResolvedFeature;
    const f = fiche({ "t-hache": 12, "t-corps": 10 }, [], { ...SANS, features: { souffle } }, ["souffle"]);
    expect(f.reperes).toEqual({ level: 11, proficiency: 4 });
    expect(f.resources.find((r) => r.key === "souffle")?.max).toBe(4);
  });
  it("V5-50 : au niveau 3 vraiment pratiqué, on compte comme formé ; une voisine n'y suffit pas", () => {
    expect(fiche({ "t-nage": 3 }).skills.athletics.proficiency).toBe("proficient");
    expect(fiche({ "t-nage": 2 }).skills.athletics.proficiency).toBe("none");
    expect(fiche({ "t-ombre": 9 }).skills.athletics.proficiency).toBe("none");
  });
  it("les points de vie : 10 + 6 × Vigueur, plus ce qu'un objet ajoute", () => {
    expect(fiche({}).hitPoints.max).toBe(10);
    expect(fiche({ "t-corps": 5 }).hitPoints).toEqual({ max: 40, hitDice: "", sources: [{ label: "Base", value: 10 }, { label: "Corps d'essai", value: 30 }] });
    const amulette: EquippedItem = { key: "a", label: "Amulette", equipped: true, requiresAttunement: false, attuned: false, modifiers: [{ target: "hp.max", op: "add", value: 5, layer: 6, source: "item:a", label: "Amulette" }] };
    expect(fiche({ "t-corps": 5 }, [amulette]).hitPoints.max).toBe(45);
  });
  it("à compétence 15 en harnois, la CA est de 25", () => {
    expect(fiche({ "t-hache": 15, "t-fer": 8 }, [harnois, hache]).ac.value).toBe(25);
  });
  it("la meilleure compétence compte seule : Réflexes, le bouclier s'il est porté, l'arme en main", () => {
    expect(fiche({ "t-vif": 6 }).ac.value).toBe(13);
    expect(fiche({ "t-vif": 6, "t-hache": 10 }).ac.value).toBe(13);
    expect(fiche({ "t-vif": 6, "t-hache": 10 }, [hache]).ac.value).toBe(15);
    const bouclier: EquippedItem = { ...harnois, key: "s", armorCategory: "Shield", modifiers: [ca(2, "add")] };
    expect(fiche({ "t-vif": 6, "t-mur": 12 }).ac.value).toBe(13);
    expect(fiche({ "t-vif": 6, "t-mur": 12 }, [bouclier]).ac.value).toBe(18);
  });
  it("l'armure lourde se porte sans malus au niveau 8", () => {
    expect(fiche({ "t-fer": 7 }, [harnois]).armureSansFormation).toBeDefined();
    expect(fiche({ "t-fer": 8 }, [harnois]).armureSansFormation).toBeUndefined();
  });
  it("une arme touche par sa compétence, et blesse par la moitié de Puissance", () => {
    const f = fiche({ "t-hache": 9, "t-force": 5 });
    const arme = { properties: ["light", proprieteDeCompetence("t-hache")], isRanged: false };
    const n = nombresDuCoup(f, arme);
    expect([n.abilityMod + n.proficiencyBonus, n.abilityMod]).toEqual([9, 2]);
    const sansClasse = nombresDuCoup(f, { properties: [], isRanged: false });
    expect(sansClasse.abilityMod + sansClasse.proficiencyBonus).toBe(0);
    expect(modDeLutte(f)).toBe(5);
  });
  it("un sort : 8 + l'élément au DD, l'intention à l'attaque", () => {
    expect(nombresDUnSort(lecteurDeCompetences(JEU, heures({ "t-ombre": 6, "t-arc": 4 })), { element: "t-ombre", intention: "t-arc" })).toEqual({ saveDc: 14, attackBonus: 4 });
  });
  it("Talent fiable : au niveau 10 d'une compétence, le d20 de ses tests compte au moins 10 ; jamais par une voisine", () => {
    const f = fiche({ "t-ombre": 20 });
    expect(plancherDuD20DuTest(f, "dex", "stealth")).toBe(10);
    expect(plancherDuD20DuTest(f, "str", "athletics")).toBe(0);
    expect(plancherDuD20DuTest(fiche({ "t-ombre": 9 }), "dex", "stealth")).toBe(0);
  });
  it("sans compétences au ruleset, les heures ne changent rien : la fiche est identique à l'octet", () => {
    const avecClasse: ResolvedRuleset = { classes: { g: { key: "g", label: "G", hitDie: 10, savingThrowProficiencies: ["str"] } }, features: {} };
    const b: CharacterBuild = { ...build({}), classes: [{ key: "g", level: 7 }] };
    delete b.heures;
    const avant = JSON.stringify(characterSheet(b, avecClasse, [harnois, hache], []));
    expect(JSON.stringify(characterSheet({ ...b, heures: heures({ "t-corps": 12 }) }, avecClasse, [harnois, hache], []))).toBe(avant);
    expect(avant).not.toContain("competences");
  });
});

describe("les paliers de techniques (§2.6)", () => {
  const modif = (target: string, value: number, plus: Partial<Modifier> = {}): Modifier => ({ target, op: "set", value, layer: 5, source: "r", label: "R", ...plus });
  const REGLES: Record<string, ResolvedFeature> = {
    "deux-coups": { key: "deux-coups", label: "Deux coups", source: "", modifiers: [modif("attacks_per_action", 2)] },
    tranchant: { key: "tranchant", label: "Tranchant", source: "", modifiers: [modif("crit_range.weapon", 19), { target: "damage.weapon", op: "add", formula: parseFormula("{class.level}"), layer: 5, source: "r", label: "R" }] },
    "coup-bas": { key: "coup-bas", label: "Coup bas", source: "", modifiers: [], resources: [{ key: "coup-bas", label: { fr: "Coup bas" }, max: parseFormula("ceil({class.level} / 2)"), recharge: "short_rest" }] },
  };
  const avecTechniques = (niveaux: Record<string, number>, equipement: EquippedItem[] = []) => {
    const atteintes = techniquesAtteintes(JEU, lecteurDeCompetences(JEU, heures(niveaux)));
    const features: Record<string, ResolvedFeature> = {};
    for (const cle of new Set(atteintes.map((t) => t.feature))) {
      const donnees = atteintes.filter((t) => t.feature === cle).sort((a, b) => b.classLevel - a.classLevel);
      Object.assign(features, techniqueEnAptitudes({ ...REGLES[cle]!, source: `skill:${donnees[0]!.skill}@${donnees[0]!.classLevel}` }, donnees));
    }
    return fiche(niveaux, equipement, { ...SANS, features }, Object.keys(features));
  };
  const HACHE = [proprieteDeCompetence("t-hache")];
  const ARC = [proprieteDeCompetence("t-arc")];

  it("l'attaque supplémentaire gagnée aux Haches ne vaut pas à l'arc", () => {
    const f = avecTechniques({ "t-hache": 7, "t-arc": 7 });
    expect(attaquesParActionAvec(f, HACHE)).toBe(2);
    expect(attaquesParActionAvec(f, ARC)).toBe(1);
    expect(f.attacksPerAction).toBe(1);
    expect(attaquesParActionAvec(avecTechniques({ "t-hache": 6 }), HACHE)).toBe(1);
  });
  it("Discrétion 3 donne un dé d'attaque sournoise, Discrétion 5 en donne deux : la formule lit le niveau du palier", () => {
    const des = (n: number) => avecTechniques({ "t-ombre": n }).resources.find((r) => r.key === "coup-bas")?.max;
    expect([des(2), des(3), des(4), des(5)]).toEqual([undefined, 1, 1, 2]);
  });
  it("la même technique apprise par deux armes : chacune ses nombres, et rien pour une troisième", () => {
    const f = avecTechniques({ "t-hache": 5, "t-arc": 9 });
    const coup = (properties: string[]) => rollBonus(f, { roll: "damage", kind: "weapon", properties }).value;
    expect([coup(HACHE), coup(ARC), coup([proprieteDeCompetence("t-poing")])]).toEqual([3, 9, 0]);
    const critique = (properties: string[]) => rollBonus(f, { roll: "attack", kind: "weapon", properties }).critRange;
    expect([critique(HACHE), critique([])]).toEqual([19, 20]);
  });
  it("une voisine à moitié ne donne aucune technique", () => {
    expect(techniquesAtteintes(JEU, lecteurDeCompetences(JEU, heures({ "t-nage": 20 })))).toEqual([]);
  });
  it("la botte de l'arme se joue au niveau 3 de sa compétence", () => {
    expect(botteParLaPratique(fiche({ "t-hache": 3 }), HACHE)).toBe(true);
    expect(botteParLaPratique(fiche({ "t-hache": 2 }), HACHE)).toBe(false);
    expect(botteParLaPratique(fiche({ "t-hache": 3 }), ARC)).toBe(false);
  });
  it("la fiche de l'aptitude n'est jamais modifiée", () => {
    const avant = JSON.stringify(REGLES);
    avecTechniques({ "t-hache": 9, "t-arc": 9, "t-ombre": 9 });
    expect(JSON.stringify(REGLES)).toBe(avant);
  });
});
