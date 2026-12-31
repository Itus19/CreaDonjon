import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { languesConnues } from "@/src/core/rules/langues";
import { SRD_LANGUAGES } from "@/src/core/rules/languesDesRegles";
import { languesDeLaPersonne } from "@/src/core/rules/languesDUnePersonne";
import type { SceneState } from "@/src/core/rules/scene";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import type { ParlersDeVille } from "@/src/core/worldgen/parlers";
import { laLangue } from "@/src/i18n/languesFr";
import type { Database } from "@/src/types/database";

/** V4-420 — les langues du ruleset de la partie : lues sur ses fiches, parlées en conversation. */
vi.mock("server-only", () => ({}));

let surcharges: { entry_key: string; action: string; payload: unknown }[] = [];
let lectures = 0;
let lisible = true;
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => ({ ruleset_id: "perso" }) }));
vi.mock("@/src/server/repos/rules", () => ({ listOverridesForRulesets: async () => (lectures++, surcharges) }));
vi.mock("@/src/server/services/rules", () => ({
  walkRulesetChain: async () => (lisible ? [{ rulesetId: "perso", isOfficialBase: false }, { rulesetId: "srd", isOfficialBase: true }] : []),
  resolveEntryBlocksInRulesetBatch: async (_s: unknown, _r: string, cles: string[]) =>
    new Map(cles.filter((k) => k !== "retiree").map((k) => [k, { name: "Aasimarien", blocksByType: new Map([["language", { species: "aasimar" }]]) }])),
}));
vi.mock("@/src/server/services/pagesDesLangues", () => ({ noterLesLangues: async () => undefined }));
vi.mock("@/src/server/services/npcSheet", () => ({}));
vi.mock("@/src/server/services/promotion", () => ({}));
vi.mock("@/src/server/services/soloFin", () => ({}));

const { languesDuRuleset, nomsDesLanguesPour, oublierLesLangues } = await import("./languesDuRuleset");
const { vivreSesLangues } = await import("./langues");
const supabase = {} as SupabaseClient<Database>;
const langue = (entry_key: string) => ({ entry_key, action: "add_entry", payload: { name: "Aasimarien", entry_type: "language" } });
const CLE = "regle:aasimarien";

beforeEach(() => {
  oublierLesLangues();
  surcharges = [];
  lectures = 0;
  lisible = true;
});

describe("les langues d'un ruleset", () => {
  it("sans langue à lui, les dix-neuf du SRD", async () => {
    expect((await languesDuRuleset(supabase, "perso")).map((l) => l.key)).toEqual(SRD_LANGUAGES);
  });
  it("qui ne peut pas lire ce ruleset ne voit pas ses langues, même gardées en mémoire", async () => {
    surcharges = [langue("aasimarien")];
    expect(await languesDuRuleset(supabase, "perso")).toHaveLength(20);
    lisible = false;
    expect(await languesDuRuleset(supabase, "perso")).toHaveLength(19);
  });
  it("une langue ajoutée est offerte, une fiche retirée ne l'est plus ; relire ne coûte rien", async () => {
    surcharges = [langue("aasimarien"), langue("retiree"), { ...langue("autre"), payload: { name: "Sort", entry_type: "spell" } }];
    const lues = await languesDuRuleset(supabase, "perso");
    expect(lues).toHaveLength(20);
    expect(lues.at(-1)).toEqual({ key: CLE, name: "Aasimarien", rare: undefined, species: "aasimar" });
    await languesDuRuleset(supabase, "perso");
    expect(lectures).toBe(1);
  });
  it("une créature dont la ligne nomme cette langue la comprend ; sans elle, rien n'est lu", async () => {
    surcharges = [langue("aasimarien")];
    await nomsDesLanguesPour(supabase, "c", ["common", "elvish"]);
    expect(lectures).toBe(0);
    expect((await nomsDesLanguesPour(supabase, "c", [CLE]))[CLE]).toEqual(["Aasimarien"]);
  });
});

describe("en conversation", () => {
  it("qui a choisi cette langue parle celle des gens d'ici entre soi", async () => {
    surcharges = [langue("aasimarien")];
    const sienne = { key: CLE, name: "Aasimarien" };
    const commun = { key: "common", name: "Commun" };
    const languages: ParlersDeVille = { rules: 1, people: sienne, trade: commun, court: commun };
    const settlement = { ...MONDE_ESSAI.sites[0]!.settlement, population: 5_000, history_present: { languages, ancestry: { seed: 1, peoples: [{ key: "c-ange", share: 100, climate: null, species: "aasimar", language: sienne }] } } } as unknown as SettlementBlockData;
    const scene = { locationId: "marche", time: { day: 1, hour: 12, minute: 0 }, present: [], sketches: [], life: { locationId: "marche", cityId: "v", placeType: "tavern", workers: [], computed: [], news: [], settlement } } as unknown as SceneState;
    const jouer = (languages: string[]) => vivreSesLangues(supabase, { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Ash", callerId: "u", sessionEventId: null, scene, texte: "", fiche: { sheet: { grantedSpells: [] }, spellcastingData: null, languages } as never });
    const avec = await jouer(["common", CLE]);
    expect(languesConnues(avec.scene, "pj")).toEqual([commun, sienne]);
    expect(avec.faits.join()).toContain(laLangue(sienne));
    expect(languesConnues((await jouer(["common"])).scene, "pj")).toEqual([commun]);
    // Une habitante la parle chez elle, et une ligne écrite peut la nommer.
    const parle = (ligne: string | null) => languesDeLaPersonne({ graine: 1, people: "c-ange", archetype: null, ligne }, settlement).map((l) => l.parler.key);
    expect(parle(null)).toContain(CLE);
    expect(parle("Commun, aasimarien")).toContain(CLE);
    expect(parle("Commun, orc")).not.toContain(CLE);
  });
});
