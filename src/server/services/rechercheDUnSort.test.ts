import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lecteurDeCompetences } from "@/src/core/rules/competences";
import { MAGIE_D_ESSAI } from "@/src/core/rules/magieEssai";
import { defaultRuntimeState } from "@/src/core/schemas/runtimeState";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext } from "./characterActions";

/** V5-33 — un sort cherché d'une phrase du fil, la découverte simulée. */
vi.mock("server-only", () => ({}));
let appels: { nom: string; composition: { pouvoir: string } }[];
let refuse: boolean;
vi.mock("./characterActions", () => ({ getOrInitializeRuntimeState: async () => ({ state: defaultRuntimeState() }) }));
vi.mock("./recueilDesFaits", () => ({ dire: (f: { texte: string }) => f.texte }));
vi.mock("./recettes", () => ({
  decouvrirUnSort: async (_s: unknown, p: (typeof appels)[number]) => (appels.push(p), refuse ? { ok: false, refus: { raison: "sans_points", points: 3, reste: 1 } } : { ok: true, trouve: true, faits: ["Trouvé."], cout: 2, minutes: 120 }),
}));
const { tourDeRecherche } = await import("./rechercheDUnSort");
const ctx = { entityId: "pj", competences: { catalogue: MAGIE_D_ESSAI, lecteur: lecteurDeCompetences(MAGIE_D_ESSAI, {}), magie: { recettes: {} } } } as unknown as CharacterActionContext;
const dire = (texte: string, c = ctx) => tourDeRecherche({} as SupabaseClient<Database>, { ctx: c, texte, campaignId: "camp", callerId: "u" });
beforeEach(() => {
  appels = [];
  refuse = false;
});

describe("chercher un sort d'une phrase", () => {
  it("tente la composition, et le temps passe", async () => {
    expect(await dire("Je compose un sort « Baume » pour soigner mes blessures")).toEqual({ minutes: 120, jours: 0, faits: ["Trouvé.", "L'essai a pris 2 heures."] });
    expect(appels[0]).toMatchObject({ nom: "Baume", composition: { pouvoir: "heal" } });
  });
  it("sans nom donné, il porte celui de ce qu'il fait", async () => {
    await dire("J'invente un sort pour soigner");
    expect(appels[0]!.nom).toMatch(/^Rendre des points de vie \(/);
  });
  it("un refus ne prend pas de temps, des mots inconnus non plus", async () => {
    refuse = true;
    expect(await dire("J'invente un sort pour soigner")).toMatchObject({ minutes: null, faits: [expect.stringContaining("3 points de magie")] });
    expect(await dire("J'invente un sort pour jongler")).toMatchObject({ minutes: null, faits: [expect.stringContaining("ne répond à ces mots")] });
    expect(appels).toHaveLength(1);
  });
  it("se tait quand la magie vient des règles", async () => {
    expect(await dire("J'invente un sort pour soigner", { entityId: "pj", competences: null } as unknown as CharacterActionContext)).toBeNull();
  });
});
