import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";

/**
 * V4-92 — à la table, le vent fort que le MJ a mis en jeu fait tomber, à la
 * fin de son tour, une créature restée en l'air : elle passe À terre, ce qui
 * ouvre la fenêtre de chute (V4-182).
 */

vi.mock("server-only", () => ({}));
let enJeu: string[] = ["vent_fort"];
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => ({ milieuPose: { ajoutes: [], retires: [], enJeu } }), putSceneState: async () => undefined }));
const patches: string[][] = [];
const notes: string[] = [];
vi.mock("@/src/server/services/combats", () => ({
  patchCombatParticipant: async (_s: unknown, p: { patch: { conditions: string[] } }) => patches.push(p.patch.conditions),
  journalCombatEvent: async (_s: unknown, _c: unknown, e: { note: string }) => notes.push(e.note),
}));
vi.mock("@/src/server/services/participantSave", () => ({ targetSaveBonus: async () => ({ bonus: 0 }) }));

const { ventALaBascule } = await import("./milieuALaTable");
const supabase = {} as SupabaseClient<Database>;
const combat = { id: "c", campaign_id: "camp" } as CombatRow;
const ligne = (conditions: string[]) => ({ id: "harpie", label: "Harpie", conditions }) as unknown as CombatParticipantRow;

describe("le vent fort à la fin d'un tour, à la table", () => {
  it("une créature en l'air tombe À terre, et le journal le dit", async () => {
    await ventALaBascule(supabase, { combat, sortant: ligne(["en_vol:6"]), actorUserId: "mj" });
    expect(patches.at(-1)).toEqual(["en_vol:6", "prone"]);
    expect(notes.at(-1)).toMatch(/Harpie.*tombe de 6 m/);
  });
  it("rien au sol, ni sans vent en jeu", async () => {
    const avant = patches.length;
    await ventALaBascule(supabase, { combat, sortant: ligne([]), actorUserId: "mj" });
    enJeu = [];
    await ventALaBascule(supabase, { combat, sortant: ligne(["en_vol:6"]), actorUserId: "mj" });
    expect(patches.length).toBe(avant);
  });
});
