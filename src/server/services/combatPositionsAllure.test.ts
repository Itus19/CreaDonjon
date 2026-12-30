import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * V4-182 (esquisse A) — l'allure et le saut d'un PJ à la table : la vitesse de l'allure,
 * le surcoût sans la vitesse qui va avec, le saut refusé au-delà de sa portée (rien n'est écrit).
 */

const ecrit = vi.fn();
const depense = vi.fn();
const journal = vi.fn();
let fiche: { sheet: unknown } = { sheet: {} };
let budget: unknown = null;
let etatsDeLaLigne: string[] = [];
let reapparition = false;
const offres = vi.fn(async () => [] as string[]);

vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", campaign_id: "camp", status: "running", round: 2, turn_index: 0 }),
  getCombatParticipantById: async () => ({ id: "p1", combat_id: "c1", entity_id: "e1", label: "Ilda", pos_x: 0, pos_y: 0, conditions: etatsDeLaLigne, turn_usage: { reaction_at: null, once: {}, budget }, source_kind: "entity" }),
  updateCombatParticipant: async (...a: unknown[]) => {
    ecrit(...a);
    return {};
  },
  listCombatParticipants: async () => [],
  listPlayerCombatViewRows: async () => [],
  setOwnPosition: async () => null,
}));
vi.mock("@/src/server/services/combats", () => ({ checkCombatAccess: async () => "ok", journalCombatEvent: async (...a: unknown[]) => journal(...a) }));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => fiche }));
vi.mock("@/src/server/services/turnBudgetWrite", () => ({
  spendMovementFor: async (_s: unknown, p: { metres: number; speedMetres: number }) => {
    depense(p);
    return reapparition ? { moved: 0, over: false, budget: {}, reapparition: true } : { moved: p.metres, over: false, budget: {} };
  },
  spendSpellObjectMovement: async () => null,
}));
let obstacles: { c: number; r: number; k: string }[] = [];
vi.mock("@/src/server/services/obstaclesDuCombat", async () => {
  const { surTerrainDifficile } = await import("@/src/core/rules/obstaclesDuCombat");
  return {
    lireObstacles: async () => obstacles,
    terrainDifficilePeint: (os: Parameters<typeof surTerrainDifficile>[0]) => (os.some((o) => o.k === "difficult") ? (p: { x: number; y: number }) => surTerrainDifficile(os, p) : undefined),
  };
});
const demandes = vi.fn();
vi.mock("@/src/server/repos/saveRequests", () => ({ insertSaveRequest: async (_s: unknown, p: unknown) => demandes(p) }));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => null }));
vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignCharacters: async () => [{ entity_id: "e1", user_id: "joueuse", is_pc: true }], getClaimedCharacterEntityId: async () => null, getCampaignById: async () => null }));
vi.mock("@/src/server/services/opportunitesTable", () => ({ proposerOpportunitesALaTable: () => offres() }));
vi.mock("@/src/server/services/peurEtApproche", () => ({ approcheDeSaPeur: async () => [] }));
vi.mock("@/src/server/services/combatPerception", () => ({ recomputeMasking: async () => undefined }));
vi.mock("@/src/server/services/zonesALaTable", () => ({ zonesAuPas: async () => [] }));
vi.mock("@/src/server/services/porteParLeVent", () => ({ emporterAvecLeMoine: async () => null }));
vi.mock("@/src/server/services/combatAuras", () => ({ immunitesDesLignesAvecEtats: async () => ({}) }));
vi.mock("@/src/server/services/engineSigning", () => ({ applySignedEngineChange: async () => undefined, cleDesJetons: () => "k", readCombatParticipantsSigned: async () => [] }));
vi.mock("@/src/server/services/jetonsDeDeplacement", () => ({ lirePlacement: () => null }));
vi.mock("@/src/server/services/deplacementSolo", () => ({ facteurDesZonesPour: () => undefined }));

const { moveParticipant } = await import("./combatPositions");

