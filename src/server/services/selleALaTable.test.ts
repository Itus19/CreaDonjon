import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-188 (esquisse 1A) — le combat monté à la table. La base est simulée :
 * « Monter… » coûte la moitié de la Vitesse, le PJ passe sur sa monture, le
 * cheval contrôlé n'a que Foncer, Se désengager ou Esquiver (une fois par
 * tour) ; la monture mise À terre demande au cavalier PJ sa sauvegarde de
 * Dextérité DD 10, qu'un PNJ jette au serveur.
 */

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});

type Ligne = {
  id: string;
  combat_id: string;
  entity_id: string | null;
  rule_key: string | null;
  label: string;
  is_ally: boolean;
  initiative: number;
  display_order: number;
  hp_current: number;
  conditions: string[];
  pos_x: number | null;
  pos_y: number | null;
  turn_usage: unknown;
};
let lignes: Ligne[] = [];
let estMj = true;
let tourIndex = 0;
let de = 9;
const demandes: { targetId: string; dc: number; effect: unknown }[] = [];
const signes: unknown[] = [];

/** Les écritures s'appliquent aux lignes simulées, comme la base. */
const ecrire = (id: string, p: { turnUsage?: unknown; conditions?: unknown; position?: { x: number; y: number } | null }) => {
  lignes = lignes.map((l) =>
    l.id !== id
      ? l
      : {
          ...l,
          ...(p.turnUsage !== undefined ? { turn_usage: p.turnUsage } : {}),
          ...(p.conditions !== undefined ? { conditions: p.conditions as string[] } : {}),
          ...(p.position ? { pos_x: p.position.x, pos_y: p.position.y } : {}),
        },
  );
  return {};
};

vi.mock("@/src/server/repos/combats", () => ({
  getActiveCombatForCampaign: async () => ({ id: "c1", campaign_id: "camp", status: "running", round: 1, turn_index: tourIndex }),
  getCombatById: async () => ({ id: "c1", campaign_id: "camp", status: "running", round: 1, turn_index: tourIndex }),
  listCombatParticipants: async () => lignes,
  listPlayerCombatViewRows: async () => lignes.map((l) => ({ ...l, side: l.is_ally ? "ally" : "enemy" })),
  updateCombatParticipant: async (_s: unknown, id: string, p: { turnUsage?: unknown; conditions?: unknown; position?: { x: number; y: number } | null }) => ecrire(id, p),
}));
vi.mock("@/src/server/services/combats", () => ({
  checkCombatAccess: async () => (estMj ? "ok" : "forbidden"),
  journalCombatEvent: async () => undefined,
  patchCombatParticipant: async (_s: unknown, p: { participantId: string; patch: { conditions?: string[] } }) => ecrire(p.participantId, { conditions: p.patch.conditions }),
}));
vi.mock("@/src/server/services/engineSigning", () => ({
  applySignedEngineChange: async (_s: unknown, p: { changes: { kind: string; id: string; conditions?: string[]; turn_usage?: unknown; position?: { x: number; y: number } }[] }) => {
    for (const c of p.changes) {
      signes.push(c);
      if (c.kind === "participant") ecrire(c.id, { conditions: c.conditions });
      if (c.kind === "turn_usage") ecrire(c.id, { turnUsage: c.turn_usage });
      if (c.kind === "position") ecrire(c.id, { position: c.position });
    }
  },
  readCombatParticipantsSigned: async () => lignes,
  readCombatStatblocksForEngine: async () => [],
}));
vi.mock("@/src/server/repos/campaigns", () => ({
  getClaimedCharacterEntityId: async () => "pj",
  listCampaignCharacters: async () => [{ entity_id: "pj", is_pc: true, user_id: "joueuse" }],
}));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => ({ worldId: "w" }) }));
vi.mock("@/src/server/repos/saveRequests", () => ({
  insertSaveRequest: async (_s: unknown, p: { targetId: string; dc: number; effect: unknown }) => {
    demandes.push(p);
    return {};
  },
}));
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async (_s: unknown, entityId: string) => (entityId === "pj" ? { sheet: { size: { value: "medium" }, speed: { value: 30 } } } : null),
}));
vi.mock("@/src/server/services/participantSave", () => ({
  loadMonsterBlocks: async (_s: unknown, p: { ruleKey: string }) =>
    p.ruleKey === "srd-riding-horse" ? { statBlock: { size: "Large", speed: { walk: { value: 18, unit: "m" } } }, actions: [], traits: [] } : null,
  targetSaveBonus: async () => ({ bonus: 1, hint: null, dice: [], situation: { avantage: "normal", bonus: 0, raisons: [] } }),
}));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [] }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => de } }));

