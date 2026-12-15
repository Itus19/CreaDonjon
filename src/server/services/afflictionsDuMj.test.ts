import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/campaigns", () => ({ isCampaignGm: vi.fn(async () => false) }));
vi.mock("@/src/server/services/afflictions", () => ({ MOTEUR_DES_AFFLICTIONS: {}, convalescenceEnBase: vi.fn() }));
vi.mock("@/src/server/services/afflictionsEnBase", () => ({
  avancerLesAfflictionsEnBase: vi.fn(),
  effetsDesPorteurs: vi.fn(),
  epuisementDuPorteur: vi.fn(),
  natureDuPorteur: vi.fn(async () => ({ typeDeCreature: null, espece: null })),
  jetsDesPorteurs: vi.fn(),
  jouerLaConsequence: vi.fn(),
  porteursDeLaCampagne: vi.fn(),
}));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: vi.fn() }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: vi.fn(), putSceneState: vi.fn() }));

import { jouerLAffliction, vueDesAfflictions, zCorpsDAffliction } from "./afflictionsDuMj";
import { jouerLaConsequence, porteursDeLaCampagne } from "@/src/server/services/afflictionsEnBase";

const supabase = {} as never;

describe("V4-94 — les afflictions du MJ", () => {
  it("refuse une joueuse : ni lecture, ni geste, avant toute autre lecture", async () => {
    expect(await vueDesAfflictions(supabase, { campaignId: "c", userId: "joueuse" })).toBe("forbidden");
    expect(await jouerLAffliction(supabase, { campaignId: "c", userId: "joueuse", cibles: ["e1"], geste: { kind: "poison", cle: "assassins-blood" } })).toBe("forbidden");
    expect(porteursDeLaCampagne).not.toHaveBeenCalled();
    expect(jouerLaConsequence).not.toHaveBeenCalled();
  });

  it("valide le corps : un geste inconnu ou une clé en trop est refusé", () => {
    expect(zCorpsDAffliction.safeParse({ cibles: ["e1"], geste: { kind: "poison", cle: "x" } }).success).toBe(true);
    expect(zCorpsDAffliction.safeParse({ cibles: ["e1"], geste: { kind: "poison", cle: "x", degats: 99 } }).success).toBe(false);
    expect(zCorpsDAffliction.safeParse({ cibles: ["e1"], geste: { kind: "tuer" } }).success).toBe(false);
    expect(zCorpsDAffliction.safeParse({ cibles: ["e1"], geste: { kind: "peur", dd: 40, source: "x" } }).success).toBe(false);
  });
});
