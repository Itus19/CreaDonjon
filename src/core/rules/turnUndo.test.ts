import { describe, expect, it } from "vitest";
import { lastUndoableTurn, tourDAvant, undoneEventIds, type JournalEvent } from "./turnUndo";

/**
 * V3-F2 — annuler un tour du solo. Un tour commence à une action de la joueuse
 * (`player_action` ou `roll` d'acteur `player`) et court jusqu'à la fin du
 * journal ; le journal ne s'efface jamais, une annulation y écrit un événement
 * `system` qui nomme les événements défaits.
 */
const ev = (id: string, seq: number, kind: string, actor: string, payload: Record<string, unknown> = {}): JournalEvent => ({ id, seq, kind, actor, payload });

describe("lastUndoableTurn", () => {
  const journal = [
    ev("a1", 1, "player_action", "player", { undo_before: { entity_id: "pj", runtime: { hp: 10 }, scene: null } }),
    ev("n1", 2, "narration", "ai"),
    ev("r2", 3, "roll", "player", { undo_before: { entity_id: "pj", runtime: { hp: 9 }, scene: { time: 5 } } }),
    ev("u2", 4, "rule_application", "system"),
    ev("n2", 5, "narration", "ai"),
  ];

  it("le dernier tour : de la dernière action de la joueuse à la fin, avec l'état d'avant", () => {
    expect(lastUndoableTurn(journal)).toEqual({ startId: "r2", startSeq: 3, eventIds: ["r2", "u2", "n2"], before: { entity_id: "pj", runtime: { hp: 9 }, scene: { time: 5 } } });
  });

  it("après une annulation, le tour suivant remonte plus loin ; jamais deux fois le même", () => {
    const apres = [...journal, ev("x1", 6, "system", "player", { undo_turn: { event_ids: ["r2", "u2", "n2"] } })];
    expect(undoneEventIds(apres)).toEqual(new Set(["r2", "u2", "n2"]));
    expect(lastUndoableTurn(apres)).toMatchObject({ startId: "a1", eventIds: ["a1", "n1"] });
  });

  it("V4-64 : un geste qui continue le tour du personnage (`suite_du_tour`) n'en ouvre pas un ; tout le tour s'annule", () => {
    const usage = { participant_id: "l1", combat_id: "c1", turn_usage: { reaction_at: null, once: {} } };
    const tour = lastUndoableTurn([
      ev("a", 1, "roll", "player", { undo_before: { entity_id: "pj", runtime: { hp: 9 }, scene: { s: 1 }, turn_usage: usage } }),
      ev("d", 2, "roll", "player", { suite_du_tour: true, undo_before: { entity_id: "pj", runtime: { hp: 9 }, scene: { s: 2 } } }),
      ev("b", 3, "roll", "player", { suite_du_tour: true, undo_before: { entity_id: "pj", runtime: { hp: 9 }, scene: { s: 3 } } }),
      ev("n", 4, "rule_application", "system"),
    ]);
    expect(tour).toMatchObject({ startId: "a", eventIds: ["a", "d", "b", "n"], before: { scene: { s: 1 }, turn_usage: usage } });
  });

  it("V4-64 : le compte du tour relevé est rendu tel quel, absent d'un tour hors combat", () => {
    expect(lastUndoableTurn(journal)?.before?.turn_usage).toBeUndefined();
    expect(lastUndoableTurn([ev("a", 1, "player_action", "player", { undo_before: { entity_id: "pj", runtime: null, scene: null, turn_usage: { pas: "valide" } } })])?.before?.turn_usage).toBeUndefined();
  });

  it("V3.2-8 : rend l'inventaire relevé, y compris « pas d'inventaire » (null), et rien pour un tour d'avant", () => {
    const releve = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 1, ep: 0, sp: 0, cp: 0 } };
    expect(lastUndoableTurn([ev("a", 1, "player_action", "player", { undo_before: { entity_id: "pj", runtime: null, scene: null, inventory: releve } })])?.before?.inventory).toEqual(releve);
    expect(lastUndoableTurn([ev("a", 1, "player_action", "player", { undo_before: { entity_id: "pj", runtime: null, scene: null, inventory: null } })])?.before?.inventory).toBeNull();
    expect(lastUndoableTurn([ev("a", 1, "player_action", "player", { undo_before: { entity_id: "pj", runtime: null, scene: null } })])?.before?.inventory).toBeUndefined();
  });

  it("ADR 0123 : rend les sacs d'autres fiches remplis pendant le tour (un voleur), le plus ancien relevé par fiche", () => {
    const sac = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 2, ep: 0, sp: 0, cp: 0 } };
    const tour = lastUndoableTurn([
      ev("a", 1, "player_action", "player", { undo_before: { entity_id: "pj", runtime: null, scene: null } }),
      ev("p", 2, "rule_application", "system", { others_inventory_before: [{ entity_id: "voleur", inventory: sac }, { entity_id: "x", inventory: null }] }),
      ev("q", 3, "rule_application", "system", { others_inventory_before: [{ entity_id: "voleur", inventory: { autre: 1 } }, { pas: "valide" }] }),
    ]);
    expect(tour?.othersInventoryBefore).toEqual([{ entity_id: "voleur", inventory: sac }, { entity_id: "x", inventory: null }]);
    expect(lastUndoableTurn(journal)?.othersInventoryBefore).toBeUndefined();
  });

  it("V4-24 : le sac du personnage relevé avant la récompense d'une quête ne remplace pas celui d'avant le tour", () => {
    const avantDon = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 1, ep: 0, sp: 0, cp: 0 } };
    const apresDon = { ...avantDon, currency: { pp: 0, gp: 9, ep: 0, sp: 0, cp: 0 } };
    const recompense = ev("w", 2, "world_update", "system", { others_inventory_before: [{ entity_id: "pj", inventory: apresDon }] });
    const avecDon = lastUndoableTurn([ev("a", 1, "player_action", "player", { undo_before: { entity_id: "pj", runtime: null, scene: null, inventory: avantDon } }), recompense]);
    expect(avecDon?.before?.inventory).toEqual(avantDon);
    expect(avecDon?.othersInventoryBefore).toBeUndefined();
    // Sans échange ce tour, le relevé de la récompense est le seul.
    const sansDon = lastUndoableTurn([ev("a", 1, "player_action", "player", { undo_before: { entity_id: "pj", runtime: null, scene: null } }), recompense]);
    expect(sansDon?.othersInventoryBefore).toEqual([{ entity_id: "pj", inventory: apresDon }]);
  });

  it("V3.2-94 : rend les quêtes changées pendant le tour, le plus ancien relevé par bloc", () => {
    const avant = { __v: 1, state: "not_started" };
    const tour = lastUndoableTurn([
      ev("a", 1, "player_action", "player", { undo_before: { entity_id: "pj", runtime: null, scene: null } }),
      ev("w", 2, "world_update", "system", { quest_before: { block_id: "q1", data: avant } }),
      ev("x", 3, "world_update", "system", { quest_before: { block_id: "q1", data: { __v: 1, state: "in_progress" } } }),
      ev("y", 4, "world_update", "system", { quest_before: { pas: "valide" } }),
    ]);
    expect(tour?.questsBefore).toEqual([{ block_id: "q1", data: avant }]);
    expect(lastUndoableTurn(journal)?.questsBefore).toBeUndefined();
  });

  it("V3.2-112 : rend les intrigues changées pendant le tour (quête née, intrigue aidée), le plus ancien relevé par bloc", () => {
    const avant = { __v: 1, stage: 0 };
    const tour = lastUndoableTurn([
      ev("a", 1, "player_action", "player", { undo_before: { entity_id: "pj", runtime: null, scene: null } }),
      ev("w", 2, "world_update", "system", { note: "", intrigue_before: { block_id: "i1", data: avant } }),
      ev("x", 3, "world_update", "system", { note: "", intrigue_before: { block_id: "i1", data: { __v: 1, stage: 1 } } }),
      ev("y", 4, "world_update", "system", { intrigue_before: { pas: "valide" } }),
    ]);
    expect(tour?.intriguesBefore).toEqual([{ block_id: "i1", data: avant }]);
    expect(lastUndoableTurn(journal)?.intriguesBefore).toBeUndefined();
  });

  it("V3.2-112 : rend les effets d'une intrigue déjouée pendant le tour, le premier relevé d'un bloc ou d'une attitude", () => {
    const tour = lastUndoableTurn([
      ev("a", 1, "player_action", "player", { undo_before: { entity_id: "pj", runtime: null, scene: null } }),
      ev("b", 2, "world_update", "system", { note: "", intrigue_effect: { kind: "block_before", block_id: "regime", data: { v: 1 } } }),
      ev("c", 3, "world_update", "system", { note: "", intrigue_effect: { kind: "block_before", block_id: "regime", data: { v: 2 } } }),
      ev("d", 4, "world_update", "system", { note: "", intrigue_effect: { kind: "attitude_before", campaign_id: "c", source: "x", target: "y", axes: { trust: 10 } } }),
      ev("e", 5, "world_update", "system", { note: "", intrigue_effect: { kind: "attitude_before", campaign_id: "c", source: "x", target: "y", axes: { trust: 0 } } }),
      ev("f", 6, "world_update", "system", { note: "", intrigue_effect: { kind: "relation_added", source: "x", type: "hates", target: "y" } }),
      ev("g", 7, "world_update", "system", { note: "", intrigue_effect: { kind: "timeline_entry_added", entry_id: "t1" } }),
      ev("h", 8, "world_update", "system", { note: "", intrigue_effect: { kind: "block_created", entity_id: "ville", block_type: "regime" } }),
      ev("i", 9, "world_update", "system", { note: "", intrigue_effect: { kind: "inconnu" } }),
    ]);
    expect(tour?.intrigueEffects).toEqual([
      { kind: "block_before", block_id: "regime", data: { v: 1 } },
      { kind: "attitude_before", campaign_id: "c", source: "x", target: "y", axes: { trust: 10 } },
      { kind: "relation_added", source: "x", type: "hates", target: "y" },
      { kind: "timeline_entry_added", entry_id: "t1" },
      { kind: "block_created", entity_id: "ville", block_type: "regime" },
    ]);
    expect(lastUndoableTurn(journal)?.intrigueEffects).toBeUndefined();
  });

  it("V3.2-145 : ce que les intrigues ont fait vivre pendant le tour (fiche née, intrigue avancée, indice posé) se défait avec lui", () => {
    const tour = lastUndoableTurn([
      ev("a", 1, "player_action", "player", { undo_before: { entity_id: "pj", runtime: null, scene: null } }),
      ev("b", 2, "world_update", "system", { note: "", intrigue_before: { block_id: "intrigue-1", data: { stage: 0 } } }),
      ev("c", 3, "world_update", "system", { note: "", intrigue_effect: { kind: "entity_created", entity_id: "fiche-neuve" } }),
      ev("d", 4, "world_update", "system", { note: "", intrigue_effect: { kind: "block_before", block_id: "texte-garin", data: { segments: [] } } }),
      ev("e", 5, "world_update", "system", { note: "", intrigue_effect: { kind: "entity_created" } }),
    ]);
    expect(tour?.intriguesBefore).toEqual([{ block_id: "intrigue-1", data: { stage: 0 } }]);
    expect(tour?.intrigueEffects).toEqual([
      { kind: "entity_created", entity_id: "fiche-neuve" },
      { kind: "block_before", block_id: "texte-garin", data: { segments: [] } },
    ]);
    expect(tour?.eventIds).toContain("c");
  });

  it("un tour sans état relevé (journal d'avant V3-F2) se défait sans restaurer d'état", () => {
    expect(lastUndoableTurn([ev("a", 1, "player_action", "player"), ev("n", 2, "narration", "ai")])).toMatchObject({ startId: "a", before: null });
  });

  it("rien à annuler : journal vide, ou seulement des événements sans action de la joueuse", () => {
    expect(lastUndoableTurn([])).toBeNull();
    expect(lastUndoableTurn([ev("n", 1, "narration", "ai"), ev("w", 2, "world_update", "system")])).toBeNull();
  });

  it("un jet du MJ ou du combat ne commence pas un tour du solo", () => {
    expect(lastUndoableTurn([ev("c", 1, "combat", "gm"), ev("r", 2, "roll", "gm")])).toBeNull();
  });
});

