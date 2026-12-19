import { describe, expect, it } from "vitest";
import { characterSheet, resolveChoiceTargets, rollBonus, type CharacterBuild, type ResolvedRuleset } from "./sheet";
import { effectsForSaveOutcome } from "./saveRequest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { planActivation } from "./activation";
import { runEffectList } from "./effectList";
import { appliquerLEpuisement, malusDEpuisement, niveauApresReposLong, niveauFatal } from "./epuisement";
import { definitionsDesFiches, SRD_CONDITION_EFFECTS } from "./etats";
import { zDurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";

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

const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;

describe("H7 — changer de taille pour une durée (Forme de géant)", () => {
  const bloc = zActivationBlockData.parse(PLAYABLE["large-form"]!.activation);
  const activer = (level: number) =>
    planActivation({
      actorId: "pj", resources: [{ key: "large-form", max: 1 }], used: {}, budget: null, currentTurn: "pj", round: 1, locale: "fr",
      block: bloc, activationId: "large-form", targetIds: ["pj"],
      ctx: { actors: { pj: { conditions: [], features: [], numbers: { level, proficiency: 3 } } } },
      rng: { nextInt: () => 0 },
    });

  it("refusée avant le niveau 5 ; au niveau 5, l'effet de 10 minutes est posé", () => {
    expect(activer(4)).toMatchObject({ ok: false, reason: "requires_not_met" });
    const r = activer(5);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.applied[0]).toMatchObject({ effectId: "large-form", bearer: "pj", concentration: false });
  });

  it("tant qu'il dure, la fiche passe à la taille G, gagne 10 pieds et l'Avantage aux tests de Force", () => {
    const def = bloc.durable_effects!.find((d) => d.id === "large-form")!;
    const sansEffet = ficheAvec([]);
    const build: CharacterBuild = { species: "goliath", classes: [{ key: "fighter", level: 5 }], abilities: { assigned: { str: 16, dex: 12, con: 14, int: 10, wis: 13, cha: 8 } }, featureKeys: [] };
    const fiche = characterSheet(build, { classes: { fighter: GUERRIER }, features: {} }, [], [
      { key: "large-form", label: "Forme de géant", modifiers: def.modifiers.map((m) => ({ ...m, value: typeof m.value === "number" ? m.value : undefined, layer: 7 as const, source: "effect:large-form", label: "Forme de géant" })) },
    ]);
    expect(sansEffet.size.value).toBe("medium");
    expect(fiche.size.value).toBe("large");
    expect(fiche.speed.value).toBe(sansEffet.speed.value + 10);
    expect(fiche.abilityChecks.str.rollState).toBe("advantage");
  });
});

describe("Une fiche maison reprend H4 et H9 avec d'autres valeurs", () => {
  it("H4 : une réserve de 10 PV (et non 5 × niveau), au plus la moitié du maximum, répartie dans l'ordre", () => {
    const r = runEffectList({
      effects: [{ action: "heal", who: "target", amount: { op: "num", value: 10 }, up_to_half: true, pool: true }],
      durableEffects: [],
      actorId: "soigneur",
      targetIds: ["a", "b"],
      ctx: {
        actors: {
          soigneur: { conditions: [], features: [], numbers: {} },
          a: { conditions: [], features: [], numbers: { "hp.current": 2, "hp.max": 12 } },
          b: { conditions: [], features: [], numbers: { "hp.current": 1, "hp.max": 20 } },
        },
      },
      originId: "souffle-de-vie",
      currentTurn: null,
      round: null,
      rng: { nextInt: () => 0 },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // « a » monte à 6 (la moitié de 12) : 4 PV ; « b » reçoit le reste, 6 PV (1 → 7, sous 10).
    expect(r.effects.filter((e) => e.action === "heal").map((e) => (e.action === "heal" ? [e.who, e.amount] : null))).toEqual([["a", 4], ["b", 6]]);
  });

  it("H9 : une variante de l'Épuisement (−1 par niveau, −10 pieds, mort au 4e, deux niveaux par repos long) se lit sur sa fiche et se joue", () => {
    const fiche = zDurableEffect.parse({
      id: "exhaustion", label: { fr: "Épuisement (variante)" }, conditions: [], modifiers: [],
      duration: { unit: "permanent" }, concentration: false, ends_on: [], token: null,
      levels: { max: 4, d20_penalty: 1, speed_ft: 10, fatal: 4, long_rest_loss: 2 },
    });
    const echelle = definitionsDesFiches([{ key: "exhaustion", effect: fiche }]).definitions.exhaustion!.levels!;
    expect(malusDEpuisement(3, echelle)).toBe(-3);
    expect(malusDEpuisement(6, echelle)).toBe(-4); // borné à son maximum
    expect(niveauApresReposLong(3, echelle)).toBe(1);
    expect(niveauFatal(3, echelle)).toBe(false);
    expect(niveauFatal(4, echelle)).toBe(true);
    const base = ficheAvec([]);
    const epuisee = appliquerLEpuisement(base, 2, echelle);
    expect(epuisee.savingThrows.wis.mod).toBe(base.savingThrows.wis.mod - 2);
    expect(epuisee.speed.value).toBe(base.speed.value - 20);
    // Sans variante, le glossaire 2024.
    expect(malusDEpuisement(3)).toBe(-6);
    expect(SRD_CONDITION_EFFECTS.exhaustion!.levels!.fatal).toBe(6);
    expect(() => zDurableEffect.parse({ ...fiche, levels: { max: 3, d20_penalty: 1, speed_ft: 5, fatal: 5, long_rest_loss: 1 } })).toThrow();
  });
});
