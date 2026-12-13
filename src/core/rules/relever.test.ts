import { describe, expect, it } from "vitest";
import { delaiEnMinutes, faitDeRelevee, malusApresReposLong, releverEtat, verdictDeRelevee, type Defunt, type RaiseSpec } from "./relever";

/**
 * V4-112 (brique C17) — relever un mort, sur les sorts du SRD 5.2.1 :
 * Retour à la vie (3e niveau : morte dans la minute, 1 PV), Rappel à la vie
 * (5e : dix jours, 1 PV, malus de –4 aux Tests d20 qui baisse d'un point par
 * repos long, sans anatomie manquante), Résurrection (7e : un siècle, tous
 * ses PV, l'anatomie restituée), Résurrection suprême (9e : deux cents ans,
 * même un Mort-vivant, même sans corps).
 */

const RETOUR_A_LA_VIE: RaiseSpec = { within: { amount: 1, unit: "minute" }, hp: 1 };
const RAPPEL_A_LA_VIE: RaiseSpec = { within: { amount: 10, unit: "day" }, hp: 1, penalty: 4, not_undead: true };
const RESURRECTION: RaiseSpec = { within: { amount: 100, unit: "year" }, hp: "max", penalty: 4, not_undead: true, restores_body: true };
const RESURRECTION_SUPREME: RaiseSpec = { within: { amount: 200, unit: "year" }, hp: "max", restores_body: true, no_body_needed: true };

const mort = (d: Partial<Defunt> = {}): Defunt => ({ dead: true, diedMinutesAgo: 0.5, hpMax: 27, ...d });

describe("delaiEnMinutes", () => {
  it("minute, jour, année (365 jours)", () => {
    expect(delaiEnMinutes({ amount: 1, unit: "minute" })).toBe(1);
    expect(delaiEnMinutes({ amount: 10, unit: "day" })).toBe(14400);
    expect(delaiEnMinutes({ amount: 100, unit: "year" })).toBe(100 * 365 * 1440);
  });
});

describe("verdictDeRelevee — Retour à la vie", () => {
  it("ramène une créature morte depuis moins d'une minute, avec 1 PV, sans malus", () => {
    expect(verdictDeRelevee(RETOUR_A_LA_VIE, mort({ diedMinutesAgo: 0.6 }))).toEqual({ ok: true, hp: 1, penalty: 0 });
  });
  it("trop tard au-delà d'une minute", () => {
    expect(verdictDeRelevee(RETOUR_A_LA_VIE, mort({ diedMinutesAgo: 1.5 }))).toEqual({ ok: false, reason: "too_late" });
  });
  it("un délai inconnu : le moteur ne relève pas au hasard", () => {
    expect(verdictDeRelevee(RETOUR_A_LA_VIE, mort({ diedMinutesAgo: null }))).toEqual({ ok: false, reason: "unknown_time" });
  });
  it("une créature vivante, à terre ou pas, n'est pas relevée : un soin le fait", () => {
    expect(verdictDeRelevee(RETOUR_A_LA_VIE, mort({ dead: false }))).toEqual({ ok: false, reason: "not_dead" });
  });
  it("jamais une créature morte de vieillesse", () => {
    expect(verdictDeRelevee(RETOUR_A_LA_VIE, mort({ oldAge: true }))).toEqual({ ok: false, reason: "old_age" });
  });
  it("ne restitue pas l'anatomie manquante : sans tête, le sort échoue", () => {
    expect(verdictDeRelevee(RETOUR_A_LA_VIE, mort({ missingVitalPart: true }))).toEqual({ ok: false, reason: "missing_body" });
  });
});

describe("verdictDeRelevee — Rappel à la vie, Résurrection, Résurrection suprême", () => {
  it("Rappel à la vie : neuf jours plus tard, 1 PV et le malus de –4", () => {
    expect(verdictDeRelevee(RAPPEL_A_LA_VIE, mort({ diedMinutesAgo: 9 * 1440 }))).toEqual({ ok: true, hp: 1, penalty: 4 });
  });
  it("Rappel à la vie : pas un Mort-vivant au moment de mourir", () => {
    expect(verdictDeRelevee(RAPPEL_A_LA_VIE, mort({ undeadAtDeath: true }))).toEqual({ ok: false, reason: "undead" });
  });
  it("Résurrection : tous ses PV, l'anatomie restituée", () => {
    expect(verdictDeRelevee(RESURRECTION, mort({ diedMinutesAgo: 50 * 365 * 1440, missingVitalPart: true }))).toEqual({ ok: true, hp: 27, penalty: 4 });
  });
  it("Résurrection suprême : même un Mort-vivant, même sans corps ; jamais la vieillesse", () => {
    expect(verdictDeRelevee(RESURRECTION_SUPREME, mort({ undeadAtDeath: true, noBody: true, diedMinutesAgo: 150 * 365 * 1440 }))).toEqual({ ok: true, hp: 27, penalty: 0 });
    expect(verdictDeRelevee(RESURRECTION_SUPREME, mort({ oldAge: true }))).toEqual({ ok: false, reason: "old_age" });
  });
  it("sans corps, seuls les sorts qui en fournissent un relèvent", () => {
    expect(verdictDeRelevee(RESURRECTION, mort({ noBody: true }))).toEqual({ ok: false, reason: "missing_body" });
  });
});

describe("releverEtat", () => {
  it("rend les PV, efface les jets contre la mort et l'Inconscient", () => {
    const etat = { hp: { current: 0, max: 27, temp: 0 }, conditions: ["unconscious", "prone"], deathSaves: { success: 1, fail: 3 } };
    expect(releverEtat(etat, 1)).toEqual({ hp: { current: 1, max: 27, temp: 0 }, conditions: ["prone"], deathSaves: { success: 0, fail: 0 } });
  });
});

describe("malusApresReposLong", () => {
  it("baisse d'un point par repos long, jusqu'à 0", () => {
    expect(malusApresReposLong(4)).toBe(3);
    expect(malusApresReposLong(1)).toBe(0);
    expect(malusApresReposLong(0)).toBe(0);
  });
});

describe("faitDeRelevee", () => {
  it("le retour, ou la raison du refus", () => {
    expect(faitDeRelevee("Retour à la vie", "Bran", { ok: true, hp: 1, penalty: 0 })).toBe("Retour à la vie : Bran revient à la vie avec 1 point de vie.");
    expect(faitDeRelevee("Retour à la vie", "Bran", { ok: false, reason: "too_late" })).toBe("Retour à la vie échoue sur Bran : sa mort remonte au-delà du délai du sort.");
  });
});