describe("participantsBefore (V3.2-119) — les lignes de combat d'avant le tour", () => {
  it("chaque ligne touchée par le tour, telle qu'au premier changement ; ni un combat, ni une annulation de la table", () => {
    const journal = [
      ev("t1", 1, "roll", "player", { undo_before: { entity_id: "pj", runtime: null, scene: null } }),
      ev("c1", 2, "combat", "gm", { combatId: "k1", target: "participant", targetId: "g1", before: { id: "g1", hp_current: 7, conditions: [] }, after: { id: "g1", hp_current: 3, conditions: [] } }),
      ev("c2", 3, "combat", "gm", { combatId: "k1", target: "participant", targetId: "g1", before: { id: "g1", hp_current: 3, conditions: [] }, after: { id: "g1", hp_current: 3, conditions: ["paralyzed"] } }),
      ev("c3", 4, "combat", "gm", { combatId: "k1", target: "combat", targetId: "k1", before: { round: 1 }, after: { round: 2 } }),
      ev("c4", 5, "combat", "gm", { combatId: "k1", target: "participant", targetId: "g2", before: { id: "g2", hp_current: 5 }, after: { id: "g2", hp_current: 9 }, is_undo: true }),
    ];
    expect(lastUndoableTurn(journal)?.participantsBefore).toEqual([{ combatId: "k1", participantId: "g1", before: { id: "g1", hp_current: 7, conditions: [] } }]);
  });

  it("un tour qui ne touche aucune ligne n'en relève aucune", () => {
    expect(lastUndoableTurn([ev("t1", 1, "player_action", "player", {})])?.participantsBefore).toBeUndefined();
  });
});

