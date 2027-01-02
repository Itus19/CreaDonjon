import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { AiProvider } from "@/src/server/ai/provider";

/**
 * V3.2-54 — Même méthode que `soloWorldNotes.test.ts` : la base et l'IA sont
 * simulées ; on vérifie le câblage (quel bloc, quelle visibilité, quel rang,
 * quelle trace), pas l'écriture elle-même.
 */

type Bloc = { id: string; entity_id: string; block_type: string; display: { label: string }; data: unknown; display_order: number; version: number };
let blocs: Bloc[] = [];
let brouillon: { apparence: string | null; errors: string[] } | Error;
const entreesIa: unknown[] = [];
const crees: { entityId: string; label: string; visibilityLevel: string; data: unknown }[] = [];
const montres: string[] = [];
const deplaces: { id: string; displayOrder: number }[] = [];
const propositions: { kind: string; status: string; payload: unknown }[] = [];
let admin = true;
let presents: { entityId: string; room?: string | null }[] = [];
let peuples: { key: string; share: number }[] = [];
let famille: { source_entity_id: string; target_entity_id: string; relation_type: string; visibility_level: string }[] = [];
let decouvertes = new Map<string, string>();
let ecrits: { id: string; data: { entries: { label: string; value: string }[] } }[] = [];
let attaches: { source_entity_id: string; target_entity_id: string; relation_type: string }[] = [];

vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksForEntity: async (_s: unknown, entityId: string) => blocs.filter((b) => b.entity_id === entityId),
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => blocs.filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type)),
}));
vi.mock("@/src/server/repos/entities", () => ({
  getEntityById: async (_s: unknown, id: string) => ({ id, name: "Aubergiste, d'âge mûr" }),
  listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id === "mere" ? "Anselma" : id })),
}));
vi.mock("@/src/server/repos/entityDiscoveries", () => ({ listDiscoveriesForUser: async () => decouvertes }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => ({ present: presents, life: { cityId: "ville", settlement: { peoples: peuples } } }) }));
vi.mock("@/src/core/rules/scenePresence", () => ({ presentsIci: (scene: { present: unknown[] }) => scene.present }));
vi.mock("@/src/server/repos/aiProposals", () => ({
  insertAiProposal: async (_s: unknown, p: { kind: string; status: string; payload: unknown }) => {
    propositions.push({ kind: p.kind, status: p.status, payload: p.payload });
    return { id: "prop" };
  },
}));
vi.mock("@/src/server/ai/npcPortrait", () => ({
  draftNpcPortrait: async (_s: unknown, _p: unknown, params: { input: unknown }) => {
    entreesIa.push(params.input);
    if (brouillon instanceof Error) throw brouillon;
    return brouillon;
  },
}));
vi.mock("@/src/server/services/blocks", () => ({
  createBlockWithData: async (_s: unknown, p: { entityId: string; blockType: string; label: string; visibilityLevel: string; data: unknown }) => {
    crees.push({ entityId: p.entityId, label: p.label, visibilityLevel: p.visibilityLevel, data: p.data });
    blocs = [...blocs, { id: `cree-${crees.length}`, entity_id: p.entityId, block_type: p.blockType, display: { label: p.label }, data: p.data, display_order: 99000, version: 1 }];
    return { ok: true };
  },
  updateBlockContent: async (_s: unknown, p: { id: string; visibilityLevel: string; data: never }) => {
    ecrits.push({ id: p.id, data: p.data });
    montres.push(`${p.id}:${p.visibilityLevel}`);
    return { ok: true };
  },
  reorderBlock: async (_s: unknown, p: { id: string; displayOrder: number }) => {
    deplaces.push({ id: p.id, displayOrder: p.displayOrder });
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/facetDiscoveries", () => ({
  nameInventoryItems: async (_s: unknown, p: { items: { id: string; label?: string; qty: number }[] }) => p.items.map((i) => ({ id: i.id, name: i.label ?? "objet", qty: i.qty })),
}));
vi.mock("@/src/server/repos/relations", () => ({
  listFamilyRelationsForWorld: async () => famille,
  listRelationsOfTypesFromSources: async () => attaches,
  listPartOfRelationsForWorld: async () => [{ source_entity_id: "auberge", target_entity_id: "autre-ville" }],
}));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 7 }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => admin }));

const { ensureNpcAppearance, poserLesTraits, preparerLesPresents } = await import("./npcAppearance");
const { ModeleOccupeError } = await import("@/src/server/ai/fileLocale");
const supabase = {} as SupabaseClient<Database>;
const provider = {} as AiProvider;
const PORTRAIT = "Une femme d'une cinquantaine d'années, petite et large d'épaules. ".repeat(4);
const base = { world: { id: "w", slug: "monde" }, campaignId: "c", sessionEventId: "ev", entityId: "pnj", actorEntityId: "pj", callerId: "u", locale: "fr" as const };

