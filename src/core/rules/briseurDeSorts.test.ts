import { describe, expect, it } from "vitest";
import { emplacementGardeSiEchec, emplacementRendu, maitriseAuTestDuSort } from "./briseurDeSorts";

describe("V4-197 — Briseur de sorts", () => {
  const marques = [{ target: "spell_check_proficiency.dissiper" }, { target: "spell_slot_kept_on_fail.contrer" }];

  it("la maîtrise s'ajoute au test du seul sort marqué", () => {
    expect(maitriseAuTestDuSort(marques, "dissiper", 4)).toBe(4);
    expect(maitriseAuTestDuSort(marques, "contrer", 4)).toBe(0);
  });

  it("l'emplacement n'est gardé que pour le sort marqué", () => {
    expect(emplacementGardeSiEchec(marques, "contrer")).toBe(true);
    expect(emplacementGardeSiEchec(marques, "dissiper")).toBe(false);
  });

  it("rend un emplacement ordinaire de ce niveau, sinon un de pacte, sinon rien", () => {
    expect(emplacementRendu({ spell_slots_used: { "3": 2 }, pact_slots_used: 0 }, 3, null)).toEqual({ spell_slots_used: { "3": 1 } });
    expect(emplacementRendu({ spell_slots_used: {}, pact_slots_used: 1 }, 3, { slotLevel: 3 })).toEqual({ pact_slots_used: 0 });
    expect(emplacementRendu({ spell_slots_used: {}, pact_slots_used: 0 }, 3, { slotLevel: 3 })).toBeNull();
  });
});
