import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { EMPTY_TURN_USAGE } from "@/src/core/rules/rollWindow";
import { vueVigilant } from "./vigilantTable";

const ligne = (id: string, entityId: string | null, initiative: number | null, once: Record<string, string> = {}, autre: Partial<CombatParticipantRow> = {}): CombatParticipantRow =>
  ({ id, entity_id: entityId, label: id, initiative, is_ally: true, conditions: [], hidden_from_players: false, turn_usage: { ...EMPTY_TURN_USAGE, once }, ...autre }) as unknown as CombatParticipantRow;

describe("V4-191 — la vue Vigilant d'une joueuse à la table", () => {
  it("la joueuse au don voit sa fenêtre et tous ses alliés", () => {
    const vue = vueVigilant([ligne("ilse", "e-ilse", 6, { "vigilant:offre": "1" }), ligne("brann", "e-brann", 17), ligne("garde", "e-garde", 9), ligne("ogre", null, 12, {}, { is_ally: false })], "e-ilse", new Set(["e-ilse", "e-brann"]));
    expect(vue?.offre).toEqual({
      ligneId: "ilse",
      monInitiative: 6,
      partenaires: [
        { id: "brann", label: "brann", initiative: 17, neutralise: false, pnj: false },
        { id: "garde", label: "garde", initiative: 9, neutralise: false, pnj: true },
      ],
      attente: null,
    });
    expect(vue?.demande).toBeUndefined();
  });

  it("une demande partie se voit « en attente », et l'allié voit la question", () => {
    const lignes = [ligne("ilse", "e-ilse", 6, { "vigilant:offre": "1" }), ligne("brann", "e-brann", 17, { "vigilant:demande": "ilse" })];
    expect(vueVigilant(lignes, "e-ilse")?.offre?.attente).toEqual({ id: "brann", label: "brann" });
    expect(vueVigilant(lignes, "e-brann")).toEqual({ demande: { allieId: "brann", de: { id: "ilse", label: "ilse", initiative: 6 }, monInitiative: 17 } });
  });

  it("rien à montrer sans offre ni demande", () => {
    expect(vueVigilant([ligne("brann", "e-brann", 17)], "e-brann")).toBeNull();
    expect(vueVigilant([ligne("brann", "e-brann", 17)], "e-autre")).toBeNull();
  });
});
