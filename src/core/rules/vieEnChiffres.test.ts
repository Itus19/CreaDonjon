import { describe, expect, it } from "vitest";
import { vieEnChiffres } from "./vieEnChiffres";
import type { JournalEvent } from "./turnUndo";

const ev = (id: string, seq: number, kind: string, actor: string, payload: Record<string, unknown> = {}): JournalEvent => ({ id, seq, kind, actor, payload });
const attaque = (id: string, seq: number, arme: string, verdict: "hit" | "miss", degats: number | null, critique = false) =>
  ev(id, seq, "roll", "player", { weapon: arme, verdict, attack: { total: 15, critical: critique }, damage: degats === null ? null : { total: degats } });
const test = (id: string, seq: number, quoi: string, verdict: "success" | "fail" | null) => ev(id, seq, "roll", "player", { check: { what: quoi, total: 12, dc: 10, verdict } });

describe("vieEnChiffres (ADR 0124) — les chiffres d'une vie, lus dans le journal", () => {
  const journal = [
    ev("a1", 1, "player_action", "player", {}),
    attaque("r1", 2, "Épée courte", "hit", 7),
    attaque("r2", 3, "Épée courte", "miss", null),
    attaque("r3", 4, "Arc court", "hit", 11, true),
    attaque("r4", 5, "Épée courte", "hit", 4),
    test("c1", 6, "Perception", "success"),
    test("c2", 7, "Perception", "success"),
    test("c3", 8, "Discrétion", "fail"),
    test("c4", 9, "Perception", "fail"),
    test("c5", 10, "Athlétisme", "fail"),
    test("c6", 11, "Perception", null),
    ev("n1", 12, "rule_application", "system", { source: "npc_turns" }),
  ];

  it("le combat : l'arme la plus utilisée, les coups au but, le plus gros coup, les critiques, les dégâts infligés", () => {
    const v = vieEnChiffres(journal);
    expect(v.armeFavorite).toEqual({ nom: "Épée courte", fois: 3 });
    expect(v.attaques).toBe(4);
    expect(v.touches).toBe(3);
    expect(v.critiques).toBe(1);
    expect(v.plusGrosCoup).toBe(11);
    expect(v.degats).toBe(22);
  });

  it("les tests : la compétence favorite, les réussites (sans DD : non compté), la pire et la meilleure série", () => {
    const v = vieEnChiffres(journal);
    expect(v.competenceFavorite).toEqual({ nom: "Perception", fois: 4 });
    expect(v.tests).toBe(5);
    expect(v.testsReussis).toBe(2);
    expect(v.pireSerie).toBe(3);
    expect(v.meilleureSerie).toBe(2);
  });

  it("les tours joués et les retours en arrière ; ce qu'une annulation a défait ne compte pas", () => {
    const annule = [...journal, ev("u1", 13, "system", "player", { undo_turn: { event_ids: ["r3", "c5"] } })];
    const v = vieEnChiffres(annule);
    expect(v.tours).toBe(9);
    expect(v.retours).toBe(1);
    expect(v.armeFavorite).toEqual({ nom: "Épée courte", fois: 3 });
    expect(v.plusGrosCoup).toBe(7);
    expect(v.critiques).toBe(0);
    expect(v.pireSerie).toBe(2);
  });

  it("à égalité, l'arme ou la compétence utilisée la première l'emporte", () => {
    const v = vieEnChiffres([attaque("x", 1, "Dague", "miss", null), attaque("y", 2, "Hache", "miss", null)]);
    expect(v.armeFavorite).toEqual({ nom: "Dague", fois: 1 });
  });

  it("un journal vide : des zéros et des absences, sans planter", () => {
    expect(vieEnChiffres([])).toEqual({ armeFavorite: null, attaques: 0, touches: 0, critiques: 0, plusGrosCoup: null, degats: 0, competenceFavorite: null, tests: 0, testsReussis: 0, pireSerie: 0, meilleureSerie: 0, tours: 0, retours: 0 });
  });
});
