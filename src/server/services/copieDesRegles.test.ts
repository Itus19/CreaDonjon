import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LigneRuleset } from "@/src/server/repos/copieDesRegles";

/**
 * V5-73 — les trois étapes de la copie, les dépôts remplacés. Deux bases
 * factices : la table, où d'autres personnes ont aussi des règles, et la
 * machine, qui note ce qu'on lui écrit.
 */
const MOI = "moi";
const ligne = (id: string, p: Partial<LigneRuleset> = {}): LigneRuleset => ({
  id, name: id, base_system: "dnd_srd_52", parent_ruleset_id: "srd-en-ligne", version: 1, is_official_base: false, lineage_id: id, published_at: null, created_by: MOI, created_at: "t",
  content_origin: "personal_reference", copied_from_ruleset_id: null, copy_baseline: null, ...p,
});
const SRD = ligne("srd-en-ligne", { is_official_base: true, created_by: null, parent_ruleset_id: null });
const table = {} as never;
const machine = { machine: true } as never;

const f = vi.hoisted(() => ({
  enLigne: [] as unknown[], ici: [] as unknown[], empreintes: {} as Record<string, Record<string, string>>, lus: [] as string[], ecrits: [] as string[], parents: [] as unknown[], casse: false,
}));
vi.mock("@/lib/supabase/cote", () => ({ coteDuClient: (c: { machine?: boolean }) => (c.machine ? "machine" : "table") }));
vi.mock("@/src/server/repos/rules", () => ({
  getOfficialBaseRulesetId: async () => "srd-d-ici",
  listOverrideDigests: async (_c: unknown, id: string) => Object.entries(f.empreintes[id] ?? {}).map(([entryKey, digest]) => ({ entryKey, digest, label: entryKey })),
}));
vi.mock("@/src/server/repos/copieDesRegles", () => ({
  listerSesRulesets: async (c: { machine?: boolean }) => (c.machine ? f.ici : f.enLigne),
  listerLesFiches: async () => [], listerLesDatesDesBlocs: async () => [], listerLesTraductions: async () => [],
  lireLesFiches: async () => [], lireLesBlocs: async () => [], lireLesRenvois: async () => [],
  lireLesSurcharges: async (_c: unknown, id: string, cles: string[]) => (f.lus.push(...cles.map((k) => `${id}/${k}`)), cles.map((entry_key) => ({ ruleset_id: id, entry_key }))),
  ecrireLeRuleset: async (_c: unknown, r: LigneRuleset) => { f.ici = [...f.ici.filter((x) => (x as LigneRuleset).id !== r.id), r]; f.parents.push([r.id, r.parent_ruleset_id, r.copied_from_ruleset_id]); },
  retirerLesFiches: async () => undefined, ecrireLesFiches: async () => undefined, ecrireLesTraductions: async () => undefined,
  remplacerLesSurcharges: async (_c: unknown, id: string, cles: string[]) => { if (f.casse) throw new Error("coupé"); f.ecrits.push(...cles.map((k) => `${id}/${k}`)); },
}));
const { demanderSesRegles, preparerSesRegles, poserSesRegles } = await import("./copieDesRegles");

let dossier = "";
beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), "regles-"));
  vi.stubEnv("POSTE_DOSSIER", dossier);
  Object.assign(f, { enLigne: [SRD, ligne("a")], ici: [], empreintes: { a: { dague: "1", arc: "1" } }, lus: [], ecrits: [], parents: [], casse: false });
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dossier, { recursive: true });
});

async function copier() {
  const pret = await preparerSesRegles(table, MOI, await demanderSesRegles(machine, MOI));
  return pret.etat === "prete" ? poserSesRegles(machine, MOI, pret.jeton) : null;
}

describe("copier ses règles de la table (V5-73)", () => {
  it("garde les identifiants, et rattache la variante à la base officielle d'ici", async () => {
    expect(await copier()).toEqual({ rulesets: 1, regles: 2, ecartes: 0 });
    expect(f.parents).toEqual([["a", "srd-d-ici", null]]);
  });
  it("une seconde copie ne relit que ce qui a changé en ligne, et retire ce qui y a disparu", async () => {
    await copier();
    f.lus = []; f.ecrits = [];
    expect(await copier()).toEqual({ rulesets: 1, regles: 0, ecartes: 0 });
    expect(f.lus).toEqual([]);
    f.empreintes.a = { dague: "2" };
    await copier();
    expect([f.lus, f.ecrits]).toEqual([["a/dague"], ["a/dague", "a/arc"]]);
  });
  it("les règles d'une autre personne n'arrivent pas, même lisibles ou sous les siennes", async () => {
    f.enLigne = [SRD, ligne("a"), ligne("secret", { created_by: "toi" }), ligne("dessus", { parent_ruleset_id: "secret" })];
    f.empreintes = { ...f.empreintes, secret: { piege: "1" }, dessus: { epee: "1" } };
    expect(await copier()).toEqual({ rulesets: 1, regles: 2, ecartes: 1 });
    expect([...f.lus, ...f.ecrits].filter((x) => !x.startsWith("a/"))).toEqual([]);
  });
  it("une copie coupée n'entre pas au registre : la suivante reprend tout", async () => {
    f.casse = true;
    await expect(copier()).rejects.toThrow("coupé");
    f.casse = false; f.ecrits = [];
    await copier();
    expect(f.ecrits).toEqual(["a/dague", "a/arc"]);
  });
  it("un ruleset supprimé ici se recopie en entier", async () => {
    await copier();
    f.ici = []; f.ecrits = [];
    await copier();
    expect(f.ecrits).toHaveLength(2);
  });
  it("un jeton sert une fois, à la bonne personne et à la bonne étape", async () => {
    const jeton = await demanderSesRegles(machine, MOI);
    expect(await preparerSesRegles(table, "toi", jeton)).toEqual({ etat: "autre-compte" });
    expect(await preparerSesRegles(table, MOI, jeton)).toEqual({ etat: "perimee" });
    expect(await poserSesRegles(machine, MOI, await demanderSesRegles(machine, MOI))).toBeNull();
    await expect(poserSesRegles(table, MOI, jeton)).rejects.toThrow("machine");
  });
});
