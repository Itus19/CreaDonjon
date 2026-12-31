import { expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** Complément de V4-326 — un personnage tiré au sort peut avoir une foi du monde, dite sur sa carte et écrite telle quelle sur sa page. */
const cree = vi.fn(async (_: unknown, p: { faith?: string }) => ({ id: "pj", faith: p.faith }));

vi.mock("@/src/server/services/foiDuPersonnage", () => ({ listerLesFois: async () => [{ nom: "Culte du Soleil", villes: 3, pratiques: "" }] }));
vi.mock("@/src/server/services/characterCreator", () => ({ createCharacterFromWizard: cree }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => undefined }));
vi.mock("@/src/server/repos/worlds", () => ({ getWorldDefaultRulesetId: async () => "r" }));
vi.mock("@/src/server/services/competencesDuRuleset", () => ({ jeuDeNaissance: async () => null }));
vi.mock("@/src/server/services/personnagesNes", () => ({}));
vi.mock("@/src/server/services/rules", () => ({
  listRuleEntriesForWorld: async () => [{ entryType: "class", key: "fighter", name: "Guerrier" }],
  listRuleEntryBlocksByKeys: async () => ({}),
}));
vi.mock("@/src/server/services/resolvedRuleset", () => ({
  assembleResolvedRuleset: async () => ({ remainingChoices: [], proficiencies: [], choiceSources: [], choicePresets: {}, featCatalog: [] }),
  readSpellMeta: async () => ({}),
  resolveEquipmentData: async () => ({ armor: {}, weapon: {} }),
}));

const { creerPersonnageTire, retirerPersonnage } = await import("./personnagesTires");
const supabase = {} as SupabaseClient<Database>;
const ctx = { worldId: "w", worldSlug: "w", campaignId: "c", locale: "fr" as const, userId: "u" };

it("écrit sur la page la foi que la carte montrait, ou aucune", async () => {
  const vues = new Set<string | null>();
  for (let compteur = 0; compteur < 24; compteur++) {
    const carte = await retirerPersonnage(supabase, ctx, "fighter", compteur);
    await creerPersonnageTire(supabase, ctx, "fighter", compteur);
    expect(cree.mock.lastCall![1].faith ?? null).toBe(carte!.foi);
    vues.add(carte!.foi);
  }
  expect(vues).toEqual(new Set([null, "Culte du Soleil"]));
});
