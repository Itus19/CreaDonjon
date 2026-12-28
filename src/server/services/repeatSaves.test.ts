import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";

/**
 * V4-184 — la sauvegarde refaite à la fin du tour du porteur, quand l'effet s'aggrave à son second échec
 * (Souffle de sommeil, Souffle paralysant). Lectures, écritures et dé simulés.
 */

let lignesDEffets: { id: string; label: string; source_key: string; modifiers: unknown; duration: unknown; payload: unknown }[] = [];
const majEffets: { id: string; patch: { duration?: unknown; payload?: unknown } }[] = [];
const majLignes: { id: string; patch: Record<string, unknown> }[] = [];
const expirations: unknown[] = [];
const poses: unknown[] = [];
let de = 5;

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => ({ id: "camp", worldId: "w" }) }));
vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignCharacters: async () => [{ entity_id: "pj", is_pc: true }] }));
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => lignesDEffets,
  updateFeatureEffect: async (_s: unknown, id: string, patch: { duration?: unknown; payload?: unknown }) => {
    majEffets.push({ id, patch });
  },
  insertFeatureEffect: async (_s: unknown, e: unknown) => {
    poses.push(e);
    return { id: "r1" };
  },
}));
vi.mock("@/src/server/repos/combats", () => ({
  updateCombatParticipant: async (_s: unknown, id: string, patch: Record<string, unknown>) => {
    majLignes.push({ id, patch });
  },
  getCombatById: async () => ({ id: "c", lighting: "bright", obstacles: obstaclesDuPlan }),
  listCombatParticipants: async () => [{ id: "lpj", entity_id: "pj", label: "Ysolde", conditions: [], pos_x: posDeLaSource, pos_y: posDeLaSource === null ? null : 0.75, hp_current: 10 }],
}));
let vueDeLaSource: "clear" | "unseen" = "clear";
let obstaclesDuPlan: { c: number; r: number; k: string }[] = [];
let posDeLaSource: number | null = null;
vi.mock("@/src/server/services/combatPerception", () => ({ attackSightFor: async () => ({ sight: "normal", attackerSees: vueDeLaSource, targetSees: "clear" }) }));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => ({ id: "ev" }), nextEventSeq: async () => 1 }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/services/effectExpiry", () => ({
  expireFeatureEffects: async (_s: unknown, p: { events: unknown[] }) => {
    expirations.push(...p.events);
  },
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => de - 1 } }));
vi.mock("@/src/server/services/participantSave", () => ({ targetSaveBonus: async () => ({ bonus: 1, dice: [] }) }));
vi.mock("@/src/server/services/resistanceLegendaire", () => ({ decompterResistancesLegendaires: async () => undefined }));

const { rollRepeatSavesAtTurnEnd } = await import("./repeatSaves");
const supabase = {} as SupabaseClient<Database>;

const sommeil: ActiveDurableEffect = {
  instanceId: "e1",
  effectId: "sleep-breath",
  activationId: "cast:sleep-breath",
  label: "Sleep Breath",
  bearer: "pj",
  source: "participant:d",
  conditions: ["incapacitated"],
  modifiers: [],
  concentration: false,
  endsOn: [],
  remainingRounds: null,
  untilTurnEnd: null,
  untilRest: false,
  tokenGrants: null,
  tokenUsesLeft: 0,
  startedRound: 1,
  repeatSave: { ability: "con", dc: 11, escalate: { conditions: ["unconscious"], repeat: false, rounds: 10, endsOnDamage: true } },
};
const ligne = { id: "lpj", entity_id: "pj", label: "Ysolde", conditions: ["incapacitated", "prone"] } as unknown as CombatParticipantRow;

beforeEach(() => {
  lignesDEffets = [{ id: "e1", ...effectToRow(sommeil, "sleep-breath") }];
  majEffets.length = 0;
  majLignes.length = 0;
  expirations.length = 0;
});

describe("V4-184 — la sauvegarde refaite qui aggrave l'état", () => {
  it("ratée : Neutralisé devient Inconscient, pour 1 minute, sans sauvegarde refaite", async () => {
    de = 5;
    const jets = await rollRepeatSavesAtTurnEnd(supabase, { campaignId: "camp", combatId: "c", ending: ligne, actorUserId: "u" });
    expect(jets[0]?.passed).toBe(false);
    expect(majEffets).toHaveLength(1);
    expect(majEffets[0]!.patch.duration).toEqual({ remainingRounds: 10, untilTurnEnd: null, untilRest: false });
    expect(majEffets[0]!.patch.payload).toMatchObject({ conditions: ["unconscious"], endsOn: [{ event: "damage_taken", subject: "bearer" }] });
    expect((majEffets[0]!.patch.payload as { repeatSave?: unknown }).repeatSave).toBeUndefined();
    expect(majLignes).toEqual([{ id: "lpj", patch: { conditions: ["prone", "unconscious"] } }]);
    expect(expirations).toEqual([]);
  });

  it("réussie : l'effet prend fin, rien ne s'aggrave", async () => {
    de = 15;
    await rollRepeatSavesAtTurnEnd(supabase, { campaignId: "camp", combatId: "c", ending: ligne, actorUserId: "u" });
    expect(majEffets).toEqual([]);
    expect(expirations).toEqual([{ kind: "save_passed", effectInstanceId: "e1" }]);
  });
});

