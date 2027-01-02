import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { NaissanceChoisie } from "@/src/core/rules/naissanceChoisie";
import { JEU_D_ESSAI } from "@/src/core/rules/naissanceEssai";

/** V5-26 — le serveur refait la naissance choisie avant d'écrire, avec des règles inventées. */
vi.mock("server-only", () => ({}));

const cree = vi.fn<(s: unknown, p: Record<string, unknown>) => Promise<{ id: string }>>(async () => ({ id: "pj" }));
const reclame = vi.fn<(s: unknown, p: Record<string, unknown>) => Promise<{ ok: true } | { ok: false; reason: "already_taken" }>>(async () => ({ ok: true }));
const remplace = vi.fn<(s: unknown, p: Record<string, unknown>) => Promise<{ ok: true } | { ok: false; reason: "conflict" }>>(async () => ({ ok: true }));
const etat = vi.fn<(s: unknown, p: { entityId: string; patch: Record<string, unknown> }) => Promise<void>>(async () => undefined);
let jeu: unknown = null;
let blocs: Record<string, { data: unknown }[]> = {};
vi.mock("@/src/server/services/competencesDuRuleset", () => ({ jeuDeNaissance: async () => jeu }));
vi.mock("@/src/server/services/longevites", () => ({ especesDuRuleset: async () => [{ key: "e", name: "Espèce", lifespan: 80, adult: 18 }] }));
vi.mock("@/src/server/services/foiDuPersonnage", () => ({ listerLesFois: async () => [] }));
vi.mock("@/src/server/services/campaigns", () => ({ listCampaigns: async () => [{ id: "c" }] }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => ({ currentDate: { year: 300 } }) }));
vi.mock("@/src/server/services/choixPersonnage", () => ({ reclamerEtCreerFiche: reclame }));
vi.mock("@/src/server/services/characterCreator", () => ({ createCharacterFromWizard: cree, overwriteCharacterFromWizard: remplace }));
vi.mock("@/src/server/services/runtimeState", () => ({ applyRuntimeStateChange: etat }));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => ({ sheet: { hitPoints: { max: 23 } }, hitDiceTotals: {} }) }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => undefined }));
vi.mock("@/src/server/repos/worlds", () => ({ getWorldDefaultRulesetId: async () => "r" }));
vi.mock("@/src/server/repos/entities", () => ({ getEntityById: async (_s: unknown, id: string) => ({ id, name: "Brume", world_id: id === "ailleurs" ? "autre" : "w" }) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async (_s: unknown, [id]: string[], type: string) => blocs[`${id}:${type}`] ?? [], listSettlementNames: async () => [{ id: "v", name: "Brume", population: 900 }] }));
vi.mock("@/src/server/services/rules", () => ({ listRuleEntriesForWorld: async () => [] }));
vi.mock("@/src/server/services/resolvedRuleset", () => ({
  assembleResolvedRuleset: async () => ({ remainingChoices: [], proficiencies: [], choiceSources: [], choicePresets: {}, featCatalog: [] }),
  readSpellMeta: async () => ({}),
  resolveEquipmentData: async () => ({ armor: {}, weapon: {} }),
}));

const { creerNaissanceChoisie, naissanceProposee, terreDeLaVille } = await import("./naissanceChoisie");
const supabase = {} as SupabaseClient<Database>;
const ctx = { worldId: "w", worldSlug: "w", campaignId: "c", locale: "fr" as const, userId: "u" };
const naissance: NaissanceChoisie = { prenom: "Ana", nom: "Vell", genre: "neutral", espece: "e", age: 20, ville: null, foyers: [{ home: "two_parents", origin: "o-four", choices: [] }], jeunesse: "t-saut", libres: { "t-corps": 1000 }, dons: [] };
const description = [{ text: "Des cheveux gris.", concealedDc: null }];

beforeEach(() => {
  jeu = { ...JEU_D_ESSAI, donsDesEspeces: {} };
  blocs = {};
  vi.clearAllMocks();
});