const { gesteDeSelleALaTable, chutesDeSelleALaTable, lePartenaireSuit, selleApresLaSauvegarde } = await import("./selleALaTable");
const { lireSelle, MARQUE_CHUTE_DEMANDEE } = await import("@/src/core/rules/combatsParticuliers");
const supabase = {} as SupabaseClient<Database>;

const ligne = (id: string, label: string, p: Partial<Ligne> = {}): Ligne => ({
  id: `p-${id}`,
  combat_id: "c1",
  entity_id: null,
  rule_key: null,
  label,
  is_ally: true,
  initiative: 10,
  display_order: 0,
  hp_current: 10,
  conditions: [],
  pos_x: null,
  pos_y: null,
  turn_usage: null,
  ...p,
});
const geste = (participantId: string, g: Parameters<typeof gesteDeSelleALaTable>[1]["geste"], montureId?: string) =>
  gesteDeSelleALaTable(supabase, { campaignId: "camp", combatId: "c1", participantId, geste: g, ...(montureId ? { montureId } : {}), userId: "u", locale: "fr" });
const de_ = (id: string) => lignes.find((l) => l.id === id)!;
const budget = (id: string) => (de_(id).turn_usage as { budget?: { moved?: number; extraMovement?: number; disengaged?: boolean } } | null)?.budget;

beforeEach(() => {
  estMj = true;
  tourIndex = 0;
  de = 9;
  demandes.length = 0;
  signes.length = 0;
  lignes = [
    ligne("pj", "Bram", { entity_id: "pj", initiative: 20, pos_x: 0, pos_y: 0 }),
    ligne("cheval", "Cheval de selle", { rule_key: "srd-riding-horse", initiative: 15, pos_x: 1.5, pos_y: 0 }),
    ligne("bandit", "Bandit", { is_ally: false, initiative: 5, pos_x: 9, pos_y: 0 }),
  ];
});

describe("monter en selle à la table (V4-188, esquisse 1A)", () => {
  it("la joueuse monte le cheval à 1,5 m pour la moitié de sa Vitesse ; son jeton passe sur lui, et elle va à sa vitesse", async () => {
    estMj = false;
    const r = await geste("p-pj", "monter", "p-cheval");
    expect(r).toMatchObject({ ok: true });
    expect(r.ok && r.fait).toContain("Bram monte Cheval de selle (4,5 m de déplacement)");
    expect(lireSelle(de_("p-pj").conditions)).toMatchObject({ role: "cavalier", autreId: "p-cheval", bonusM: 9 });
    expect(lireSelle(de_("p-cheval").conditions)).toMatchObject({ role: "monture", autreId: "p-pj", controlee: true });
    expect(budget("p-pj")).toMatchObject({ moved: 4.5, extraMovement: 9 });
    expect(de_("p-pj")).toMatchObject({ pos_x: 1.5, pos_y: 0 });
    // Ses écritures sont signées (ADR 0041).
    expect(signes.some((c) => (c as { kind: string }).kind === "participant")).toBe(true);
  });
  it("refuse une monture trop loin, ou hors de son tour pour une joueuse", async () => {
    lignes = lignes.map((l) => (l.id === "p-cheval" ? { ...l, pos_x: 6 } : l));
    expect(await geste("p-pj", "monter", "p-cheval")).toMatchObject({ ok: false, reason: "mount_too_far" });
    lignes = lignes.map((l) => (l.id === "p-cheval" ? { ...l, pos_x: 1.5 } : l));
    estMj = false;
    tourIndex = 1;
    expect(await geste("p-pj", "monter", "p-cheval")).toMatchObject({ ok: false, reason: "not_your_turn" });
  });
  it("le MJ installe une selle hors du tour sans rien payer, et rend la monture libre", async () => {
    tourIndex = 2;
    expect(await geste("p-pj", "monter", "p-cheval")).toMatchObject({ ok: true });
    expect(budget("p-pj")).toBeUndefined();
    expect(await geste("p-cheval", "libre")).toMatchObject({ ok: true });
    expect(lireSelle(de_("p-cheval").conditions)).toMatchObject({ controlee: false });
    expect(lireSelle(de_("p-pj").conditions)).toMatchObject({ bonusM: 0 });
    estMj = false;
    expect(await geste("p-cheval", "controlee")).toMatchObject({ ok: false, reason: "forbidden" });
  });
});

