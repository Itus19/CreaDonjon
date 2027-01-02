import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_TABLE_SETTINGS } from "@/src/core/campaigns/tableSettings";
import type { WorldExport } from "@/src/core/schemas/worldExport";
import type { Database } from "@/src/types/database";
import { calendrierDeLaPartie } from "@/lib/solo/nouvellePartie";

/** V4-418 et V4-421 — les règles choisies valent pour une carte, et une partie naît d'un bloc ou pas du tout. */
vi.mock("server-only", () => ({}));
const repos = vi.hoisted(() => ({
  getRulesetById: vi.fn(),
  copyRulesetForWorld: vi.fn(),
  getOfficialBaseRulesetId: vi.fn(),
  deleteRuleset: vi.fn(),
  insertImportedWorld: vi.fn(),
  insertWorld: vi.fn(),
  deleteWorldRow: vi.fn(),
  insertCampaign: vi.fn(),
  createImportedEntities: vi.fn(),
}));
vi.mock("@/src/server/repos/rules", async (vrai) => ({ ...(await vrai<object>()), getRulesetById: repos.getRulesetById, copyRulesetForWorld: repos.copyRulesetForWorld, getOfficialBaseRulesetId: repos.getOfficialBaseRulesetId, deleteRuleset: repos.deleteRuleset }));
vi.mock("@/src/server/repos/worldExport", async (vrai) => ({ ...(await vrai<object>()), insertImportedWorld: repos.insertImportedWorld, insertImportedBlocks: async () => [], insertImportedRelations: async () => undefined }));
vi.mock("@/src/server/repos/worlds", async (vrai) => ({
  ...(await vrai<object>()),
  insertWorld: repos.insertWorld,
  deleteWorldRow: repos.deleteWorldRow,
  ownerHasSlug: async () => false,
  getWorldById: async (_: unknown, id: string) => ({ id, slug: "ma-partie", name: "Ma partie" }),
}));
vi.mock("@/src/server/repos/campaigns", async (vrai) => ({ ...(await vrai<object>()), insertCampaign: repos.insertCampaign, insertCampaignMember: async () => undefined }));
vi.mock("@/src/server/services/entities", async (vrai) => ({ ...(await vrai<object>()), createEntity: async () => ({ id: "groupe" }), createImportedEntities: repos.createImportedEntities }));

const { importWorld } = await import("./worldExport");
const { createWorldWithCampaign } = await import("./worlds");

const supabase = {} as SupabaseClient<Database>;
const carte: WorldExport = { formatVersion: 1, world: { name: "Ma partie", calendar: {} }, ruleset: { kind: "official", baseSystem: "dnd_srd_52" }, suggestedMode: "solo", entities: [], blocks: [], relations: [], mechanicalRevisions: [] };
const importer = (p: Partial<Parameters<typeof importWorld>[1]> = {}) => importWorld(supabase, { ownerId: "moi", mode: "solo", data: carte, worldSeed: 7, ...p });

beforeEach(() => {
  vi.clearAllMocks();
  repos.getRulesetById.mockImplementation(async (_: unknown, id: string) => (id === "srd-51" ? { id, name: "SRD 5.1", is_official_base: true } : id === "a-moi" ? { id, name: "Mes règles", is_official_base: false } : null));
  repos.copyRulesetForWorld.mockResolvedValue("copie");
  repos.getOfficialBaseRulesetId.mockResolvedValue("srd-52");
  repos.insertImportedWorld.mockResolvedValue({ id: "monde" });
  repos.insertWorld.mockResolvedValue({ id: "monde", slug: "ma-partie", name: "Ma partie" });
  repos.deleteWorldRow.mockResolvedValue({ deleted: true });
  repos.deleteRuleset.mockResolvedValue("deleted");
  repos.insertCampaign.mockResolvedValue({ id: "partie", world_id: "monde", name: "Ma partie", mode: "solo", ruleset_id: "x" });
  repos.createImportedEntities.mockResolvedValue([]);
});