const texte = (id: string, entity: string, label: string, ordre: number, paragraphes: { level: string; v: string }[]): Bloc => ({
  id,
  entity_id: entity,
  block_type: "text",
  display: { label },
  data: { __v: 1, segments: paragraphes.map((p, i) => ({ id: `${id}-${i}`, blockType: "paragraph", visibility: { level: p.level, scopeId: null }, content: [{ t: "text", v: p.v }], align: "left" })) },
  display_order: ordre,
  version: 1,
});

const encadre = (entity: string, entries: { label: string; value: string }[]): Bloc => ({ id: `traits-${entity}`, entity_id: entity, block_type: "infobox", display: { label: "Traits physiques" }, data: { __v: 1, entries }, display_order: 5000, version: 1 });

beforeEach(() => {
  blocs = [];
  brouillon = { apparence: PORTRAIT, errors: [] };
  entreesIa.length = 0;
  crees.length = 0;
  deplaces.length = 0;
  montres.length = 0;
  ecrits = [];
  propositions.length = 0;
  admin = true;
  presents = [];
  peuples = [];
  attaches = [];
  famille = [];
  decouvertes = new Map();
});

describe("ensureNpcAppearance — V3.2-54", () => {
  it("crée le bloc Apparence lisible, en tête de fiche, et le trace dans ai_proposals", async () => {
    blocs = [texte("desc", "pnj", "Description", 1000, [{ level: "public", v: "Aubergiste" }])];
    const outcome = await ensureNpcAppearance(supabase, provider, base);
    expect(outcome).toEqual({ ok: true, created: true });
    expect(crees).toHaveLength(1);
    expect(crees[0]).toMatchObject({ label: "Apparence", visibilityLevel: "public" });
    expect(deplaces).toEqual([{ id: "cree-1", displayOrder: 0 }]);
    expect(propositions).toEqual([{ kind: "create_block", status: "applied", payload: { label: "Apparence", apparence: PORTRAIT } }]);
  });

  it("l'IA reçoit les objets portés visibles, jamais un objet caché ni un paragraphe du MJ", async () => {
    blocs = [
      texte("desc", "pnj", "Description", 1000, [
        { level: "public", v: "Aubergiste" },
        { level: "gm", v: "Elle doit de l'argent à la guilde." },
      ]),
      {
        id: "inv",
        entity_id: "pnj",
        block_type: "inventory",
        display: { label: "Équipement" },
        data: {
          __v: 1,
          items: [
            { id: "pnj-0", qty: 1, equipped: true, label: "Tablier" },
            { id: "pnj-1", qty: 1, equipped: true, concealed: true, label: "Couteau" },
          ],
          containers: [],
          currency: { pp: 0, gp: 0, ep: 0, sp: 3, cp: 0 },
        },
        display_order: 2000,
        version: 1,
      },
    ];
    blocs.push(encadre("pnj", [{ label: "Yeux", value: "verts" }]), texte("cache", "pnj", "Ce qui ne se voit pas", 3000, [{ level: "gm", v: "Un serpent tatoué." }]));
    await ensureNpcAppearance(supabase, provider, base);
    expect(entreesIa[0]).toEqual({ label: "Aubergiste, d'âge mûr", mots: { eyes: "verts" }, worn: ["Tablier"], description: "Aubergiste" });
  });

  it("ne refait jamais un portrait déjà là", async () => {
    blocs = [texte("app", "pnj", "Apparence", 0, [{ level: "public", v: PORTRAIT }])];
    expect(await ensureNpcAppearance(supabase, provider, base)).toEqual({ ok: true, created: false });
    expect(entreesIa).toHaveLength(0);
  });

  it("un portrait refusé deux fois laisse la place au gabarit, et sa trace dit pourquoi", async () => {
    blocs = [encadre("pnj", [{ label: "Yeux", value: "verts" }])];
    brouillon = { apparence: null, errors: ["les yeux sont verts, pas bleus"] };
    expect(await ensureNpcAppearance(supabase, provider, base)).toEqual({ ok: true, created: true });
    expect(JSON.stringify(crees[0]!.data)).toContain("Yeux verts.");
    expect(propositions).toEqual([{ kind: "create_block", status: "rejected", payload: { label: "Apparence" } }]);
  });

  it("une panne du modèle aussi ; un modèle local occupé remet à plus tard", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
    brouillon = new Error("connexion refusée");
    expect(await ensureNpcAppearance(supabase, provider, base)).toEqual({ ok: true, created: true });
    crees.length = 0;
    blocs = [];
    brouillon = new ModeleOccupeError("occupé");
    expect(await ensureNpcAppearance(supabase, provider, base)).toEqual({ ok: false, reason: "modele_occupe" });
    expect(crees).toHaveLength(0);
  });

  it("sans fournisseur, un paragraphe bâti sur les traits, sans appel ni proposition d'IA", async () => {
    blocs = [encadre("pnj", [{ label: "Cheveux", value: "roux" }, { label: "Yeux", value: "verts" }])];
    expect(await ensureNpcAppearance(supabase, null, base)).toEqual({ ok: true, created: true });
    expect(crees.map((c) => [c.label, c.visibilityLevel])).toEqual([["Apparence", "public"]]);
    expect(JSON.stringify(crees[0]!.data)).toContain("Cheveux roux ; yeux verts.");
    expect(entreesIa).toHaveLength(0);
    expect(propositions).toHaveLength(0);
  });
});

