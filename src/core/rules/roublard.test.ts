import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { evaluate } from "../formula/evaluate";
import {
  avantageContreInsaisissable,
  conditionSournoise,
  frappesValides,
  optionsDeFrappe,
  brancheAvecDerobade,
  coutDesFrappes,
  degatsAvecDerobade,
  caracteristiquesDEsquive,
  desDeSournoise,
  frappesDeLaPhrase,
  frappesMax,
  frappesPermises,
  porteUneTrousseDEmpoisonneur,
  sournoiseSansLesDes,
  verifierFrappes,
  STEADY_AIM_MARKER,
  prochesDeLaMainDuMage,
} from "./roublard";
import { runTriggers, type EffectNode, type TriggerActorState } from "./triggers";
import { advantageFromMarkers, expiredMasteryMarkers, vitesseRalentie } from "./weaponMastery";

/**
 * V4-125 — le roublard complet : ce que le moteur tranche, en fonctions pures.
 */

const n = (value: number) => ({ op: "num" as const, value });
const souffle: Extract<EffectNode, { action: "saving_throw" }> = {
  action: "saving_throw",
  who: "target",
  ability: "dex",
  dc: n(13),
  on_fail: [{ action: "deal_damage", who: "target", amount: n(22), damage_type: "fire" }],
  on_pass: [{ action: "deal_damage", who: "target", amount: n(11), damage_type: "fire" }],
};

describe("Esquive totale (Roublard 7)", () => {
  const nyx = { evasion: true, conditions: [] as string[] };

  it("sauvegarde de Dextérité pour moitié réussie : aucun dégât ; ratée : la moitié", () => {
    expect(brancheAvecDerobade(souffle, true, nyx)).toEqual([]);
    const echec = brancheAvecDerobade(souffle, false, nyx);
    expect(echec).toHaveLength(1);
    expect(echec[0]!.action === "deal_damage" && evaluate(echec[0]!.amount, {}, { nextInt: () => 0 }, "roll").value).toBe(11);
  });

  it("sans la règle, Neutralisée, sur une autre caractéristique ou sans moitié : la branche telle quelle", () => {
    expect(brancheAvecDerobade(souffle, true, { conditions: [] })).toEqual(souffle.on_pass);
    expect(brancheAvecDerobade(souffle, false, { ...nyx, conditions: ["stunned"] })).toEqual(souffle.on_fail);
    expect(brancheAvecDerobade({ ...souffle, ability: "con" }, true, nyx)).toEqual(souffle.on_pass);
    expect(brancheAvecDerobade({ ...souffle, on_pass: [] }, false, nyx)).toEqual(souffle.on_fail);
  });

  it("jouée par le moteur dans toute sauvegarde (souffle d'un PNJ sur le personnage)", () => {
    const rng: Rng = { nextInt: () => 19 }; // un 20 : réussie
    const acteurs: Record<string, TriggerActorState> = { nyx: { conditions: [], features: [], numbers: { "save.dex": 5 }, evasion: true }, dragon: { conditions: [], features: [], numbers: {} } };
    const r = runTriggers({
      event: { event: "turn_start", subject: "dragon" },
      triggers: [{ id: "souffle", when: { event: "turn_start" }, then: [{ ...souffle, who: "nyx", on_fail: [{ action: "deal_damage", who: "nyx", amount: n(22) }], on_pass: [{ action: "deal_damage", who: "nyx", amount: n(11) }] }] }],
      ctx: { actors: acteurs },
      rng,
      self: "dragon",
    });
    expect(r.effects.filter((e) => e.action === "deal_damage")).toEqual([]);
  });

  it("sur des dégâts déjà lancés (action de PNJ) : 0 sur une réussite, la moitié sur un échec", () => {
    const base = { degats: 22, moitieSurReussite: true, dex: true, evasion: true, conditions: [] };
    expect(degatsAvecDerobade({ ...base, reussie: true })).toBe(0);
    expect(degatsAvecDerobade({ ...base, reussie: false })).toBe(11);
    expect(degatsAvecDerobade({ ...base, reussie: true, evasion: false })).toBe(11);
    expect(degatsAvecDerobade({ ...base, reussie: false, conditions: ["unconscious"] })).toBe(22);
  });
});

