import { describe, expect, it, vi } from "vitest";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

vi.mock("server-only", () => ({}));
const { reveilsDesLignes } = await import("./zonesLecture");

/** V4-195 — « Secouer {allié} » à la table : qui la ligne peut tirer d'un sommeil ou d'une hébétude. */
const ligne = (p: Partial<CombatParticipantRow> & { id: string }): CombatParticipantRow =>
  ({ entity_id: null, label: p.id, is_ally: true, conditions: [], pos_x: null, pos_y: null, ...p }) as unknown as CombatParticipantRow;
const effet = (bearer: string, conditions: string[], endsOn: ActiveDurableEffect["endsOn"]): ActiveDurableEffect =>
  ({ instanceId: `e-${bearer}`, effectId: "x", activationId: "x", label: "x", bearer, source: "s", conditions, modifiers: [], concentration: true, endsOn, remainingRounds: 10, untilTurnEnd: null, untilRest: false, tokenGrants: null, tokenUsesLeft: 0, startedRound: 1 }) as ActiveDurableEffect;

const pj = ligne({ id: "l-pj", entity_id: "pj", label: "Ysolde", pos_x: 0, pos_y: 0 } as Partial<CombatParticipantRow> & { id: string });
const brann = ligne({ id: "l-brann", label: "Brann", pos_x: 1.5, pos_y: 0 } as Partial<CombatParticipantRow> & { id: string });
const loin = ligne({ id: "l-loin", label: "Mira", pos_x: 6, pos_y: 0 } as Partial<CombatParticipantRow> & { id: string });
const orc = ligne({ id: "l-orc", label: "Orc", is_ally: false, pos_x: 1.5, pos_y: 1.5 } as Partial<CombatParticipantRow> & { id: string });
const pcs = new Set(["pj"]);

describe("V4-195 — secouer un allié à la table", () => {
  it("l'allié hébété à son contact est offert ; le lointain et l'ennemi non", () => {
    const hebete = [{ event: "damage_taken" as const, subject: "bearer" as const }, { event: "shaken" as const }];
    const effets = [effet("participant:l-brann", ["charmed", "incapacitated"], hebete), effet("participant:l-loin", ["charmed"], hebete), effet("participant:l-orc", ["charmed"], hebete)];
    expect(reveilsDesLignes(effets, [pj, brann, loin, orc], pcs, [pj])).toEqual([{ participantId: "l-pj", allieId: "l-brann", allie: "Brann", dort: false }]);
  });

  it("un sommeil (Inconscient, fin sur dégâts) se dit endormi ; un Charmé sans fin `shaken` n'est pas offert", () => {
    expect(reveilsDesLignes([effet("participant:l-brann", ["unconscious"], [{ event: "damage_taken", subject: "bearer" }])], [pj, brann], pcs, [pj])).toEqual([{ participantId: "l-pj", allieId: "l-brann", allie: "Brann", dort: true }]);
    expect(reveilsDesLignes([effet("participant:l-brann", ["charmed"], [{ event: "damage_taken", subject: "bearer" }])], [pj, brann], pcs, [pj])).toEqual([]);
  });
});
