import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V4-416 — le profil se déduit des fiches du ruleset, ajoutées et retirées comprises. */
vi.mock("server-only", () => ({}));

const PERSO = { rulesetId: "perso", isOfficialBase: false };
const SRD = { rulesetId: "srd", isOfficialBase: true };
let chaine: { rulesetId: string; isOfficialBase: boolean }[] = [];
let fiches: { entry_key: string; entry_type: string }[] = [];
let surcharges: { entry_key: string; action: string; payload: unknown }[] = [];
let partie: { id?: string; table_settings: unknown }[] = [];
let ecrits: unknown[] = [];
let lectures = 0;
vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignsForWorld: async () => partie, updateCampaignTableSettings: async (_s: unknown, p: { settings: unknown }) => (ecrits.push(p.settings), true) }));
vi.mock("@/src/server/repos/rules", () => ({ listEntryLevelOverridesForRuleset: async () => (lectures++, surcharges) }));
vi.mock("@/src/server/services/rules", () => ({
  setActiveRuleset: async () => true,
  walkRulesetChain: async () => chaine,
  listChainEntries: async (_s: unknown, _r: string, types: string[]) => (lectures++, fiches.filter((f) => types.includes(f.entry_type))),
}));

const { oublierLesProfils, profilDuRuleset, sourcesDuDepart, departDuMonde, changerDeRegles } = await import("./profilDuRuleset");
const supabase = {} as SupabaseClient<Database>;
const profil = async () => (oublierLesProfils(), profilDuRuleset(supabase, "perso"));

beforeEach(() => {
  oublierLesProfils();
  chaine = [PERSO, SRD];
  fiches = [{ entry_key: "fighter", entry_type: "class" }, { entry_key: "elf", entry_type: "species" }];
  surcharges = [];
  partie = [];
  lectures = 0;
  ecrits = [];
});

describe("le profil d'un ruleset", () => {
  it("une base officielle : le profil SRD, sans rien lire de plus", async () => {
    chaine = [SRD];
    expect((await profil()).profil).toBe("srd");
    expect(lectures).toBe(0);
  });
  it("une variante avec classes : le D&D personnel, lu une fois", async () => {
    const lu = await profil();
    expect(lu).toEqual({ profil: "dnd_personnel", contenu: { classes: true, especes: true, langues: true, magieComposee: false, objets: true, prix: true, sorts: true } });
    const apres = lectures;
    await profilDuRuleset(supabase, "perso");
    expect(lectures).toBe(apres);
  });
  it("qui ne peut pas lire ce ruleset n'en apprend rien, même gardé en mémoire, et n'y laisse rien", async () => {
    surcharges = [{ entry_key: "fighter", action: "disable_entry", payload: null }];
    chaine = [];
    expect((await profilDuRuleset(supabase, "perso")).profil).toBe("srd");
    chaine = [PERSO, SRD];
    expect((await profilDuRuleset(supabase, "perso")).profil).toBe("sans_classes");
    chaine = [];
    expect((await profilDuRuleset(supabase, "perso")).profil).toBe("srd");
  });
  it("toutes les classes retirées : sans classes ; une classe ajoutée le ramène au D&D personnel", async () => {
    surcharges = [{ entry_key: "fighter", action: "disable_entry", payload: null }];
    expect((await profil()).profil).toBe("sans_classes");
    surcharges.push({ entry_key: "duelliste", action: "add_entry", payload: { name: "Duelliste", entry_type: "class" } });
    expect((await profil()).profil).toBe("dnd_personnel");
  });
  it("un ruleset sans base officielle n'a que ses fiches : « les règles » y est refusé pour ce qu'il n'a pas", async () => {
    chaine = [PERSO];
    fiches = [{ entry_key: "elf", entry_type: "species" }];
    expect((await profil()).contenu).toEqual({ classes: false, especes: true, langues: false, magieComposee: false, objets: false, prix: false, sorts: false });
    await expect(sourcesDuDepart(supabase, "perso", { langues: "regles" })).rejects.toThrow("les langues : ce jeu de règles n'en dit rien");
    expect(await sourcesDuDepart(supabase, "perso", {})).toMatchObject({ longevite: "monde" });
  });
});

describe("les sources d'un monde que l'on copie", () => {
  it("celles de sa partie ; rien sans partie", async () => {
    expect((await departDuMonde(supabase, "m"))?.sources ?? null).toBeNull();
    partie = [{ table_settings: { sources: { longevite: "monde" } } }];
    expect((await departDuMonde(supabase, "m"))?.sources).toEqual({ longevite: "monde" });
  });
  it("V5-50 : un monde qui passe à des règles sans classes ouvre la magie du monde, une seule fois ; avec des classes, rien ne s'écrit", async () => {
    const monde = { id: "m", slug: "m" };
    partie = [{ id: "c", table_settings: {} }];
    await changerDeRegles(supabase, monde, "perso");
    expect(ecrits).toEqual([]);
    oublierLesProfils();
    surcharges = [{ entry_key: "fighter", action: "disable_entry", payload: null }, { entry_key: "nage", action: "add_entry", payload: { name: "Nage", entry_type: "skill" } }];
    await changerDeRegles(supabase, monde, "perso");
    expect(ecrits).toEqual([expect.objectContaining({ sources: { magie: "monde" } })]);
    partie = [{ id: "c", table_settings: ecrits[0] }];
    await changerDeRegles(supabase, monde, "perso");
    expect(ecrits).toHaveLength(1);
  });
});
