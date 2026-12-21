import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-197 (Revitalisation, proposée) — qui peut rattraper la créature de son camp qui vient de tomber à 0 PV : à
 * portée, sous la forme qui l'offre, sa Réaction libre ce round et sa ressource encore là. Rien n'est dépensé.
 */

vi.mock("server-only", () => ({}));
let forme = true;
vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignCharacters: async () => [{ entity_id: "hild", is_pc: true }] }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [] }));
const revitalisation = {
  id: "revitalisation",
  label: { fr: "Revitalisation" },
  requires: { op: "bears_effect", who: "self", key: "dieux" },
  cost: { action: "reaction", resources: [{ key: "rage", amount: { op: "num", value: 1 } }] },
  trigger: { on: "event", event: "drops_to_zero", subject: "ally", range: { value: 9, unit: "m" } },
  event_operations: [{ op: "stay_at_1", heal: { op: "num", value: 13 } }],
};
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({
    entityName: "Hild",
    activeEffects: forme ? [{ effectId: "dieux", source: "hild" }] : [],
    sheet: { features: [{ key: "zelateur", activation: { activations: [revitalisation] } }], resources: [{ key: "rage", max: 4 }] },
  }),
}));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ resources: { rage: 1 } }) }));
vi.mock("@/src/server/services/rules", () => ({ getRuleEntryForWorld: async () => null }));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => null }));
vi.mock("@/src/server/services/actorNumbers", () => ({ actorNumbersFor: () => ({}) }));

const { rattrapeursPossibles, reglesDeChute } = await import("./chuteAZero");
const supabase = {} as SupabaseClient<Database>;
const usage = (reactionAt: string | null) => ({ once: {}, reaction_at: reactionAt });
const lignes = (x: number, allie = true, reactionAt: string | null = null) => {
  const hild = { id: "h", entity_id: "hild", label: "Hild", hp_current: 30, pos_x: 0, pos_y: 0, is_ally: true, turn_usage: usage(reactionAt) };
  const corbeau = { id: "c", entity_id: null, label: "Corbeau", hp_current: 0, pos_x: x, pos_y: 0, is_ally: allie, turn_usage: null };
  return [hild, corbeau] as never as Parameters<typeof rattrapeursPossibles>[1]["participants"];
};
const lire = (x: number, allie = true, reactionAt: string | null = null) => {
  const ls = lignes(x, allie, reactionAt);
  return rattrapeursPossibles(supabase, { tombee: ls[1]!, participants: ls, round: 3, campaignId: "c", locale: "fr" });
};

describe("V4-197 — rattraper un allié qui tombe (Revitalisation)", () => {
  it("à 6 m, sous la forme, Réaction libre : Hild peut le relever à 1 + 13 PV", async () => {
    forme = true;
    expect(await lire(6)).toMatchObject([{ entityId: "hild", ruleKey: "zelateur", pv: 14, ressource: "rage" }]);
  });
  it("trop loin, un ennemi, la Réaction déjà prise ce round, ou hors de la forme : personne", async () => {
    forme = true;
    expect(await lire(12)).toEqual([]);
    expect(await lire(6, false)).toEqual([]);
    expect(await lire(6, true, "3:1")).toEqual([]);
    forme = false;
    expect(await lire(6)).toEqual([]);
  });
  it("la chute elle-même ne joue plus rien d'office : c'est une offre", async () => {
    forme = true;
    const ls = lignes(6);
    const r = await reglesDeChute(supabase, { keys: ["participant:c"], participants: ls, pcEntityIds: new Set(["hild"]), campaignId: "c", locale: "fr" });
    expect(r["participant:c"]).toBeUndefined();
  });
});
