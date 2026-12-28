import { describe, expect, it } from "vitest";
import { zRollOption, type RollOption } from "../schemas/rule-blocks/rollOptions";
import { activationDemandee, gestesPrisParLAction, jetsDArme, optionsAuJet, optionsDuBloc, optionsDuJet } from "./optionsAuJet";
import { choixParRegle, clesDesAptitudes } from "./sheet";

const option = (o: Partial<RollOption> & Pick<RollOption, "id" | "rolls" | "asks">): RollOption => zRollOption.parse({ label: { fr: o.id }, ...o });
const geste = (gesture: string) => ({ kind: "gesture", gesture }) as RollOption["asks"];
const fureur = option({ id: "fureur", rolls: ["weapon_attack"], asks: { kind: "activation", activation: "fureur" } });

describe("le bloc « Options au jet »", () => {
  it("refuse un geste à un jet où le moteur ne le joue pas", () => {
    expect(zRollOption.safeParse({ id: "x", label: { fr: "x" }, rolls: ["spell_attack"], asks: geste("reckless") }).success).toBe(false);
    expect(zRollOption.safeParse({ id: "x", label: { fr: "x" }, rolls: ["weapon_attack"], asks: geste("reckless") }).success).toBe(true);
  });
  it("une distance va avec un geste qui désigne une autre créature, et seulement avec lui", () => {
    expect(zRollOption.safeParse({ id: "x", label: { fr: "x" }, rolls: ["weapon_damage"], asks: geste("superior_prey") }).success).toBe(false);
    expect(zRollOption.safeParse({ id: "x", label: { fr: "x" }, rolls: ["weapon_attack"], asks: geste("reckless"), other_creature_m: 3 }).success).toBe(false);
  });
  it("un filtre de sort ne vaut pas pour une arme, `after` seulement aux dégâts", () => {
    expect(zRollOption.safeParse({ ...fureur, spell: { min_level: 1 } }).success).toBe(false);
    expect(zRollOption.safeParse({ ...fureur, after: "brutal_strike" }).success).toBe(false);
  });
  it("un bloc absent ou illisible n'offre rien", () => {
    expect(optionsDuBloc(undefined)).toEqual([]);
    expect(optionsDuBloc({ options: [{ id: "x" }] })).toEqual([]);
  });
});

describe("les options d'un personnage", () => {
  const horde = option({ id: "horde", rolls: ["after_weapon_attack"], asks: geste("horde_breaker"), if_option: "horde-breaker", other_creature_m: 1.5 });
  it("une option liée à un choix attend cette réponse, sous la clé de la fiche ou précédée de son origine", () => {
    const fiches = [{ key: "proie", rollOptions: [horde] }];
    expect(optionsAuJet(fiches, { "proie.option": ["autre"] })).toEqual([]);
    expect(optionsAuJet(fiches, { "ma-proie.option": ["horde-breaker"] })).toEqual([]);
    expect(optionsAuJet(fiches, { "proie.option": ["horde-breaker"] })).toHaveLength(1);
    expect(optionsAuJet(fiches, { "chasseur.proie.option": "horde-breaker" })).toHaveLength(1);
  });
  it("une fiche citée deux fois ne compte qu'une fois", () => {
    expect(optionsAuJet([{ key: "a", rollOptions: [fureur] }, { key: "a", rollOptions: [fureur] }])).toHaveLength(1);
  });
  it("à mains nues, les options d'arme et les siennes ; un sort filtré par niveau, école et clé", () => {
    const poing = option({ id: "poing", rolls: ["unarmed_attack"], asks: geste("martial_arts_bonus") });
    expect(optionsDuJet([fureur, poing], jetsDArme("attack", false)).map((o) => o.id)).toEqual(["fureur"]);
    expect(optionsDuJet([fureur, poing], jetsDArme("attack", true)).map((o) => o.id)).toEqual(["fureur", "poing"]);
    const surcharge = option({ id: "s", rolls: ["spell_save"], asks: geste("overchannel"), spell: { min_level: 1, max_level: 5, schools: ["Evocation"] } });
    expect(optionsDuJet([surcharge], ["spell_save"], { key: "a", level: 3, school: "evocation" })).toHaveLength(1);
    expect(optionsDuJet([surcharge], ["spell_save"], { key: "a", level: 6, school: "evocation" })).toHaveLength(0);
    expect(optionsDuJet([surcharge], ["spell_save"], { key: "a", level: 3 })).toHaveLength(0);
    expect(optionsDuJet([surcharge], ["spell_save"])).toHaveLength(0);
  });
});

describe("activationDemandee (vérification du serveur)", () => {
  const suite = option({ id: "suite", rolls: ["weapon_damage"], asks: { kind: "activation", activation: "suite" }, after: "brutal_strike" });
  const options = optionsAuJet([{ key: "maison", rollOptions: [fureur, suite] }]);
  it("rend l'activation d'une option portée par la fiche, à son jet", () => {
    expect(activationDemandee({ options, rule: "maison", option: "fureur", rolls: ["weapon_attack"] })).toMatchObject({ rule: "maison", activation: "fureur" });
  });
  it("refuse une autre fiche, un autre jet, ou un geste non pris", () => {
    expect(activationDemandee({ options, rule: "autre", option: "fureur", rolls: ["weapon_attack"] })).toBeNull();
    expect(activationDemandee({ options, rule: "maison", option: "fureur", rolls: ["spell_attack"] })).toBeNull();
    expect(activationDemandee({ options, rule: "maison", option: "suite", rolls: ["weapon_damage"] })).toBeNull();
    expect(activationDemandee({ options, rule: "maison", option: "suite", rolls: ["weapon_damage"], gestesPris: gestesPrisParLAction({ brutal: true }) })).not.toBeNull();
  });
});

describe("les choix d'une aptitude de sous-classe, cités par la clé de sa fiche", () => {
  const features = [{ key: "hunter-hunters-prey", choicePrefix: "hunter.hunter-s-prey" }, { key: "choice:hunter.hunter-s-prey.option", option: "horde-breaker" }];
  it("les conditions `<clé>=<option>` se reconnaissent sous les deux formes", () => {
    expect(clesDesAptitudes(features)).toEqual(expect.arrayContaining(["choice:hunter.hunter-s-prey.option=horde-breaker", "choice:hunter-hunters-prey.option=horde-breaker"]));
  });
  it("les réponses aussi, sans perdre les originales ; rien à faire, rien ne change", () => {
    const choices = { "hunter.hunter-s-prey.option": ["horde-breaker"], "ranger.l1.c1": ["stealth"] };
    expect(choixParRegle(choices, features)).toEqual({ ...choices, "hunter-hunters-prey.option": ["horde-breaker"] });
    expect(choixParRegle(choices, [{ key: "autre" }])).toBe(choices);
  });
});
