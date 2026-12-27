import { describe, expect, it } from "vitest";
import { characterSheet, resolveChoiceTargets, rollBonus, type CharacterBuild, type ResolvedRuleset } from "./sheet";
import { effectsForSaveOutcome } from "./saveRequest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { planActivation } from "./activation";
import { partsPermises, runEffectList, type Repartition } from "./effectList";
import { appliquerLEpuisement, malusDEpuisement, mortParEpuisement, niveauApresReposLong, niveauFatal } from "./epuisement";
import { definitionsDesFiches, SRD_CONDITION_EFFECTS } from "./etats";
import { zDurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { abriApresLesRegles } from "./abri";
import { lignesQuiSeSeparent, refusDeSeSeparer, tenirUnObjetMaudit } from "./maledictions";
import { tirerSansRemise } from "./tableTiree";
import { aRetirerSousLePlafond, effectFromRow, effectToRow, ligneFabriquee, sansLesLignesFabriquees, type ActiveDurableEffect } from "./durableEffects";
import { tiragesDesTables, zEffect } from "./triggers";
import { zInventoryItem } from "../schemas/blocks/inventory";
import { zTrapInstance } from "../schemas/blocks/traps";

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

  it("V4-197 : une réserve de 100 PV, jamais plus que ce qui manque à chacune ; le reste va aux suivantes", () => {
    const r = runEffectList({
      effects: [{ action: "heal", who: "target", amount: { op: "num", value: 100 }, up_to_missing: true, pool: true }],
      durableEffects: [],
      actorId: "soigneur",
      targetIds: ["a", "b", "c"],
      ctx: {
        actors: {
          soigneur: { conditions: [], features: [], numbers: {} },
          a: { conditions: [], features: [], numbers: { "hp.current": 2, "hp.max": 30 } },
          b: { conditions: [], features: [], numbers: { "hp.current": 10, "hp.max": 90 } },
          c: { conditions: [], features: [], numbers: { "hp.current": 1, "hp.max": 20 } },
        },
      },
      originId: "cavalcade",
      currentTurn: null,
      round: null,
      rng: { nextInt: () => 0 },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // « a » : 28 ; « b » : 72 sur les 80 qui manquent (la réserve est vide) ; « c » : rien.
    expect(r.effects.filter((e) => e.action === "heal").map((e) => (e.action === "heal" ? [e.who, e.amount] : null))).toEqual([["a", 28], ["b", 72], ["c", 0]]);
  });

  it("V4-197 : le même soin, partagé selon les parts choisies, chacune plafonnée au manque ; sans parts, dans l'ordre", () => {
    const base = {
      effects: [{ action: "heal" as const, who: "target", amount: { op: "num" as const, value: 100 }, up_to_missing: true as const, pool: true as const, split: true as const, chosen: true as const }],
      durableEffects: [],
      actorId: "soigneur",
      targetIds: ["a", "b"],
      ctx: {
        actors: {
          soigneur: { conditions: [], features: [], numbers: {} },
          a: { conditions: [], features: [], numbers: { "hp.current": 2, "hp.max": 30 } },
          b: { conditions: [], features: [], numbers: { "hp.current": 10, "hp.max": 90 } },
        },
      },
      originId: "cavalcade",
      currentTurn: null,
      round: null,
      rng: { nextInt: () => 0 },
    };
    const soins = (r: ReturnType<typeof runEffectList>) => (r.ok ? r.effects.map((e) => (e.action === "heal" ? [e.who, e.amount] : null)) : null);
    const choisi = runEffectList({ ...base, partage: { total: 100, parts: { a: 50, b: 50 } } });
    expect(soins(choisi)).toEqual([["a", 28], ["b", 50]]);
    const dOffice = runEffectList(base);
    expect(soins(dOffice)).toEqual([["a", 28], ["b", 72]]);
    expect(dOffice.ok && dOffice.totalPartage).toBe(100);
  });

  it("V4-197 : un drain rend à qui agit la somme des dégâts infligés à chaque cible", () => {
    const r = runEffectList({
      effects: [{ action: "deal_damage", who: "target", amount: { op: "num", value: 4 }, damage_type: "necrotic", drain: true }],
      durableEffects: [],
      actorId: "lanceur",
      targetIds: ["a", "b"],
      ctx: { actors: { lanceur: { conditions: [], features: [], numbers: {} }, a: { conditions: [], features: [], numbers: {} }, b: { conditions: [], features: [], numbers: {} } } },
      originId: "drain",
      currentTurn: null,
      round: null,
      rng: { nextInt: () => 0 },
    });
    expect(r.ok && r.effects.filter((e) => e.action === "heal").map((e) => (e.action === "heal" ? [e.who, e.amount] : null))).toEqual([["lanceur", 4], ["lanceur", 4]]);
  });

  it("V4-197 : un jeton dont les usages se figent à la pose (autant de dés que de points dépensés)", () => {
    const def = zDurableEffect.parse({
      id: "rempart",
      label: { fr: "Rempart" },
      conditions: [],
      modifiers: [],
      duration: { unit: "until_rest", rest: "long" },
      concentration: false,
      ends_on: [],
      token: { uses: 1, uses_formula: { op: "ref", name: "amount" }, grants: "rempart-de" },
    });
    const r = runEffectList({
      effects: [{ action: "apply_effect", who: "target", effect: "rempart" }],
      durableEffects: [def],
      actorId: "lanceur",
      targetIds: ["a"],
      ctx: { actors: { lanceur: { conditions: [], features: [], numbers: { amount: 3 } }, a: { conditions: [], features: [], numbers: {} } } },
      originId: "rempart",
      currentTurn: null,
      round: null,
      rng: { nextInt: () => 0 },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.applied.map((e) => e.tokenUsesLeft)).toEqual([3]);
  });

  const ctxDegats = {
    actors: {
      lanceur: { conditions: [], features: [], numbers: { "spell.mod": 3 } },
      a: { conditions: [], features: [], numbers: {} },
      b: { conditions: [], features: [], numbers: {} },
      c: { conditions: [], features: [], numbers: {} },
    },
  };
  const degatsRepartis = (who: string, amount: unknown) => [who, amount];
  const tirerDegats = (extra: { max_per_target?: { op: "num"; value: number } }, repartition?: Repartition, targetIds = ["a", "b", "c"]) => {
    const r = runEffectList({
      effects: [{ action: "deal_damage", who: "target", amount: { op: "num", value: 10 }, damage_type: "fire", pool: true, ...extra }],
      durableEffects: [],
      actorId: "lanceur",
      targetIds,
      ctx: ctxDegats,
      originId: "gerbe",
      currentTurn: null,
      round: null,
      rng: { nextInt: () => 0 },
      ...(repartition ? { repartition } : {}),
    });
    if (!r.ok) throw new Error(r.reason);
    return r.effects.filter((e) => e.action === "deal_damage").map((e) => (e.action === "deal_damage" ? degatsRepartis(e.who, e.amount) : null));
  };

  it("H4 : des dégâts à réserve se lancent une fois et se partagent à parts égales, le reste aux premières cibles", () => {
    expect(tirerDegats({})).toEqual([["a", 4], ["b", 3], ["c", 3]]);
  });

  it("H4 : avec un plafond par cible, chacune prend au plus le plafond, dans l'ordre ; le reste est perdu", () => {
    expect(tirerDegats({ max_per_target: { op: "num", value: 4 } })).toEqual([["a", 4], ["b", 4], ["c", 2]]);
    expect(tirerDegats({ max_per_target: { op: "num", value: 3 } })).toEqual([["a", 3], ["b", 3], ["c", 3]]);
  });

  it("H4 : les parts choisies par le lanceur passent avant, bornées par la réserve et le plafond", () => {
    expect(tirerDegats({}, { parts: { a: 7, b: 1, c: 2 } })).toEqual([["a", 7], ["b", 1], ["c", 2]]);
    expect(tirerDegats({}, { parts: { a: 8, b: 8 } }, ["a", "b"])).toEqual([["a", 8], ["b", 2]]);
    expect(tirerDegats({ max_per_target: { op: "num", value: 5 } }, { parts: { a: 9, c: 3 } })).toEqual([["a", 5], ["b", 0], ["c", 3]]);
  });

  it("H4 : « tout sur » une cible la sert d'abord, les autres se partagent le reste ; « à parts égales » reste sous le plafond", () => {
    expect(tirerDegats({}, { priorite: "b" })).toEqual([["a", 0], ["b", 10], ["c", 0]]);
    expect(tirerDegats({ max_per_target: { op: "num", value: 6 } }, { priorite: "b" })).toEqual([["a", 2], ["b", 6], ["c", 2]]);
    expect(tirerDegats({ max_per_target: { op: "num", value: 3 } }, { egal: true })).toEqual([["a", 3], ["b", 3], ["c", 3]]);
  });

  it("H4 : la réserve lancée revient à l'appelant, et ses parts marquées", () => {
    const r = runEffectList({
      effects: [{ action: "deal_damage", who: "target", amount: { op: "num", value: 9 }, damage_type: "force", pool: true, max_per_target: { op: "num", value: 5 } }],
      durableEffects: [], actorId: "lanceur", targetIds: ["a", "b"], ctx: ctxDegats, originId: "gerbe", currentTurn: null, round: null, rng: { nextInt: () => 0 },
    });
    if (!r.ok) throw new Error(r.reason);
    expect(r.reserve).toEqual({ total: 9, plafond: 5, parts: { a: 5, b: 4 }, damage_type: "force" });
    expect(r.effects.every((e) => e.action !== "deal_damage" || e.pool === true)).toBe(true);
  });

  it("H4 : des parts envoyées par la table sont vérifiées (cibles, entiers, plafond, total)", () => {
    const reserve = { total: 14, plafond: 10 };
    expect(partsPermises(reserve, ["a", "b"], { a: 10, b: 4 })).toBe(true);
    expect(partsPermises(reserve, ["a", "b"], { a: 10, b: 5 })).toBe(false);
    expect(partsPermises(reserve, ["a", "b"], { a: 11 })).toBe(false);
    expect(partsPermises(reserve, ["a", "b"], { z: 1 })).toBe(false);
    expect(partsPermises(reserve, ["a", "b"], { a: 1.5 })).toBe(false);
    expect(partsPermises(reserve, ["a", "b"], { a: -1 })).toBe(false);
  });

  it("H4 : une réserve dans une sauvegarde « pour moitié » : la part d'une cible qui réussit est divisée par deux", () => {
    const dix = { op: "num" as const, value: 10 };
    const r = runEffectList({
      effects: [{ action: "saving_throw", who: "target", ability: "dex", dc: { op: "num", value: 15 },
        on_fail: [{ action: "deal_damage", who: "target", amount: dix, damage_type: "force", pool: true }],
        on_pass: [{ action: "deal_damage", who: "target", amount: { op: "floor", args: [{ op: "div", args: [dix, { op: "num", value: 2 }] }] }, damage_type: "force", pool: true }] }],
      durableEffects: [], actorId: "lanceur", targetIds: ["a", "b"],
      ctx: { actors: { ...ctxDegats.actors, a: { conditions: [], features: [], numbers: {}, saveOutcomes: { dex: "fail" } }, b: { conditions: [], features: [], numbers: { "save.dex": 30 } } } },
      originId: "gerbe", currentTurn: null, round: null, rng: { nextInt: () => 9 },
    });
    if (!r.ok) throw new Error(r.reason);
    expect(r.reserve).toMatchObject({ total: 10, parts: { a: 5, b: 5 } });
    expect(r.effects.filter((e) => e.action === "deal_damage").map((e) => (e.action === "deal_damage" ? [e.who, e.amount] : null))).toEqual([["a", 5], ["b", 2]]);
  });

  it("H4 : le schéma refuse un plafond sans réserve", () => {
    expect(zEffect.safeParse({ action: "deal_damage", who: "target", amount: { op: "num", value: 4 }, max_per_target: { op: "num", value: 2 } }).success).toBe(false);
    expect(zEffect.safeParse({ action: "deal_damage", who: "target", amount: { op: "num", value: 4 }, pool: true, max_per_target: { op: "num", value: 2 } }).success).toBe(true);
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

describe("H10 — ignorer l'abri d'une cible (`cover.ignore`)", () => {
  const drapeau = (target: string) => ({ target, op: "set" as const, value: 1, layer: 7 as const, source: "feat:regle-maison", label: "Règle maison" });

  it("le drapeau va sur la fiche ; sans lui, rien", () => {
    expect(ficheAvec([]).ignoredCover).toBeUndefined();
    expect(ficheAvec([drapeau("cover.ignore.ranged_weapon")]).ignoredCover).toEqual(["ranged_weapon"]);
    expect(ficheAvec([drapeau("cover.ignore"), drapeau("cover.ignore.spell_attack")]).ignoredCover).toEqual(["all", "spell_attack"]);
  });

  it("l'abri partiel et important tombent pour l'attaque visée ; l'abri total reste ; les autres attaques le gardent", () => {
    expect(abriApresLesRegles(5, ["ranged_weapon"], "ranged_weapon")).toBe(0);
    expect(abriApresLesRegles(2, ["ranged_weapon"], "melee_weapon")).toBe(2);
    expect(abriApresLesRegles(2, ["spell_attack"], "spell_attack")).toBe(0);
    expect(abriApresLesRegles(null, ["all"], "spell_attack")).toBeNull();
    expect(abriApresLesRegles(5, undefined, "ranged_weapon")).toBe(5);
    expect(abriApresLesRegles(5, ["all"], "melee_weapon")).toBe(0);
  });

  it("le drapeau ne se confond pas avec l'abri reçu d'une règle (`cover`)", () => {
    expect(ficheAvec([drapeau("cover.ignore")]).cover).toBe(0);
  });
});

describe("H12 — un objet dont on ne peut se séparer (restriction `keep_item`)", () => {
  const effet = (p: Partial<ActiveDurableEffect>): ActiveDurableEffect => ({
    instanceId: "e1", effectId: "x", activationId: "x", label: "Lame jalouse", bearer: "pj", source: "pj", conditions: [], modifiers: [],
    concentration: false, endsOn: [], remainingRounds: null, untilTurnEnd: null, untilRest: false, tokenGrants: null, tokenUsesLeft: 0, startedRound: null, ...p,
  });

  it("l'objet nommé par l'effet (sa malédiction, ou sa source `item:`) est retenu ; un autre ne l'est pas", () => {
    const parMalediction = effet({ restrictions: ["keep_item"], malediction: { objet: "lame" } });
    const parSource = effet({ restrictions: ["keep_item"], source: "item:anneau" });
    expect(refusDeSeSeparer("lame", [parMalediction])).toBe(parMalediction);
    expect(refusDeSeSeparer("anneau", [parSource])).toBe(parSource);
    expect(refusDeSeSeparer("dague", [parMalediction, parSource])).toBeNull();
    expect(refusDeSeSeparer("lame", [effet({ malediction: { objet: "lame" } })])).toBeNull();
  });

  it("une ligne qui sort du sac ou qu'on ôte se sépare ; une ligne qui reste portée, non", () => {
    const avant = [{ id: "lame", equipped: true }, { id: "corde" }, { id: "bouclier", equipped: true }];
    expect(lignesQuiSeSeparent(avant, [{ id: "bouclier", equipped: false }, { id: "lame", equipped: true }])).toEqual(["corde", "bouclier"]);
  });

  it("la Hache du berserker reçoit la restriction de `garde_l_objet` ; Délivrance des malédictions la lève (étiquette `curse`)", () => {
    const r = tenirUnObjetMaudit("berserker-axe", { porteur: "ligne", source: "mj", tirage: 0 });
    expect(r?.effet.restrictions).toEqual(["keep_item"]);
    expect(r?.effet.tags).toEqual(["curse"]);
  });
});

describe("H13 — un jeu de cartes, tiré sans remise", () => {
  const entrees = [
    { from: 1, to: 1, label: "Soleil", effects: [] },
    { from: 2, to: 2, label: "Lune", effects: [] },
    { from: 3, to: 3, label: "Fou", effects: [], returns: true as const },
  ];

  it("une carte tirée ne revient pas ; une carte `returns` revient ; un jeu vide ne tire plus rien", () => {
    const premier = tirerSansRemise(3, entrees, 0, { nextInt: () => 0 });
    expect(premier).toMatchObject({ roll: 1, entree: { label: "Soleil" }, masque: 0b001 });
    // Le dé ne désigne plus que les faces qui restent : la première qui reste est la Lune.
    const second = tirerSansRemise(3, entrees, premier.masque, { nextInt: () => 0 });
    expect(second).toMatchObject({ roll: 2, entree: { label: "Lune" }, masque: 0b011 });
    const fou = tirerSansRemise(3, entrees, second.masque, { nextInt: () => 0 });
    expect(fou).toMatchObject({ roll: 3, entree: { label: "Fou" }, masque: 0b011 });
    expect(tirerSansRemise(2, entrees.slice(0, 2), 0b11, { nextInt: () => 0 })).toEqual({ roll: 0, entree: null, masque: 0b11 });
  });

  it("dans une activation : deux tirages du même lot ne prennent pas la même carte, et ce qui est tiré va dans les usages", () => {
    const table = { action: "roll_table", label: "Jeu maison", die: 3, without_replacement: true, entries: entrees.map((e) => ({ ...e, effects: [{ action: "narrate_hint", text: e.label }] })) };
    const bloc = zActivationBlockData.parse({
      activations: [{ id: "tirer", label: { fr: "Tirer" }, cost: { action: "action", resources: [] }, targets: { kind: "self" }, effects: [table, table], variants: null }],
      durable_effects: [],
    });
    const activer = (used: Record<string, number>) =>
      planActivation({
        actorId: "pj", resources: [], used, budget: null, currentTurn: "pj", round: 1, locale: "fr", block: bloc, activationId: "tirer", targetIds: ["pj"],
        ctx: { actors: { pj: { conditions: [], features: [], numbers: {} } } }, rng: { nextInt: () => 0 },
      });
    const r = activer({});
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const tirees = r.plan.effects.filter((e) => e.action === "roll_table").map((e) => (e.action === "roll_table" ? e.entry : null));
    expect(tirees).toEqual(["Soleil", "Lune"]);
    expect(r.plan.used["table:Jeu maison"]).toBe(0b011);
    // L'activation suivante lit les usages : il ne reste que le Fou, qui revient.
    const r2 = activer(r.plan.used);
    if (!r2.ok) throw new Error("refusée");
    expect(r2.plan.effects.filter((e) => e.action === "roll_table").map((e) => (e.action === "roll_table" ? e.entry : null))).toEqual(["Fou", "Fou"]);
  });

  it("une table avec remise ne touche pas aux usages", () => {
    const bloc = zActivationBlockData.parse({
      activations: [{ id: "tirer", label: { fr: "Tirer" }, cost: { action: "action", resources: [] }, targets: { kind: "self" }, effects: [{ action: "roll_table", label: "Sac", die: 3, entries: entrees }], variants: null }],
      durable_effects: [],
    });
    const r = planActivation({
      actorId: "pj", resources: [], used: {}, budget: null, currentTurn: "pj", round: 1, locale: "fr", block: bloc, activationId: "tirer", targetIds: ["pj"],
      ctx: { actors: { pj: { conditions: [], features: [], numbers: {} } } }, rng: { nextInt: () => 0 },
    });
    if (!r.ok) throw new Error("refusée");
    expect(r.plan.used).toEqual({});
  });
});

describe("H6 — un petit objet fabriqué, à variantes (appareil mécanique du gnome des roches)", () => {
  const bloc = zActivationBlockData.parse(PLAYABLE["gnomish-lineage-rock-gnome"]!.activation);

  it("une variante par effet de prestidigitation, chacune un effet de 8 heures plafonné à trois", () => {
    const act = bloc.activations.find((a) => a.id === "clockwork-device")!;
    expect(act.variants).toHaveLength(10);
    for (const d of bloc.durable_effects!) {
      expect(d.max_active).toBe(3);
      expect(d.duration).toEqual({ unit: "hour", amount: 8 });
    }
    const r = planActivation({
      actorId: "pj", resources: [], used: {}, budget: null, currentTurn: "pj", round: 1, locale: "fr", block: bloc, activationId: "clockwork-device", variantId: "light-fire", targetIds: ["pj"],
      ctx: { actors: { pj: { conditions: [], features: [], numbers: {} } } }, rng: { nextInt: () => 0 },
    });
    if (!r.ok) throw new Error("refusée");
    expect(r.plan.applied[0]).toMatchObject({ effectId: "clockwork-device-light-fire", label: "Appareil mécanique : allume-feu", maxActive: 3, remainingRounds: 4800 });
  });

  it("sous le plafond, le plus ancien tombe ; en dessous, rien ne tombe", () => {
    const poses = [
      { id: "b", createdAt: "2026-12-19T10:00:00Z" },
      { id: "a", createdAt: "2026-12-19T09:00:00Z" },
      { id: "c", createdAt: "2026-12-19T11:00:00Z" },
    ];
    expect(aRetirerSousLePlafond(poses, 1, 3)).toEqual(["a"]);
    expect(aRetirerSousLePlafond(poses.slice(0, 2), 1, 3)).toEqual([]);
    expect(aRetirerSousLePlafond(poses, 1, 1)).toEqual(["a", "b", "c"]);
  });

  it("l'effet relu de sa ligne garde son plafond", () => {
    const def = zDurableEffect.parse({ id: "x", label: { fr: "X" }, conditions: [], modifiers: [], duration: { unit: "hour", amount: 8 }, concentration: false, ends_on: [], token: null, max_active: 3 });
    expect(def.max_active).toBe(3);
    const ligne = effectToRow({ instanceId: "i", effectId: "x", activationId: "x", label: "X", bearer: "pj", source: "pj", conditions: [], modifiers: [], concentration: false, endsOn: [], remainingRounds: 4800, untilTurnEnd: null, untilRest: false, tokenGrants: null, tokenUsesLeft: 0, startedRound: null, maxActive: 3 }, "regle");
    expect(effectFromRow({ id: "r1", ...ligne }, "pj")?.maxActive).toBe(3);
  });
});

describe("H6 — l'appareil est une vraie ligne du sac (CA 5, 1 PV)", () => {
  const bloc = zActivationBlockData.parse(PLAYABLE["gnomish-lineage-rock-gnome"]!.activation);
  const r = planActivation({
    actorId: "pj", resources: [], used: {}, budget: null, currentTurn: "pj", round: 1, locale: "fr", block: bloc, activationId: "clockwork-device", variantId: "sensory", targetIds: ["pj"],
    ctx: { actors: { pj: { conditions: [], features: [], numbers: {} } } }, rng: { nextInt: () => 0 },
  });
  if (!r.ok) throw new Error("refusée");
  const effet = r.plan.applied[0]!;

  it("l'effet dit l'objet à fabriquer ; la ligne porte son nom, sa CA, ses PV et la règle qui la tient", () => {
    expect(effet.objetAFabriquer).toEqual({ ac: 5, hp: 1 });
    expect(ligneFabriquee(effet, { id: "fab-1", ruleKey: "gnomish-lineage-rock-gnome" })).toEqual({
      id: "fab-1", label: "Appareil mécanique : effet sensoriel", qty: 1, crafted: { rule: "gnomish-lineage-rock-gnome", effect: "clockwork-device-sensory", ac: 5, hp: 1 },
    });
    expect(zInventoryItem.safeParse(ligneFabriquee(effet, { id: "fab-1", ruleKey: "r" })).success).toBe(true);
  });

  it("la ligne liée se relit de l'effet en base, et tombe du sac quand il prend fin", () => {
    const ligne = effectToRow({ ...effet, fabrique: "fab-1" }, "gnomish-lineage-rock-gnome");
    expect(effectFromRow({ id: "r1", ...ligne }, "pj")?.fabrique).toBe("fab-1");
    const sac = { items: [{ id: "fab-1" }, { id: "corde" }] };
    expect(sansLesLignesFabriquees(sac, ["fab-1"]).items).toEqual([{ id: "corde" }]);
    expect(sansLesLignesFabriquees(sac, [])).toBe(sac);
  });
});

describe("H13 — les tirages d'un lot, gardés hors d'une activation", () => {
  it("le dernier masque de chaque table sans remise ; une table avec remise n'en laisse aucun", () => {
    expect(
      tiragesDesTables([
        { action: "roll_table", label: "A", die: 3, roll: 1, entry: "x", drawn: { key: "table:A", mask: 1 } },
        { action: "roll_table", label: "A", die: 3, roll: 2, entry: "y", drawn: { key: "table:A", mask: 3 } },
        { action: "roll_table", label: "B", die: 3, roll: 2, entry: "y" },
      ]),
    ).toEqual({ "table:A": 3 });
  });
});

describe("H13 — un piège garde ses tirages dans son instance", () => {
  it("l'instance accepte les tirages par clé `table:` ; une autre clé est refusée", () => {
    const base = { id: "p1", cle: "fosse", palier: 1, piece: null, objet: null, etat: "arme" as const, declenchements: 0 };
    expect(zTrapInstance.safeParse({ ...base, tirages: { "table:Rouages": 3 } }).success).toBe(true);
    expect(zTrapInstance.safeParse({ ...base, tirages: { autre: 3 } }).success).toBe(false);
  });
});

describe("H9 — l'Épuisement qui tue (`mortParEpuisement`)", () => {
  const etat = (exhaustion: number, fail = 0) => ({ exhaustion, hp: { current: 12, max: 30, temp: 4 }, death_saves: { success: 1, fail } });

  it("au 6e niveau du SRD, la créature meurt : 0 PV, trois échecs aux jets contre la mort", () => {
    expect(mortParEpuisement(etat(5)).mort).toBe(false);
    const r = mortParEpuisement(etat(6));
    expect(r.mort).toBe(true);
    expect(r.etat).toMatchObject({ hp: { current: 0, max: 30, temp: 0 }, death_saves: { success: 0, fail: 3 } });
  });

  it("une échelle maison tue plus tôt, ou jamais ; un mort ne meurt pas deux fois", () => {
    expect(mortParEpuisement(etat(3), { max: 4, d20_penalty: 1, speed_ft: 5, fatal: 3, long_rest_loss: 1 }).mort).toBe(true);
    expect(mortParEpuisement(etat(6), { max: 6, d20_penalty: 1, speed_ft: 5, long_rest_loss: 1 }).mort).toBe(false);
    expect(mortParEpuisement(etat(6, 3)).mort).toBe(false);
  });
});

describe("V4-197 (Vengeance aveuglante) — un soin de la moitié du maximum de la cible", () => {
  it("`half_of_max` : la moitié du maximum, arrondie à l'inférieur ; maximum inconnu : la formule écrite", () => {
    const r = runEffectList({
      effects: [{ action: "heal", who: "target", amount: { op: "num", value: 1 }, half_of_max: true }],
      durableEffects: [],
      actorId: "lanceur",
      targetIds: ["a", "b"],
      ctx: {
        actors: {
          lanceur: { conditions: [], features: [], numbers: {} },
          a: { conditions: [], features: [], numbers: { "hp.current": 0, "hp.max": 31 } },
          b: { conditions: [], features: [], numbers: {} },
        },
      },
      originId: "vengeance",
      currentTurn: null,
      round: null,
      rng: { nextInt: () => 0 },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.effects.filter((e) => e.action === "heal").map((e) => (e.action === "heal" ? [e.who, e.amount] : null))).toEqual([["a", 15], ["b", 1]]);
  });
});
