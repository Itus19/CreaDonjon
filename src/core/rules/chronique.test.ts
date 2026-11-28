import { describe, expect, it } from "vitest";
import { chroniqueDuJournal } from "./chronique";
import type { JournalEvent } from "./turnUndo";

const ev = (id: string, seq: number, kind: string, actor: string, payload: Record<string, unknown> = {}): JournalEvent => ({ id, seq, kind, actor, payload });
const scene = (locationId: string, day: number, present: string[] = []) => ({ locationId, time: { day, hour: 8, minute: 0 }, present: present.map((entityId) => ({ entityId, zone: "near" })) });
const tour = (id: string, seq: number, s: ReturnType<typeof scene>) => ev(id, seq, "player_action", "player", { undo_before: { entity_id: "pj", runtime: null, scene: s } });

describe("chroniqueDuJournal (ADR 0124) — la vie du personnage, lue dans le journal", () => {
  const journal = [
    tour("t1", 1, scene("taverne", 1, ["pj", "mabelle"])),
    tour("t2", 2, scene("taverne", 1, ["mabelle", "bram"])),
    ev("c1", 3, "combat", "gm", { combatId: "k1", before: { status: "draft" }, after: { status: "running" } }),
    tour("t3", 4, scene("poste", 3, ["garde"])),
    ev("n1", 5, "rule_application", "system", { source: "npc_turns", changes_text: ["Mabelle attaque Bram : touché.", "Le combat est terminé : Bram est à terre.", "Mabelle achève Bram. Mort : la partie est terminée."] }),
  ];

  it("les jours vécus, les lieux dans l'ordre où il les a vus, les personnes croisées (lui exclu)", () => {
    const c = chroniqueDuJournal(journal, { pjId: "pj", maintenant: scene("poste", 4) });
    expect(c.jourDebut).toBe(1);
    expect(c.jourFin).toBe(4);
    expect(c.lieux).toEqual(["taverne", "poste"]);
    expect(c.personnes).toEqual(["mabelle", "bram", "garde"]);
    expect(c.combats).toEqual(["k1"]);
  });

  it("les moments : chaque arrivée dans un lieu, chaque combat, les faits qui le terminent et ce qu'on fait du vaincu", () => {
    const c = chroniqueDuJournal(journal, { pjId: "pj", maintenant: null });
    expect(c.moments).toEqual([
      { jour: 1, sorte: "arrivee", lieuId: "taverne" },
      { jour: 1, sorte: "combat" },
      { jour: 3, sorte: "arrivee", lieuId: "poste" },
      { jour: 3, sorte: "fait", texte: "Le combat est terminé : Bram est à terre." },
      { jour: 3, sorte: "fait", texte: "Mabelle achève Bram. Mort : la partie est terminée." },
    ]);
  });

  it("ce qu'une annulation a défait n'a jamais eu lieu", () => {
    const annule = [...journal, ev("u", 6, "system", "player", { undo_turn: { event_ids: ["t3", "n1"] } })];
    const c = chroniqueDuJournal(annule, { pjId: "pj", maintenant: null });
    expect(c.lieux).toEqual(["taverne"]);
    expect(c.moments.map((m) => m.sorte)).toEqual(["arrivee", "combat"]);
  });

  it("un journal vide : rien, sans planter", () => {
    expect(chroniqueDuJournal([], { pjId: "pj", maintenant: null })).toEqual({ jourDebut: null, jourFin: null, lieux: [], personnes: [], combats: [], moments: [] });
  });
});
