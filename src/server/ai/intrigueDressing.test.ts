import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { INTRIGUE_TEMPLATES } from "@/src/core/intrigues/gabarits";
import type { AiProvider } from "./provider";

/**
 * V3.2-111 — Un faux fournisseur : on vérifie la nouvelle tentative, le refus
 * d'un nom inventé, et qu'un échec laisse l'intrigue jouable (`null`).
 */

let reponses: unknown[] = [];
let appels = 0;
vi.mock("server-only", () => ({}));
vi.mock("./callAi", () => ({
  runAiCompletion: async () => {
    const r = reponses[appels++];
    if (r instanceof Error) throw r;
    return { text: "", toolCalls: [{ name: "habiller_intrigue", input: r }], inputTokens: 0, outputTokens: 0, cachedTokens: 0 };
  },
}));

const { habillerIntrigue } = await import("./intrigueDressing");
const supabase = {} as SupabaseClient<Database>;
const provider = { model: "faux" } as AiProvider;
const template = INTRIGUE_TEMPLATES.find((t) => t.key === "vengeance_ancienne")!;
const input = { template, cityName: "Hornver", cast: template.roles.map((r, i) => ({ roleKey: r.key, name: ["Mabelle", "Garin", "Odile", "Bran", "Ysé", "Tom"][i]! })) };
const indices = Object.fromEntries(template.stages.flatMap((s) => s.clues.map((c) => [c.key, "Une trace près de chez Garin."])));
const bon = { name: "La rancune de Mabelle", summary: "Mabelle guette Garin.", clues: indices };
const invente = { ...bon, summary: "Mabelle a payé Ricard pour suivre Garin." };

beforeEach(() => {
  reponses = [];
  appels = 0;
});

describe("habillerIntrigue", () => {
  it("refuse un nom inventé, puis accepte la seconde réponse", async () => {
    reponses = [invente, bon];
    const out = await habillerIntrigue(supabase, provider, { userId: "u", campaignId: "c", input });
    expect(out.dressing?.name).toBe("La rancune de Mabelle");
    expect(out.attempts).toHaveLength(2);
    expect(out.attempts[0]!.errors.join(" ")).toContain("Ricard");
  });

  it("deux refus : pas d'habillage, et pas de troisième appel", async () => {
    reponses = [invente, invente, bon];
    const out = await habillerIntrigue(supabase, provider, { userId: "u", campaignId: "c", input });
    expect(out.dressing).toBeNull();
    expect(appels).toBe(2);
  });

  it("un fournisseur injoignable laisse l'intrigue avec les libellés du gabarit", async () => {
    reponses = [new Error("injoignable")];
    const out = await habillerIntrigue(supabase, provider, { userId: "u", campaignId: "c", input });
    expect(out.dressing).toBeNull();
    expect(appels).toBe(1);
  });
});
