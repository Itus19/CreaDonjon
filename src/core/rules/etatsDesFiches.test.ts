import { describe, expect, it } from "vitest";
import type { DurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import {
  cleDansLesDefinitions,
  demandeUneSource,
  nomsDesEtatsASource,
  cleDEtat,
  definitionsDesFiches,
  empecheDAgir,
  nomDEtat,
  profilDEtats,
  raisonsDeSauvegarde,
  sauvegardeSelonEtats,
  situationDAttaque,
  SRD_CONDITION_EFFECTS,
  testSelonEtats,
} from "./etats";
import { empoignadeRompue } from "./lutte";
import { coverageOf } from "./coverage";
import { allieAuContact, conditionVaut } from "./situation";

/**
 * V4-124 — le moteur lit les états sur leur FICHE. Une variante qui change
 * l'effet d'Empoisonné change le jet ; un état maison écrit en briques est
 * joué sans ligne de code ; une fiche sans briques retombe sur le SRD, et le
 * dit.
 */

const sans = (...keys: string[]) => keys.map((key) => ({ key, sourceId: null }));

/** La variante de la table : Empoisonné ne gêne plus l'attaque, mais fait rater les sauvegardes de Constitution. */
const empoisonneMaison: DurableEffect = {
  ...SRD_CONDITION_EFFECTS.poisoned!,
  modifiers: [{ target: "check.con", op: "disadvantage" }],
  rolls: { saves: [{ abilities: ["con"], outcome: "fail" }] },
};

/** Un état maison : Maudit, désavantage aux sauvegardes de Sagesse, et on l'attaque avec l'avantage. */
const maudit: DurableEffect = {
  id: "maudit",
  label: { fr: "Maudit" },
  conditions: [],
  modifiers: [{ target: "save.wis", op: "disadvantage" }],
  rolls: { attacks_against: [{ roll: "advantage", range: "any" }] },
  duration: { unit: "permanent" },
  concentration: false,
  ends_on: [],
  token: null,
};

/** Un état maison qui retire le tour et inclut un état du SRD. */
const fige: DurableEffect = { ...maudit, id: "fige", label: { fr: "Figé" }, modifiers: [], rolls: {}, conditions: ["prone"], restrictions: ["no_action", "no_bonus_action", "no_reaction", "no_movement"] };

describe("V4-124 — les définitions viennent des fiches", () => {
  it("une fiche qui porte ses briques l'emporte sur le SRD", () => {
    const { definitions, replis } = definitionsDesFiches([{ key: "poisoned", effect: empoisonneMaison }]);
    expect(definitions.poisoned).toBe(empoisonneMaison);
    expect(replis).not.toContain("poisoned");
  });

  it("une fiche sans briques retombe sur le SRD, et ce repli est rendu", () => {
    const { definitions, replis } = definitionsDesFiches([{ key: "stunned" }, { key: "poisoned", effect: empoisonneMaison }]);
    expect(definitions.stunned).toBe(SRD_CONDITION_EFFECTS.stunned);
    expect(replis).toContain("stunned");
  });

  it("un état du SRD sans fiche reste joué d'après le SRD, signalé de même", () => {
    const { definitions, replis } = definitionsDesFiches([]);
    expect(Object.keys(definitions).sort()).toEqual(Object.keys(SRD_CONDITION_EFFECTS).sort());
    expect(replis.length).toBe(Object.keys(SRD_CONDITION_EFFECTS).length);
  });

  it("une fiche écrite par son nom français vise le même état", () => {
    const { definitions } = definitionsDesFiches([{ key: "Empoisonné", effect: empoisonneMaison }]);
    expect(definitions.poisoned).toBe(empoisonneMaison);
  });

  it("une fiche maison sans briques n'est que décrite", () => {
    const { definitions, replis } = definitionsDesFiches([{ key: "ivre" }]);
    expect(definitions.ivre).toBeUndefined();
    expect(replis).not.toContain("ivre");
  });
});

describe("V4-124 — une variante change le jet", () => {
  const { definitions } = definitionsDesFiches([{ key: "poisoned", effect: empoisonneMaison }]);

  it("Empoisonné de la variante : plus de désavantage à l'attaque, mais la sauvegarde de Constitution ratée d'office", () => {
    const srd = profilDEtats({ conditions: sans("poisoned") });
    const variante = profilDEtats({ conditions: sans("poisoned"), definitions });
    const cible = profilDEtats({ conditions: [] });
    const attaque = (assaillant: typeof srd) => situationDAttaque({ assaillant, cible, cibleIds: [], auContact: true, jetsPropres: true }).avantage;
    expect(attaque(srd)).toBe("disadvantage");
    expect(attaque(variante)).toBe("normal");
    expect(sauvegardeSelonEtats(srd, "con")).toBeNull();
    expect(sauvegardeSelonEtats(variante, "con")).toBe("fail");
    expect(raisonsDeSauvegarde(variante, "con")).toEqual(["Empoisonné"]);
  });

  it("les tests suivent la fiche : seule la Constitution reste gênée", () => {
    const variante = profilDEtats({ conditions: sans("Empoisonné"), definitions });
    expect(testSelonEtats(variante, { ability: "str" }).avantage).toBe("normal");
    expect(testSelonEtats(variante, { ability: "con" })).toEqual({ avantage: "disadvantage", raisons: ["Empoisonné"] });
  });
});

describe("V4-124 — un état maison est joué depuis sa fiche", () => {
  const { definitions } = definitionsDesFiches([{ key: "maudit", effect: maudit }, { key: "fige", effect: fige }]);

  it("posé par son nom ou par sa clé, c'est le même état", () => {
    expect(cleDansLesDefinitions("Maudit", definitions)).toBe("maudit");
    expect(cleDansLesDefinitions("maudit", definitions)).toBe("maudit");
    expect(cleDansLesDefinitions("Empoisonné", definitions)).toBe("poisoned");
    expect(cleDEtat("Maudit")).toBe("Maudit");
    expect(nomDEtat("maudit", definitions)).toBe("Maudit");
  });

  it("ses jets : sauvegarde de Sagesse au désavantage, attaques contre lui à l'avantage, nommé dans le journal", () => {
    const profil = profilDEtats({ conditions: sans("Maudit"), definitions });
    expect(profil.etats).toEqual(["maudit"]);
    expect(sauvegardeSelonEtats(profil, "wis")).toBe("disadvantage");
    const s = situationDAttaque({ assaillant: profilDEtats({ conditions: [], definitions }), cible: profil, cibleIds: [], auContact: false, jetsPropres: true });
    expect(s.avantage).toBe("advantage");
    expect(s.raisons).toEqual(["états de la cible (Maudit)"]);
  });

  it("ses restrictions et ses états inclus : Figé retire le tour, met à terre, rompt une empoignade", () => {
    const profil = profilDEtats({ conditions: sans("Figé"), definitions });
    expect(profil.etats).toEqual(["fige", "prone"]);
    expect(empecheDAgir(["Figé"], [], definitions)).toBe("figé");
    expect(empecheDAgir(["Figé"])).toBeNull();
    expect(empoignadeRompue({ sourcePv: 5, sourceEtats: ["fige"], auContact: true, definitions })).toBe(true);
    expect(empoignadeRompue({ sourcePv: 5, sourceEtats: ["fige"], auContact: true })).toBe(false);
  });

  it("la couverture compte jouable un état maison écrit en briques", () => {
    expect(coverageOf({ category: "condition", key: "maudit", briques: true }).state).toBe("playable");
    expect(coverageOf({ category: "condition", key: "ivre" }).state).toBe("unevaluated");
  });
});

describe("V4-124 (suite) — les limites comblées", () => {
  it("un état du SRD désactivé par la variante n'est plus joué, pas même d'après le SRD", () => {
    const { definitions, replis } = definitionsDesFiches([], ["prone"]);
    expect(definitions.prone).toBeUndefined();
    expect(replis).not.toContain("prone");
    const cible = profilDEtats({ conditions: sans("prone"), definitions });
    expect(cible.attaquesContre).toEqual([]);
  });

  it("« par qui ? » : un état maison lié à sa source le demande, par sa clé ou son nom", () => {
    const lie: DurableEffect = { ...maudit, id: "envoute", label: { fr: "Envoûté" }, source_link: { no_harm: true } };
    const { definitions } = definitionsDesFiches([{ key: "envoute", effect: lie }]);
    expect(demandeUneSource("Envoûté", definitions)).toBe(true);
    expect(demandeUneSource("Envoûté")).toBe(false);
    expect(demandeUneSource("Charmé", definitions)).toBe(true);
    expect(demandeUneSource("Empoisonné", definitions)).toBe(false);
    expect(nomsDesEtatsASource(definitions)).toEqual(expect.arrayContaining(["Envoûté", "Charmé", "Effrayé", "Empoigné"]));
  });

  it("les modificateurs en situation lisent les états inclus sur la fiche (Figé inclut À terre)", () => {
    const { definitions } = definitionsDesFiches([{ key: "fige", effect: fige }]);
    const aTerre = { op: "has_condition" as const, who: "target" as const, key: "prone" };
    expect(conditionVaut(aTerre, { situations: [], cible: ["Figé"], definitions })).toBe(true);
    expect(conditionVaut(aTerre, { situations: [], cible: ["Figé"] })).toBe(false);
    // Un allié Étourdi (qui inclut Neutralisé) n'aide pas.
    expect(allieAuContact({ x: 0, y: 0 }, [{ pos: { x: 1, y: 0 }, conditions: ["Étourdi"] }], definitions)).toBe(false);
  });
});
