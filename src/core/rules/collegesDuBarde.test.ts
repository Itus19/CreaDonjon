import { describe, expect, it } from "vitest";
import { characterSheet, type CharacterBuild, type ResolvedFeature, type ResolvedRuleset } from "./sheet";
import { applyPatches } from "./patches";
import { activationUnlocked, grantedActivations, instantiateDurableEffect } from "./durableEffects";
import type { DurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import { parseFormula } from "../formula/parser";
import { frappeAvecArmeNaturelle } from "./armesNaturelles";
import { PROPRIETE_MAINS_NUES } from "./moine";
import { esquiveDesModificateurs } from "./roublard";
import { porteUneAura } from "./auras";
import { attaqueEnBonusApresUnSort, coutDuSortMineur, frappeAgileJouee, frappeAgileOfferte, ONCE_FRAPPE_AGILE, ONCE_SORT_D_ACTION, ouvreUneFrappeAgile } from "./collegesDuBarde";

// V4-197 — les collèges du barde du Manuel. Données inventées : aucune règle hors SRD dans le dépôt
// (specs/ruleset-personnel.md §3.4) ; seules les clés de modificateur que le moteur lit y figurent.

const BARD = { key: "bard", label: "Barde", hitDie: 8, savingThrowProficiencies: ["dex", "cha"] as const };
const build = (level: number, featureKeys: string[]): CharacterBuild => ({
  species: "human",
  classes: [{ key: "bard", level }],
  abilities: { assigned: { str: 10, dex: 16, con: 12, int: 10, wis: 10, cha: 14 } },
  featureKeys,
});
const SANS_ARMURE = { armor: ["none" as const], shield: false };

describe("V4-197 — un barde danseur sans armure", () => {
  const pirouettes = {
    key: "pirouettes",
    label: "Pirouettes",
    source: "subclass:danse",
    modifiers: [
      { target: "ac.unarmored_no_shield", op: "set" as const, formula: parseFormula("10 + {ability.dex} + {ability.cha}"), layer: 4 as const, source: "subclass:danse", label: "Défense sans armure" },
      { target: "unarmed_strike.bludgeoning", op: "set" as const, formula: parseFormula("min(12, 6 + 2 * floor({class.level} / 5))"), when: SANS_ARMURE, layer: 7 as const, source: "subclass:danse", label: "Dégâts bardiques" },
    ],
  };
  const ruleset: ResolvedRuleset = { classes: { bard: BARD }, features: { pirouettes } };

  it("CA de base 10 + Dex + Cha, et la frappe à mains nues prend le dé d'Inspiration bardique, par la Dextérité", () => {
    const fiche = characterSheet(build(5, ["pirouettes"]), ruleset, [], []);
    expect(fiche.ac.value).toBe(15);
    expect(fiche.armeNaturelle).toEqual({ faces: 8, damageType: "bludgeoning", label: "Dégâts bardiques", finesse: true });
    expect(characterSheet(build(3, ["pirouettes"]), ruleset, [], []).armeNaturelle?.faces).toBe(6);
  });

  it("la frappe bardique est une arme de finesse, jamais par le Charisme d'incantation", () => {
    const arme = frappeAvecArmeNaturelle({ faces: 8, damageType: "bludgeoning", finesse: true }, "cha");
    expect(arme.properties).toEqual([PROPRIETE_MAINS_NUES, "finesse"]);
    expect(arme.damageDice).toBe("1d8");
    // Modification d'apparence garde la caractéristique d'incantation.
    expect(frappeAvecArmeNaturelle({ faces: 6, damageType: "slashing" }, "cha").properties).not.toContain("finesse");
  });
});

describe("V4-197 — le barde vaillant : un sort mineur à la place d'une attaque", () => {
  const attaque = {
    key: "attaque",
    label: "Attaque supplémentaire",
    source: "subclass:vaillance",
    modifiers: [
      { target: "attacks_per_action", op: "set" as const, value: 2, layer: 7 as const, source: "subclass:vaillance", label: "Attaque supplémentaire" },
      { target: "attack_action.cantrip", op: "set" as const, value: 1, layer: 7 as const, source: "subclass:vaillance", label: "Attaque supplémentaire" },
    ],
  };
  const ruleset: ResolvedRuleset = { classes: { bard: BARD }, features: { attaque } };

  it("la fiche le dit, et le sort mineur se paie comme une attaque de l'action Attaque", () => {
    const fiche = characterSheet(build(6, ["attaque"]), ruleset, [], []);
    expect(fiche.attacksPerAction).toBe(2);
    expect(fiche.cantripInAttack).toBe(true);
    expect(characterSheet(build(6, []), ruleset, [], []).cantripInAttack).toBeUndefined();
    expect(coutDuSortMineur({ cantripInAttack: true }, { cantrip: true, cost: "action" })).toBe("attack");
    expect(coutDuSortMineur({ cantripInAttack: true }, { cantrip: false, cost: "action" })).toBe("action");
    expect(coutDuSortMineur({ cantripInAttack: true }, { cantrip: true, cost: "bonus" })).toBe("bonus");
    expect(coutDuSortMineur({}, { cantrip: true, cost: "action" })).toBe("action");
  });
});

describe("V4-197 — Magie de guerre : une attaque d'arme en action Bonus après un sort d'une action", () => {
  const sansAction = { at: "2:0", action: 0, bonus: 1, attacks: 0, extraNotMagic: 0 };
  const apresSort = { [ONCE_SORT_D_ACTION]: "2:0" };
  it("seulement après un sort d'une action ce tour, l'action prise, l'action Bonus libre", () => {
    expect(attaqueEnBonusApresUnSort(sansAction, apresSort, "2:0")).toBe(true);
    expect(attaqueEnBonusApresUnSort(sansAction, { [ONCE_SORT_D_ACTION]: "1:0" }, "2:0")).toBe(false);
    expect(attaqueEnBonusApresUnSort({ ...sansAction, attacks: 1 }, apresSort, "2:0")).toBe(false);
    expect(attaqueEnBonusApresUnSort({ ...sansAction, action: 1 }, apresSort, "2:0")).toBe(false);
    expect(attaqueEnBonusApresUnSort({ ...sansAction, bonus: 0 }, apresSort, "2:0")).toBe(false);
  });
});

describe("V4-197 — Inspiration martiale : le dé du barde vaillant accorde aussi dégâts et CA", () => {
  const de: DurableEffect = {
    id: "bardic-inspiration-die",
    label: { fr: "Dé d'Inspiration" },
    conditions: [],
    modifiers: [],
    duration: { unit: "hour", amount: 1 },
    concentration: false,
    ends_on: [],
    token: { uses: 1, grants: "bardic-inspiration-roll" },
  };
  const inspiration: ResolvedFeature = { key: "inspiration", label: "Inspiration bardique", source: "class:bard", modifiers: [], activation: { activations: [], durable_effects: [de] } };
  const vaillance: ResolvedFeature = {
    key: "vaillance",
    label: "Inspiration martiale",
    source: "subclass:vaillance",
    modifiers: [],
    patches: [{ rule: "inspiration", field: "durable_effect.bardic-inspiration-die.token_grants", value: { append: [{ rule: "vaillance", activation: "degats" }, { rule: "vaillance", activation: "defense" }] } }],
    activation: {
      activations: [
        { id: "degats", label: { fr: "Dégâts" }, cost: { action: "none", resources: [] }, targets: { kind: "self" }, effects: [], variants: null, token_only: true },
        { id: "defense", label: { fr: "Défense" }, cost: { action: "reaction", resources: [] }, targets: { kind: "self" }, effects: [], variants: null, token_only: true },
      ],
      durable_effects: [],
    },
  };

  it("la retouche ajoute les activations au jeton ; le porteur les reçoit, avec les valeurs du dé", () => {
    const [retouchee] = applyPatches([inspiration, vaillance]);
    const pose = instantiateDurableEffect(retouchee!.activation!.durable_effects[0]!, { bearer: "allie", source: "barde", activationId: "bardic-inspiration", round: 1, currentTurn: null, tokenValues: { die: 8 } });
    const posee = { ...pose, ruleKey: "inspiration" };
    expect(grantedActivations([posee], "allie").map((g) => `${g.ruleKey}/${g.activationId}`)).toEqual(["inspiration/bardic-inspiration-roll", "vaillance/degats", "vaillance/defense"]);
    expect(grantedActivations([posee], "allie")[1]!.values).toEqual({ die: 8 });
    // Le barde lui-même ne joue pas les activations réservées au jeton ; le porteur du jeton, si.
    expect(activationUnlocked(vaillance.activation!, "degats", [], "vaillance")).toBe(false);
    expect(activationUnlocked(vaillance.activation!, "degats", [posee], "vaillance")).toBe(true);
    // Sans la retouche (un barde d'un autre collège), le jeton n'accorde que le jet raté.
    expect(instantiateDurableEffect(de, { bearer: "allie", source: "barde", activationId: "x", round: 1, currentTurn: null }).tokenGrantsAlso).toBeUndefined();
  });
});

describe("V4-197 — Frappes agiles : une frappe à mains nues offerte avec l'Inspiration dépensée", () => {
  it("ouverte par l'action ou l'action Bonus qui dépense une Inspiration, jamais par une réaction", () => {
    const spend = [{ key: "bardic-inspiration", amount: 1 }];
    expect(ouvreUneFrappeAgile({ agileStrikes: true }, { cost: "bonus", spend })).toBe(true);
    expect(ouvreUneFrappeAgile({ agileStrikes: true }, { cost: "reaction", spend })).toBe(false);
    expect(ouvreUneFrappeAgile({ agileStrikes: true }, { cost: "bonus", spend: [{ key: "ki", amount: 1 }] })).toBe(false);
    expect(ouvreUneFrappeAgile({}, { cost: "bonus", spend })).toBe(false);
  });

  it("une frappe offerte ce tour, une seule", () => {
    const once = { [ONCE_FRAPPE_AGILE]: "3:1" };
    expect(frappeAgileOfferte(once, "3:1")).toBe(true);
    expect(frappeAgileOfferte(once, "4:1")).toBe(false);
    const apres = frappeAgileJouee(once, "3:1");
    expect(frappeAgileOfferte(apres, "3:1")).toBe(false);
  });

  it("la fiche porte le drapeau", () => {
    const frappes = {
      key: "frappes",
      label: "Frappes agiles",
      source: "subclass:danse",
      modifiers: [{ target: "unarmed_strike.after_bardic_inspiration", op: "set" as const, value: 1, layer: 7 as const, source: "subclass:danse", label: "Frappes agiles" }],
    };
    expect(characterSheet(build(3, ["frappes"]), { classes: { bard: BARD }, features: { frappes } }, [], []).agileStrikes).toBe(true);
  });
});

describe("V4-197 — Esquive cavalière partagée par l'aura", () => {
  it("lit les caractéristiques d'Esquive totale des modificateurs reçus", () => {
    expect(esquiveDesModificateurs([{ target: "evasion.dex", op: "set", value: 1 }])).toEqual(["dex"]);
    expect(esquiveDesModificateurs([{ target: "evasion", op: "set", value: 1 }, { target: "evasion.wis", op: "set", value: 1 }])).toEqual(["dex", "wis"]);
    expect(esquiveDesModificateurs([{ target: "evasion.dex", op: "set", value: 0 }, { target: "speed", op: "add", value: 10 }])).toEqual([]);
  });
  it("une fiche de barde de niveau 14 peut porter une aura, pas avant", () => {
    const fiche = (level: number) => ({ classes: [{ class: { kind: "rule", key: "bard" }, level }] });
    expect(porteUneAura(fiche(14))).toBe(true);
    expect(porteUneAura(fiche(13))).toBe(false);
  });
});
