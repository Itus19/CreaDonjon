import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-126 — un Voleur ajouté en cours de combat a sa seconde ligne du round 1
 * aussitôt : son décalage se note à l'ajout, avec la fiche déjà lue. La base
 * est simulée.
 */

vi.mock("server-only", () => ({}));
let decalage = 10;
let dons: { key: string }[] = [];
const ecrits: { id: string; turnUsage: unknown }[] = [];
vi.mock("@/src/server/repos/entities", () => ({ getEntityById: async () => ({ id: "nyx", name: "Nyx" }) }));
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({ sheet: { ac: { value: 15 }, hitPoints: { max: 40 }, secondTurnOffset: decalage, features: dons, initiativeSwap: dons.some((d) => d.key === "alert") } }),
  getOrInitializeRuntimeState: async () => ({ state: { hp: { current: 40 } } }),
}));
vi.mock("@/src/server/repos/combats", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  listCombatParticipants: async () => [],
  insertCombatParticipant: async () => ({ id: "p-nyx", entity_id: "nyx", turn_usage: null }),
  updateCombatParticipant: async (_s: unknown, id: string, patch: { turnUsage: unknown }) => {
    ecrits.push({ id, turnUsage: patch.turnUsage });
  },
}));

const { addEntityParticipant } = await import("./combats");
const supabase = {} as SupabaseClient<Database>;
const ajouter = () => addEntityParticipant(supabase, { combatId: "c", entityId: "nyx", campaignId: "camp", locale: "fr", isAlly: true });

beforeEach(() => {
  decalage = 10;
  dons = [];
  ecrits.length = 0;
});

describe("V4-126 — Voleur ajouté en cours de combat", () => {
  it("son décalage se note à l'ajout", async () => {
    const ligne = await ajouter();
    expect(ecrits).toHaveLength(1);
    expect((ecrits[0]!.turnUsage as { once: Record<string, string> }).once["thief-thiefs-reflexes:offset"]).toBe("10");
    expect((ligne?.turn_usage as { once: Record<string, string> }).once["thief-thiefs-reflexes:offset"]).toBe("10");
  });

  it("sans la règle, rien n'est écrit", async () => {
    decalage = 0;
    await ajouter();
    expect(ecrits).toEqual([]);
  });

  it("V4-191 : Vigilant reçoit l'offre d'échange dans la même écriture", async () => {
    decalage = 0;
    dons = [{ key: "alert" }];
    await ajouter();
    expect(ecrits).toHaveLength(1);
    expect((ecrits[0]!.turnUsage as { once: Record<string, string> }).once["vigilant:offre"]).toBeTruthy();
  });
});
