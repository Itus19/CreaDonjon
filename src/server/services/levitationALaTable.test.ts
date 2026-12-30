import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { effectToRow, instantiateDurableEffect } from "@/src/core/rules/durableEffects";
import { MARQUE_SUSPENDU } from "@/src/core/rules/enVol";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

vi.mock("server-only", () => ({}));
const lu = vi.hoisted(() => ({ rows: [] as unknown[], patchs: [] as { participantId: string; conditions: unknown }[] }));
vi.mock("@/src/server/repos/activeEffects", async (orig) => ({ ...(await orig<object>()), listFeatureEffectsForBearers: vi.fn(async () => lu.rows) }));
vi.mock("@/src/server/services/combats", async (orig) => ({
  ...(await orig<object>()),
  patchCombatParticipant: vi.fn(async (_s: unknown, p: { participantId: string; patch: { conditions: unknown } }) => {
    lu.patchs.push({ participantId: p.participantId, conditions: p.patch.conditions });
  }),
}));
const { descentesDouces } = await import("./volALaTable");

/** V4-195 — Lévitation : l'effet porte la créature à 6 m au plus ; fini, elle redescend doucement. */
const EFFETS = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")) as Record<string, { payload: unknown }>;
const levitation = () => {
  const bloc = zActivationBlockData.parse({ activations: [], ...(EFFETS["levitate"]!.payload as object) });
  const def = bloc.durable_effects[0]!;
  return { ...instantiateDurableEffect(def, { activationId: "levitate", bearer: "participant:l-gob", source: "mage", locale: "fr", round: 1, currentTurn: "mage" }), ruleKey: "levitate" };
};
const ligne = (p: Partial<CombatParticipantRow> & { id: string }): CombatParticipantRow =>
  ({ entity_id: null, is_ally: false, conditions: [], label: p.id, ...p }) as unknown as CombatParticipantRow;

describe("V4-195 — Lévitation à la table", () => {
  it("l'effet dit sa hauteur et son vol stationnaire", () => {
    expect(levitation().modifiers.map((m) => m.target)).toEqual(["fly.hover", "levitation.max_m"]);
  });
  it("au début d'un tour, la créature suspendue dont la Lévitation dure reste en l'air ; finie, elle redescend doucement", async () => {
    const gob = ligne({ id: "l-gob", label: "Gobelin", conditions: ["en_vol:6", MARQUE_SUSPENDU] as never });
    lu.patchs.length = 0;
    lu.rows = [{ ...effectToRow(levitation(), "levitate"), id: "r1", combat_participant_id: "l-gob", entity_id: null }];
    expect(await descentesDouces({} as never, { campaignId: "c", lignes: [gob], pcEntityIds: new Set(), actorUserId: "u" })).toEqual([]);
    lu.rows = [];
    const phrases = await descentesDouces({} as never, { campaignId: "c", lignes: [gob], pcEntityIds: new Set(), actorUserId: "u" });
    expect(phrases[0]).toContain("redescend doucement");
    expect(lu.patchs).toEqual([{ participantId: "l-gob", conditions: [] }]);
  });
});
