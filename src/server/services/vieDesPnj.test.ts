import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene } from "@/src/core/rules/scene";

const lus: string[][] = [];
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[], type: string) => {
    lus.push(ids);
    return type === "personality" && ids.includes("veilleur") ? [{ entity_id: "veilleur", data: { __v: 1, poles: [], routine: "garde" } }] : [];
  },
}));

let agenda: unknown[] = [];
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => agenda }));

const { vieDesPnj } = await import("./vieDesPnj");
const supabase = {} as SupabaseClient<Database>;

describe("V4-198 — la vie d'un PNJ, pour son repos long", () => {
  it("lit l'archétype choisi sur sa page ; sans archétype, aucune vie (il dort la nuit) ; une lecture par type de bloc", async () => {
    const vies = await vieDesPnj(supabase, emptyScene("lieu"), "c", ["veilleur", "inconnu", "veilleur"]);
    expect(vies.get("veilleur")?.archetype?.key).toBe("garde");
    expect(vies.get("inconnu")?.archetype).toBeNull();
    expect(lus).toEqual([["veilleur", "inconnu"], ["veilleur", "inconnu"]]);
  });

  it("son agenda complet compte, même un rendez-vous dans un autre lieu", async () => {
    agenda = [{ id: "a1", who: { entityId: "veilleur" }, kind: "agenda", placeId: "port", startsAt: 4 * 24 + 1, endsAt: 4 * 24 + 3, reason: "rendez-vous" }];
    const vies = await vieDesPnj(supabase, emptyScene("lieu"), "c", ["veilleur"]);
    expect(vies.get("veilleur")?.agenda).toEqual([{ from: { day: 4, hour: 1 }, to: { day: 4, hour: 3 }, where: "port", reason: "rendez-vous" }]);
    agenda = [];
  });
});
