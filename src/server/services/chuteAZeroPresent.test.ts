import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-138 — le Présent des sauveurs : une créature dont le nom est sur la page
 * d'un occultiste reste à 1 PV, payé sur la ressource de l'occultiste.
 */

vi.mock("server-only", () => ({}));
let utilise = 0;
vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignCharacters: async () => [{ entity_id: "vesper", is_pc: true }, { entity_id: "brann", is_pc: true }] }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[], type: string) =>
    type === "character" ? ids.map((id) => ({ entity_id: id, data: { choices: id === "vesper" ? { "warlock-gift-of-the-protectors-names": ["brann"] } : {} } })) : [],
}));
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async (_s: unknown, id: string) => ({
    entityName: id === "vesper" ? "Vesper" : "Brann",
    activeEffects: [],
    sheet: { features: id === "vesper" ? [{ key: "eldritch-invocation-gift-of-the-protectors" }] : [], resources: id === "vesper" ? [{ key: "gift-of-the-protectors", max: 1 }] : [] },
  }),
}));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ resources: { "gift-of-the-protectors": utilise } }) }));
vi.mock("@/src/server/services/rules", () => ({ getRuleEntryForWorld: async () => null }));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => null }));
vi.mock("@/src/server/services/actorNumbers", () => ({ actorNumbersFor: () => ({}) }));

const { reglesDeChute } = await import("./chuteAZero");
const supabase = {} as SupabaseClient<Database>;
const lire = () => reglesDeChute(supabase, { keys: ["brann", "vesper"], participants: [{ id: "l", entity_id: "brann", label: "Brann" }] as never, pcEntityIds: new Set(["brann", "vesper"]), campaignId: "c", locale: "fr" });

describe("V4-138 — le Présent des sauveurs à la chute", () => {
  it("le nom inscrit reste à 1 PV, payé par l'occultiste ; un autre n'a rien", async () => {
    utilise = 0;
    const r = await lire();
    expect(r.brann).toMatchObject({ op: { op: "stay_at_1" }, ressource: { key: "gift-of-the-protectors", disponible: true, entityId: "vesper" } });
    expect(r.vesper).toBeUndefined();
  });
  it("une fois par repos long : la ressource dépensée ne joue plus", async () => {
    utilise = 1;
    expect((await lire()).brann?.ressource?.disponible).toBe(false);
  });
});