describe("tourDAvant (V5-41)", () => {
  const usage = (combat = "c1") => ({ participant_id: "l1", combat_id: combat, turn_usage: {} });
  const tour = (id: string, seq: number, plus: Record<string, unknown> = {}, combat = "c1") => ev(id, seq, "roll", "player", { undo_before: { entity_id: "pj", runtime: { hp: seq }, scene: null, turn_usage: usage(combat) }, ...plus });
  const coup = (id: string, seq: number, ligne: string, hp: number) => ev(id, seq, "combat", "system", { target: "participant", targetId: ligne, combatId: "c1", before: { hp_current: hp } });
  const p = { combatId: "c1", enCours: false };

  it("rend le tour précédent entier, avec les lignes d'avant", () => {
    const j = [tour("a", 1), coup("x", 2, "gob", 7), tour("b", 3), coup("y", 4, "gob", 3), coup("z", 5, "chef", 20)];
    expect(tourDAvant(j, p)).toMatchObject({ startId: "b", eventIds: ["b", "y", "z"], participantsBefore: [{ participantId: "gob", before: { hp_current: 3 } }, { participantId: "chef" }] });
    // Un geste a déjà ouvert le tour : on reprend celui d'avant, et ce geste avec lui.
    expect(tourDAvant(j, { ...p, enCours: true })).toMatchObject({ startId: "a", eventIds: ["a", "x", "b", "y", "z"], participantsBefore: [{ participantId: "gob", before: { hp_current: 7 } }, { participantId: "chef" }] });
  });

  it("refuse le premier round, un autre combat, et un round déjà repris", () => {
    expect(tourDAvant([], p)).toBeNull();
    expect(tourDAvant([tour("a", 1)], { ...p, enCours: true })).toBeNull();
    expect(tourDAvant([tour("a", 1, { combat_opened_id: "c1" })], p)).toBeNull();
    expect(tourDAvant([tour("a", 1, {}, "c0")], p)).toBeNull();
    const repris = [tour("a", 1), tour("r", 2, { rewind: { event_ids: ["a"], from_seq: 1 } })];
    expect(tourDAvant(repris, p)).toBeNull();
    expect(tourDAvant([...repris, tour("a2", 3)], p)).toMatchObject({ startId: "a2" });
  });
});
