import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

/** V4-105 (esquisse A) — un état à source posé à la main : l'effet qui le tient, posé, remplacé, retiré. La base est simulée. */

let effets: { id: string; source_key: string | null; payload: unknown }[] = [];
const poses: { bearer: unknown; sourceKey: string; payload: unknown }[] = [];
const retires: string[] = [];
// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => effets,
  deleteFeatureEffect: async (_s: unknown, id: string) => void retires.push(id),
  insertFeatureEffect: async (_s: unknown, e: { bearer: unknown; sourceKey: string; payload: unknown }) => void poses.push(e),
}));

const { synchroniserEtatsPoses } = await import("./etatsPosesAvecSource");
const { conditionsWithSource } = await import("@/src/core/rules/forcedSaveFailure");
const { profilDEtats, testSelonEtats, peutSApprocher } = await import("@/src/core/rules/etats");
const supabase = {} as SupabaseClient<Database>;
const ligne = (id: string, label: string, conditions: string[] = []) => ({ id, label, entity_id: null, conditions }) as unknown as CombatParticipantRow;
const garin = ligne("11111111-1111-4111-8111-111111111111", "Garin", ["Effrayé"]);
const dragon = ligne("22222222-2222-4222-8222-222222222222", "Le dragon");

beforeEach(() => {
  effets = [];
  poses.length = 0;
  retires.length = 0;
});

describe("synchroniserEtatsPoses", () => {
  it("Effrayé par le dragon : un effet sans durée sur la ligne, qui porte l'état et sa source", async () => {
    expect(await synchroniserEtatsPoses(supabase, { campaignId: "c", ligne: garin, lignes: [garin, dragon], round: 2, pose: { etat: "Effrayé", sourceId: dragon.id } })).toEqual({ source: "Le dragon" });
    expect(poses).toHaveLength(1);
    expect(poses[0]).toMatchObject({ bearer: { participantId: garin.id }, sourceKey: "etat_pose:frightened" });
    // Relu comme un sort qui effraie : le désavantage aux tests et l'interdiction d'approcher jouent.
    const profil = profilDEtats({ conditions: conditionsWithSource(["Effrayé"], [{ payload: poses[0]!.payload }]) });
    expect(testSelonEtats(profil, { ability: "str" }).avantage).toBe("disadvantage");
    expect(peutSApprocher(profil, [`participant:${dragon.id}`])).toBe(false);
  });

  it("personne en particulier, ou un état sans source : aucun effet", async () => {
    await synchroniserEtatsPoses(supabase, { campaignId: "c", ligne: garin, lignes: [], round: 1, pose: { etat: "Effrayé", sourceId: null } });
    await synchroniserEtatsPoses(supabase, { campaignId: "c", ligne: ligne(garin.id, "Garin", ["À terre"]), lignes: [garin, dragon], round: 1, pose: { etat: "À terre", sourceId: dragon.id } });
    expect(poses).toHaveLength(0);
  });

  it("l'état retiré de la ligne retire son effet ; reposé avec une autre source, l'ancien part", async () => {
    effets = [{ id: "e1", source_key: "etat_pose:frightened", payload: {} }, { id: "e2", source_key: "rage", payload: {} }];
    await synchroniserEtatsPoses(supabase, { campaignId: "c", ligne: ligne(garin.id, "Garin", []), lignes: [], round: 1 });
    expect(retires).toEqual(["e1"]);
    retires.length = 0;
    await synchroniserEtatsPoses(supabase, { campaignId: "c", ligne: garin, lignes: [garin, dragon], round: 1, pose: { etat: "Effrayé", sourceId: dragon.id } });
    expect(retires).toEqual(["e1"]);
    expect(poses).toHaveLength(1);
  });
});