describe("V4-118 (H1) — Esquive totale sur une autre caractéristique, en données", () => {
  const sage = { evasion: ["wis"] as const, conditions: [] as string[] };
  const cri = { ...souffle, ability: "wis" as const };

  it("une règle maison qui vise la Sagesse : rien sur une réussite, la moitié sur un échec", () => {
    expect(brancheAvecDerobade(cri, true, sage)).toEqual([]);
    const echec = brancheAvecDerobade(cri, false, sage);
    expect(echec[0]!.action === "deal_damage" && evaluate(echec[0]!.amount, {}, { nextInt: () => 0 }, "roll").value).toBe(11);
  });

  it("elle ne joue pas sur la Dextérité ; `true` reste la Dextérité seule", () => {
    expect(brancheAvecDerobade(souffle, true, sage)).toEqual(souffle.on_pass);
    expect(brancheAvecDerobade(cri, true, { evasion: true, conditions: [] })).toEqual(cri.on_pass);
    expect(caracteristiquesDEsquive(true)).toEqual(["dex"]);
    expect(caracteristiquesDEsquive(false)).toEqual([]);
    expect(caracteristiquesDEsquive(undefined)).toEqual([]);
  });

  it("sur des dégâts déjà lancés : la caractéristique du jet décide", () => {
    const base = { degats: 22, moitieSurReussite: true, evasion: ["wis"] as const, conditions: [] };
    expect(degatsAvecDerobade({ ...base, ability: "wis", reussie: true })).toBe(0);
    expect(degatsAvecDerobade({ ...base, ability: "dex", reussie: true })).toBe(11);
  });
});

describe("Insaisissable (Roublard 18)", () => {
  it("l'avantage contre elle redevient normal ; le désavantage reste ; Neutralisée, l'avantage revient", () => {
    expect(avantageContreInsaisissable("advantage", { elusive: true, conditions: [] })).toBe("normal");
    expect(avantageContreInsaisissable("disadvantage", { elusive: true, conditions: [] })).toBe("disadvantage");
    expect(avantageContreInsaisissable("advantage", { elusive: true, conditions: ["paralysé"] })).toBe("advantage");
    expect(avantageContreInsaisissable("advantage", { conditions: [] })).toBe("advantage");
  });
});

describe("Visée appliquée (Roublard 3)", () => {
  it("la marque donne l'avantage à sa prochaine attaque et se consomme", () => {
    const r = advantageFromMarkers({ attackerSource: "nyx", attackerConditions: [STEADY_AIM_MARKER], targetConditions: [], chosen: "normal" });
    expect(r.advantage).toBe("advantage");
    expect(r.removeFromAttacker).toEqual([STEADY_AIM_MARKER]);
  });

  it("sa Vitesse est à 0 tant que la marque dure, et la marque tombe à la fin de son tour", () => {
    expect(vitesseRalentie(9, [STEADY_AIM_MARKER])).toBe(0);
    expect(expiredMasteryMarkers([STEADY_AIM_MARKER], { startingSource: null, endingSource: "nyx", round: 2, bearer: "nyx" })).toEqual([STEADY_AIM_MARKER]);
    expect(expiredMasteryMarkers([STEADY_AIM_MARKER], { startingSource: null, endingSource: "garde", round: 2, bearer: "nyx" })).toEqual([]);
  });
});

