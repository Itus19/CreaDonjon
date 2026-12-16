import { describe, expect, it, vi } from "vitest";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { allumer, lumiereDeLObjet } from "@/src/core/rules/lumieres";

vi.mock("server-only", () => ({}));
const { zonesDuPlan } = await import("./zonesLecture");

/** V4-187 (esquisse A du halo) — la lumière en rond de chaque jeton posé, envoyée au plan avec les zones. */

const ligne = (id: string, entity_id: string | null, conditions: string[], pos: [number, number] | null = [0, 0]) =>
  ({ id, entity_id, label: id, conditions, pos_x: pos?.[0] ?? null, pos_y: pos?.[1] ?? null }) as unknown as CombatParticipantRow;

describe("zonesDuPlan : les halos", () => {
  it("un halo par ligne posée qui porte une lumière (marque ou effet), seulement pour les lignes visibles", () => {
    const torche: ActiveDurableEffect = allumer(lumiereDeLObjet("torch")!, { ligneId: "t1", porteur: "pj-1", round: 1 });
    const lignes = [ligne("p1", "pj-1", []), ligne("g1", null, ["lumiere:candle"]), ligne("g2", null, []), ligne("g3", null, ["lumiere:torch"], null)];
    const zones = zonesDuPlan([torche], lignes, new Set(["pj-1"]));
    expect(zones.map((z) => [z.id, z.halo])).toEqual([
      ["halo:p1", { vive: 6, faible: 6 }],
      ["halo:g1", { vive: 1.5, faible: 1.5 }],
    ]);
    expect(zonesDuPlan([torche], lignes, new Set(["pj-1"]), new Set(["g1"])).map((z) => z.id)).toEqual(["halo:g1"]);
  });
});