describe("la monture contrôlée et la chute (V4-188, esquisse 1A)", () => {
  it("le cheval contrôlé fonce, une fois par tour ; descendre coûte encore la moitié de la Vitesse", async () => {
    await geste("p-pj", "monter", "p-cheval");
    expect(await geste("p-pj", "dash")).toMatchObject({ ok: true });
    expect(budget("p-pj")?.extraMovement).toBe(27);
    expect(await geste("p-pj", "dodge")).toMatchObject({ ok: false, reason: "mount_acted" });
    expect(await geste("p-pj", "descendre")).toMatchObject({ ok: true });
    expect(budget("p-pj")).toMatchObject({ moved: 9, extraMovement: 18 });
    expect(lireSelle(de_("p-pj").conditions)).toBeNull();
    expect(lireSelle(de_("p-cheval").conditions)).toBeNull();
  });
  it("une monture libre n'obéit pas aux ordres", async () => {
    tourIndex = 2;
    await geste("p-pj", "monter", "p-cheval");
    await geste("p-cheval", "libre");
    tourIndex = 0;
    expect(await geste("p-pj", "dodge")).toMatchObject({ ok: false, reason: "not_controlled" });
  });
  it("le cheval mis À terre : la sauvegarde DD 10 est demandée au PJ une seule fois ; ratée, il quitte la selle À terre", async () => {
    await geste("p-pj", "monter", "p-cheval");
    lignes = lignes.map((l) => (l.id === "p-cheval" ? { ...l, conditions: [...l.conditions, "prone"] } : l));
    const faits = await chutesDeSelleALaTable(supabase, { campaignId: "camp", combatId: "c1", userId: "u", callerIsGm: true, locale: "fr" });
    expect(faits[0]).toContain("DD 10 demandée");
    expect(demandes).toHaveLength(1);
    expect(demandes[0]).toMatchObject({ targetId: "p-pj", dc: 10, effect: { selle: { cause: "monture_a_terre" }, on_fail: { conditions: ["prone"] } } });
    expect(de_("p-pj").conditions).toContain(MARQUE_CHUTE_DEMANDEE);
    await chutesDeSelleALaTable(supabase, { campaignId: "camp", combatId: "c1", userId: "u", callerIsGm: true, locale: "fr" });
    expect(demandes).toHaveLength(1);
    // La réponse : ratée (on_fail a posé À terre), il quitte la selle.
    lignes = lignes.map((l) => (l.id === "p-pj" ? { ...l, conditions: [...l.conditions, "prone"] } : l));
    await selleApresLaSauvegarde(supabase, { campaignId: "camp", combatId: "c1", cavalierId: "p-pj", cause: "monture_a_terre", reussie: false, userId: "u", callerIsGm: true, mine: null });
    expect(de_("p-pj").conditions).toEqual(["prone"]);
    expect(lireSelle(de_("p-cheval").conditions)).toBeNull();
    // Il retombe à 1,5 m de sa monture, sur une case libre.
    expect(de_("p-pj")).toMatchObject({ pos_x: 3, pos_y: 0 });
  });
  it("un PNJ en selle jette sa sauvegarde au serveur, aussitôt", async () => {
    lignes = [ligne("gob", "Gobelin", { is_ally: false, conditions: ["en_selle_sur:p-loup", "prone"] }), ligne("loup", "Loup", { is_ally: false, conditions: ["monture_de:p-gob:libre"] })];
    de = 1; // 2 + 1 = 3 contre DD 10 : ratée.
    const faits = await chutesDeSelleALaTable(supabase, { campaignId: "camp", combatId: "c1", userId: "u", callerIsGm: true, locale: "fr" });
    expect(faits[0]).toContain("ratée : il tombe de selle, À terre");
    expect(demandes).toHaveLength(0);
    expect(lireSelle(de_("p-gob").conditions)).toBeNull();
    expect(de_("p-gob").conditions).toContain("prone");
  });
  it("sur le plan, la monture suit le pas de son cavalier", async () => {
    await geste("p-pj", "monter", "p-cheval");
    const fait = await lePartenaireSuit(supabase, { combat: { id: "c1" } as never, campaignId: "camp", userId: "u", callerIsGm: true, ligne: de_("p-pj"), vers: { x: 6, y: 3 } });
    expect(fait).toContain("porte son cavalier");
    expect(de_("p-cheval")).toMatchObject({ pos_x: 6, pos_y: 3 });
  });
});
