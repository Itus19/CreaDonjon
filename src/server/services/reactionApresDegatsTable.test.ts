import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V4-173 — la Défense du chasseur supérieure jouée après coup sur des dégâts de zone, à la table. */
vi.mock("server-only", () => ({}));
const ENTITE_MOCK = "00000000-0000-4000-8000-000000000001";
const appliques: { effects: unknown[]; gmJournal?: boolean }[] = [];
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async (_s: unknown, p: { effects: unknown[]; gmJournal?: boolean }) => {
    appliques.push(p);
    return { changes: [] };
  },
}));
vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignCharacters: async () => [{ entity_id: "00000000-0000-4000-8000-000000000001", user_id: "u1", is_pc: true }] }));
let avecReaction = true;
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({ sheet: { features: avecReaction ? [{ activation: { activations: [{ trigger: { on: "roll", roll: "damage" } }] } }] : [] } }),
}));
const ouvertes: { roll: { total: number; damageType?: string; fromAttack?: false }; origin?: string }[] = [];
vi.mock("@/src/server/services/rollWindows", () => ({
  selfReactorPool: async () => ({ pool: {}, combat: null }),
  interveneOnRoll: async (_s: unknown, p: { roll: { total: number; damageType?: string; fromAttack?: false }; origin?: string }) => {
    ouvertes.push(p);
    return { kind: "window", windowId: "w1" };
  },
}));

const demandes: { coups: { participantId: string; degats: number; aTerre: boolean }[] }[] = [];
let pvApres = 20;
vi.mock("@/src/server/repos/combats", () => ({ listCombatParticipants: async () => [{ id: "00000000-0000-4000-8000-000000000004", entity_id: ENTITE_MOCK, label: "Ilyane", hp_current: pvApres }] }));
vi.mock("@/src/server/services/engineSigning", () => ({ readCombatParticipantsSigned: async () => [] }));
vi.mock("@/src/server/services/concentrationDesPnj", () => ({
  demandesDeConcentrationDesPj: async (_s: unknown, p: { coups: { participantId: string; degats: number; aTerre: boolean }[] }) => {
    demandes.push(p);
    return [];
  },
}));
const { fenetresApresDegatsALaTable, reprendreApresDegatsALaTable } = await import("./reactionApresDegatsTable");
const supabase = {} as SupabaseClient<Database>;
const ENTITE = "00000000-0000-4000-8000-000000000001";
const ligne = { id: "00000000-0000-4000-8000-000000000004", entity_id: ENTITE, label: "Ilyane" } as Parameters<typeof fenetresApresDegatsALaTable>[1]["coups"][number]["ligne"];
const combat = { id: "00000000-0000-4000-8000-000000000002" } as Parameters<typeof fenetresApresDegatsALaTable>[1]["combat"];

beforeEach(() => {
  appliques.length = 0;
  ouvertes.length = 0;
  demandes.length = 0;
  pvApres = 20;
  avecReaction = true;
});

describe("V4-173 — réaction aux dégâts subis après coup, à la table", () => {
  it("des dégâts de zone sur un PJ qui porte une réaction aux dégâts ouvrent la fenêtre, hors attaque, dans leur type", async () => {
    const f = await fenetresApresDegatsALaTable(supabase, { campaignId: "c", combat, coups: [{ ligne, montant: 12, type: "Radiant", quoi: "Esprits gardiens" }], callerIsGm: true, locale: "fr" });
    expect(f).toEqual([{ windowId: "w1", participantId: "00000000-0000-4000-8000-000000000004" }]);
    expect(ouvertes[0]).toMatchObject({ origin: "table_damage_taken", roll: { total: 12, damageType: "radiant", fromAttack: false } });
  });

  it("sans réaction aux dégâts sur sa fiche, rien ne s'ouvre", async () => {
    avecReaction = false;
    expect(await fenetresApresDegatsALaTable(supabase, { campaignId: "c", combat, coups: [{ ligne, montant: 12, type: "fire", quoi: "Mur de feu" }], callerIsGm: true, locale: "fr" })).toEqual([]);
  });

  it("la reprise rend la part que la Résistance retire (13 → 6 : 7 PV rendus) ; sans réaction, rien", async () => {
    const reprise = { campaignId: "00000000-0000-4000-8000-000000000003", combatId: combat.id, entityId: ENTITE, montant: 13, quoi: "Esprits gardiens", callerIsGm: true, participantId: "00000000-0000-4000-8000-000000000004" };
    const faits = await reprendreApresDegatsALaTable(supabase, { callerId: "gm", totalApres: 6, reprise });
    expect(appliques[0]).toMatchObject({ effects: [{ action: "heal", who: ENTITE, amount: 7 }], gmJournal: true });
    expect(faits[0]).toContain("6 au lieu de 13");
    // La sauvegarde de concentration retenue, demandée sur les 6 dégâts qui restent.
    expect(demandes[0]?.coups).toEqual([{ participantId: "00000000-0000-4000-8000-000000000004", degats: 6, aTerre: false }]);
    expect(await reprendreApresDegatsALaTable(supabase, { callerId: "gm", totalApres: 13, reprise })).toEqual([]);
    expect(demandes[1]?.coups[0]?.degats).toBe(13);
  });

  it("resté à 0 PV après la part rendue : la concentration tombe sans jet (aTerre)", async () => {
    pvApres = 0;
    const reprise = { campaignId: "00000000-0000-4000-8000-000000000003", combatId: combat.id, entityId: ENTITE, montant: 40, quoi: "Mur de feu", callerIsGm: true, participantId: "00000000-0000-4000-8000-000000000004" };
    await reprendreApresDegatsALaTable(supabase, { callerId: "gm", totalApres: 20, reprise });
    expect(demandes[0]?.coups[0]).toMatchObject({ degats: 20, aTerre: true });
  });
});