describe("Frappe malicieuse (Roublard 5, 11, 14 ; Voleur 9)", () => {
  const base = ["rogue-sneak-attack", "rogue-cunning-strike"];
  const tout = [...base, "rogue-improved-cunning-strike", "rogue-devious-strikes", "thief-supreme-sneak"];

  it("les effets que la fiche ouvre, et combien à la fois", () => {
    expect(frappesPermises(base)).toEqual(["poison", "trip", "withdraw"]);
    expect(frappesPermises(tout)).toEqual(["poison", "trip", "withdraw", "daze", "knock-out", "obscure", "stealth-attack"]);
    expect(frappesPermises(["rogue-sneak-attack"])).toEqual([]);
    expect(frappesMax(base)).toBe(1);
    expect(frappesMax(tout)).toBe(2);
  });

  it("la phrase choisit, dans l'ordre où elle les dit, au plus le maximum", () => {
    expect(frappesDeLaPhrase("Je le frappe en traître pour l'empoisonner", frappesPermises(base), 1)).toEqual(["poison"]);
    // L'arme empoisonnée n'est pas un choix de frappe.
    expect(frappesDeLaPhrase("je le frappe avec ma dague empoisonnée", frappesPermises(base), 1)).toEqual([]);
    expect(frappesDeLaPhrase("je lui fais un croc-en-jambe puis je l'empoisonne", frappesPermises(base), 1)).toEqual(["trip"]);
    expect(frappesDeLaPhrase("je vise les yeux pour l'aveugler et je l'empoisonne", frappesPermises(tout), 2)).toEqual(["obscure", "poison"]);
    expect(frappesDeLaPhrase("je l'assomme", frappesPermises(base), 1)).toEqual([]);
    expect(frappesDeLaPhrase("j'attaque le garde", frappesPermises(tout), 2)).toEqual([]);
  });

  it("les dés d'Attaque sournoise et leur coût", () => {
    expect(desDeSournoise(1)).toBe(1);
    expect(desDeSournoise(5)).toBe(3);
    expect(desDeSournoise(20)).toBe(10);
    expect(coutDesFrappes(["poison", "daze"])).toBe(3);
  });

  it("la vérification : trousse pour Poison, taille pour Croc-en-jambe, assez de dés, pas trop d'effets", () => {
    const p = { regles: tout, niveau: 14, trousseDEmpoisonneur: false, tailleCible: "huge" };
    const r = verifierFrappes(["poison", "trip", "knock-out"], p);
    expect(r.gardees).toEqual(["knock-out"]);
    expect(r.ecartees).toEqual([
      { frappe: "poison", raison: "no_poisoner_kit" },
      { frappe: "trip", raison: "target_too_large" },
    ]);
    expect(r.desRestants).toBe(1);
    expect(verifierFrappes(["knock-out", "daze"], { ...p, trousseDEmpoisonneur: true }).ecartees).toEqual([{ frappe: "daze", raison: "not_enough_dice" }]);
    expect(verifierFrappes(["poison", "trip", "withdraw"], { regles: tout, niveau: 20, trousseDEmpoisonneur: true, tailleCible: null }).ecartees).toEqual([{ frappe: "withdraw", raison: "too_many" }]);
    expect(verifierFrappes(["daze"], { regles: base, niveau: 20, trousseDEmpoisonneur: true, tailleCible: null }).ecartees).toEqual([{ frappe: "daze", raison: "not_allowed" }]);
  });

  it("les dés retirés AVANT le jet : la formule d'Attaque sournoise perd le coût, jamais sous zéro", () => {
    const sournoise = { op: "dice" as const, count: n(7), faces: n(6) };
    const rng: Rng = { nextInt: () => 5 }; // chaque d6 vaut 6
    expect(evaluate(sournoiseSansLesDes(sournoise, 3), {}, rng, "roll").value).toBe(24);
    expect(evaluate(sournoiseSansLesDes(sournoise, 9), {}, rng, "roll").value).toBe(0);
    expect(sournoiseSansLesDes(sournoise, 0)).toBe(sournoise);
  });

  it("la trousse d'empoisonneur se lit dans le sac", () => {
    expect(porteUneTrousseDEmpoisonneur([{ ref: { kind: "rule", key: "poisoners-kit" } }])).toBe(true);
    expect(porteUneTrousseDEmpoisonneur([{ name: "Trousse d'empoisonneur" }])).toBe(true);
    expect(porteUneTrousseDEmpoisonneur([{ ref: { kind: "rule", key: "thieves-tools" } }])).toBe(false);
  });
});

