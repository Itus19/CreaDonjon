import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V3.2-97 — Le jet de concentration du personnage touché par un PNJ. L'état
 * de jeu, la fiche et le dé sont simulés : on vérifie quand la concentration
 * tombe, et qu'elle tombe par le point unique (`breakConcentration`), celui
 * qui retire les effets qu'elle tenait.
 */

let concentration: { spell_key: string; label: string } | null = { spell_key: "hold-person", label: "Immobilisation de personne" };
let naturels: number[] = [];
const ruptures: string[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/runtimeState", () => ({
  getEntityRuntimeState: async () => ({ concentration }),
  applyRuntimeStateChange: async () => undefined,
}));
vi.mock("@/src/server/services/concentration", () => ({
  breakConcentration: async (_s: unknown, p: { entityId: string }) => {
    ruptures.push(p.entityId);
    return { next: null, broken: concentration };
  },
}));
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({ sheet: { savingThrows: { con: { mod: 2, rollState: "normal" } } } }),
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => (naturels.shift() ?? 10) - 1 } }));

const { jetsDeConcentration } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

function encaisser(coups: number[], aTerre = false) {
  return jetsDeConcentration(supabase, { campaignId: "camp", callerId: "u", pjEntityId: "pj", pjLabel: "Ysolde", coups, aTerre, locale: "fr" });
}

beforeEach(() => {
  concentration = { spell_key: "hold-person", label: "Immobilisation de personne" };
  naturels = [];
  ruptures.length = 0;
});

describe("jetsDeConcentration", () => {
  it("un jet réussi garde la concentration", async () => {
    naturels = [8];
    expect(await encaisser([7])).toEqual(["Ysolde garde sa concentration sur Immobilisation de personne (Constitution : 10 (dé : 8) contre DD 10)."]);
    expect(ruptures).toEqual([]);
  });

  it("un jet raté la rompt par le point unique, qui retire l'effet qu'elle tenait ; les coups suivants ne demandent plus rien", async () => {
    naturels = [15, 3, 20];
    const faits = await encaisser([4, 24, 5]);
    expect(faits).toEqual([
      "Ysolde garde sa concentration sur Immobilisation de personne (Constitution : 17 (dé : 15) contre DD 10).",
      "Ysolde perd sa concentration sur Immobilisation de personne (Constitution : 5 (dé : 3) contre DD 12).",
    ]);
    expect(ruptures).toEqual(["pj"]);
  });

  it("à 0 PV, la concentration tombe sans jet", async () => {
    expect(await encaisser([9], true)).toEqual(["Ysolde tombe à 0 PV : sa concentration sur Immobilisation de personne est rompue."]);
    expect(ruptures).toEqual(["pj"]);
  });

  it("sans concentration, aucun jet", async () => {
    concentration = null;
    expect(await encaisser([30])).toEqual([]);
  });
});
