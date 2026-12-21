import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-197 (Revitalisation) — un personnage de son camp, à portée et sous la forme qui l'offre, rattrape la créature
 * qui tombe à 0 PV : sa Réaction et une ressource de sa fiche ; elle se retrouve à autant de PV que la formule le dit.
 */

vi.mock("server-only", () => ({}));
let forme = true;
let reactionLibre = true;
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
vi.mock("@/src/server/services/turnBudgetWrite", () => ({ depenserReactionPour: async () => reactionLibre }));

const { reglesDeChute } = await import("./chuteAZero");
const supabase = {} as SupabaseClient<Database>;
const lignes = (x: number, allie = true) =>
  [
    { id: "h", entity_id: "hild", label: "Hild", hp_current: 30, pos_x: 0, pos_y: 0, is_ally: true },
    { id: "c", entity_id: null, label: "Corbeau", hp_current: 0, pos_x: x, pos_y: 0, is_ally: allie },
  ] as never;
const lire = (x: number, allie = true) => reglesDeChute(supabase, { keys: ["participant:c"], participants: lignes(x, allie), pcEntityIds: new Set(["hild"]), campaignId: "c", locale: "fr", callerIsGm: true });

describe("V4-197 — Revitalisation à la chute d'un allié", () => {
  it("à 9 m, sous la forme : reste debout à 1 + 13 PV, la Rage payée par le barbare", async () => {
    forme = true;
    reactionLibre = true;
    const r = await lire(6);
    expect(r["participant:c"]).toMatchObject({ op: { op: "stay_at_1" }, pv: 14, ressource: { key: "rage", disponible: true, entityId: "hild" } });
  });
  it("trop loin, hors de la forme, Réaction déjà prise ou ennemi : rien", async () => {
    expect((await lire(12))["participant:c"]).toBeUndefined();
    expect((await lire(6, false))["participant:c"]).toBeUndefined();
    reactionLibre = false;
    expect((await lire(6))["participant:c"]).toBeUndefined();
    reactionLibre = true;
    forme = false;
    expect((await lire(6))["participant:c"]).toBeUndefined();
  });
});
