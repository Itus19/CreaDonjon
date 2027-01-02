import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/src/types/database";

vi.mock("server-only", () => ({}));
let bourse = 0;
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => bourse, bouger: async (_s: unknown, _p: unknown, cp: number) => ((bourse += cp), true) }));
const { faireLAumone } = await import("./aumone");

const donner = (texte: string) => faireLAumone({} as SupabaseClient<Database>, { campaignId: "c", worldId: "m", pcEntityId: "pj", pcName: "Ael", callerId: "u", sessionEventId: null, texte });

describe("l'aumône", () => {
  beforeEach(() => void (bourse = 100));

  it("quitte la bourse et se dit", async () => {
    expect(await donner("Je donne 5 pa aux pauvres.")).toMatchObject({ faite: true, faits: [expect.stringContaining("Ael donne")] });
    expect(bourse).toBe(50);
  });

  it("ne se fait pas sans de quoi, et rien ne bouge sans ce geste", async () => {
    expect(await donner("Je donne 50 po au temple.")).toMatchObject({ faite: false, faits: [expect.stringContaining("n'a pas")] });
    expect(await donner("Je regarde la pluie.")).toEqual({ faits: [], faite: false });
    expect(bourse).toBe(100);
  });
});
