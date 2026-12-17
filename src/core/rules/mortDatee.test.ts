import { describe, expect, it } from "vitest";
import { finDuSortDUnPnj } from "./dissiper";
import { malusDuRetourDUnPnj, minutesDepuisLaMort, modificateursDuRetour, releveeDuSort, verdictDeRelevee, zDateDeMort, type RaiseSpec } from "./relever";
import { activeEffectsForSheet, effectFromRow, effectToRow, effetDuRetour, expireEffects } from "./durableEffects";

/**
 * V4-175 — la mort datée et le malus du retour. La date est un fait posé par
 * la base (le round du combat, l'heure de la scène) ; le délai se calcule.
 */

const RETOUR_A_LA_VIE: RaiseSpec = { within: { amount: 1, unit: "minute" }, hp: 1 };
const RAPPEL_A_LA_VIE: RaiseSpec = { within: { amount: 10, unit: "day" }, hp: 1, penalty: 4, not_undead: true };
const COMBAT = "7b1c3a52-5f0e-4f4b-9a55-0e3b7c1d2e01";
const AUTRE = "7b1c3a52-5f0e-4f4b-9a55-0e3b7c1d2e02";

describe("minutesDepuisLaMort", () => {
  it("dans le même combat, les rounds font foi : tombée au 11e, au 12e = 0,1 minute", () => {
    expect(minutesDepuisLaMort({ combat: { id: COMBAT, round: 11 } }, { combat: { id: COMBAT, round: 12 }, time: null })).toBeCloseTo(0.1);
  });
  it("Retour à la vie au 12e round sur une créature tombée au 11e : réussi", () => {
    const d = minutesDepuisLaMort({ combat: { id: COMBAT, round: 11 } }, { combat: { id: COMBAT, round: 12 }, time: null });
    expect(verdictDeRelevee(RETOUR_A_LA_VIE, { dead: true, diedMinutesAgo: d, hpMax: 20 })).toEqual({ ok: true, hp: 1, penalty: 0 });
  });
  it("hors du combat de la mort, l'heure de la scène : morte la veille", () => {
    const d = minutesDepuisLaMort({ combat: { id: AUTRE, round: 3 }, time: { day: 4, hour: 18, minute: 30 } }, { combat: null, time: { day: 5, hour: 9, minute: 0 } });
    expect(d).toBe(14 * 60 + 30);
    expect(verdictDeRelevee(RAPPEL_A_LA_VIE, { dead: true, diedMinutesAgo: d, hpMax: 20 })).toEqual({ ok: true, hp: 1, penalty: 4 });
  });
  it("aucun repère commun : inconnu, jamais deviné", () => {
    expect(minutesDepuisLaMort({}, { combat: { id: COMBAT, round: 2 }, time: { day: 1, hour: 0, minute: 0 } })).toBeNull();
    expect(minutesDepuisLaMort({ combat: { id: AUTRE, round: 1 } }, { combat: { id: COMBAT, round: 2 }, time: null })).toBeNull();
    expect(minutesDepuisLaMort(null, { combat: null, time: null })).toBeNull();
  });
  it("la forme stockée se relit", () => {
    expect(zDateDeMort.parse({ combat: { id: COMBAT, round: 0 }, time: { day: 0, hour: 23, minute: 59 } })).toBeTruthy();
    expect(zDateDeMort.safeParse({ time: { day: 0, hour: 24, minute: 0 } }).success).toBe(false);
  });
});

