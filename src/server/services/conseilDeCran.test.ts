import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

let appels: { model: string; outputTokens: number }[] = [];
let mesures: unknown[] = [];
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/aiUsage", () => ({ listDerniersAppelsDuRecit: async () => appels }));
vi.mock("@/src/server/repos/sessions", () => ({ listMesuresDesRecits: async () => mesures }));

const { conseilDeCran } = await import("./conseilDeCran");
const supabase = {} as SupabaseClient<Database>;
/** 100 mots en cinq secondes : vingt mots par seconde. */
const vite = { modele: "gros", ms: 5000, jetons: 150 };
const lent = { modele: "petit", ms: 50_000, jetons: 150 };

describe("conseilDeCran (V4-17)", () => {
  it("ne compte que le modèle qui sert maintenant, et ignore les récits d'avant les mesures", async () => {
    appels = [{ model: "petit", outputTokens: 150 }, { model: "petit", outputTokens: 150 }, { model: "gros", outputTokens: 150 }];
    mesures = [lent, lent, vite, vite, vite, null];
    expect((await conseilDeCran(supabase, "u"))?.cran).toBe("petit");
  });

  it("des appels perdus conseillent petit ; aucun appel, rien", async () => {
    appels = [{ model: "petit", outputTokens: 0 }, { model: "petit", outputTokens: 0 }];
    mesures = [];
    expect(await conseilDeCran(supabase, "u")).toEqual({ cran: "petit", motsParSeconde: null });
    appels = [];
    expect(await conseilDeCran(supabase, "u")).toBeNull();
  });
});
