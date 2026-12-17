import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-188 — le combat monté du solo, par la phrase (esquisse A). La base est
 * simulée : « je saute en selle » coûte la moitié de la Vitesse et lie les
 * deux lignes ; le cheval contrôlé ne prend que Foncer, Se désengager ou
 * Esquiver ; la chute de selle se tranche à DD 10 de Dextérité.
 */

vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));

type Ligne = { id: string; combat_id: string; entity_id: string | null; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; conditions: string[]; pos_x: number | null; pos_y: number | null; turn_usage: unknown };
let lignes: Ligne[] = [];
const ecritures: { id: string; turnUsage?: unknown; conditions?: unknown }[] = [];
const patches: { id: string; conditions?: string[] }[] = [];
let de = 9;

vi.mock("@/src/server/repos/combats", () => ({
  getActiveCombatForCampaign: async () => ({ id: "c1", status: "running", round: 1, turn_index: 0 }),
  getCombatById: async () => ({ id: "c1", status: "running", round: 1, turn_index: 0 }),
  listCombatParticipants: async () => lignes,
  updateCombatParticipant: async (_s: unknown, id: string, p: { turnUsage?: unknown; conditions?: unknown }) => {
    ecritures.push({ id, ...p });
    return {};
  },
}));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (rows: Ligne[]) => [...rows].sort((a, b) => b.initiative - a.initiative),
  patchCombatParticipant: async (_s: unknown, p: { participantId: string; patch: { conditions?: string[] } }) => {
    patches.push({ id: p.participantId, conditions: p.patch.conditions });
    return null;
  },
}));
vi.mock("@/src/server/services/engineSigning", () => ({ applySignedEngineChange: async () => undefined, readCombatParticipantsSigned: async () => [] }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id === "cheval" || id === "loup").map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: "Large", creature_type: "Beast", ac: { value: 11 }, hp: { value: 13 }, speed: id === "cheval" ? "18 m" : "15 m",
        abilities: { str: 16, dex: 13, con: 12, int: 2, wis: 11, cha: 7 }, traits: [], actions: [], reactions: [], legendary_actions: [],
      },
    })),
}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => null }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => de } }));

const { jouerSelleSolo, trancherLesSelles } = await import("./selleSolo");
const { lireSelle, MARQUE_SELLE_SECOUEE } = await import("@/src/core/rules/combatsParticuliers");
const supabase = {} as SupabaseClient<Database>;

const ligne = (id: string, label: string, ally: boolean, conditions: string[] = []): Ligne => ({
  id: `p-${id}`, combat_id: "c1", entity_id: id, label, is_ally: ally, initiative: id === "pj" ? 20 : 10, display_order: 0, hp_current: 10, conditions, pos_x: null, pos_y: null, turn_usage: null,
});
const scene = (zones: Record<string, "engaged" | "near">) => ({ present: Object.entries(zones).map(([entityId, zone]) => ({ entityId, zone })) }) as unknown as SceneState;
/** Vitesse 30 pi (9 m). */
const ctx = { sheet: { size: { value: "medium", sources: [] }, attacksPerAction: 1, speed: { value: 30 }, savingThrows: { dex: { mod: 1 } } } } as unknown as CharacterActionContext;
const jouer = (text: string, zones: Record<string, "engaged" | "near"> = { cheval: "engaged", bandit: "near" }) =>
  jouerSelleSolo(supabase, { campaignId: "camp", entityId: "pj", callerId: "u", text, scene: scene(zones), ctx });
const budgetEcrit = (id: string) => (ecritures.filter((e) => e.id === id && e.turnUsage).at(-1)?.turnUsage as { budget: { moved?: number; extraMovement?: number; disengaged?: boolean } } | undefined)?.budget;

beforeEach(() => {
  ecritures.length = 0;
  patches.length = 0;
  de = 9;
  lignes = [ligne("pj", "Bram", true), ligne("cheval", "Cheval de selle", true), ligne("bandit", "Bandit", false)];
});

