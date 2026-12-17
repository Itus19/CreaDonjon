import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const ecritures: { id: string; patch: Record<string, unknown> }[] = [];
let scene: Record<string, unknown> | null = null;
let lignes: Record<string, unknown>[] = [];
const combat = { id: "c1", campaign_id: "partie", status: "running", round: 1, turn_index: 0 };

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => scene,
  putSceneState: async (_s: unknown, p: { state: Record<string, unknown> }) => {
    scene = p.state;
  },
}));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => combat,
  listCombatParticipants: async () => lignes,
  updateCombatParticipant: async (_s: unknown, id: string, patch: Record<string, unknown>) => {
    ecritures.push({ id, patch });
  },
}));
vi.mock("@/src/server/services/combats", () => ({ journalCombatEvent: async () => undefined }));

const { ouvrirQuestionVigilantSolo, trancherVigilantSolo, vigilantEnAttenteSolo } = await import("./vigilantSolo");

const ligne = (id: string, entityId: string | null, initiative: number | null, once: Record<string, string> = {}, autre: Record<string, unknown> = {}) => ({
  id,
  entity_id: entityId,
  label: id,
  initiative,
  is_ally: true,
  conditions: [],
  hidden_from_players: false,
  turn_usage: { reaction_at: null, once },
  ...autre,
});
const p = { campaignId: "partie", entityId: "pj", callerId: "joueur" };

beforeEach(() => {
  ecritures.length = 0;
  scene = { activeCombatId: "c1" };
  lignes = [ligne("ilse", "pj", 6, { "vigilant:offre": "1" }), ligne("brann", "e-brann", 17), ligne("ogre", null, 12, {}, { is_ally: false })];
});

describe("V4-191 — la question de Vigilant en solo", () => {
  it("s'ouvre après l'Initiative quand un allié existe, et se note sur la scène", async () => {
    expect(await ouvrirQuestionVigilantSolo({} as never, p)).toEqual({ monInitiative: 6, partenaires: [{ id: "brann", label: "brann", initiative: 17, neutralise: false }] });
    expect(await vigilantEnAttenteSolo({} as never, "partie")).toBe(true);
  });

  it("sans allié, l'offre tombe et rien n'attend", async () => {
    lignes = [lignes[0]!, lignes[2]!];
    expect(await ouvrirQuestionVigilantSolo({} as never, p)).toBeNull();
    expect(ecritures).toEqual([{ id: "ilse", patch: { turnUsage: { reaction_at: null, once: {} } } }]);
    expect(await vigilantEnAttenteSolo({} as never, "partie")).toBe(false);
  });

  it("échanger permute les rangs, retire l'offre et lève la question", async () => {
    await ouvrirQuestionVigilantSolo({} as never, p);
    const r = await trancherVigilantSolo({} as never, { ...p, allieId: "brann" });
    expect(r).toEqual({ ok: true, faits: ["Vigilant : ilse échange son Initiative avec brann. ilse agit à 17, brann à 6."] });
    expect(ecritures).toContainEqual({ id: "ilse", patch: { turnUsage: { reaction_at: null, once: {} }, initiative: 17 } });
    expect(ecritures).toContainEqual({ id: "brann", patch: { initiative: 6 } });
    expect(scene?.vigilant).toBeUndefined();
  });

  it("garder retire l'offre sans toucher aux rangs ; un adversaire est refusé", async () => {
    await ouvrirQuestionVigilantSolo({} as never, p);
    expect(await trancherVigilantSolo({} as never, { ...p, allieId: "ogre" })).toEqual({ ok: false, reason: "pas_un_allie" });
    expect((await trancherVigilantSolo({} as never, { ...p, allieId: null })).ok).toBe(true);
    expect(ecritures.some((e) => "initiative" in e.patch)).toBe(false);
  });
});
