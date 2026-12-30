import { beforeEach, describe, expect, it, vi } from "vitest";

/** V4-182 (esquisse A) — monter, descendre, se poser, et la chute du jeton en l'air, à la table. */

const patch = vi.fn();
const depense = vi.fn();
const effets = vi.fn();
const signe = vi.fn();
let etats: string[] = [];
let fiche: { sheet: unknown; activeEffects?: unknown[] } | null = null;
let mj = true;

vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", campaign_id: "camp", status: "running", round: 1, turn_index: 0 }),
  getCombatParticipantById: async () => ({ id: "p1", combat_id: "c1", entity_id: "e1", source_kind: "entity", label: "Ilda", conditions: etats }),
  listPlayerCombatViewRows: async () => [{ id: "p1", side: "ally", entity_id: "e1", label: "Ilda", conditions: etats }],
}));
vi.mock("@/src/server/repos/campaigns", () => ({ getClaimedCharacterEntityId: async () => "e1" }));
vi.mock("@/src/server/services/combats", () => ({
  checkCombatAccess: async () => (mj ? "ok" : "forbidden"),
  journalCombatEvent: async () => undefined,
  patchCombatParticipant: async (_s: unknown, p: unknown) => patch(p),
}));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => fiche }));
vi.mock("@/src/server/services/engineSigning", () => ({ applySignedEngineChange: async (_s: unknown, p: unknown) => signe(p), readCombatParticipantsSigned: async () => [] }));
vi.mock("@/src/server/services/turnBudgetWrite", () => ({
  spendMovementFor: async (_s: unknown, p: { metres: number }) => {
    depense(p);
    return { moved: p.metres, over: false, budget: {} };
  },
}));
vi.mock("@/src/server/services/targetedRoll", () => ({ applyResolvedEffects: async (_s: unknown, p: unknown) => effets(p) }));
vi.mock("@/src/server/services/combatPositions", () => ({
  vitessesSpecialesEnMetres: (s: { speeds: { fly?: { value: number } } }) => (s.speeds.fly ? { fly: (s.speeds.fly.value / 5) * 1.5 } : {}),
}));

const { changerDeHauteur, resoudreLaChute } = await import("./volALaTable");
const base = { campaignId: "camp", combatId: "c1", participantId: "p1", userId: "u", locale: "fr" as const };

beforeEach(() => {
  patch.mockReset();
  depense.mockReset();
  effets.mockReset();
  signe.mockReset();
  etats = [];
  fiche = { sheet: { speeds: { fly: { value: 60 } } }, activeEffects: [] };
  mj = true;
});

describe("V4-182 — la hauteur dans la capsule", () => {
  it("monter de 1,5 m pose la marque et se paie en mètres de vol", async () => {
    const r = await changerDeHauteur({} as never, { ...base, metres: 1.5 });
    expect(r).toMatchObject({ ok: true, metres: 1.5 });
    expect(patch).toHaveBeenCalledWith(expect.objectContaining({ patch: { conditions: ["en_vol:1.5"] }, note: "Ilda s'élève à 1,5 m" }));
    expect(depense).toHaveBeenCalledWith(expect.objectContaining({ metres: 1.5, speedMetres: 18 }));
  });

  it("sans vitesse de vol : refusé, rien n'est écrit ; se poser reste permis", async () => {
    fiche = { sheet: { speeds: {} }, activeEffects: [] };
    expect(await changerDeHauteur({} as never, { ...base, metres: 3 })).toEqual({ ok: false, reason: "no_fly" });
    expect(patch).not.toHaveBeenCalled();
    etats = ["en_vol:3"];
    expect(await changerDeHauteur({} as never, { ...base, metres: 0 })).toMatchObject({ ok: true, metres: 0 });
    expect(patch).toHaveBeenCalledWith(expect.objectContaining({ patch: { conditions: [] }, note: "Ilda se pose" }));
  });

  it("V4-195 (Lévitation) : sans vol, sa propre Lévitation l'élève jusqu'à 6 m, suspendue, sur son déplacement", async () => {
    fiche = { sheet: { speeds: {}, speed: { value: 30 } }, activeEffects: [{ source: "e1", bearer: "e1", modifiers: [{ target: "levitation.max_m", op: "max", value: 6 }] }] };
    expect(await changerDeHauteur({} as never, { ...base, metres: 9 })).toMatchObject({ ok: true, metres: 6 });
    expect(patch).toHaveBeenCalledWith(expect.objectContaining({ patch: { conditions: ["en_vol:6", "suspendu"] } }));
    expect(depense).toHaveBeenCalledWith(expect.objectContaining({ metres: 6, speedMetres: 9 }));
  });

  it("V4-195 (Lévitation) : portée par le sort d'un autre, la personne qui joue la cible ne la change pas", async () => {
    mj = false;
    fiche = { sheet: { speeds: {}, speed: { value: 30 } }, activeEffects: [{ source: "e2", bearer: "e1", modifiers: [{ target: "levitation.max_m", op: "max", value: 6 }] }] };
    expect(await changerDeHauteur({} as never, { ...base, metres: 3 })).toEqual({ ok: false, reason: "not_yours" });
  });

  it("une joueuse : changement signé de sa ligne et de son état de jeu", async () => {
    mj = false;
    await changerDeHauteur({} as never, { ...base, metres: 3 });
    expect(signe).toHaveBeenCalledWith(expect.objectContaining({ changes: [expect.objectContaining({ kind: "participant", conditions: ["en_vol:3"] }), expect.objectContaining({ kind: "runtime", id: "e1" })] }));
  });
});

