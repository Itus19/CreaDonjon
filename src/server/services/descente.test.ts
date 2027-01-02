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
  notes: [] as [string, string, string][],
  gardees: [] as string[],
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
  importGameSave: async (_c: unknown, p: { raw: { header: { gameName: string } }; choice?: string; avantDeRemplacer: () => Promise<void> }) => {
    if (f.refus) throw new Refus(f.refus);
    if (p.choice === "copie") return { status: "copie", images: [{ de: "w/1", vers: "copie/1" }, { de: "w/2", vers: "copie/2" }] };
    if (f.verdict === "reprise") await p.avantDeRemplacer();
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
vi.mock("@/src/server/repos/gameSave", () => ({ listSoloVersions: async () => [{ id: "a", nom: "A", tete: "ici", tour: 9, dernier: "2027-01-02" }] }));
vi.mock("@/src/server/services/registreDeSynchro", () => ({
  garderLaVersion: async (_u: string, cote: string, save: { header: { gameName: string } }) => f.gardees.push(`${cote} ${save.header.gameName}`),
  noterLEchange: async (_u: string, partie: string, e: { etat: string; sens: string }) => f.notes.push([partie, e.etat, e.sens]),
}));
const { commencer, estFini, quiDonne, recevoir, servir, travaux } = await import("./descente");

const descendre = (id: string) => ({ id, sens: "descendre" as const });
const table = {} as never;
const machine = { machine: true } as never;
const partie = (nom: string, images: string[] = []) => ({ header: { gameName: nom, turn: 4, head: "tete" }, tables: { session_events: [{ created_at: "2027-01-01" }], assets: images.map((storage_path) => ({ storage_path, mime_type: "image/webp" })) } });

/** Mène un travail jusqu'au bout, chaque pas du côté qui le doit. */
async function mener(depart: string) {
  let jeton = depart;
  let pas = 0;
  for (let t = travaux.regarder(jeton)!; !estFini(t); t = travaux.regarder(jeton)!) {
    const donne = quiDonne(t);
    jeton = (await recevoir(donne === "table" ? machine : table, "moi", (await servir(donne === "table" ? table : machine, "moi", jeton))!))!;
    if (++pas > 20) throw new Error("l'échange ne finit pas");
  }
  return { ...travaux.regarder(jeton)!, pas };
}
const toutDescendre = (ids: string[]) => mener(commencer("moi", ids.map(descendre)));

beforeEach(() => {
  Object.assign(f, { exports: { a: partie("A", ["w/1", "w/2"]), b: partie("B") }, poses: [], verdict: "reprise", refus: null, enLigne: new Map([["w/1", 10], ["w/2", 10]]), ici: new Set(), marquees: [], notes: [], gardees: [] });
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
    expect(await servir(table, "toi", commencer("moi", [descendre("a")]))).toBeNull();
    const jeton = commencer("moi", [descendre("a")]);
    const colis = (await servir(table, "moi", jeton))!;
    expect(await servir(table, "moi", jeton)).toBeNull();
    await expect(recevoir(table, "moi", colis)).rejects.toThrow("ne revient pas");
    expect(await recevoir(machine, "toi", colis)).toBeNull();
    expect(f.poses).toEqual([]);
  });
});

describe("échanger dans les deux sens (V5-5)", () => {
  it("monter : la machine donne, la table reçoit, et la version remplacée en ligne est gardée", async () => {
    const t = await mener(commencer("moi", [{ id: "a", sens: "monter" }]));
    expect(t.lignes).toMatchObject([{ sens: "monter", issue: "descendue" }]);
    expect([f.gardees, f.notes, f.marquees.length]).toEqual([["table A"], [["a", "images", "monter"], ["a", "a_jour", "monter"]], 1]);
  });
  it("un mauvais pronostic repart seul dans l'autre sens, sans rien écrire", async () => {
    f.verdict = "plus_ancienne";
    const jeton = commencer("moi", [{ id: "a", sens: "monter" }], true);
    const suivant = (await recevoir(table, "moi", (await servir(machine, "moi", jeton))!))!;
    expect(travaux.regarder(suivant)).toMatchObject({ reste: [{ id: "a", sens: "descendre" }], lignes: [] });
  });
  it("une divergence et un refus se retiennent, pour ne pas relire la partie à chaque passage", async () => {
    f.verdict = "divergentes";
    const tache = { id: "a", sens: "descendre" as const, vues: { table: "x", machine: "y" } };
    await mener(commencer("moi", [tache], true));
    f.refus = "Le ruleset manque.";
    await mener(commencer("moi", [tache], true));
    expect(f.notes).toEqual([["a", "divergente", "descendre"], ["a", "refusee", "descendre"]]);
  });
  it("garder les deux : la copie range ses images à ses propres chemins, et n'efface rien du registre", async () => {
    await mener(commencer("moi", [{ id: "a", sens: "descendre", choix: "copie" }]));
    expect([[...f.ici], f.notes]).toEqual([["copie/1", "copie/2"], []]);
  });
  it("le mauvais côté ne sert rien", async () => {
    await expect(servir(table, "moi", commencer("moi", [{ id: "a", sens: "monter" }]))).rejects.toThrow("autre côté");
  });
});
