import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { optionsAuJet, optionsDuBloc, proposeLeGeste } from "@/src/core/rules/optionsAuJet";
import type { DemandeJetCible } from "@/lib/ui/initiative";
import { optionsCochees, optionsDuPersonnage, pastillesDesDegats, type OptionsDuPersonnage } from "@/lib/ui/optionsAuJet";
import { aptitudesDuPersonnage, choixParFiche, donsChoisis, fichesAvecOptions } from "@/lib/ui/reglesDuPersonnage";

/**
 * V4-211 — les pastilles de chaque classe, d'après la DONNÉE du SRD (les fiches que l'import pose) et ses
 * vraies progressions : mêmes pastilles qu'avec les quatre crochets par classe, niveau par niveau.
 */
const lire = (f: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${f}`), "utf-8"));
const SRD = lire("srd-2024.json") as {
  Levels: { index: string; level: number; class: { index: string }; subclass?: unknown; features: { index: string }[] }[];
  Features: { index: string; level?: { index: string }; subclass?: { index: string } | null }[];
};
const OPTIONS = lire("roll-options-2024.json") as Record<string, { options?: unknown }>;

type Blocs = Record<string, { blockType: string; data: unknown }[]>;
const BLOCS: Blocs = {};
for (const classe of new Set(SRD.Levels.map((l) => l.class.index)))
  BLOCS[classe] = [{ blockType: "class_progression", data: { max_level: 20, columns: [], rows: SRD.Levels.filter((l) => l.class.index === classe && !l.subclass).map((l) => ({ level: l.level, features: (l.features ?? []).map((f) => ({ feature: f.index })) })) } }];
for (const sc of new Set(SRD.Features.flatMap((f) => (f.subclass ? [f.subclass.index] : []))))
  BLOCS[sc] = [{ blockType: "subclass_features", data: { features: SRD.Features.filter((f) => f.subclass?.index === sc).map((f) => ({ feature: f.index, level: Number(f.level!.index.split("-").pop()) })) } }];
for (const [cle, v] of Object.entries(OPTIONS)) if (!cle.startsWith("_")) BLOCS[cle] = [{ blockType: "roll_options", data: { options: v.options } }];

const textes = { locale: "fr", transmute: (type: string) => `Sort transmuté → ${type}`, botte: (b: string) => ({ libelle: b, detail: "" }) };
function perso(classe: string, level: number, subclass: string | null = null, choices?: Record<string, unknown>, sorts: string[] = []): OptionsDuPersonnage {
  const classes = [{ class: { kind: "rule", key: classe }, level, subclass: subclass ? { kind: "rule", key: subclass } : null }];
  const aptitudes = aptitudesDuPersonnage(classes, null, BLOCS);
  return optionsDuPersonnage({ options: optionsAuJet(fichesAvecOptions([...aptitudes, ...sorts], BLOCS), choixParFiche(choices, classes, aptitudes)), textes });
}
const ids = (l: readonly { id: string }[]) => l.map((x) => x.id);
const arme = (a: Partial<Extract<DemandeJetCible["action"], { kind: "weapon" }>> = {}) => ({ kind: "weapon" as const, itemId: "hache", ...a });
const degats = (p: OptionsDuPersonnage, action: DemandeJetCible["action"]) => ids(pastillesDesDegats(p.arme().optionsDesDegats, action, [], "x"));

describe("le barbare (V4-130)", () => {
  it("Témérité au niveau 2, Coup brutal au 9 (deux effets), quatre effets au 13", () => {
    expect(ids(perso("barbarian", 1).arme().pastilles)).toEqual([]);
    expect(ids(perso("barbarian", 2).arme().pastilles)).toEqual(["reckless"]);
    expect(ids(perso("barbarian", 9).arme().pastilles)).toEqual(["reckless", "brutal"]);
    expect(degats(perso("barbarian", 8), arme({ brutal: true }))).toEqual([]);
    expect(degats(perso("barbarian", 9), arme({ brutal: true }))).toEqual(["brutal:forceful", "brutal:hamstring"]);
    expect(degats(perso("barbarian", 13), arme({ brutal: true }))).toEqual(["brutal:forceful", "brutal:hamstring", "brutal:staggering", "brutal:sundering"]);
  });
  it("les effets n'attendent que l'attaque qui a renoncé à l'avantage", () => {
    expect(degats(perso("barbarian", 13), arme())).toEqual([]);
  });
  it("sans niveau de barbare : rien", () => {
    expect(ids(perso("fighter", 20).arme().pastilles)).toEqual([]);
  });
});

describe("le moine (V4-172)", () => {
  const PAUME = "warrior-of-the-open-hand";
  it("la frappe en action Bonus dès le niveau 1, le Déluge au 2, à mains nues seulement", () => {
    expect(ids(perso("monk", 1).arme({ mainsNues: true }).pastilles)).toEqual(["monk:bonus"]);
    expect(ids(perso("monk", 2).arme({ mainsNues: true }).pastilles)).toEqual(["monk:bonus", "monk:flurry"]);
    expect(ids(perso("monk", 20).arme().pastilles)).toEqual([]);
    expect(ids(perso("monk", 2).arme({ mainsNues: true, frappePrise: true }).pastilles)).toEqual([]);
  });
  it("Étourdir au 5 à toute arme ; la Paume sur une frappe du Déluge, la Paume vibratoire à mains nues au 17", () => {
    expect(degats(perso("monk", 4), arme())).toEqual([]);
    expect(degats(perso("monk", 5), arme())).toEqual(["monk-tech:stunning"]);
    expect(degats(perso("monk", 5, PAUME), arme({ itemId: "unarmed", monkStrike: "flurry" })).sort()).toEqual(["monk-tech:addle", "monk-tech:push", "monk-tech:stunning", "monk-tech:topple"]);
    expect(degats(perso("monk", 17, PAUME), arme({ itemId: "unarmed" })).sort()).toEqual(["monk-tech:quivering", "monk-tech:stunning"]);
    expect(proposeLeGeste(perso("monk", 17, PAUME).options, "quivering_palm")).toBe(true);
    expect(proposeLeGeste(perso("monk", 17).options, "quivering_palm")).toBe(false);
  });
  it("rien pour un sort", () => {
    expect(degats(perso("monk", 17, PAUME), { kind: "spell", spellKey: "x", slotLevel: 0 } as never)).toEqual([]);
  });
});

describe("le rôdeur Chasseur (V4-173)", () => {
  const choix = { "hunter.hunter-s-prey.option": ["horde-breaker"] };
  it("Briseur de hordes s'il est choisi, au niveau 3 ; Proie supérieure au 11", () => {
    expect(perso("ranger", 2, "hunter", choix).arme().optionApres).toBeUndefined();
    expect(perso("ranger", 3, "hunter", choix).arme().optionApres).toEqual({ titre: "Briseur de hordes · une fois par tour", rayonM: 1.5 });
    expect(perso("ranger", 3, "hunter", { "hunter-hunters-prey.option": ["horde-breaker"] }).arme().optionApres?.rayonM).toBe(1.5);
    expect(perso("ranger", 5, "hunter", { "hunter.hunter-s-prey.option": ["colossus-slayer"] }).arme().optionApres).toBeUndefined();
    expect(perso("ranger", 10, "hunter").arme().optionsDesDegats).toEqual([]);
    expect(perso("ranger", 11, "hunter").arme().optionsDesDegats.map((o) => [o.pastille.id, o.autourM])).toEqual([["proie:", 9]]);
  });
  it("un rôdeur sans le Chasseur : rien", () => {
    expect(perso("ranger", 20, null, choix).options).toEqual([]);
  });
});

describe("l'ensorceleur (V4-134)", () => {
  const sort = { key: "fireball", level: 3, school: "Evocation" };
  const connues = { "sorcerer-metamagic.options": ["careful", "transmuted"], "sorcerer-metamagic.options-10": ["seeking", "twinned"], "sorcerer-metamagic.options-17": ["subtle"] };
  it("les options choisies, au jet où elles servent ; Sort transmuté par type de dégâts", () => {
    const p = perso("sorcerer", 17, null, connues);
    expect(ids(p.sort("spell_save", sort))).toEqual(["mm:careful", "mm:subtle", ...["acid", "cold", "fire", "lightning", "poison", "thunder"].map((x) => `mm:transmuted:${x}`)]);
    expect(ids(p.sort("heal", sort))).toEqual(["mm:subtle"]);
  });
  it("Sort ciblé est la relance d'une attaque ratée, jamais une pastille", () => {
    expect(perso("sorcerer", 17, null, connues).relance(sort)).toBe("Relancer l'attaque · Sort ciblé · 1 pt");
    expect(perso("sorcerer", 17, null, { "sorcerer-metamagic.options": ["careful"] }).relance(sort)).toBeUndefined();
  });
});

describe("le magicien Évocateur (V4-129)", () => {
  const evo = (niveau: number, genre: "spell_save" | "spell_attack" | "heal", level: number, school = "Evocation") => ids(perso("wizard", niveau, "evoker").sort(genre, { key: "x", level, school }));
  it("Surcharge au niveau 14, pour un sort de niveau 1 à 5 qui inflige des dégâts", () => {
    expect(evo(14, "spell_save", 3)).toContain("overchannel");
    expect(evo(13, "spell_save", 3)).not.toContain("overchannel");
    expect(evo(20, "spell_save", 6)).not.toContain("overchannel");
    expect(evo(20, "heal", 1)).toEqual([]);
  });
  it("épargne au niveau 6, pour une évocation à sauvegarde", () => {
    expect(evo(6, "spell_save", 3)).toEqual(["spared"]);
    expect(evo(5, "spell_save", 3)).toEqual([]);
    expect(evo(6, "spell_attack", 1)).toEqual([]);
    expect(evo(6, "spell_save", 3, "Conjuration")).toEqual([]);
  });
  it("rien sans la sous-classe", () => {
    expect(ids(perso("wizard", 20).sort("spell_save", { key: "x", level: 3, school: "Evocation" }))).toEqual([]);
  });
});

describe("le clerc et le paladin (V4-171, V4-146)", () => {
  const divine = (niveau: number, key: string, level: number) => ids(perso("cleric", niveau).sort("heal", { key, level }));
  it("Intervention divine : du 1er au 5e niveau dès Clerc 10, Souhait au 20", () => {
    expect(divine(9, "cure-wounds", 1)).toEqual([]);
    expect(divine(10, "cure-wounds", 1)).toEqual(["divine-intervention"]);
    expect(divine(10, "sacred-flame", 0)).toEqual([]);
    expect(divine(19, "heal", 6)).toEqual([]);
    expect(divine(19, "wish", 9)).toEqual([]);
    expect(divine(20, "wish", 9)).toEqual(["divine-intervention"]);
  });
  it("l'Arme sacrée au Serment de dévotion, niveau 3, jamais à mains nues", () => {
    expect(ids(perso("paladin", 3, "oath-of-devotion").arme().pastilles)).toEqual(["sacred"]);
    expect(ids(perso("paladin", 3, "oath-of-devotion").arme({ mainsNues: true }).pastilles)).toEqual([]);
    expect(ids(perso("paladin", 2, "oath-of-devotion").arme().pastilles)).toEqual([]);
    expect(ids(perso("paladin", 3).arme().pastilles)).toEqual([]);
  });
});

describe("un sort connu, une règle maison, un don", () => {
  it("Coup au but connu : ses deux pastilles à l'attaque d'arme (V4-195)", () => {
    expect(ids(perso("wizard", 1, null, undefined, ["true-strike"]).arme().pastilles)).toEqual(["true-strike", "true-strike:radiant"]);
    expect(ids(perso("wizard", 1, null, undefined, ["fire-bolt"]).arme().pastilles)).toEqual([]);
  });
  it("Crosse des druides connue : les dégâts de force à l'attaque d'arme, jamais à mains nues (V4-195)", () => {
    expect(ids(perso("druid", 1, null, undefined, ["shillelagh"]).arme().pastilles)).toEqual(["shillelagh:force"]);
    expect(ids(perso("druid", 1, null, undefined, ["shillelagh"]).arme({ mainsNues: true }).pastilles)).toEqual([]);
  });
  it("une règle maison : son activation se coche, et part sous sa fiche", () => {
    const rollOptions = optionsDuBloc({ options: [{ id: "rage-froide", label: { fr: "Rage froide" }, rolls: ["weapon_attack"], asks: { kind: "activation", activation: "rage" } }] });
    const p = optionsDuPersonnage({ options: optionsAuJet([{ key: "maison:rage", rollOptions }]), bottesEnPlus: ["push"], textes });
    expect(p.arme().pastilles).toEqual([{ id: "opt:maison:rage#rage-froide", libelle: "Rage froide" }, { id: "extra-mastery:push", libelle: "push", detail: "" }]);
    expect(optionsCochees(["reckless", "opt:maison:rage#rage-froide", "opt:", "opt:x#"])).toEqual([{ rule: "maison:rage", option: "rage-froide" }]);
  });
  it("deux règles au même geste ne montrent qu'une pastille", () => {
    const rollOptions = optionsDuBloc(BLOCS["barbarian-reckless-attack"]![0]!.data);
    expect(ids(optionsDuPersonnage({ options: optionsAuJet([{ key: "a", rollOptions }, { key: "b", rollOptions }]), textes }).arme().pastilles)).toEqual(["reckless"]);
  });
  it("les dons choisis se lisent dans les réponses aux choix de don de ses aptitudes", () => {
    const blocs: Blocs = { polyvalent: [{ blockType: "choices", data: { grants: [{ id: "feat", label: { fr: "Don" }, from: { kind: "feat" } }] } }] };
    expect(donsChoisis(["polyvalent"], blocs, { "polyvalent.feat": ["alert"], "autre.skill": ["stealth"] })).toEqual(["alert"]);
    expect(donsChoisis(["autre"], blocs, { "polyvalent.feat": ["alert"] })).toEqual([]);
  });
});
