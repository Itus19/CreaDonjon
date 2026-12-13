import { describe, expect, it } from "vitest";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { conduitesDesLignes } from "./zonesDuPlan";

/** V4-114 (esquisse table A) — les pastilles de conduite de l'écran de bataille, lues sur les effets déjà chargés. */

const ligne = (id: string, entity_id: string | null = null) => ({ id, entity_id, label: id }) as unknown as CombatParticipantRow;
const effet = (bearer: string, extra: Partial<ActiveDurableEffect>) => ({ id: `e-${bearer}`, bearer, source: "participant:mage", label: "Injonction", ...extra }) as unknown as ActiveDurableEffect;

describe("conduitesDesLignes", () => {
  it("rattache l'effet à sa ligne, qu'elle porte une clé de PJ ou de participant", () => {
    const lignes = [ligne("p1", "pj-1"), ligne("g1"), ligne("g2")];
    const effets = [
      effet("pj-1", { conduct: { order: "grovel" } }),
      effet("participant:g2", { label: "Confusion", conduct: { table: { die: 10, entries: [{ from: 1, to: 10, order: "halt" }] } }, tirage: { stamp: "2:1", roll: 4, die: 10, order: "halt", geste: { kind: "halt" } } }),
      effet("participant:g1", { label: "Bénédiction" }),
    ];
    expect(conduitesDesLignes(effets, lignes, new Set(["pj-1"]))).toEqual([
      { participantId: "p1", texte: "Injonction · « À terre »" },
      { participantId: "g2", texte: "Confusion · d10 = 4 : ne bouge pas, ne fait rien" },
    ]);
  });
});