const ficheDe = (speeds: Record<string, { value: number }>) => ({ sheet: { speed: { value: 30 }, speeds, jump: { long: 15, high: 5 }, features: [] } });
const bouger = (extra: Record<string, unknown>) =>
  moveParticipant({} as never, { campaignId: "camp", combatId: "c1", userId: "u", participantId: "p1", position: { x: 3, y: 0 }, locale: "fr", ...extra });

beforeEach(() => {
  ecrit.mockReset();
  depense.mockReset();
  journal.mockReset();
  budget = null;
  etatsDeLaLigne = [];
  reapparition = false;
  offres.mockClear();
  obstacles = [];
  demandes.mockReset();
});

describe("V4-182 — l'allure à la table", () => {
  it("grimper sans vitesse d'escalade : chaque mètre en coûte deux, au journal « en grimpant »", async () => {
    fiche = ficheDe({});
    const r = await bouger({ allure: "escalade" });
    expect(r.ok).toBe(true);
    expect(depense).toHaveBeenCalledWith(expect.objectContaining({ metres: 6, speedMetres: 9 }));
    expect(String(journal.mock.calls[0]?.[2]?.note)).toContain("en grimpant");
  });

  it("en l'air (marque en_vol) : le pas vole, même sans pastille ; sans vitesse de vol, refusé", async () => {
    etatsDeLaLigne = ["en_vol:6"];
    fiche = ficheDe({ fly: { value: 60 } });
    expect((await bouger({})).ok).toBe(true);
    expect(depense).toHaveBeenCalledWith(expect.objectContaining({ metres: 3, speedMetres: 18 }));
    fiche = ficheDe({});
    expect(await bouger({})).toEqual({ ok: false, reason: "no_fly" });
  });

  it("voler : la vitesse de vol compte ; sans elle, refusé avant d'écrire", async () => {
    fiche = ficheDe({ fly: { value: 60 } });
    await bouger({ allure: "vol" });
    expect(depense).toHaveBeenCalledWith(expect.objectContaining({ metres: 3, speedMetres: 18 }));
    fiche = ficheDe({});
    expect(await bouger({ allure: "vol" })).toEqual({ ok: false, reason: "no_fly" });
    expect(ecrit).toHaveBeenCalledTimes(1);
  });

  it("sauter trop loin sans élan : refusé avec la portée, rien n'est écrit", async () => {
    fiche = ficheDe({});
    const r = await bouger({ saut: { genre: "longueur", elan: false } });
    expect(r).toMatchObject({ ok: false, reason: "jump_too_far" });
    expect(ecrit).not.toHaveBeenCalled();
  });

  it("sauter après 3 m courus ce tour : l'élan est acquis, le saut coûte sa longueur", async () => {
    fiche = ficheDe({});
    budget = { at: "2:0", moved: 3, action: 1, bonus: 1, attacks: 0, extraNotMagic: 0 };
    const r = await bouger({ saut: { genre: "longueur", elan: false } });
    expect(r.ok).toBe(true);
    expect(depense).toHaveBeenCalledWith(expect.objectContaining({ metres: 3 }));
    expect(String(journal.mock.calls[0]?.[2]?.note)).toContain("saute en longueur, avec élan");
  });
});

describe("V4-182 — l'eau, la paroi et le vide peints, à la table", () => {
  it("traverser 1,5 m d'eau sans vitesse de nage coûte 1,5 m de plus, sans choisir « Nager »", async () => {
    fiche = ficheDe({});
    obstacles = [{ c: 1, r: 0, k: "water" }];
    await bouger({});
    expect(depense).toHaveBeenCalledWith(expect.objectContaining({ metres: 4.5 }));
  });
  it("avec une vitesse de nage, l'eau ne coûte rien de plus", async () => {
    fiche = ficheDe({ swim: { value: 30 } });
    obstacles = [{ c: 1, r: 0, k: "water" }];
    await bouger({});
    expect(depense).toHaveBeenCalledWith(expect.objectContaining({ metres: 3 }));
  });
  it("le vide refuse le pas à pied, avant d'écrire ; en volant, il passe", async () => {
    fiche = ficheDe({ fly: { value: 30 } });
    obstacles = [{ c: 1, r: 0, k: "void" }];
    expect(await bouger({})).toEqual({ ok: false, reason: "void" });
    expect(ecrit).not.toHaveBeenCalled();
    expect((await bouger({ allure: "vol" })).ok).toBe(true);
  });
});

