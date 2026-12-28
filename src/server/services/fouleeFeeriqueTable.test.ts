import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-197 (Convocation de fée, à la table) — la Foulée féerique de l'esprit piloté : l'action Bonus et la pose de
 * téléportation, puis l'humeur. Base simulée : le MJ joue (écritures directes).
 */

type Ligne = Record<string, unknown> & { id: string };
let lignes: Ligne[] = [];
const patches: { participantId: string; patch: { conditions: string[] } }[] = [];
const tenues: { participantId: string; tenue: { label: string; duration: Record<string, unknown> } }[] = [];
const invocations: { summoner: { pos_x: number; pos_y: number }; ruleKey: string }[] = [];
let onceEcrit: Record<string, string> = {};

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", campaign_id: "camp", status: "running", round: 2, turn_index: 1 }),
  listCombatParticipants: async () => lignes,
  listPlayerCombatViewRows: async () => [],
  insertSummonedParticipant: async (_s: unknown, p: (typeof invocations)[number]) => {
    invocations.push(p);
    return {};
  },
  setOwnPosition: async () => null,
}));
vi.mock("@/src/server/repos/campaigns", () => ({ getClaimedCharacterEntityId: async () => null, getCampaignById: async () => ({ world_id: "w1" }) }));
vi.mock("@/src/server/services/combats", () => ({
  checkCombatAccess: async () => "ok",
  getParticipantCharacteristics: async () => ({
    kind: "monster",
    statBlock: { profile_formulas: { variants: [{ id: "furibonde", label: "Furibonde" }, { id: "rieuse", label: "Rieuse" }, { id: "espiegle", label: "Espiègle" }], save_dc: { op: "num", value: 14 } } },
    actions: { actions: [{ name: "Foulée féerique (action Bonus)", description: "Téléportation jusqu'à 9 m." }] },
  }),
  journalCombatEvent: async () => undefined,
  patchCombatParticipant: async (_s: unknown, p: (typeof patches)[number]) => {
    patches.push(p);
  },
}));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => ({}) }));
vi.mock("@/src/server/services/actorNumbers", () => ({ actorNumbersFor: () => ({}) }));
vi.mock("@/src/server/services/combatOrder", () => ({ orderParticipants: (rows: Ligne[]) => rows }));
vi.mock("@/src/server/services/engineSigning", () => ({ applySignedEngineChange: async () => undefined, cleDesJetons: () => ({}), readCombatParticipantsSigned: async () => lignes }));
vi.mock("@/src/server/services/jetonsDeDeplacement", () => ({ signerTeleport: () => "jeton" }));
vi.mock("@/src/server/services/participantSave", () => ({ targetSaveBonus: async () => ({ bonus: 0, situation: { avantage: "normal" } }) }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));
vi.mock("@/src/server/services/tenirEtatsALaTable", async () => {
  const vrai = await vi.importActual<typeof import("./tenirEtatsALaTable")>("./tenirEtatsALaTable");
  return { tenueDe: vrai.tenueDe, poserTenues: async (_s: unknown, p: { tenues: typeof tenues }) => void tenues.push(...p.tenues) };
});
vi.mock("@/src/server/services/turnBudgetWrite", () => ({
  spendTurnBudgetFor: async () => {
    onceEcrit = { ...onceEcrit, "foulee-feerique": "2:1" };
    return { over: false };
  },
  reecrireLesUsagesDuTour: async (_s: unknown, _p: unknown, f: (o: Record<string, string>, s: string) => Record<string, string>) => {
    onceEcrit = f(onceEcrit, "2:1");
    return true;
  },
}));

const { jouerLaFouleeALaTable } = await import("./fouleeFeeriqueTable");
const supabase = {} as SupabaseClient<Database>;
const appel = { campaignId: "camp", combatId: "c1", participantId: "p-fee", userId: "u", locale: "fr" as const };

