import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-67 (esquisse B) — la réponse à l'action prête que propose la ligne du
 * fil : seule la personne qui joue répond, et seulement avec une cible
 * offerte ; le tour des PNJ reprend avec la réponse (il joue l'action).
 */

vi.mock("server-only", () => ({}));

let campagne: { mode: string; gm_user_id: string } | null = { mode: "solo", gm_user_id: "u" };
let pause: Record<string, unknown> | undefined;
const reprises: unknown[] = [];

vi.mock("@/src/server/repos/campaigns", () => ({
  getCampaignById: async () => campagne,
  listCampaignCharacters: async () => [{ entity_id: "pj", is_pc: true }],
}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => ({ activeCombatId: "c1", present: [], ...(pause ? { npcEnPause: pause } : {}) }) }));
vi.mock("@/src/server/repos/combats", () => ({
  listCombatParticipants: async () => [
    { id: "l-pj", entity_id: "pj", label: "Ysolde" },
    { id: "l-g", entity_id: "garde", label: "le garde" },
  ],
}));
vi.mock("@/src/server/services/soloNpcTurns", () => ({
  jouerTourDesPnj: async (_s: unknown, p: { reprise: unknown }) => {
    reprises.push(p.reprise);
    return ["Ysolde frappe le garde (action préparée)."];
  },
}));

const { repondrePret } = await import("./soloPret");
const supabase = {} as SupabaseClient<Database>;
const offre = (cibles: string[]) => ({ combatId: "c1", pnjParticipantId: "l-g", naturel: 0, total: 0, degats: 0, critique: false, ca: 0, phrase: "", types: "", pret: { declencheur: "approche", cibles } });
const repondre = (cibleId: string | null, callerId = "u") => repondrePret(supabase, { campaignId: "camp", callerId, pnjParticipantId: "l-g", cibleId, locale: "fr" });

beforeEach(() => {
  campagne = { mode: "solo", gm_user_id: "u" };
  pause = offre(["l-g"]);
  reprises.length = 0;
});

describe("repondrePret", () => {
  it("une cible offerte : le tour des PNJ reprend avec elle", async () => {
    expect(await repondre("l-g")).toEqual({ ok: true, faits: ["Ysolde frappe le garde (action préparée)."] });
    expect(reprises).toEqual([{ pnjParticipantId: "l-g", touche: false, bonusCaPj: 0, pret: { cibleId: "l-g" } }]);
  });
  it("« Pas encore » : la reprise sans cible", async () => {
    await repondre(null);
    expect(reprises).toEqual([{ pnjParticipantId: "l-g", touche: false, bonusCaPj: 0, pret: { cibleId: null } }]);
  });
  it("une cible que la carte ne proposait pas est refusée", async () => {
    expect(await repondre("l-pj")).toEqual({ ok: false, reason: "cible_invalide" });
    expect(reprises).toEqual([]);
  });
  it("un recul : seul « Reculer » (le PNJ qui a déclenché) est accepté", async () => {
    pause = offre([]);
    expect(await repondre("l-g")).toMatchObject({ ok: true });
    expect(await repondre("l-pj")).toEqual({ ok: false, reason: "cible_invalide" });
  });
  it("plus rien en attente, ou une autre personne : refusé", async () => {
    pause = undefined;
    expect(await repondre("l-g")).toEqual({ ok: false, reason: "plus_en_attente" });
    pause = offre(["l-g"]);
    expect(await repondre("l-g", "autre")).toEqual({ ok: false, reason: "forbidden" });
  });
});
