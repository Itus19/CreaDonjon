import { describe, expect, it } from "vitest";
import type { QuestBlockData } from "../schemas/blocks/quest";
import type { JournalEvent } from "./turnUndo";
import {
  budgetDuDonneur,
  cadeauDeReconnaissance,
  ddDeNegociation,
  dejaNegociee,
  issueDeNegociation,
  lireBudget,
  texteDesRecompenses,
  negociationDansLaPhrase,
  recompenseConvenue,
  recompensesNegociees,
  sommeConvenue,
} from "./questReward";

const ev = (id: string, seq: number, kind: string, payload: Record<string, unknown>): JournalEvent => ({ id, seq, kind, actor: "system", payload });

const quete = (patch: Partial<QuestBlockData> = {}): QuestBlockData => ({
  __v: 1,
  state: "in_progress",
  giver: { kind: "entity", id: "mira" },
  objectives: [{ id: "o1", text: "Retrouver l'anneau", done: false }],
  rewards: [{ id: "x", text: "60 XP", grant: { kind: "xp", amount: 60 } }],
  prerequisites: [],
  ...patch,
});

describe("budgetDuDonneur", () => {
  it("même graine, même budget : tiré une fois, retrouvé à l'identique", () => {
    const a = budgetDuDonneur({ seed: 42, stakes: "serieux", wealth: "correcte" });
    expect(budgetDuDonneur({ seed: 42, stakes: "serieux", wealth: "correcte" })).toBe(a);
    expect(a).toBeGreaterThanOrEqual(25);
    expect(a).toBeLessThanOrEqual(100);
  });

  it("l'enjeu et la richesse de la ville font la somme", () => {
    for (let seed = 0; seed < 50; seed++) {
      expect(budgetDuDonneur({ seed, stakes: "modeste", wealth: "correcte" })).toBeLessThanOrEqual(20);
      expect(budgetDuDonneur({ seed, stakes: "grand", wealth: "correcte" })).toBeGreaterThanOrEqual(150);
      expect(budgetDuDonneur({ seed, stakes: "serieux", wealth: "reputee" })).toBe(budgetDuDonneur({ seed, stakes: "serieux", wealth: "correcte" }) * 2);
    }
  });

  it("au moins une pièce, même dans une ville modeste", () => {
    for (let seed = 0; seed < 50; seed++) expect(budgetDuDonneur({ seed, stakes: "modeste", wealth: "modeste" })).toBeGreaterThanOrEqual(1);
  });
});

describe("ddDeNegociation", () => {
  it("plus l'enjeu est grand, plus le donneur tient à son or", () => {
    expect([ddDeNegociation("modeste"), ddDeNegociation("serieux"), ddDeNegociation("grand")]).toEqual([12, 15, 18]);
  });
});

describe("negociationDansLaPhrase", () => {
  it.each([
    ["Je veux 50 po pour ça.", "persuasion"],
    ["C'est trop peu.", "persuasion"],
    ["Combien tu paies ?", "persuasion"],
    ["Combien payez-vous pour ce travail ?", "persuasion"],
    ["Ce n'est pas assez payé", "persuasion"],
    ["Tu vas me payer 100 pièces d'or, sinon je m'en vais avec ton anneau", "intimidation"],
    ["Paie-moi le double ou je te le ferai regretter", "intimidation"],
    ["Je bois une bière", null],
    ["Je paie ma chambre", null],
  ])("%s → %s", (phrase, attendu) => {
    expect(negociationDansLaPhrase(phrase)).toBe(attendu);
  });
});

describe("issueDeNegociation", () => {
  it("la réussite dévoile une part du budget, plus grande pour une réussite large", () => {
    expect(issueDeNegociation({ budget: 100, actuelle: null, marge: 0, attitude: "neutral" })).toEqual({ kind: "accord", montant: 50 });
    expect(issueDeNegociation({ budget: 100, actuelle: null, marge: 5, attitude: "neutral" })).toEqual({ kind: "accord", montant: 75 });
    expect(issueDeNegociation({ budget: 100, actuelle: null, marge: 10, attitude: "neutral" })).toEqual({ kind: "accord", montant: 100 });
  });

  it("une réussite ne fait jamais baisser une somme déjà annoncée", () => {
    expect(issueDeNegociation({ budget: 100, actuelle: 80, marge: 0, attitude: "neutral" })).toEqual({ kind: "accord", montant: 80 });
  });

  it("un échec garde l'offre de départ ; un échec lourd vexe un donneur qui n'est pas amical", () => {
    expect(issueDeNegociation({ budget: 100, actuelle: null, marge: -1, attitude: "neutral" })).toEqual({ kind: "maintenue" });
    expect(issueDeNegociation({ budget: 100, actuelle: 40, marge: -5, attitude: "neutral" })).toEqual({ kind: "vexe" });
    expect(issueDeNegociation({ budget: 100, actuelle: 40, marge: -5, attitude: "strong_pos" })).toEqual({ kind: "maintenue" });
  });

  it("une petite somme ne s'arrondit jamais à zéro", () => {
    expect(issueDeNegociation({ budget: 1, actuelle: null, marge: 0, attitude: "neutral" })).toEqual({ kind: "accord", montant: 1 });
  });
});