describe("le malus du retour", () => {
  const effet = effetDuRetour({ bearer: "ysolde", source: "brede", ruleKey: "raise-dead", malus: 4, round: null });

  it("–4 aux jets d'attaque, de sauvegarde et aux tests de caractéristique", () => {
    expect(modificateursDuRetour(4)).toEqual([
      { target: "attack", op: "add", value: -4 },
      { target: "save", op: "add", value: -4 },
      { target: "check", op: "add", value: -4 },
    ]);
    const [surLaFiche] = activeEffectsForSheet([effet], "ysolde");
    expect(surLaFiche.modifiers.map((m) => [m.target, m.value])).toEqual([["attack", -4], ["save", -4], ["check", -4]]);
  });
  it("baisse d'un point à chaque repos long, pas au repos court, puis part à 0", () => {
    expect(expireEffects([effet], { kind: "rest", rest: "short" }).kept[0].malusDuRetour).toBe(4);
    let r = expireEffects([effet], { kind: "rest", rest: "long" });
    expect(r.kept[0].malusDuRetour).toBe(3);
    expect(r.kept[0].label).toContain("–3");
    for (let i = 0; i < 2; i++) r = expireEffects(r.kept, { kind: "rest", rest: "long" });
    expect(r.kept[0].malusDuRetour).toBe(1);
    r = expireEffects(r.kept, { kind: "rest", rest: "long" });
    expect(r.kept).toEqual([]);
    expect(r.expired[0].reason).toBe("rest");
  });
  it("ne passe pas avec le temps", () => {
    expect(expireEffects([effet], { kind: "time", minutes: 60 * 24 * 30 }).kept[0].malusDuRetour).toBe(4);
  });
  it("se range en base et se relit, sans modificateur stocké", () => {
    const row = effectToRow(effet, "raise-dead");
    expect(row.modifiers).toEqual([]);
    const relu = effectFromRow({ id: "e1", ...row }, "ysolde");
    expect(relu?.malusDuRetour).toBe(4);
  });
});

describe("un PNJ qui relève ou dissipe", () => {
  const rng = { nextInt: () => 0 };
  it("Retour à la vie : 1 PV ; Résurrection : tous ses PV", () => {
    expect(releveeDuSort({ action: "raise_dead", who: "target", within: { amount: 1, unit: "minute" }, hp: { op: "num", value: 1 } }, rng).hp).toBe(1);
    expect(releveeDuSort({ action: "raise_dead", who: "target", within: { amount: 100, unit: "year" }, full_hp: true, penalty: 4 }, rng)).toEqual({ action: "raise_dead", who: "target", within: { amount: 100, unit: "year" }, hp: "max", penalty: 4 });
  });
  it("Dissipation de la magie : le niveau de l'emplacement et le bonus d'incantation du PNJ", () => {
    expect(finDuSortDUnPnj({ action: "end_effect", who: "target", spells: { max_level: {}, check_bonus: {} }, which: "all" }, 3, 4)).toEqual({ action: "end_effect", who: "target", spells: { max_level: 3, check_bonus: 4 }, which: "all" });
    expect(finDuSortDUnPnj({ action: "end_effect", who: "target", conditions: ["paralyzed"], which: "one" }, 2, 4)).toEqual({ action: "end_effect", who: "target", conditions: ["paralyzed"], which: "one" });
  });
});

describe("le malus du retour d'un PNJ (limite comblée)", () => {
  it("un point de moins par jour de jeu entier depuis son retour", () => {
    const revenu = { day: 3, hour: 20, minute: 0 };
    expect(malusDuRetourDUnPnj(4, revenu, { day: 4, hour: 19, minute: 59 })).toBe(4);
    expect(malusDuRetourDUnPnj(4, revenu, { day: 4, hour: 20, minute: 0 })).toBe(3);
    expect(malusDuRetourDUnPnj(4, revenu, { day: 9, hour: 0, minute: 0 })).toBe(0);
  });
  it("sans l'une des deux heures, le malus posé reste", () => {
    expect(malusDuRetourDUnPnj(4, undefined, { day: 9, hour: 0, minute: 0 })).toBe(4);
    expect(malusDuRetourDUnPnj(4, { day: 1, hour: 0, minute: 0 }, null)).toBe(4);
  });
  it("l'heure du retour se garde dans la ligne et se relit", () => {
    const e = effetDuRetour({ bearer: "participant:p1", source: "pretre", ruleKey: "raise-dead", malus: 4, round: null, revenuA: { day: 2, hour: 8, minute: 30 } });
    const row = effectToRow(e, "raise-dead");
    const relu = effectFromRow({ id: "x", ...row }, "participant:p1");
    expect(relu?.revenuA).toEqual({ day: 2, hour: 8, minute: 30 });
    expect(relu?.malusDuRetour).toBe(4);
  });
});
