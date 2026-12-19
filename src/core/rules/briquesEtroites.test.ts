import { describe, expect, it } from "vitest";
import { characterSheet, type CharacterBuild, type ResolvedRuleset } from "./sheet";
import { effectsForSaveOutcome } from "./saveRequest";

/**
 * V4-118 — les briques étroites du groupe H (`docs/briques-de-regles.md` §7) :
 * chacune est une donnée que le moteur joue, et qu'une règle maison reprend
 * avec d'autres valeurs. Les fiches de ce fichier sont des fiches maison de
 * test (aucune règle personnelle de l'auteur n'est nommée dans Git).
 */

const GUERRIER = { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: ["str", "con"] as const };

function ficheAvec(modifiers: ResolvedRuleset["features"][string]["modifiers"]) {
  const build: CharacterBuild = {
    species: "human",
    classes: [{ key: "fighter", level: 5 }],
    abilities: { assigned: { str: 16, dex: 12, con: 14, int: 10, wis: 13, cha: 8 } },
    featureKeys: ["regle-maison"],
  };
  const ruleset: ResolvedRuleset = {
    classes: { fighter: GUERRIER },
    features: { "regle-maison": { key: "regle-maison", label: "Règle maison", source: "feat:regle-maison", modifiers } },
  };
  return characterSheet(build, ruleset, [], []);
}

describe("H1 — l'Esquive totale sur une caractéristique au choix", () => {
  it("`evasion` seule vaut la Dextérité (le SRD) ; `evasion.wis` une règle maison de Sagesse", () => {
    const srd = ficheAvec([{ target: "evasion", op: "set", value: 1, layer: 7, source: "feat:regle-maison", label: "Esquive" }]);
    expect(srd.evasion).toBe(true);
    expect(srd.evasionAbilities).toEqual(["dex"]);
    const maison = ficheAvec([{ target: "evasion.wis", op: "set", value: 1, layer: 7, source: "feat:regle-maison", label: "Esprit insaisissable" }]);
    expect(maison.evasion).toBe(false);
    expect(maison.evasionAbilities).toEqual(["wis"]);
    expect(ficheAvec([]).evasionAbilities).toEqual([]);
  });

  it("une sauvegarde de Sagesse pour moitié demandée à la table : rien sur une réussite", () => {
    const cri = { on_fail: { damage: 20, damage_type: "psychic", conditions: [] }, on_success: { damage: 10, damage_type: "psychic", conditions: [] } };
    const derobade = { ability: "wis", evasion: ["wis"], conditions: [] };
    expect(effectsForSaveOutcome(cri, true, "pj", derobade)).toEqual([]);
    expect(effectsForSaveOutcome(cri, false, "pj", derobade)).toEqual([{ action: "deal_damage", who: "pj", amount: 10, damage_type: "psychic" }]);
    expect(effectsForSaveOutcome(cri, true, "pj", { ...derobade, ability: "dex" })).toEqual([{ action: "deal_damage", who: "pj", amount: 10, damage_type: "psychic" }]);
  });
});