describe("l'air de famille — V4-33", () => {
  const lien = (parent: string, visibility_level = "public") => ({ source_entity_id: parent, target_entity_id: "pnj", relation_type: "parent_of", visibility_level });
  const ressemblances = async () => {
    entreesIa.length = 0;
    blocs = [encadre("pnj", [{ label: "Yeux", value: "verts" }]), encadre("mere", [{ label: "Yeux", value: "verts" }]), texte("pj-d", "pj", "Description", 0, [{ level: "public", v: "Des yeux verts, un manteau noir." }])];
    await ensureNpcAppearance(supabase, provider, base);
    return (entreesIa[0] as { ressemblances?: string[] }).ressemblances;
  };

  it("se dit d'un parent déjà rencontré, ou du personnage joué d'après sa description", async () => {
    famille = [lien("mere")];
    decouvertes = new Map([["mere", "known"]]);
    expect(await ressemblances()).toEqual(["les yeux d'Anselma"]);
    famille = [lien("pj")];
    expect(await ressemblances()).toEqual(["les yeux de pj"]);
  });

  it("se tait pour un parent inconnu ou dont on a seulement entendu parler, et pour une filiation secrète", async () => {
    famille = [lien("mere")];
    expect(await ressemblances()).toBeUndefined();
    decouvertes = new Map([["mere", "mentioned"]]);
    expect(await ressemblances()).toBeUndefined();
    decouvertes = new Map([["mere", "known"]]);
    famille = [lien("mere", "gm")];
    expect(await ressemblances()).toBeUndefined();
  });
});

describe("poserLesTraits — V4-31", () => {
  const poser = (entityId: string, blocks: Bloc[] = []) => poserLesTraits(supabase, { entityId, blocks: blocks as never, heritage: { peuples: [] }, graine: 7, callerId: "u" });

  it("range les traits dans un encadré public, sans trace d'IA", async () => {
    expect(await poser("pnj")).toEqual({ ok: true });
    expect(crees[0]).toMatchObject({ label: "Traits physiques", visibilityLevel: "public" });
    expect(propositions).toHaveLength(0);
  });

  it("tait un trait que la page dit déjà, même réservé au MJ, sans le recopier", async () => {
    await poser("pnj", [texte("desc", "pnj", "Description", 1000, [{ level: "gm", v: "Ses yeux verts trahissent la lignée." }])]);
    expect(JSON.stringify(crees[0]!.data)).not.toMatch(/Yeux|lignée/);
  });

  it("un signe caché va dans un bloc réservé au MJ, dissimulé avec sa difficulté", async () => {
    for (let i = 0; i < 12; i++) await poser(`pnj-${i}`);
    const caches = crees.filter((c) => c.label === "Ce qui ne se voit pas");
    expect(caches.length).toBeGreaterThan(0);
    for (const c of caches) {
      expect(c.visibilityLevel).toBe("gm");
      expect((c.data as { segments: { concealed?: { dc: number } }[] }).segments[0]!.concealed!.dc).toBeGreaterThan(5);
    }
  });
});