const maitre: Ligne = { id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, conditions: [], pos_x: 0, pos_y: 0, turn_usage: null, summoned_by: null };
const esprit = (forme: string, once: Record<string, string> = {}): Ligne => ({ id: "p-fee", entity_id: null, label: `Esprit féerique (${forme})`, is_ally: true, conditions: [], pos_x: 3, pos_y: 0, summoned_by: "p-pj", source_rule_key: "convocation-de-fee", turn_usage: { reaction_at: null, once } });
const garde = (x: number): Ligne => ({ id: "p-garde", entity_id: "garde", label: "le garde", is_ally: false, conditions: [], pos_x: x, pos_y: 0, hp_current: 10, summoned_by: null });

beforeEach(() => {
  patches.length = 0;
  tenues.length = 0;
  invocations.length = 0;
  onceEcrit = {};
});

describe("V4-197 — la Foulée féerique à la table", () => {
  it("furibonde : l'action Bonus, la pose de téléportation signée au nom du maître, et la marque d'avantage", async () => {
    lignes = [maitre, esprit("furibonde"), garde(10)];
    const r = await jouerLaFouleeALaTable(supabase, { ...appel, etape: "foulee" });
    expect(r).toMatchObject({ ok: true, humeur: "furibonde", maitreEntityId: "pj", annonce: { sens: "teleporter", metres: 9, pose: { jeton: "jeton", participantId: "p-fee", porteeM: 9 } } });
    expect(patches[0]?.patch.conditions).toEqual(["aide:p-fee"]);
    expect(onceEcrit["foulee-feerique:humeur"]).toBe("2:1");
  });
  it("une seconde Foulée dans le même tour est refusée", async () => {
    lignes = [maitre, esprit("furibonde", { "foulee-feerique": "2:1" }), garde(10)];
    expect(await jouerLaFouleeALaTable(supabase, { ...appel, etape: "foulee" })).toEqual({ ok: false, reason: "not_now" });
  });
  it("rieuse : l'humeur avant la Foulée est refusée ; après, le garde à 3 m rate sa sauvegarde et est Charmé 1 minute", async () => {
    lignes = [maitre, esprit("rieuse"), garde(4.5)];
    expect(await jouerLaFouleeALaTable(supabase, { ...appel, etape: "humeur", cibleId: "p-garde" })).toEqual({ ok: false, reason: "not_now" });
    lignes = [maitre, esprit("rieuse", { "foulee-feerique": "2:1" }), garde(4.5)];
    const r = await jouerLaFouleeALaTable(supabase, { ...appel, etape: "humeur", cibleId: "p-garde" });
    expect(r).toMatchObject({ ok: true, humeur: "rieuse" });
    expect(r.ok && r.fait).toContain("sauvegarde de Sagesse : 10 (dé : 10) contre DD 14");
    expect(tenues[0]).toMatchObject({ participantId: "p-garde", tenue: { duration: { remainingRounds: 10 } } });
    expect(patches[0]?.patch.conditions).toEqual(["charmed"]);
  });
  it("rieuse : un garde à plus de 3 m est trop loin", async () => {
    lignes = [maitre, esprit("rieuse", { "foulee-feerique": "2:1" }), garde(9)];
    expect(await jouerLaFouleeALaTable(supabase, { ...appel, etape: "humeur", cibleId: "p-garde" })).toEqual({ ok: false, reason: "too_far" });
  });
  it("espiègle : le cube de ténèbres sur la place de l'esprit, porté par l'objet du maître", async () => {
    lignes = [maitre, esprit("espiegle", { "foulee-feerique": "2:1" }), garde(10)];
    const r = await jouerLaFouleeALaTable(supabase, { ...appel, etape: "humeur" });
    expect(r).toMatchObject({ ok: true, humeur: "espiegle" });
    expect(invocations[0]).toMatchObject({ ruleKey: "foulee-feerique-tenebres", summoner: { pos_x: 3, pos_y: 0 } });
    expect(tenues[0]).toMatchObject({ participantId: "p-pj", tenue: { duration: { untilTurnEnd: { actor: "participant:p-fee", left: 2 } } } });
  });
});