describe("cadeauDeReconnaissance", () => {
  it("seul un donneur très reconnaissant donne, et jamais plus que la moitié du budget", () => {
    expect(cadeauDeReconnaissance({ budget: 100, attitude: "slight_pos", seed: 1 })).toBeNull();
    expect(cadeauDeReconnaissance({ budget: 100, attitude: null, seed: 1 })).toBeNull();
    for (let seed = 0; seed < 30; seed++) {
      const c = cadeauDeReconnaissance({ budget: 100, attitude: "strong_pos", seed })!;
      expect(c).toBeGreaterThanOrEqual(25);
      expect(c).toBeLessThanOrEqual(50);
      expect(cadeauDeReconnaissance({ budget: 100, attitude: "strong_pos", seed })).toBe(c);
    }
  });
});

describe("recompenseConvenue et sommeConvenue", () => {
  it("inscrit la somme sur la quête, à côté de l'XP, et la remplace si on renégocie", () => {
    const une = recompenseConvenue(quete(), 50);
    expect(une.rewards).toEqual([quete().rewards[0], { id: "negociee", text: "50 po", grant: { kind: "coins", coin: "gp", amount: 50 } }]);
    expect(sommeConvenue(une)).toBe(50);
    expect(recompenseConvenue(une, 70).rewards).toHaveLength(2);
    expect(sommeConvenue(quete())).toBeNull();
  });

  it("vexé, le donneur retire la somme", () => {
    expect(recompenseConvenue(recompenseConvenue(quete(), 50), null).rewards).toEqual(quete().rewards);
  });
});

describe("dejaNegociee", () => {
  it("une négociation par quête, sauf si « Annuler ce tour » l'a défaite", () => {
    const n = ev("n", 2, "world_update", { quest_negotiation: { block_id: "q1", outcome: "accord", amount: 50 } });
    expect(dejaNegociee([n], "q1")).toBe(true);
    expect(dejaNegociee([n], "q2")).toBe(false);
    expect(dejaNegociee([n, ev("u", 3, "system", { undo_turn: { event_ids: ["n"] } })], "q1")).toBe(false);
  });
});

describe("lireBudget", () => {
  it("relit le budget et l'enjeu de la dernière carte vivante de la quête", () => {
    const offre = (id: string, seq: number, budget: unknown) => ev(id, seq, "world_update", { quest_offer: { block_id: "q1", title: "x", budget_po: budget, stakes: "grand" } });
    expect(lireBudget([offre("a", 1, 40)], "q1")).toEqual({ budget: 40, stakes: "grand" });
    expect(lireBudget([offre("a", 1, 40), offre("b", 2, 90)], "q1")).toEqual({ budget: 90, stakes: "grand" });
    expect(lireBudget([offre("a", 1, 40)], "q2")).toBeNull();
    expect(lireBudget([offre("a", 1, "beaucoup")], "q1")).toBeNull();
  });
});

describe("texteDesRecompenses", () => {
  it("joint les récompenses pour la carte", () => {
    expect(texteDesRecompenses(recompenseConvenue(quete(), 50))).toBe("60 XP · 50 po");
    expect(texteDesRecompenses(quete({ rewards: [] }))).toBeNull();
  });
});

describe("recompensesNegociees", () => {
  it("la carte montre la somme convenue ; annulée, elle revient à l'offre d'avant", () => {
    const n = ev("n", 2, "world_update", { quest_negotiation: { block_id: "q1", outcome: "accord", amount: 50, reward_text: "60 XP · 50 po" } });
    expect(recompensesNegociees([n]).get("q1")).toBe("60 XP · 50 po");
    expect(recompensesNegociees([n, ev("u", 3, "system", { undo_turn: { event_ids: ["n"] } })]).has("q1")).toBe(false);
  });
});
