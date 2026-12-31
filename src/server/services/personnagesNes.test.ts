import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { JEU_D_ESSAI } from "@/src/core/rules/naissanceEssai";

/** V5-52 — les personnages tirés au sort d'une partie sans classes, avec des règles inventées. */
vi.mock("server-only", () => ({}));

const etapes: string[] = [];
const cree = vi.fn<(s: unknown, p: { character: { classes: unknown[]; age?: number | null } }) => Promise<{ id: string }>>(async () => (etapes.push("fiche"), { id: "pj" }));
const etat = vi.fn(async (s: unknown, p: { patch: Record<string, unknown> }) => void etapes.push(Object.keys(p.patch).join("+")));
vi.mock("@/src/server/services/competencesDuRuleset", () => ({ jeuDeNaissance: async () => ({ ...JEU_D_ESSAI, donsDesEspeces: { "t-elfe": ["d-main"] } }) }));
vi.mock("@/src/server/services/longevites", () => ({ especesDuRuleset: async () => [{ key: "t-elfe", name: "Elfe d'essai", lifespan: 700, adult: 100 }] }));
vi.mock("@/src/server/services/foiDuPersonnage", () => ({ listerLesFois: async () => [] }));
vi.mock("@/src/server/services/characterCreator", () => ({ createCharacterFromWizard: cree }));
vi.mock("@/src/server/services/runtimeState", () => ({ applyRuntimeStateChange: etat }));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => (etapes.push("relue"), { sheet: { hitPoints: { max: 23 } }, hitDiceTotals: { d8: 2 } }) }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => undefined }));
vi.mock("@/src/server/repos/worlds", () => ({ getWorldDefaultRulesetId: async () => "r" }));
vi.mock("@/src/server/services/rules", () => ({ listRuleEntriesForWorld: async () => [] }));
vi.mock("@/src/server/services/resolvedRuleset", () => ({
  assembleResolvedRuleset: async () => ({ remainingChoices: [], proficiencies: [], choiceSources: [], choicePresets: {}, featCatalog: [] }),
  readSpellMeta: async () => ({}),
  resolveEquipmentData: async () => ({ armor: {}, weapon: {} }),
}));

const { creerPersonnageTire, listerPersonnagesTires, retirerPersonnage } = await import("./personnagesTires");
const supabase = {} as SupabaseClient<Database>;
const ctx = { worldId: "w", worldSlug: "w", campaignId: "c", locale: "fr" as const, userId: "u" };

beforeEach(() => {
  etapes.length = 0;
  vi.clearAllMocks();
});

describe("les personnages tirés au sort sans classes", () => {
  it("un par origine, avec son âge et ses compétences au lieu des caractéristiques", async () => {
    const cartes = await listerPersonnagesTires(supabase, ctx);
    expect(cartes.map((c) => c.classKey)).toEqual(JEU_D_ESSAI.origines.map((o) => o.key));
    for (const c of cartes) {
      expect(c.caracteristiques).toBeNull();
      expect(c.sansClasse!.age).toBeGreaterThanOrEqual(100);
      expect(c.sansClasse!.competences.length).toBeGreaterThan(0);
      expect(c.especeLabel).toBe("Elfe d'essai");
    }
  });
  it("crée la personne montrée, sans classe, et lui donne ses heures avant ses points de vie", async () => {
    const carte = await retirerPersonnage(supabase, ctx, "o-forge", 3);
    expect(await creerPersonnageTire(supabase, ctx, "o-forge", 3)).toEqual({ ok: true, entityId: "pj" });
    const { character } = cree.mock.lastCall![1];
    expect(character.classes).toEqual([]);
    expect(character.age).toBe(carte!.sansClasse!.age);
    expect(etapes).toEqual(["fiche", "practice", "relue", "hp+hit_dice"]);
    expect(etat.mock.lastCall![1].patch.hp).toEqual({ current: 23, temp: 0 });
  });
  it("une origine inconnue ne crée rien", async () => {
    expect(await creerPersonnageTire(supabase, ctx, "nulle-part", 0)).toEqual({ ok: false, reason: "inconnue" });
    expect(cree).not.toHaveBeenCalled();
  });
});
