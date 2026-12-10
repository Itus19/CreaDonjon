import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { CiblesDuJeu } from "@/src/server/services/characterActions";

vi.mock("server-only", () => ({}));

/** Les d20 des sauvegardes, dans l'ordre ; les dégâts du sort valent 28 pour tout le monde. */
let naturels: number[] = [];
const bonus: Record<string, number> = { worg: 2, ogre: -1 };
let demandeLeSort: { metamagie?: { ids: string[] } } = {};

vi.mock("@/src/server/services/participantSave", () => ({
  targetSaveBonus: async (_s: unknown, p: { target: CombatParticipantRow }) => ({ bonus: bonus[p.target.id] ?? 0, hint: null, dice: [], situation: { avantage: "normal", bonus: 0 } }),
}));

vi.mock("@/src/server/services/characterActions", () => ({
  castSpell: async (_s: unknown, p: { metamagie?: { ids: string[] }; jeu: { casterId: string; saveDc?: number; cibles: CiblesDuJeu | ((ids: readonly string[]) => CiblesDuJeu) } }) => {
    // Le VRAI exécuteur, sur une Boule de feu (Dex pour moitié, 28 dégâts de feu figés une fois).
    const { effectsV1ToV2 } = await import("@/src/core/rules/spellForm");
    const { runEffectList } = await import("@/src/core/rules/effectList");
    const { avecLeLanceur } = await vi.importActual<typeof import("@/src/server/services/characterActions")>("@/src/server/services/characterActions");
    const cibles = typeof p.jeu.cibles === "function" ? p.jeu.cibles(demandeLeSort.metamagie?.ids ?? []) : p.jeu.cibles;
    const charge = effectsV1ToV2({ effects: [{ id: "e1", formula: { op: "dice", count: 8, faces: 6 }, damage_type: "fire", save: { ability: "dex", effect_on_success: "half" } }] });
    const joue = runEffectList({
      effects: charge.effects,
      durableEffects: charge.durable_effects,
      actorId: p.jeu.casterId,
      targetIds: cibles.map((c) => c.id),
      ctx: { actors: avecLeLanceur(cibles, p.jeu.casterId, { spell_save_dc: p.jeu.saveDc ?? 13 }) },
      originId: "test",
      currentTurn: null,
      round: null,
      rng: { nextInt: () => (naturels.shift() ?? 10) - 1 },
      sharedDice: () => 28,
    });
    return {
      slotLevelConsumed: 3,
      remainingSlots: 1,
      damage: { expression: "8d6", total: 28, trace: [] },
      ...(demandeLeSort.metamagie ? { metamagie: { ids: demandeLeSort.metamagie.ids, points: 1, gratuite: null } } : {}),
      ...(joue.ok ? { jeu: { effects: joue.effects, applied: joue.applied } } : {}),
    };
  },
}));

const { jouerSortDeZoneALaTable } = await import("./sortDeZoneALaTable");
const supabase = {} as SupabaseClient<Database>;

const ligne = (id: string, label: string, extra: Partial<CombatParticipantRow> = {}) => ({ id, label, entity_id: null, conditions: [], ...extra }) as unknown as CombatParticipantRow;
const worg = ligne("worg", "Worg");
const ogre = ligne("ogre", "Ogre");
const brann = ligne("brann", "Brann", { entity_id: "e-brann" });

const jouer = (cibles: CombatParticipantRow[]) =>
  jouerSortDeZoneALaTable(supabase, {
    castBase: { entityId: "e-kaelis", campaignId: "c", spellKey: "fireball", slotLevel: 3, actorUserId: "u", locale: "fr" },
    campaignId: "c",
    worldId: "w",
    locale: "fr",
    casterEntityId: "e-kaelis",
    dc: 15,
    ability: "dex",
    imposes: [],
    cibles,
    pcEntityIds: new Set(["e-brann", "e-kaelis"]),
    appuye: false,
    niveauDuSort: 3,
    effectOnSuccess: "half",
    spellName: "Boule de feu",
  });

beforeEach(() => {
  naturels = [];
  demandeLeSort = {};
});

describe("jouerSortDeZoneALaTable (V4-144)", () => {
  it("les dégâts une fois ; chaque monstre fait sa sauvegarde, lancée par le serveur", async () => {
    naturels = [14, 3]; // Worg 14 + 2 = 16 : réussie ; Ogre 3 − 1 : ratée.
    const r = await jouer([worg, ogre]);
    if (!r.ok) throw new Error("refus");
    expect(r.effects).toEqual([
      expect.objectContaining({ action: "deal_damage", who: "participant:worg", amount: 14, damage_type: "fire" }),
      expect.objectContaining({ action: "deal_damage", who: "participant:ogre", amount: 28, damage_type: "fire" }),
    ]);
    expect(r.faits).toEqual(["Worg : sauvegarde réussie, 14 dégâts.", "Ogre : sauvegarde ratée, 28 dégâts."]);
    expect(r.demandes).toEqual([]);
  });

  it("un PJ coché reçoit sa demande de sauvegarde, dégâts figés (moitié sur une réussite)", async () => {
    naturels = [3];
    const r = await jouer([worg, brann]);
    if (!r.ok) throw new Error("refus");
    expect(r.demandes).toHaveLength(1);
    expect(r.demandes[0]).toMatchObject({ cible: { id: "brann" }, label: "Boule de feu · JS Dextérité DD 15", ability: "dex", dc: 15, effect: { on_fail: { damage: 28 }, on_success: { damage: 14 }, source: { spell: true } } });
    expect(r.effects.map((e) => ("who" in e ? e.who : null))).toEqual(["participant:worg"]);
    expect(r.faits.at(-1)).toBe("Sauvegarde DEX DD 15 demandée à Brann.");
  });

  it("un PJ Paralysé rate d'office : ses dégâts s'appliquent, sans demande", async () => {
    const r = await jouer([ligne("brann", "Brann", { entity_id: "e-brann", conditions: ["paralyzed"] })]);
    if (!r.ok) throw new Error("refus");
    expect(r.demandes).toEqual([]);
    expect(r.effects).toEqual([{ action: "deal_damage", who: "participant:brann", amount: 28 }]);
  });

  it("Sort intensifié : la première cible cochée sauvegarde avec le désavantage (un PJ : sa demande le dit)", async () => {
    demandeLeSort = { metamagie: { ids: ["heightened"] } };
    const r = await jouer([brann, worg]);
    if (!r.ok) throw new Error("refus");
    expect(r.demandes[0]).toMatchObject({ label: "Boule de feu · JS Dextérité DD 15 · désavantage", effect: { roll_mode: "disadvantage" } });
    expect(r.faits).toContain("Sort intensifié : Brann fait sa sauvegarde avec le désavantage.");
  });
});