describe("conditionSournoise", () => {
  it("l'avantage suffit, le désavantage interdit", () => {
    expect(conditionSournoise({ avantage: "advantage", allies: [] })).toBe(true);
    expect(conditionSournoise({ avantage: "disadvantage", allies: [{ conditions: [], distanceM: 1.5 }] })).toBe(false);
  });
  it("un allié au contact de la cible, pas neutralisé", () => {
    expect(conditionSournoise({ avantage: "normal", allies: [{ conditions: [], distanceM: 1.5 }] })).toBe(true);
    expect(conditionSournoise({ avantage: "normal", allies: [{ conditions: ["unconscious"], distanceM: 1.5 }] })).toBe(false);
    expect(conditionSournoise({ avantage: "normal", allies: [{ conditions: [], distanceM: 6 }] })).toBe(false);
  });
  it("sans plan, on ne sait pas : le choix reste à la table", () => {
    expect(conditionSournoise({ avantage: "normal", allies: [{ conditions: [], distanceM: null }] })).toBeUndefined();
    expect(conditionSournoise({ avantage: "normal", allies: [] })).toBe(false);
  });
});

describe("V4-125 — la Frappe malicieuse dans la fenêtre de l'Attaque sournoise (table, esquisse A)", () => {
  const regles = ["rogue-cunning-strike", "rogue-improved-cunning-strike", "rogue-devious-strikes", "thief-supreme-sneak"];
  it("les options : coût, refus fixes (trousse, taille), l'Attaque furtive laissée au MJ à la table", () => {
    const vue = optionsDeFrappe({ regles, niveau: 14, trousseDEmpoisonneur: false, tailleCible: "huge", table: true });
    expect(vue.max).toBe(2);
    expect(vue.des).toBe(7);
    expect(vue.options.find((o) => o.id === "poison")?.refus).toBe("no_poisoner_kit");
    expect(vue.options.find((o) => o.id === "trip")?.refus).toBe("target_too_large");
    expect(vue.options.find((o) => o.id === "knock-out")).toMatchObject({ cout: 6, refus: null });
    expect(vue.options.find((o) => o.id === "stealth-attack")?.refus).toBe("table");
  });
  it("le choix revérifié par le serveur : permis, distinct, au plus le maximum, dans les dés", () => {
    const vue = optionsDeFrappe({ regles, niveau: 14, trousseDEmpoisonneur: true, tailleCible: "medium", table: true });
    expect(frappesValides(["poison", "daze"], vue)).toEqual(["poison", "daze"]);
    expect(frappesValides(["knock-out", "daze"], vue)).toBeNull();
    expect(frappesValides(["poison", "poison"], vue)).toBeNull();
    expect(frappesValides(["stealth-attack"], vue)).toBeNull();
    expect(frappesValides(["poison", "trip", "withdraw"], vue)).toBeNull();
    expect(frappesValides([], vue)).toEqual([]);
  });
});

describe("V4-197 — Omniprésence : la seconde cible à 1,50 m de la main du mage", () => {
  const ligne = (id: string, x: number | null, y: number | null) => ({ id, pos_x: x, pos_y: y });
  it("sans main du mage, aucune ; sans place, toutes", () => {
    expect(prochesDeLaMainDuMage([ligne("a", 0, 0)], null)).toEqual([]);
    expect(prochesDeLaMainDuMage([ligne("a", 0, 0)], { pos_x: null, pos_y: null }).map((l) => l.id)).toEqual(["a"]);
  });
  it("seulement celles que la main touche presque", () => {
    const lignes = [ligne("pres", 1.5, 0), ligne("loin", 4.5, 0), ligne("sans-place", null, null)];
    expect(prochesDeLaMainDuMage(lignes, { pos_x: 0, pos_y: 0 }).map((l) => l.id)).toEqual(["pres", "sans-place"]);
  });
});