describe("les règles d'une carte (V4-418)", () => {
  it("un ruleset personnel devient une copie propre au monde, pour le monde et pour sa campagne", async () => {
    await importer({ rulesetChoisi: "a-moi" });
    expect(repos.copyRulesetForWorld).toHaveBeenCalledWith(supabase, "a-moi", "Mes règles · Ma partie");
    expect(repos.insertImportedWorld.mock.calls[0]![1]).toMatchObject({ defaultRulesetId: "copie" });
    expect(repos.insertCampaign.mock.calls[0]![1]).toMatchObject({ rulesetId: "copie" });
  });

  it("une base officielle se partage telle quelle ; sans choix, le SRD 5.2 du fichier", async () => {
    await importer({ rulesetChoisi: "srd-51" });
    await importer();
    expect(repos.copyRulesetForWorld).not.toHaveBeenCalled();
    expect(repos.insertImportedWorld.mock.calls.map((c) => c[1].defaultRulesetId)).toEqual(["srd-51", "srd-52"]);
  });

  it("le ruleset d'un autre compte est refusé avant qu'un monde naisse", async () => {
    await expect(importer({ rulesetChoisi: "a-un-autre" })).rejects.toThrow("Ruleset introuvable");
    // Lisible parce qu'on joue dans son monde : la copie, elle, est refusée par la base.
    repos.getRulesetById.mockResolvedValue({ id: "partage", name: "Ses règles", is_official_base: false });
    repos.copyRulesetForWorld.mockRejectedValue(new Error("Ruleset introuvable ou non copiable"));
    await expect(importer({ rulesetChoisi: "partage" })).rejects.toThrow("non copiable");
    expect(repos.insertImportedWorld).not.toHaveBeenCalled();
  });
});

describe("une seule écriture (V4-421)", () => {
  const calendar = calendrierDeLaPartie({ calendrier: "gregorian", depart: { mode: "random" }, annee: 355 }, 7);

  it("le calendrier naît avec le monde, les réglages avec la campagne, sans perdre la graine", async () => {
    await importer({ calendar, reglages: { solo_permadeath: true } });
    expect(repos.insertImportedWorld.mock.calls[0]![1].calendar.currentDate).toMatchObject({ year: 355, precision: "day" });
    expect(repos.insertCampaign.mock.calls[0]![1].tableSettings).toEqual({ ...DEFAULT_TABLE_SETTINGS, solo_permadeath: true, world_seed: 7 });
  });

  it("un monde vierge aussi, règles comprises", async () => {
    await createWorldWithCampaign(supabase, { ownerId: "moi", name: "Ma partie", rulesetId: "a-moi", mode: "solo", worldSeed: 7, calendar, reglages: { solo_hunger_thirst: true } });
    expect(repos.insertWorld.mock.calls[0]![1]).toMatchObject({ calendar, defaultRulesetId: "copie" });
    expect(repos.insertCampaign.mock.calls[0]![1].tableSettings).toMatchObject({ solo_hunger_thirst: true, world_seed: 7 });
  });

  it("sans réglage choisi, la campagne ne garde que sa graine", async () => {
    await importer({ reglages: {} });
    expect(repos.insertCampaign.mock.calls[0]![1].tableSettings).toEqual({ world_seed: 7 });
  });

  it("un échec en chemin retire le monde entamé et la copie de règles, puis dit pourquoi", async () => {
    repos.createImportedEntities.mockRejectedValue(new Error("base coupée"));
    await expect(importer({ rulesetChoisi: "a-moi" })).rejects.toThrow("base coupée");
    expect(repos.deleteWorldRow).toHaveBeenCalledWith(supabase, "monde");
    expect(repos.deleteRuleset).toHaveBeenCalledWith(supabase, "copie");
    repos.insertCampaign.mockRejectedValue(new Error("campagne refusée"));
    await expect(createWorldWithCampaign(supabase, { ownerId: "moi", name: "Ma partie", rulesetId: "srd-51", mode: "solo" })).rejects.toThrow("campagne refusée");
    expect(repos.deleteWorldRow).toHaveBeenCalledTimes(2);
    expect(repos.deleteRuleset).toHaveBeenCalledTimes(1);
  });

  it("V4-416 : l'écart choisi aux règles part avec la campagne ; un choix que rien ne joue encore est refusé, sans rien laisser", async () => {
    await importer({ sources: { longevite: "monde", langues: "regles" } });
    expect(repos.insertCampaign.mock.calls[0]![1].tableSettings).toEqual({ world_seed: 7, sources: { longevite: "monde" } });
    await expect(importer({ sources: { fois: "monde" } })).rejects.toThrow("les fois : ce jeu de règles n'en dit rien");
    expect(repos.insertCampaign).toHaveBeenCalledTimes(1);
    expect(repos.deleteWorldRow).toHaveBeenCalledWith(supabase, "monde");
  });
});
