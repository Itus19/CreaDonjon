import { describe, expect, it } from "vitest";
import { derouleDuCombat } from "./derouleCombat";
import type { JournalEvent } from "./turnUndo";

let seq = 0;
const ev = (kind: string, payload: Record<string, unknown>, id = `e${seq + 1}`): JournalEvent => ({ id, seq: ++seq, kind, actor: "player", payload });

describe("derouleDuCombat — V3.2-67", () => {
  it("round par round : les faits du personnage, puis ceux des PNJ qui ferment le round", () => {
    seq = 0;
    const journal = [
      ev("roll", { facts: ["Avant le combat."] }),
      ev("roll", { combat_opened_id: "c1", facts: ["Le combat commence : Bram contre Mabelle.", "Bram attaque Mabelle : 15 contre CA 12 — touché."] }),
      ev("narration", { text: "Récit." }),
      ev("rule_application", { source: "npc_turns", combat_id: "c1", changes_text: ["Mabelle frappe Bram : 4 dégâts."] }),
      ev("roll", { facts: ["Bram attaque Mabelle : 8 contre CA 12 — raté."] }),
      ev("rule_application", { source: "npc_turns", combat_id: "c1", combat_fini: true, changes_text: ["Mabelle s'enfuit.", "Le combat est terminé."] }),
      ev("roll", { facts: ["Après le combat."] }),
    ];
    expect(derouleDuCombat(journal, "c1", false)).toEqual([
      { round: 1, faits: ["Le combat commence : Bram contre Mabelle.", "Bram attaque Mabelle : 15 contre CA 12 — touché.", "Mabelle frappe Bram : 4 dégâts."] },
      { round: 2, faits: ["Bram attaque Mabelle : 8 contre CA 12 — raté.", "Mabelle s'enfuit.", "Le combat est terminé."] },
    ]);
  });

  it("un combat en cours garde son round entamé", () => {
    seq = 0;
    const journal = [ev("roll", { combat_opened_id: "c1", facts: ["Le combat commence."] })];
    expect(derouleDuCombat(journal, "c1", true)).toEqual([{ round: 1, faits: ["Le combat commence."] }]);
  });

  it("un tour annulé n'y figure pas", () => {
    seq = 0;
    const journal = [
      ev("roll", { combat_opened_id: "c1", facts: ["Le combat commence."] }),
      ev("roll", { facts: ["Coup annulé."] }, "annule"),
      ev("system", { undo_turn: { event_ids: ["annule"] } }),
    ];
    const rounds = derouleDuCombat(journal, "c1", true);
    expect(JSON.stringify(rounds)).not.toContain("Coup annulé");
  });

  it("un combat sans trace d'ouverture, ou fini sans round marqué (avant ce ticket) : null", () => {
    seq = 0;
    expect(derouleDuCombat([ev("roll", { facts: ["x"] })], "c1", false)).toBeNull();
    seq = 0;
    expect(derouleDuCombat([ev("roll", { combat_opened_id: "c1", facts: ["x"] })], "c1", false)).toBeNull();
  });
});

describe("derouleDuCombat — V3.2-68", () => {
  it("les PNJ qui jouent avant le personnage restent dans le premier round", () => {
    seq = 0;
    const journal = [
      ev("roll", { combat_opened_id: "c1", facts: ["Le combat commence.", "Bram — Initiative : 9 (dé : 7)."] }),
      ev("rule_application", { source: "npc_turns", combat_id: "c1", avant_le_pj: true, changes_text: ["Mabelle frappe Bram."] }),
      ev("roll", { facts: ["Bram attaque Mabelle — raté."] }),
      ev("rule_application", { source: "npc_turns", combat_id: "c1", changes_text: ["Le garde s'approche."] }),
    ];
    expect(derouleDuCombat(journal, "c1", true)).toEqual([
      { round: 1, faits: ["Le combat commence.", "Bram — Initiative : 9 (dé : 7).", "Mabelle frappe Bram.", "Bram attaque Mabelle — raté.", "Le garde s'approche."] },
    ]);
  });

  it("V4-126 : les PNJ joués entre les deux tours du Voleur restent dans le round 1", () => {
    seq = 0;
    const journal = [
      ev("roll", { combat_opened_id: "c1", facts: ["Le combat commence."] }),
      ev("roll", { facts: ["Nyx frappe l'ogre."] }),
      ev("rule_application", { source: "npc_turns", combat_id: "c1", second_tour: true, changes_text: ["L'ogre frappe Nyx.", "Nyx joue un second tour (Réflexes de voleur)."] }),
      ev("roll", { facts: ["Nyx frappe encore."] }),
      ev("rule_application", { source: "npc_turns", combat_id: "c1", changes_text: ["Le loup mord Nyx."] }),
    ];
    expect(derouleDuCombat(journal, "c1", true)).toEqual([
      { round: 1, faits: ["Le combat commence.", "Nyx frappe l'ogre.", "L'ogre frappe Nyx.", "Nyx joue un second tour (Réflexes de voleur).", "Nyx frappe encore.", "Le loup mord Nyx."] },
    ]);
  });
});
