import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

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
// V4-70 : le début du tour du personnage a ses propres lectures, hors de ce que ces tests simulent.
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));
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
  resolveCharacterActionContext: async () => ({ sheet: { concentrationKept: [], features: [], savingThrows: { con: { mod: 2, rollState: "normal" } } } }),
}));
let effetsDuCombat: { combat_participant_id: string; payload: Record<string, unknown>; duration: Record<string, unknown> }[] = [];
let jetsRepetes: { label: string; passed: boolean }[] = [];
const appelsFin: string[] = [];
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForBearers: async () => effetsDuCombat }));
vi.mock("@/src/server/services/repeatSaves", () => ({
  rollRepeatSavesAtTurnEnd: async (_s: unknown, p: { ending: { id: string } }) => {
    appelsFin.push(`js:${p.ending.id}`);
    return jetsRepetes.map((j) => ({ ...j, roll: 12, total: 14, dc: 13 }));
  },
}));
vi.mock("@/src/server/services/effectExpiry", () => ({
  expireFeatureEffects: async (_s: unknown, p: { events: { kind: string; actor: string }[] }) => {
    appelsFin.push(`${p.events[0]!.kind}:${p.events[0]!.actor}`);
    return [{ bearer: "participant:g1", label: "Immobilisation de personne", reason: "duration" }];
  },
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => (naturels.shift() ?? 10) - 1 } }));

const { finDuRoundSolo, jetsDeConcentration } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

function encaisser(coups: number[], aTerre = false) {
  return jetsDeConcentration(supabase, { campaignId: "camp", callerId: "u", pjEntityId: "pj", pjLabel: "Ysolde", coups, aTerre, locale: "fr" });
}

beforeEach(() => {
  concentration = { spell_key: "hold-person", label: "Immobilisation de personne" };
  naturels = [];
  ruptures.length = 0;
  effetsDuCombat = [];
  jetsRepetes = [];
  appelsFin.length = 0;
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

describe("finDuRoundSolo (V3.2-118)", () => {
  const gobelin = { id: "g1", label: "Gobelin" } as unknown as CombatParticipantRow;
  const loup = { id: "l1", label: "Loup" } as unknown as CombatParticipantRow;
  const finir = () => finDuRoundSolo(supabase, { campaignId: "camp", callerId: "u", combatId: "k1", pjEntityId: "pj", pnjs: [gobelin, loup] });
  const immobilise = { combat_participant_id: "g1", payload: { source: "pj", repeatSave: { ability: "wis", dc: 13 } }, duration: { remainingRounds: 10 } };

  it("seul le PNJ qui porte un effet à sauvegarde refaite la refait ; la réussite le libère, sans dé ni total", async () => {
    effetsDuCombat = [immobilise];
    jetsRepetes = [{ label: "Immobilisation de personne", passed: true }];
    const faits = await finir();
    expect(appelsFin[0]).toBe("js:g1");
    expect(faits[0]).toBe("Gobelin se libère de Immobilisation de personne (sauvegarde réussie).");
    expect(faits.join(" ")).not.toMatch(/14|12/);
  });

  it("puis le tour du personnage commence : la durée de ses effets se décompte, et un effet écoulé le dit", async () => {
    effetsDuCombat = [immobilise];
    const faits = await finir();
    expect(appelsFin).toContain("turn_start:pj");
    expect(faits).toContain("Immobilisation de personne prend fin : sa durée est écoulée.");
  });

  it("aucun effet dans le combat : rien d'autre que la lecture", async () => {
    expect(await finir()).toEqual([]);
    expect(appelsFin).toEqual([]);
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
