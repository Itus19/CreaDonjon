import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { SERVICES_SRD } from "@/src/core/rules/servicesSrd";
import type { Database } from "@/src/types/database";

/** V4-355 — le lit de la salle de la guilde allège le train de vie, pour qui y a droit. */
let droits: string[];
let lectures: number;
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => [] }));
vi.mock("@/src/server/services/currencySystem", () => ({ readCurrencySystemForEntity: async () => undefined }));
vi.mock("@/src/server/services/inventoryActions", () => ({ applyTrade: async () => ({}), readInventorySnapshot: async () => null }));
vi.mock("@/src/server/services/droitsDeGuilde", async () => ({
  maisonDeLaVille: (v: { history_present?: { society?: { institutions: unknown[] } } } | undefined) => v?.history_present?.society?.institutions[0] ?? null,
  droitsDuPersonnage: async () => (lectures++, droits),
}));
const { comptesDeLaVie } = await import("./trainDeVie");

const MODESTE = SERVICES_SRD.trainDeVieCp.modeste;
const enVille = (force: number): SceneState => {
  const vide = emptyScene("ville");
  const settlement = { population: 40_000, zone: "ville", wealth: "correcte", history_present: { society: { classes: [], institutions: [{ key: "adventurers_hall", force }] } } };
  return { ...vide, time: { ...vide.time, day: 2 }, life: { locationId: "ville", cityId: "ville", placeType: "inn", settlement } } as unknown as SceneState;
};
const duPour = async (force: number) => {
  const { scene } = await comptesDeLaVie({} as SupabaseClient<Database>, { scene: enVille(force), jourAvant: 1, palier: "modeste", logementCp: 0, entityId: "pj", campaignId: "c", worldId: "w", callerId: "u" });
  return scene.trainDeVie!["pj"]!.dusCp;
};
beforeEach(() => {
  [droits, lectures] = [[], 0];
});

describe("un lit à la salle", () => {
  it("retire la moitié d'une journée modeste, dans une salle seulement, et avec le rang", async () => {
    expect(await duPour(8)).toBe(MODESTE);
    droits = ["hall_lodging"];
    expect(await duPour(8)).toBe(MODESTE / 2);
    expect(await duPour(5)).toBe(MODESTE);
    // Un comptoir n'a pas de lit : rien ne s'y lit.
    expect(lectures).toBe(2);
  });
});