describe("V4-195 — Malédiction : le JS du début de tour qui fait perdre l'action", () => {
  const maudit: ActiveDurableEffect = { ...sommeil, instanceId: "m1", effectId: "bestow-curse-action", label: "Malédiction (action perdue)", conditions: [], repeatSave: { ability: "wis", dc: 14, on: "turn_start", holdOnFail: { restrictions: ["no_action"] } } };
  const gobelin = { id: "lg", entity_id: "g", label: "Gobelin", conditions: [] } as unknown as CombatParticipantRow;

  it("raté : l'action interdite jusqu'à la fin du tour, datée par la ligne ; la malédiction reste", async () => {
    lignesDEffets = [{ id: "m1", ...effectToRow({ ...maudit, bearer: "participant:lg" }, "bestow-curse") }];
    poses.length = 0;
    de = 5;
    const jets = await rollRepeatSavesAtTurnEnd(supabase, { campaignId: "camp", combatId: "c", ending: gobelin, actorUserId: "u", quand: "turn_start", acteurDuTour: "participant:lg" });
    expect(jets[0]).toMatchObject({ passed: false, retenu: true });
    expect(expirations).toHaveLength(0);
    expect(majEffets).toHaveLength(0);
    expect(poses).toHaveLength(1);
    expect(poses[0]).toMatchObject({ bearer: { participantId: "lg" }, duration: { untilTurnEnd: { actor: "participant:lg", left: 1 } }, payload: { restrictions: ["no_action"] } });
  });

  it("réussi : rien n'est posé ni retiré", async () => {
    lignesDEffets = [{ id: "m1", ...effectToRow({ ...maudit, bearer: "participant:lg" }, "bestow-curse") }];
    poses.length = 0;
    de = 18;
    const jets = await rollRepeatSavesAtTurnEnd(supabase, { campaignId: "camp", combatId: "c", ending: gobelin, actorUserId: "u", quand: "turn_start" });
    expect(jets[0]?.passed).toBe(true);
    expect(jets[0]?.retenu).toBeUndefined();
    expect(poses).toHaveLength(0);
    expect(expirations).toHaveLength(0);
  });
});

describe("V4-195 — Terreur : le JS refait seulement hors de vue du lanceur", () => {
  const terreur: ActiveDurableEffect = { ...sommeil, instanceId: "t1", effectId: "fear", label: "Terreur", bearer: "participant:lg", source: "pj", conditions: ["frightened"], repeatSave: { ability: "wis", dc: 14, siLaSourceNeSeVoitPas: true } };
  const gobelin = { id: "lg", entity_id: "g", label: "Gobelin", conditions: ["frightened"] } as unknown as CombatParticipantRow;

  it("le lanceur en vue : aucun jet", async () => {
    lignesDEffets = [{ id: "t1", ...effectToRow(terreur, "fear") }];
    vueDeLaSource = "clear";
    de = 18;
    expect(await rollRepeatSavesAtTurnEnd(supabase, { campaignId: "camp", combatId: "c", ending: gobelin, actorUserId: "u" })).toEqual([]);
  });

  it("un mur peint sur le plan entre elle et le lanceur la cache : le jet (V4-195)", async () => {
    lignesDEffets = [{ id: "t1", ...effectToRow(terreur, "fear") }];
    vueDeLaSource = "clear";
    posDeLaSource = 0.75;
    obstaclesDuPlan = [{ c: 2, r: 0, k: "wall" }];
    de = 18;
    const pose = { ...gobelin, pos_x: 6.75, pos_y: 0.75, hp_current: 7 } as unknown as CombatParticipantRow;
    const jets = await rollRepeatSavesAtTurnEnd(supabase, { campaignId: "camp", combatId: "c", ending: pose, actorUserId: "u" });
    expect(jets[0]?.passed).toBe(true);
    obstaclesDuPlan = [];
    expect(await rollRepeatSavesAtTurnEnd(supabase, { campaignId: "camp", combatId: "c", ending: pose, actorUserId: "u" })).toEqual([]);
    posDeLaSource = null;
  });

  it("hors de vue : le jet, et une réussite finit la Terreur", async () => {
    lignesDEffets = [{ id: "t1", ...effectToRow(terreur, "fear") }];
    vueDeLaSource = "unseen";
    de = 18;
    const jets = await rollRepeatSavesAtTurnEnd(supabase, { campaignId: "camp", combatId: "c", ending: gobelin, actorUserId: "u" });
    expect(jets[0]?.passed).toBe(true);
    expect(expirations).toEqual([{ kind: "save_passed", effectInstanceId: "t1" }]);
  });
});
