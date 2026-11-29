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
    expect(vieEnChiffres([])).toEqual({ armeFavorite: null, attaques: 0, touches: 0, critiques: 0, plusGrosCoup: null, degats: 0, competenceFavorite: null, tests: 0, testsReussis: 0, pireSerie: 0, meilleureSerie: 0, tours: 0, retours: 0, sorts: 0, sortFavori: null, nuits: 0, repas: 0, quetes: { reussies: 0, echouees: 0, abandonnees: 0 } });
  });

  describe("V3.2-98 — les sorts lancés et les nuits passées", () => {
    const sort = (id: string, seq: number, label: string, extra: Record<string, unknown> = {}) =>
      ev(id, seq, "roll", "player", { spell: { key: label.toLowerCase(), label, level: 0, slot_level: 0, genre: "attack" }, ...extra });
    const repos = (id: string, seq: number, entite = "pj", note = "Repos long") => ev(id, seq, "world_update", "player", { entity_id: entite, patch: {}, note });
    const journalSorts = [
      sort("s1", 1, "Trait de feu", { attack: { total: 14, critical: false }, verdict: "hit", damage: { total: 6 } }),
      sort("s2", 2, "Soins"),
      sort("s3", 3, "Trait de feu"),
      repos("w1", 4),
      repos("w2", 5, "pj", "Repos long — Second souffle rendu"),
      repos("w3", 6, "pj", "Repos court"),
      repos("w4", 7, "mabelle"),
    ];

    it("chaque sort lancé compte, et le préféré est le plus lancé", () => {
      const v = vieEnChiffres(journalSorts, { pjId: "pj" });
      expect(v.sorts).toBe(3);
      expect(v.sortFavori).toEqual({ nom: "Trait de feu", fois: 2 });
      // Une attaque de sort reste une attaque : elle compte aussi au combat.
      expect(v.attaques).toBe(1);
    });

    it("une nuit est un repos long du personnage ; ni un repos court, ni celui d'un autre", () => {
      expect(vieEnChiffres(journalSorts, { pjId: "pj" }).nuits).toBe(2);
    });

    it("ce qu'une annulation a défait ne compte pas", () => {
      const annule = [...journalSorts, ev("u", 8, "system", "player", { undo_turn: { event_ids: ["s3", "w2"] } })];
      const v = vieEnChiffres(annule, { pjId: "pj" });
      expect(v.sorts).toBe(2);
      expect(v.sortFavori).toEqual({ nom: "Trait de feu", fois: 1 });
      expect(v.nuits).toBe(1);
    });
  });

  describe("V3.2-98 — les repas pris", () => {
    const repas = (id: string, seq: number, meal: Record<string, number>, entite = "pj") =>
      ev(id, seq, "rule_application", "system", { source: "survival", entity_id: entite, meal, changes_text: [] });
    const journalRepas = [
      repas("m1", 1, { nourritureKg: 0.25, eauL: 0 }),
      repas("m2", 2, { nourritureKg: 0, eauL: 1 }),
      repas("m3", 3, { nourritureKg: 0.5, eauL: 2 }),
      repas("m4", 4, { nourritureKg: 0.25, eauL: 0 }, "mabelle"),
      // Le bilan d'une journée, sans repas : il ne compte pas.
      ev("b1", 5, "rule_application", "system", { source: "survival", entity_id: "pj", changes_text: ["Fin du jour 2 : soif."] }),
    ];

    it("un repas compte quand il a nourri le personnage ; boire seul, ou le repas d'un autre, non", () => {
      expect(vieEnChiffres(journalRepas, { pjId: "pj" }).repas).toBe(2);
    });

    it("un repas annulé ne compte pas", () => {
      const annule = [...journalRepas, ev("u", 6, "system", "player", { undo_turn: { event_ids: ["m3"] } })];
      expect(vieEnChiffres(annule, { pjId: "pj" }).repas).toBe(1);
    });
  });

  it("V3.2-98 — les quêtes réussies et échouées, sans celles qu'une annulation a défaites", () => {
    const quete = (id: string, seq: number, to: string) => ev(id, seq, "world_update", "system", { quest_change: { from: "active", to } });
    const journalQuetes = [quete("q1", 1, "succeeded"), quete("q2", 2, "failed"), quete("q3", 3, "succeeded"), ev("u", 4, "system", "player", { undo_turn: { event_ids: ["q3"] } })];
    expect(vieEnChiffres(journalQuetes).quetes).toEqual({ reussies: 1, echouees: 1, abandonnees: 0 });
  });
});
