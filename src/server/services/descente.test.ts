import { beforeEach, describe, expect, it, vi } from "vitest";

/** V5-74 — les pas de la descente : deux bases factices, la sauvegarde et le stockage remplacés. */
const f = vi.hoisted(() => ({
  exports: {} as Record<string, unknown>,
  poses: [] as string[],
  verdict: "reprise",
  refus: null as string | null,
  enLigne: new Map<string, number>(),
  ici: new Set<string>(),
  marquees: [] as [string, unknown][],
}));
class Refus extends Error {}
vi.mock("@/lib/supabase/cote", () => ({ coteDuClient: (c: { machine?: boolean }) => (c.machine ? "machine" : "table") }));
vi.mock("@/src/server/services/gameSave", () => ({
  GameSaveRefusal: Refus,
  exportGameSave: async (_c: unknown, p: { gameId: string }) => {
    const save = f.exports[p.gameId];
    if (!save) throw new Refus("Pas à toi.");
    return { save };
  },
  importGameSave: async (_c: unknown, p: { raw: { header: { gameName: string } } }) => {
    if (f.refus) throw new Refus(f.refus);
    f.poses.push(p.raw.header.gameName);
    return { status: f.verdict };
  },
}));
vi.mock("@/src/server/services/storage", () => ({
  lireLeFichier: async (_c: unknown, chemin: string) => (f.enLigne.has(chemin) ? { size: f.enLigne.get(chemin) } : null),
  fichierPresent: async (_c: unknown, chemin: string) => f.ici.has(chemin),
  poserLeFichier: async (_c: unknown, chemin: string) => void f.ici.add(chemin),
}));
vi.mock("@/src/server/repos/campaigns", () => ({
  getCampaignTableSettingsRaw: async () => ({ recit: "garde" }),
  updateCampaignTableSettings: async (_c: unknown, p: { campaignId: string; settings: unknown }) => f.marquees.push([p.campaignId, p.settings]),
}));
const { commencer, estFini, recevoir, servir, travaux } = await import("./descente");

const table = {} as never;
const machine = { machine: true } as never;
const partie = (nom: string, images: string[] = []) => ({ header: { gameName: nom, turn: 4 }, tables: { assets: images.map((storage_path) => ({ storage_path, mime_type: "image/webp" })) } });

async function toutDescendre(ids: string[]) {
  let jeton = commencer("moi", ids);
  let pas = 0;
  while (!estFini(travaux.regarder(jeton)!)) {
    jeton = (await recevoir(machine, "moi", (await servir(table, "moi", jeton))!))!;
    if (++pas > 20) throw new Error("la descente ne finit pas");
  }
  return { ...travaux.regarder(jeton)!, pas };
}

beforeEach(() => {
  Object.assign(f, { exports: { a: partie("A", ["w/1", "w/2"]), b: partie("B") }, poses: [], verdict: "reprise", refus: null, enLigne: new Map([["w/1", 10], ["w/2", 10]]), ici: new Set(), marquees: [] });
});

describe("descendre ses parties solo (V5-74)", () => {
  it("chaque partie, puis ses images ; marquée en ligne sans toucher à ses autres réglages", async () => {
    const { lignes } = await toutDescendre(["a", "b"]);
    expect(lignes.map((l) => [l.nom, l.issue, l.tour])).toEqual([["A", "descendue", 4], ["B", "descendue", 4]]);
    expect([...f.ici]).toEqual(["w/1", "w/2"]);
    expect(f.marquees).toEqual(["a", "b"].map((id) => [id, { recit: "garde", descendue: expect.any(String) }]));
  });
  it("reprise après une coupure : la partie est reconnue, seule l'image manquante repart", async () => {
    f.verdict = "identiques";
    f.ici.add("w/1");
    f.enLigne.delete("w/1");
    const { lignes } = await toutDescendre(["a"]);
    expect(lignes[0]).toMatchObject({ issue: "identiques", imagesAbsentes: 0 });
    expect(f.ici.has("w/2")).toBe(true);
  });
  it("de grosses images partent par lots", async () => {
    f.enLigne = new Map([["w/1", 49e6], ["w/2", 49e6], ["w/3", 1]]);
    f.exports.a = partie("A", ["w/1", "w/2", "w/3"]);
    expect((await toutDescendre(["a"])).pas).toBe(4);
    expect(f.ici.size).toBe(3);
  });
  it("une image absente en ligne se dit, et n'arrête rien", async () => {
    f.enLigne.delete("w/1");
    expect((await toutDescendre(["a"])).lignes[0]).toMatchObject({ issue: "descendue", imagesAbsentes: 1 });
  });
  it("une partie plus avancée ici, divergente ou refusée n'est ni complétée ni marquée", async () => {
    for (const verdict of ["plus_ancienne", "divergentes"]) {
      f.verdict = verdict;
      expect((await toutDescendre(["a"])).lignes[0]!.issue).toBe(verdict);
    }
    f.refus = "Le ruleset manque.";
    expect((await toutDescendre(["a", "pas-a-moi"])).lignes).toMatchObject([{ issue: "refusee", raison: "Le ruleset manque." }, { issue: "refusee", raison: "Pas à toi." }]);
    expect([f.ici.size, f.marquees.length]).toEqual([0, 0]);
  });
  it("un jeton sert une fois, à la bonne personne, du bon côté", async () => {
    expect(await servir(table, "toi", commencer("moi", ["a"]))).toBeNull();
    const jeton = commencer("moi", ["a"]);
    const colis = (await servir(table, "moi", jeton))!;
    expect(await servir(table, "moi", jeton)).toBeNull();
    await expect(recevoir(table, "moi", colis)).rejects.toThrow("machine");
    expect(await recevoir(machine, "toi", colis)).toBeNull();
    expect(f.poses).toEqual([]);
  });
});