describe("créer la naissance choisie", () => {
  it("propose les règles et les villes ; rien quand les règles ont des classes", async () => {
    expect(await naissanceProposee(supabase, { worldId: "w", campaignId: "c" })).toMatchObject({ annee: 300, villes: [{ name: "Brume" }], especes: [{ key: "e", adulte: 18 }] });
    jeu = null;
    expect(await naissanceProposee(supabase, { worldId: "w", campaignId: "c" })).toBeNull();
    expect(await creerNaissanceChoisie(supabase, ctx, { naissance, description, reclamer: true })).toMatchObject({ ok: false });
  });

  it("écrit la fiche, sa description, puis ses heures et ses points de vie", async () => {
    expect(await creerNaissanceChoisie(supabase, ctx, { naissance, foi: "Le Phare", description, reclamer: true })).toEqual({ ok: true, entityId: "pj" });
    const p = cree.mock.lastCall![1];
    expect(p).toMatchObject({ name: "Ana Vell", claimInCampaignId: "c", faith: "Le Phare", character: { classes: [], age: 20, upbringing: { homes: [{ home: "two_parents", origin: "o-four" }] } } });
    expect(p.description).toHaveLength(2);
    expect(etat.mock.calls.map(([, e]) => Object.keys(e.patch))).toEqual([["practice"], ["hp", "hit_dice"]]);
  });

  it("un refus du noyau n'écrit rien, quoi que l'écran ait cru", async () => {
    const r = await creerNaissanceChoisie(supabase, ctx, { naissance: { ...naissance, libres: { "t-corps": 1e6 } }, description, reclamer: true });
    expect(r).toEqual({ ok: false, refus: [expect.stringContaining("heures libres placées")] });
    expect(cree).not.toHaveBeenCalled();
    expect(etat).not.toHaveBeenCalled();
  });

  it("une ville d'un autre monde, ou que cette personne ne lit pas, est refusée", async () => {
    expect(await terreDeLaVille(supabase, { worldId: "w", villeId: "ailleurs", canalisation: "learned" })).toBeNull();
    expect(await creerNaissanceChoisie(supabase, ctx, { naissance: { ...naissance, ville: "v" }, description, reclamer: true })).toMatchObject({ ok: false });
    expect(cree).not.toHaveBeenCalled();
  });

  it("un personnage ouvert se réclame, et garde les affaires qu'il a déjà", async () => {
    blocs["ouvert:inventory"] = [{ data: {} }];
    const ouvert = { entityId: "ouvert", version: 4 };
    expect(await creerNaissanceChoisie(supabase, ctx, { naissance, description: [], reclamer: true, ouvert })).toEqual({ ok: true, entityId: "ouvert" });
    expect(reclame.mock.lastCall![1]).toMatchObject({ expectedVersion: 4, inventory: undefined });
    reclame.mockResolvedValueOnce({ ok: false, reason: "already_taken" });
    etat.mockClear();
    expect(await creerNaissanceChoisie(supabase, ctx, { naissance, description: [], reclamer: true, ouvert })).toEqual({ ok: false, reason: "already_taken" });
    expect(etat).not.toHaveBeenCalled();
  });

  it("remplacer le personnage d'une page récrit sac et sorts, sans la réclamer", async () => {
    const page = { entityId: "page", version: 7 };
    expect(await creerNaissanceChoisie(supabase, ctx, { naissance, description: [], reclamer: false, remplace: page })).toEqual({ ok: true, entityId: "page" });
    expect(remplace.mock.lastCall![1]).toMatchObject({ entityId: "page", expectedVersion: 7, changedBy: "u", name: "Ana Vell" });
    expect(remplace.mock.lastCall![1]).not.toHaveProperty("faith");
    expect([cree, reclame].every((f) => f.mock.calls.length === 0)).toBe(true);
    remplace.mockResolvedValueOnce({ ok: false, reason: "conflict" });
    etat.mockClear();
    expect(await creerNaissanceChoisie(supabase, ctx, { naissance, description: [], reclamer: false, remplace: page })).toEqual({ ok: false, reason: "conflict" });
    expect(etat).not.toHaveBeenCalled();
  });
});
