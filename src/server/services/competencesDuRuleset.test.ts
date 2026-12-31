import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V5-20 — les compétences d'un ruleset sans classes, lues sur ses fiches. */
vi.mock("server-only", () => ({}));

let surcharges: { entry_key: string; action: string; payload: unknown; block_type?: string }[] = [];
let lectures = 0;
let lisible = true;
let classes: string[] = [];
let officiel = false;
vi.mock("@/src/server/repos/rules", () => ({ listOverridesForRulesets: async () => (lectures++, surcharges), listRulesetEntries: async () => classes.map((entry_key) => ({ entry_key })) }));
vi.mock("@/src/server/services/rules", () => ({
  walkRulesetChain: async () => (lisible ? [{ rulesetId: "perso", isOfficialBase: officiel }] : []),
  resolveEntryBlocksInRulesetBatch: async (_s: unknown, _r: string, cles: string[]) =>
    new Map(cles.filter((k) => k !== "retiree").map((k) => [k, { name: k.toUpperCase(), blocksByType: new Map<string, unknown>(k === "t-elfe" ? [["species_traits", { traits: [], gifts: ["t-don"] }]] : [["skill", k === "cassee" ? { family: 3 } : { family: "corps" }]]) }])),
}));

const { competencesDuRuleset, jeuDeNaissance, oublierLesCompetences } = await import("./competencesDuRuleset");
const { oublierLesJeuxSansClasses } = await import("./jeuSansClasses");
const toutOublier = () => (oublierLesCompetences(), oublierLesJeuxSansClasses());
const supabase = {} as SupabaseClient<Database>;
const fiche = (entry_key: string, entry_type = "skill") => ({ entry_key, action: "add_entry", payload: { name: entry_key, entry_type } });

beforeEach(() => {
  toutOublier();
  surcharges = [fiche("t-b"), fiche("t-a"), fiche("retiree"), fiche("t-sort", "spell")];
  lectures = 0;
  lisible = true;
  classes = [];
  officiel = false;
});

describe("les compétences d'un ruleset", () => {
  it("les fiches de compétence, dans l'ordre de leur nom ; une fiche retirée n'en est plus ; relire ne coûte rien", async () => {
    expect((await competencesDuRuleset(supabase, "perso"))?.map((c) => c.key)).toEqual(["t-a", "t-b"]);
    await competencesDuRuleset(supabase, "perso");
    expect(lectures).toBe(1);
  });
  it("aucune pour un ruleset à classes ni pour la base officielle, qui ne coûte aucune lecture", async () => {
    classes = ["fighter"];
    expect(await competencesDuRuleset(supabase, "perso")).toBeNull();
    toutOublier();
    officiel = true;
    lectures = 0;
    expect(await competencesDuRuleset(supabase, "srd")).toBeNull();
    expect(lectures).toBe(0);
  });
  it("les classes héritées puis toutes retirées : la partie progresse par la pratique", async () => {
    classes = ["fighter"];
    surcharges.push({ entry_key: "fighter", action: "disable_entry", payload: null });
    expect((await competencesDuRuleset(supabase, "perso"))?.length).toBe(2);
    toutOublier();
    surcharges.push(fiche("maison", "class"));
    expect(await competencesDuRuleset(supabase, "perso")).toBeNull();
  });
  it("qui ne peut pas lire ce ruleset ne voit pas ses compétences, même gardées en mémoire", async () => {
    await competencesDuRuleset(supabase, "perso");
    lisible = false;
    expect(await competencesDuRuleset(supabase, "perso")).toBeNull();
  });
  it("les dons qu'il donne à une espèce du SRD se lisent sur sa fiche retouchée", async () => {
    surcharges.push({ entry_key: "t-elfe", action: "patch_block", payload: { gifts: ["t-don"] }, block_type: "species_traits" });
    expect((await jeuDeNaissance(supabase, "perso"))?.donsDesEspeces).toEqual({ "t-elfe": ["t-don"] });
  });
  it("une fiche mal formée est écartée et signalée, sans perdre les autres", async () => {
    const erreurs = vi.spyOn(console, "error").mockImplementation(() => undefined);
    surcharges = [fiche("cassee"), fiche("t-a")];
    expect((await competencesDuRuleset(supabase, "perso"))?.map((c) => c.key)).toEqual(["t-a"]);
    expect(erreurs).toHaveBeenCalledOnce();
    erreurs.mockRestore();
  });
});
