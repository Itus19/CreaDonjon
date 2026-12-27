import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * V4-225 — Au cran « sans récit », aucun appel d'IA ne part, même quand le compte
 * déclare un fournisseur : `resolveProviderForCampaign` rend `null` sans même lire
 * les fournisseurs du compte (donc rien pour `ai_usage_log`, règle 13 : pas d'appel).
 */
const lireReglages = vi.fn();
const lireFournisseurs = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: (...a: unknown[]) => lireReglages(...a) }));
vi.mock("@/src/server/repos/aiProviders", () => ({ listAiProvidersWithChoice: (...a: unknown[]) => lireFournisseurs(...a) }));

import { partieSansRecit, resolveProviderAnnexe, resolveProviderForCampaign } from "./resolveProvider";

const supabase = {} as never;
const fournisseurDuCompte = { providers: [{ id: "p1", base_url: "http://localhost:1234/v1", models: ["m"], secret: null, updated_at: "2026-12-01T00:00:00Z" }], choice: null };

describe("le cran « sans récit » coupe tout appel d'IA", () => {
  beforeEach(() => {
    lireReglages.mockReset();
    lireFournisseurs.mockReset();
    lireFournisseurs.mockResolvedValue(fournisseurDuCompte);
  });

  it("aucun fournisseur avec un compte qui en déclare un, et ses fournisseurs ne sont même pas lus", async () => {
    lireReglages.mockResolvedValue({ recit: { cran: "aucun" } });
    expect(await partieSansRecit(supabase, "c1")).toBe(true);
    expect(await resolveProviderForCampaign(supabase, { userId: "u1", campaignId: "c1" })).toBeNull();
    expect(lireFournisseurs).not.toHaveBeenCalled();
  });

  it("au cran récit, le fournisseur du compte sert, comme avant", async () => {
    lireReglages.mockResolvedValue({ recit: { cran: "recit" } });
    expect(await partieSansRecit(supabase, "c1")).toBe(false);
    expect(await resolveProviderForCampaign(supabase, { userId: "u1", campaignId: "c1" })).not.toBeNull();
    expect(lireFournisseurs).toHaveBeenCalledTimes(1);
  });

  it("une partie sans réglage du cran (d'avant) garde le récit, une partie introuvable n'est pas « sans récit »", async () => {
    lireReglages.mockResolvedValue({});
    expect(await partieSansRecit(supabase, "c1")).toBe(false);
    lireReglages.mockResolvedValue(undefined);
    expect(await partieSansRecit(supabase, "c2")).toBe(false);
  });
});

describe("V4-26 — le modèle ne sert qu'à raconter dès que l'IA conte", () => {
  it.each([
    ["petit", {}, false],
    ["moyen", {}, false],
    ["grand", { ia_propose: false }, false],
    ["grand", {}, true],
    ["aucun", {}, false],
  ] as const)("cran %s, %o : un fournisseur pour les travaux d'à-côté ? %s", async (cran, reste, attendu) => {
    lireFournisseurs.mockResolvedValue(fournisseurDuCompte);
    lireReglages.mockResolvedValue({ recit: { cran, ...reste } });
    expect((await resolveProviderAnnexe(supabase, { userId: "u1", campaignId: "c1" })) !== null).toBe(attendu);
  });

  it("un modèle local a sa file, partagée par toutes les demandes au même serveur", async () => {
    lireFournisseurs.mockResolvedValue(fournisseurDuCompte);
    lireReglages.mockResolvedValue({});
    expect((await resolveProviderForCampaign(supabase, { userId: "u1", campaignId: "c1" }))?.file).toBe("localhost:1234");
    lireFournisseurs.mockResolvedValue({ ...fournisseurDuCompte, providers: [{ ...fournisseurDuCompte.providers[0]!, base_url: "https://ia.exemple.com/v1" }] });
    expect((await resolveProviderForCampaign(supabase, { userId: "u1", campaignId: "c1" }))?.file).toBeUndefined();
  });
});

describe("le cran ne change rien au jeu (ADR 0148, point 1)", () => {
  const racine = fileURLToPath(new URL("../../../", import.meta.url));
  it.each(["src/server/services/turnLoop.ts", "src/server/services/turnIntent.ts", "src/core/rules/intent.ts"])("%s ne lit pas le cran du récit", (fichier) => {
    const source = readFileSync(`${racine}${fichier}`, "utf8");
    expect(source).not.toMatch(/sansRecit|recit\.cran|campaigns\/recit/);
  });
});