describe("V4-182 — le test d'Acrobaties à l'atterrissage, par la fenêtre des sauvegardes", () => {
  it("retomber sur une case difficile : une demande « Acrobaties DD 10 » à la joueuse du PJ, À terre si raté", async () => {
    fiche = ficheDe({});
    budget = { at: "2:0", moved: 3, action: 1, bonus: 1, attacks: 0, extraNotMagic: 0 };
    obstacles = [{ c: 2, r: 0, k: "difficult" }];
    const r = await bouger({ saut: { genre: "longueur", elan: false } });
    expect(r.ok).toBe(true);
    expect(demandes).toHaveBeenCalledWith(
      expect.objectContaining({ targetUserId: "joueuse", dc: 10, effect: expect.objectContaining({ skill: "acrobatics", on_fail: { damage: 0, conditions: ["prone"] } }) }),
    );
    expect(String(journal.mock.calls[0]?.[2]?.note)).toContain("Acrobaties DD 10 demandé");
  });

  it("par-dessus un obstacle bas peint : « Athlétisme DD 10 », raté le jeton revient devant ; un obstacle haut refuse le saut", async () => {
    fiche = ficheDe({});
    budget = { at: "2:0", moved: 3, action: 1, bonus: 1, attacks: 0, extraNotMagic: 0 };
    obstacles = [{ c: 1, r: 0, k: "low" }];
    expect((await bouger({ saut: { genre: "longueur", elan: false } })).ok).toBe(true);
    expect(demandes).toHaveBeenCalledWith(expect.objectContaining({ dc: 10, ability: "str", effect: expect.objectContaining({ skill: "athletics", retour: { x: 0.75, y: 0 } }) }));
    expect(String(journal.mock.calls[0]?.[2]?.note)).toContain("Athlétisme DD 10 demandé");
    ecrit.mockReset();
    obstacles = [{ c: 1, r: 0, k: "high" }];
    expect(await bouger({ saut: { genre: "longueur", elan: false } })).toEqual({ ok: false, reason: "jump_blocked" });
    expect(ecrit).not.toHaveBeenCalled();
  });

  it("un élan payé sans 3 m libres derrière (un mur) est refusé avant d'écrire", async () => {
    fiche = ficheDe({});
    budget = null;
    obstacles = [{ c: -1, r: 0, k: "wall" }, { c: -1, r: -1, k: "wall" }];
    expect(await bouger({ saut: { genre: "longueur", elan: true } })).toEqual({ ok: false, reason: "no_run_up" });
    expect(ecrit).not.toHaveBeenCalled();
    obstacles = [];
    expect((await bouger({ saut: { genre: "longueur", elan: true } })).ok).toBe(true);
  });
});

describe("V4-195 — Clignotement : la réapparition à 3 m au choix, à la table", () => {
  it("le pas porte sa distance à vol d'oiseau ; la réapparition n'ouvre aucune attaque d'opportunité", async () => {
    fiche = ficheDe({});
    reapparition = true;
    expect((await bouger({})).ok).toBe(true);
    expect(depense).toHaveBeenCalledWith(expect.objectContaining({ droit: 3 }));
    expect(offres).not.toHaveBeenCalled();
  });
  it("un pas ordinaire les ouvre toujours", async () => {
    fiche = ficheDe({});
    await bouger({});
    expect(offres).toHaveBeenCalledTimes(1);
  });
});