describe("preparerLesPresents — V4-31", () => {
  const preparer = () => preparerLesPresents(supabase, { worldId: "w", campaignId: "c", actorEntityId: "pj", callerId: "u" });
  const traces = () => crees.filter((c) => c.label === "Traits physiques").map((c) => c.entityId);

  it("trois personnes par tour, jamais le personnage joué ni une fiche de personnage ; un portrait à écrire", async () => {
    presents = ["pj", "fiche-main", "a", "b", "c", "d"].map((entityId) => ({ entityId }));
    blocs = [{ id: "car", entity_id: "fiche-main", block_type: "character", display: { label: "Personnage" }, data: {}, display_order: 0, version: 1 }];
    expect(await preparer()).toEqual({ portraitAFaire: "a" });
    expect(traces()).toEqual(["a", "b", "c"]);
  });

  it("rien à refaire : ni pour des traits rangés, ni pour une page qui a déjà son Apparence", async () => {
    presents = [{ entityId: "a" }, { entityId: "b" }];
    blocs = [texte("app", "a", "Apparence", 0, [{ level: "public", v: PORTRAIT }]), encadre("b", [{ label: "Yeux", value: "verts" }, { label: "Visage", value: "visage rond" }])];
    expect(await preparer()).toEqual({ portraitAFaire: "b" });
    expect(ecrits).toHaveLength(0);
    expect(crees).toHaveLength(0);
  });

  it("une personne venue d'ailleurs a le physique de chez elle, pas du lieu où on la rencontre (V4-32)", async () => {
    // Le peuple « Orcs » n'a que des teints d'orc : on lit d'où vient la personne sur sa peau.
    const ville: Bloc = { id: "v", entity_id: "autre-ville", block_type: "settlement", display: { label: "Ville" }, data: { __v: 1, seed: 1, population: 900, zone: "bourg", wealth: "modeste", biome: "grassland", peoples: [{ key: "orcs", share: 1 }], trades: [] }, display_order: 0, version: 1 };
    const teint = () => JSON.stringify(crees.find((c) => c.label === "Traits physiques")!.data).match(/"Teint","value":"([^"]+)"/)![1];
    presents = [{ entityId: "voyageuse" }];
    peuples = [{ key: "drakeides", share: 1 }];
    blocs = [ville];
    await preparer();
    expect(teint()).toBe("écailles");
    crees.length = 0;
    blocs = [ville];
    attaches = [{ source_entity_id: "voyageuse", target_entity_id: "auberge", relation_type: "works_at" }];
    await preparer();
    expect(teint()).not.toBe("écailles");
  });

  it("les traits d'une figure de l'histoire, au MJ, se montrent quand on la rencontre ; pas un encadré retouché (V4-33)", async () => {
    presents = [{ entityId: "figure" }, { entityId: "retouchee" }];
    const auMj = (id: string, version: number) => ({ ...encadre(id, [{ label: "Yeux", value: "verts" }]), visibility_level: "gm", version });
    blocs = [auMj("figure", 1), auMj("retouchee", 2)];
    await preparer();
    // V5-82 : toutes deux reçoivent leur visage ; la retouchée reste au MJ.
    expect(montres).toEqual(["traits-figure:public", "traits-retouchee:gm"]);
    expect(crees).toHaveLength(0);
  });

  it("un encadré d'avant les traits du visage est complété, sans rien y changer ni contredire le portrait (V5-82)", async () => {
    presents = [{ entityId: "a" }];
    const avant = [{ label: "Stature", value: "gigantesque" }, { label: "Yeux", value: "verts" }, { label: "Signe particulier", value: "des sourcils épais" }, { label: "Blason", value: "un loup" }];
    blocs = [texte("app", "a", "Apparence", 0, [{ level: "public", v: "Elle a le nez busqué et un menton pointu." }]), encadre("a", avant)];
    expect(await preparer()).toEqual({ portraitAFaire: null });
    const { entries } = ecrits[0]!.data;
    expect(entries.slice(0, 4)).toEqual(avant);
    const lignes = entries.slice(4).map((e) => e.label);
    expect(lignes).toContain("Visage");
    expect(lignes).toContain("Bouche");
    // Dits par le portrait ou l'ancien encadré ; carrure, teint et cheveux absents restent absents.
    for (const tue of ["Nez", "Menton", "Sourcils", "Carrure", "Teint", "Cheveux"]) expect(lignes).not.toContain(tue);
    expect(entries.find((e) => e.label === "Genre")?.value ?? "féminin").toBe("féminin");
  });

  it("un encadré qui ne dit que le genre reçoit tous ses traits, et garde ce genre (V5-82)", async () => {
    presents = [{ entityId: "a" }];
    blocs = [{ ...encadre("a", [{ label: "Genre", value: "neutre" }]), visibility_level: "gm" } as Bloc];
    expect(await preparer()).toEqual({ portraitAFaire: "a" });
    expect(montres).toEqual(["traits-a:public"]);
    const { entries } = ecrits[0]!.data;
    expect(entries.filter((e) => e.label === "Genre")).toEqual([{ label: "Genre", value: "neutre" }]);
    expect(entries.map((e) => e.label)).toEqual(expect.arrayContaining(["Stature", "Yeux", "Visage", "Nez", "Allure"]));
  });

  it("réservé au MJ du monde", async () => {
    admin = false;
    presents = [{ entityId: "a" }];
    expect(await preparer()).toEqual({ portraitAFaire: null });
    expect(crees).toHaveLength(0);
  });
});
