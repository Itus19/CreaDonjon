import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-67 — préparer en solo : l'action du tour se paie ; un sort préparé
 * dépense son emplacement et prend la concentration ; la préparation va dans
 * la scène. La base est simulée.
 */

vi.mock("server-only", () => ({}));
const depenses: { kind: string }[] = [];
vi.mock("@/src/server/services/turnBudgetWrite", () => ({
  depenserGesteSolo: async (_s: unknown, p: { cout: { kind: string } }) => {
    depenses.push(p.cout);
    return { budget: {}, over: false, neuf: true, lu: { ligne: { id: "p-pj" }, lignes: [], stamp: "3:0" } };
  },
}));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ spell_slots_used: {}, pact_slots_used: 0, concentration: null }) }));
let grimoire: Record<string, unknown>[] = [];
vi.mock("@/src/server/services/soloSpells", () => ({ loadSpellBook: async () => grimoire, castSoloSpell: async () => ({ error: "spell_not_known" }) }));
const lances: { spellKey: string; slotLevel: number; rollDamage?: boolean }[] = [];
vi.mock("@/src/server/services/characterActions", () => ({
  castSpell: async (_s: unknown, p: { spellKey: string; slotLevel: number; rollDamage?: boolean }) => {
    lances.push(p);
    return { slotLevelConsumed: p.slotLevel, remainingSlots: 1 };
  },
  resolveCharacterActionContext: async () => null,
}));
const concentrations: unknown[] = [];
vi.mock("@/src/server/services/concentration", () => ({
  setConcentration: async (_s: unknown, p: { incoming: unknown }) => {
    concentrations.push(p.incoming);
    return { next: p.incoming, broken: null };
  },
  breakConcentration: async () => ({ next: null, broken: null }),
}));
vi.mock("@/src/server/services/opportunite", () => ({ depenserReaction: async () => undefined }));
vi.mock("@/src/server/services/jetDuPjEnReaction", () => ({ jetAuPassageDuPj: async () => ({ phrase: "", degats: 0 }) }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => null }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => null }));

const { preparerSolo } = await import("./seTenirPretSolo");
const supabase = {} as SupabaseClient<Database>;
const scene = { activeCombatId: "c1", present: [] } as unknown as SceneState;
const ctx = (lanceur: boolean) =>
  ({ entityName: "Ysolde", sheet: { attacksPerAction: 1, spellcasting: lanceur ? { saveDc: 13 } : null, grantedSpells: [] } }) as unknown as CharacterActionContext;
const preparer = (text: string, lanceur = true) => preparerSolo(supabase, { campaignId: "camp", entityId: "pj", callerId: "u", text, scene, ctx: ctx(lanceur), locale: "fr" });

const projectile = { key: "magic-missile", label: "Projectile magique", level: 1, genre: "damage", cost: "action", slots: [{ level: 1, remaining: 2, pool: "slots" }, { level: 2, remaining: 1, pool: "slots" }] };

beforeEach(() => {
  depenses.length = 0;
  lances.length = 0;
  concentrations.length = 0;
  grimoire = [projectile];
});

describe("preparerSolo (V4-67)", () => {
  it("une attaque préparée : l'action se paie, la préparation va dans la scène", async () => {
    const r = await preparer("Je me tiens prêt à frapper le premier qui entre", false);
    expect(depenses).toEqual([{ kind: "action" }]);
    expect(r?.scene.actionsPreparees).toEqual([{ combatId: "c1", participantId: "p-pj", declencheur: "approche", action: "attaque", round: 3 }]);
    expect(r?.fait).toContain("dès qu'un ennemi arrive à sa portée");
  });

  it("un sort préparé dépense son emplacement le plus bas, sans dégâts, et prend la concentration", async () => {
    const r = await preparer("je me tiens prête à lancer projectile magique s'il m'attaque");
    expect(lances).toEqual([expect.objectContaining({ spellKey: "magic-missile", slotLevel: 1, rollDamage: false })]);
    expect(concentrations).toEqual([{ spell_key: "magic-missile", label: "Projectile magique (préparé)" }]);
    expect(r?.scene.actionsPreparees?.[0]).toMatchObject({ action: "sort", declencheur: "attaque", sortKey: "magic-missile", slotLevel: 1 });
    expect(r?.fait).toContain("emplacement de niveau 1 dépensé");
  });

  it("plus d'emplacement, ou un sort hors d'une action : rien n'est préparé ni dépensé", async () => {
    grimoire = [{ ...projectile, slots: [{ level: 1, remaining: 0, pool: "slots" }] }];
    const r = await preparer("je me tiens prêt à lancer projectile magique");
    expect(r?.fait).toContain("plus aucun emplacement");
    expect(depenses).toEqual([{ kind: "none" }]);
    expect(lances).toEqual([]);
    expect(r?.scene.actionsPreparees).toBeUndefined();

    grimoire = [{ ...projectile, cost: "bonus" }];
    expect((await preparer("je me tiens prêt à lancer projectile magique"))?.fait).toContain("ne se lance pas en une action");
  });

  it("une autre phrase : rien", async () => {
    expect(await preparer("j'attaque le garde")).toBeNull();
  });
});
