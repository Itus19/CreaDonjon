import { describe, expect, it } from "vitest";
import { characterSheet, resolveChoiceTargets, rollBonus, type CharacterBuild, type ResolvedRuleset } from "./sheet";
import { effectsForSaveOutcome } from "./saveRequest";

/**
 * V4-118 — les briques étroites du groupe H (`docs/briques-de-regles.md` §7) :
 * chacune est une donnée que le moteur joue, et qu'une règle maison reprend
 * avec d'autres valeurs. Les fiches de ce fichier sont des fiches maison de
 * test (aucune règle personnelle de l'auteur n'est nommée dans Git).
 */

const GUERRIER = { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: ["str", "con"] as const };

function ficheAvec(modifiers: ResolvedRuleset["features"][string]["modifiers"], choices?: CharacterBuild["choices"]) {
  const build: CharacterBuild = {
    ...(choices ? { choices } : {}),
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

const mod = (target: string, value = 1) => ({ target, op: (target.startsWith("damage") ? "add" : "set") as "set" | "add", value, layer: 7 as const, source: "feat:regle-maison", label: "Règle maison" });

describe("H2 — les dégâts d'un sort nommé (`damage.spell.key.<clé>`)", () => {
  it("le bonus ne vaut que pour le sort nommé", () => {
    const fiche = ficheAvec([mod("damage.spell.key.fire-bolt", 3)]);
    expect(rollBonus(fiche, { roll: "damage", kind: "spell", spellKey: "fire-bolt" }).value).toBe(3);
    expect(rollBonus(fiche, { roll: "damage", kind: "spell", spellKey: "ray-of-frost" }).value).toBe(0);
    expect(rollBonus(fiche, { roll: "damage", kind: "spell" }).value).toBe(0);
  });

  it("le sort désigné par un choix, à chaque prise (Décharge déchirante : la manifestation prise deux fois)", () => {
    const choix = {
      "warlock-eldritch-invocations.i2.eldritch-invocation-agonizing-blast.cantrip": ["eldritch-blast"],
      "warlock-eldritch-invocations.i4.eldritch-invocation-agonizing-blast.cantrip": ["chill-touch"],
    };
    expect(resolveChoiceTargets("damage.spell.key.{choice:*.eldritch-invocation-agonizing-blast.cantrip}", choix)).toEqual(["damage.spell.key.eldritch-blast", "damage.spell.key.chill-touch"]);
    expect(resolveChoiceTargets("damage.spell.key.{choice:*.autre.cantrip}", choix)).toEqual([]);
    expect(resolveChoiceTargets("damage", choix)).toEqual(["damage"]);
    // La valeur en formule : le modificateur de Sagesse (13 : +1), comme le Charisme de la manifestation.
    const { value: _v, ...sansValeur } = mod("damage.spell.key.{choice:*.eldritch-invocation-agonizing-blast.cantrip}");
    void _v;
    const fiche = ficheAvec([{ ...sansValeur, formula: { op: "ref", name: "ability.wis" } }], choix);
    expect(rollBonus(fiche, { roll: "damage", kind: "spell", spellKey: "eldritch-blast" }).value).toBe(1);
    expect(rollBonus(fiche, { roll: "damage", kind: "spell", spellKey: "chill-touch" }).value).toBe(1);
    expect(rollBonus(fiche, { roll: "damage", kind: "spell", spellKey: "fire-bolt" }).value).toBe(0);
  });
});

describe("H3 — échanger son Initiative (`initiative.swap`)", () => {
  it("un drapeau de la fiche, posé par une règle", () => {
    expect(ficheAvec([mod("initiative.swap")]).initiativeSwap).toBe(true);
    expect(ficheAvec([]).initiativeSwap).toBe(false);
  });
});

describe("H5 — la moitié des dégâts d'un sort raté ou réussi par la cible (`spell_miss.half_damage`)", () => {
  it("sorts mineurs seulement (Sort mineur appuyé), ou tous les sorts (une règle maison)", () => {
    expect(ficheAvec([mod("spell_miss.half_damage.cantrip")]).halfDamageOnSpellMiss).toBe("cantrip");
    expect(ficheAvec([mod("spell_miss.half_damage")]).halfDamageOnSpellMiss).toBe("all");
    expect(ficheAvec([mod("spell_miss.half_damage.cantrip"), mod("spell_miss.half_damage")]).halfDamageOnSpellMiss).toBe("all");
    expect(ficheAvec([]).halfDamageOnSpellMiss).toBe("none");
  });
});