describe("monter en selle (V4-188)", () => {
  it("un personnage monte un cheval pour la moitié de sa vitesse ; le cheval, contrôlé, le porte à sa vitesse", async () => {
    const r = await jouer("Je saute en selle sur mon cheval");
    expect(r?.fait).toContain("Bram monte Cheval de selle (4,5 m de déplacement)");
    expect(r?.fait).toMatch(/monture contrôlée/i);
    // La moitié de 9 m, puis la vitesse du cheval (18 m) en plus de la sienne : +9 m.
    expect(budgetEcrit("p-pj")).toMatchObject({ moved: 4.5, extraMovement: 9 });
    expect(lireSelle(patches.find((p) => p.id === "p-pj")!.conditions!)).toMatchObject({ role: "cavalier", autreId: "p-cheval", bonusM: 9 });
    expect(lireSelle(ecritures.find((e) => e.id === "p-cheval" && e.conditions)!.conditions as string[])).toMatchObject({ role: "monture", controlee: true });
  });

  it("refuse une monture trop loin, et une créature qui n'est pas une monture reste libre", async () => {
    expect((await jouer("je monte sur mon cheval", { cheval: "near" }))?.fait).toContain("trop loin");
    lignes = [ligne("pj", "Bram", true), ligne("loup", "Loup sanguinaire", true)];
    const r = await jouer("je monte sur le loup", { loup: "engaged" });
    expect(r?.fait).toMatch(/monture libre/i);
  });

  it("« je monte l'escalier » n'est pas un geste de selle", async () => {
    expect(await jouer("je monte l'escalier")).toBeNull();
  });
});

describe("la monture contrôlée (V4-188)", () => {
  beforeEach(() => {
    lignes = [ligne("pj", "Bram", true, ["en_selle_sur:p-cheval:9"]), ligne("cheval", "Cheval de selle", true, ["monture_de:p-pj:controlee"]), ligne("bandit", "Bandit", false)];
  });

  it("ne prend que Foncer, Se désengager ou Esquiver", async () => {
    expect((await jouer("mon cheval rue contre le bandit"))?.fait).toContain("ne prend que Foncer, Se désengager ou Esquiver");
    const fonce = await jouer("je lance mon cheval au galop");
    expect(fonce?.fait).toContain("Cheval de selle fonce : +18 m");
    // Le tour neuf porte déjà la vitesse du cheval (+9 m) ; Foncer ajoute ses 18 m.
    expect(budgetEcrit("p-pj")?.extraMovement).toBe(27);
  });

  it("une action de monture par tour", async () => {
    await jouer("mon cheval se désengage");
    expect(budgetEcrit("p-pj")?.disengaged).toBe(true);
    lignes = lignes.map((l) => (l.id === "p-cheval" ? { ...l, turn_usage: ecritures.filter((e) => e.id === "p-cheval" && e.turnUsage).at(-1)!.turnUsage } : l));
    expect((await jouer("mon cheval esquive"))?.fait).toContain("a déjà agi ce tour-ci");
  });

  it("mettre pied à terre coûte la moitié de la vitesse et défait le lien", async () => {
    const r = await jouer("je mets pied à terre");
    expect(r?.fait).toContain("met pied à terre (4,5 m");
    expect(patches.find((p) => p.id === "p-pj")!.conditions).toEqual([]);
  });
});

describe("tomber de selle (V4-188)", () => {
  const bonusDex = async () => 1;
  it("monture déplacée de force, sauvegarde ratée : il tombe À terre et quitte la selle", async () => {
    de = 4; // 5 + 1 = 6 < 10
    lignes = [ligne("pj", "Bram", true, ["en_selle_sur:p-cheval:9"]), ligne("cheval", "Cheval de selle", true, ["monture_de:p-pj:controlee", MARQUE_SELLE_SECOUEE])];
    const faits = await trancherLesSelles(supabase, { campaignId: "camp", callerId: "u", lignes: lignes as never, bonusDex });
    expect(faits[0]).toContain("DD 10, ratée : il tombe de selle");
    expect(patches.find((p) => p.id === "p-pj")!.conditions).toEqual(["prone"]);
  });

  it("cavalier mis À terre, sauvegarde réussie : il reste en selle, debout", async () => {
    de = 14;
    lignes = [ligne("pj", "Bram", true, ["en_selle_sur:p-cheval:9", "prone"]), ligne("cheval", "Cheval de selle", true, ["monture_de:p-pj:controlee"])];
    const faits = await trancherLesSelles(supabase, { campaignId: "camp", callerId: "u", lignes: lignes as never, bonusDex });
    expect(faits[0]).toContain("réussie : il reste en selle");
    expect(patches.find((p) => p.id === "p-pj")!.conditions).toEqual(["en_selle_sur:p-cheval:9"]);
  });

  it("rien sans cavalier", async () => {
    expect(await trancherLesSelles(supabase, { campaignId: "camp", callerId: "u", lignes: lignes as never, bonusDex })).toEqual([]);
  });
});