describe("V4-182 — la chute", () => {
  it("à terre à 6 m : 2d6 contondants (vrais dés), la marque tombe", async () => {
    etats = ["en_vol:6", "prone"];
    const r = await resoudreLaChute({} as never, { ...base, resolution: "saisir", total: 7 });
    expect(r).toEqual({ ok: true, participantId: "p1", metres: 6, des: 2, total: 7 });
    expect(patch).toHaveBeenCalledWith(expect.objectContaining({ patch: { conditions: ["prone"] } }));
    expect(effets).toHaveBeenCalledWith(expect.objectContaining({ effects: [{ action: "deal_damage", who: "participant:p1", amount: 7, damage_type: "bludgeoning" }] }));
  });

  it("un total impossible est refusé ; une créature qui tient en l'air ne tombe pas", async () => {
    etats = ["en_vol:6", "stunned"];
    expect(await resoudreLaChute({} as never, { ...base, resolution: "saisir", total: 13 })).toEqual({ ok: false, reason: "bad_total" });
    etats = ["en_vol:6"];
    expect(await resoudreLaChute({} as never, { ...base, resolution: "rouler" })).toEqual({ ok: false, reason: "not_falling" });
  });

  it("dés de l'app : lancés par le serveur, à terre ajouté ; « poser » : sans dommage", async () => {
    etats = ["en_vol:9", "Étourdi"];
    const r = await resoudreLaChute({} as never, { ...base, resolution: "rouler" });
    expect(r.ok && r.total >= 3 && r.total <= 18).toBe(true);
    expect(patch).toHaveBeenCalledWith(expect.objectContaining({ patch: { conditions: ["Étourdi", "prone"] } }));
    patch.mockReset();
    effets.mockReset();
    await resoudreLaChute({} as never, { ...base, resolution: "poser" });
    expect(patch).toHaveBeenCalledWith(expect.objectContaining({ patch: { conditions: ["Étourdi"] } }));
    expect(effets).not.toHaveBeenCalled();
  });

  it("la joueuse résout la chute de son PJ (signé, ses PV par l'écriture signée) ; « se pose sans dommage » reste au MJ", async () => {
    mj = false;
    etats = ["en_vol:6", "prone"];
    expect(await resoudreLaChute({} as never, { ...base, resolution: "poser" })).toEqual({ ok: false, reason: "forbidden" });
    expect(await resoudreLaChute({} as never, { ...base, resolution: "saisir", total: 5 })).toMatchObject({ ok: true, total: 5 });
    expect(signe).toHaveBeenCalledWith(expect.objectContaining({ changes: [expect.objectContaining({ kind: "participant", conditions: ["prone"] }), expect.objectContaining({ kind: "runtime", id: "e1" })] }));
    expect(effets).toHaveBeenCalledWith(expect.objectContaining({ signedWrites: { ownEntityIds: new Set(["e1"]) }, participants: [] }));
    expect(patch).not.toHaveBeenCalled();
  });
});
