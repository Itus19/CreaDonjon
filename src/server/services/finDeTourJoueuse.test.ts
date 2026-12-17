import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-170 (ADR 0177) — « Finir mon tour » d'une joueuse. Le MJ ne passe le tour
 * que si la ligne demandée est celle dont c'est le tour, au round et au tour
 * vus, et que la table le permet ; une seule fois ; jamais en arrière. Le
 * passage est celui du clic du MJ (`advanceCombatTurnWithPcStart`). La base est simulée.
 */
vi.mock("server-only", () => ({}));
const MOI = "11111111-1111-4111-8111-111111111111";
const AUTRE = "22222222-2222-4222-8222-222222222222";
const U = "33333333-3333-4333-8333-333333333333";
const etat = {
  combat: { id: "c1", campaign_id: "camp", status: "running", round: 2, turn_index: 1 } as Record<string, unknown> | null,
  demande: { participant: MOI, round: 2, turn_index: 1, user_id: U, at: "2026-12-17T18:00:00Z" } as unknown,
  reglages: {} as Record<string, unknown>,
  prise: true,
  rpc: true,
};
const appels = { avance: 0, prise: 0, efface: 0, rpc: 0 };
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => etat.combat,
  getTurnEndRequest: async () => etat.demande,
  listCombatParticipants: async () => [
    { id: AUTRE, initiative: 18, display_order: 0 },
    { id: MOI, initiative: 12, display_order: 1 },
  ],
  claimTurnEndRequest: async () => {
    appels.prise++;
    return etat.prise;
  },
  dropTurnEndRequest: async () => {
    appels.efface++;
  },
  requestOwnTurnEnd: async () => {
    appels.rpc++;
    return etat.rpc;
  },
}));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => ({ id: "camp", table_settings: etat.reglages }) }));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: <T extends { initiative: number }>(l: readonly T[]) => [...l].sort((a, b) => b.initiative - a.initiative),
}));
vi.mock("@/src/server/services/debutDeTour", () => ({
  advanceCombatTurnWithPcStart: async () => {
    appels.avance++;
    return { id: "c1", round: 2, turn_index: 0 };
  },
}));

const { demanderLaFinDeSonTour, honorerLaFinDeTour } = await import("./finDeTourJoueuse");
const sb = {} as SupabaseClient<Database>;

beforeEach(() => {
  etat.combat = { id: "c1", campaign_id: "camp", status: "running", round: 2, turn_index: 1 };
  etat.demande = { participant: MOI, round: 2, turn_index: 1, user_id: U, at: "2026-12-17T18:00:00Z" };
  etat.reglages = {};
  etat.prise = true;
  etat.rpc = true;
  Object.assign(appels, { avance: 0, prise: 0, efface: 0, rpc: 0 });
});

describe("V4-170 — l'écran du MJ passe le tour demandé", () => {
  it("à son tour, la demande passe le tour comme au clic du MJ", async () => {
    expect((await honorerLaFinDeTour(sb, { combatId: "c1", actorUserId: "mj" })).kind).toBe("passee");
    expect(appels).toMatchObject({ prise: 1, avance: 1, efface: 0 });
  });

  it("hors de son tour (une autre créature joue), rien ne passe et la demande s'efface", async () => {
    etat.combat = { ...etat.combat!, turn_index: 0 };
    etat.demande = { participant: MOI, round: 2, turn_index: 0, user_id: U };
    expect((await honorerLaFinDeTour(sb, { combatId: "c1", actorUserId: "mj" })).kind).toBe("perimee");
    expect(appels).toMatchObject({ prise: 0, avance: 0, efface: 1 });
  });

  it("le tour a déjà bougé (ou a été annulé) : la demande d'avant ne fait rien", async () => {
    etat.combat = { ...etat.combat!, round: 3 };
    expect((await honorerLaFinDeTour(sb, { combatId: "c1", actorUserId: "mj" })).kind).toBe("perimee");
    expect(appels.avance).toBe(0);
  });

  it("le MJ a coupé le droit après la demande : rien ne passe", async () => {
    etat.reglages = { player_can_end_turn: false };
    expect((await honorerLaFinDeTour(sb, { combatId: "c1", actorUserId: "mj" })).kind).toBe("perimee");
    expect(appels.avance).toBe(0);
  });

  it("un second onglet du MJ qui arrive après le premier ne passe pas un tour de plus", async () => {
    etat.prise = false;
    expect((await honorerLaFinDeTour(sb, { combatId: "c1", actorUserId: "mj" })).kind).toBe("aucune");
    expect(appels.avance).toBe(0);
  });

  it("sans demande, rien", async () => {
    etat.demande = null;
    expect((await honorerLaFinDeTour(sb, { combatId: "c1", actorUserId: "mj" })).kind).toBe("aucune");
    expect(appels).toMatchObject({ prise: 0, avance: 0, efface: 0 });
  });
});

describe("V4-170 — la joueuse dépose sa demande", () => {
  const demande = { campaignId: "camp", combatId: "c1", participantId: MOI, round: 2, turnIndex: 1 };
  it("passe par end_own_turn, et dit son refus", async () => {
    expect(await demanderLaFinDeSonTour(sb, demande)).toBe("deposee");
    etat.rpc = false;
    expect(await demanderLaFinDeSonTour(sb, demande)).toBe("refusee");
  });
  it("un combat d'une autre campagne, ou invisible, est refusé sans appeler la base", async () => {
    expect(await demanderLaFinDeSonTour(sb, { ...demande, campaignId: "autre" })).toBe("refusee");
    etat.combat = null;
    expect(await demanderLaFinDeSonTour(sb, demande)).toBe("refusee");
    expect(appels.rpc).toBe(0);
  });
});
