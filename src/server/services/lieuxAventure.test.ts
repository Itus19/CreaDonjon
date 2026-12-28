import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { contenuDuLieu, lieuxDuResume } from "@/src/core/worldgen/history/pagesDesLieux";
import { simulateHistory } from "@/src/core/worldgen/history/simulate";

/** V4-43 — la base est simulée en mémoire : le monde d'essai, 300 ans d'histoire, ses lieux d'aventure. */
const resume = simulateHistory(MONDE_ESSAI, { years: 300 }).summary!;
type Bloc = { id: string; entity_id: string; block_type: string; version: number; display: object; visibility_level: string; visibility_scope_id: null; display_order: number; data: unknown };
const base = {
  blocs: [] as Bloc[],
  scene: null as SceneState | null,
  pages: 0,
  connues: [] as string[],
  facettes: new Set<string>(),
  surgies: [] as { genre: string; lieu?: unknown[] }[],
  recu: [] as unknown[],
  conflits: 0,
};
const carte = () => base.blocs.find((b) => b.id === "carte")!;

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/blocks", () => {
  const lire = (ids: string[], types: string[]) => base.blocs.filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type));
  return { listBlocksByTypeForEntities: async (_s: unknown, ids: string[], type: string) => lire(ids, [type]), listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => lire(ids, types) };
});
vi.mock("@/src/server/repos/worldExport", () => ({
  insertImportedBlocks: async (_s: unknown, items: { entityId: string; blockType: string; data: unknown; visibilityLevel: string; displayOrder: number }[]) => {
    for (const i of items) base.blocs.push({ id: `b-${base.blocs.length}`, entity_id: i.entityId, block_type: i.blockType, version: 1, display: {}, visibility_level: i.visibilityLevel, visibility_scope_id: null, display_order: i.displayOrder, data: i.data });
  },
}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: async (_s: unknown, p: { entityIds: string[] }) => new Map([[p.entityIds[0]!, base.facettes]]) }));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { data: GeneratedWorldBlockData; expectedVersion: number }) => {
    if (base.conflits > 0) {
      base.conflits--;
      carte().version++;
      return { ok: false, reason: "conflict" };
    }
    if (p.expectedVersion !== carte().version) return { ok: false, reason: "conflict" };
    carte().data = p.data;
    carte().version++;
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/currencySystem", () => ({ readCurrencySystemForEntity: async () => undefined }));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: async (_s: unknown, p: { entityId: string; level: string }) => void base.connues.push(`${p.entityId}:${p.level}`) }));
vi.mock("@/src/server/services/embuscade", () => ({
  faireSurgirLaRencontre: async (_s: unknown, p: { genre: string; lieu?: unknown[] }) => {
    base.surgies.push(p);
    return { faits: ["Surgissent, à 12 m : Squelette."], creatures: ["c"], noms: ["Squelette"], combat: true };
  },
}));
vi.mock("@/src/server/services/entities", () => ({ createImportedEntities: async (_s: unknown, p: { items: { name: string }[] }) => p.items.map((i) => ({ id: `page-${++base.pages}`, slug: i.name, name: i.name })) }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({
  nameInventoryItems: async (_s: unknown, p: { items: { id: string; qty: number }[] }) => p.items.map((i) => ({ id: i.id, qty: i.qty, name: i.id === "reste-book" ? "Livre" : "Miroir en acier" })),
  revealFacets: async (_s: unknown, p: { facets: string[] }) => (p.facets.forEach((f) => base.facettes.add(f)), { revealed: p.facets }),
}));
vi.mock("@/src/server/services/inventoryActions", () => ({
  applyTrade: async (_s: unknown, p: { trade: { receive: unknown[] } }) => {
    base.recu.push(...p.trade.receive);
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/lieuxAlentour", () => ({ lireLaCarte: async () => ({ timelineId: "frise", block: { ...carte() }, map: structuredClone(carte().data) }) }));
vi.mock("@/src/server/services/menaces", () => ({
  fichesDeLaPartie: async () => ["Undead", "Monstrosity", "Ooze", "Construct", "Fiend"].map((type) => ({ key: type.toLowerCase(), name: type, challengeRating: 0.25, xp: 50, type })),
}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));

const { entrerDansLeLieu, histoireDeLieuALArrivee, prendreCeQuOnATrouve, repondreSurLesLieux } = await import("./lieuxAventure");
const supabase = {} as SupabaseClient<Database>;
const lieux = lieuxDuResume(resume);
const siteId = lieux[0]!.anchorSiteId;

const aLAuberge = (jour = 20): SceneState => {
  const site = MONDE_ESSAI.sites.find((s) => s.id === siteId)!;
  const vide = emptyScene("auberge", { day: jour, hour: 18, minute: 0 });
  return { ...vide, present: [{ entityId: "pj", zone: "near" }, { entityId: "hote", zone: "near" }] as unknown as SceneState["present"], life: { locationId: "auberge", placeType: "inn", settlement: { ...site.settlement, siteId }, workers: [], agenda: [], regime: null, computed: [], news: [] } as unknown as SceneState["life"] };
};
const demander = (text: string) => repondreSurLesLieux(supabase, { worldId: "w", campaignId: "c", callerId: "u", entityId: "pj", text });
const donnees = () => carte().data as GeneratedWorldBlockData;
const entrer = (locationId: string) => entrerDansLeLieu(supabase, { worldId: "w", campaignId: "c", callerId: "u", pcEntityId: "pj", locale: "fr", pcLevel: 3, perceptionPassive: 12, locationId });

beforeEach(() => {
  base.blocs = [{ id: "carte", entity_id: "frise", block_type: "generated_world", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, display_order: 0, data: { __v: 1, world: MONDE_ESSAI, places: [], factions: [], history: resume } }];
  Object.assign(base, { scene: aLAuberge(), pages: 0, connues: [], facettes: new Set(), surgies: [], recu: [], conflits: 0 });
});

describe("entendre parler d'un lieu (V4-43)", () => {
  it("la question fait naître la page : ce qu'on en dit est lisible, la vérité reste au MJ", async () => {
    const { facts } = await demander("Y a-t-il des ruines par ici ?");
    expect(facts).toHaveLength(1);
    expect(facts[0]).toMatch(/^On raconte : /);
    expect(donnees().placePages).toHaveLength(1);
    expect(base.connues).toEqual(["page-1:mentioned"]);
    const page = base.blocs.filter((b) => b.entity_id === "page-1");
    expect(page.map((b) => [b.block_type, b.visibility_level])).toEqual([["infobox", "gm"], ["text", "public"], ["text", "gm"]]);
  });

  it("un même lieu ne naît jamais deux fois, même quand la carte change entre-temps", async () => {
    base.conflits = 1;
    await demander("Des ruines dans le coin, des lieux abandonnés ?");
    expect(donnees().placePages).toHaveLength(1);
    for (let k = 0; k < 6; k++) expect((await demander("Et des lieux hantés ?")).facts).toHaveLength(1);
    const ids = donnees().placePages!.map((p) => p.placeId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(base.pages).toBe(ids.length);
  });

  it("une ville morte garde sa page de ruine, et un lieu nommé est celui dont on parle", async () => {
    const l = lieux[0]!;
    const nomme = await demander(`Que sais-tu du lieu maudit nommé ${l.name} ?`);
    expect(nomme.facts[0]).toContain(l.name);
    donnees().history = { ...resume, places: [[0, "Kisber", siteId, 6, l.factId, "h-1", null]] };
    donnees().placePages = [];
    donnees().ruinPages = [{ siteId: "h-1", entity: { kind: "entity", id: "page-ruine" } }];
    await demander("Il y a des ruines ?");
    expect(donnees().placePages).toEqual([{ placeId: "lieu:0:h-1", entity: { kind: "entity", id: "page-ruine" } }]);
    expect(donnees().ruinPages).toHaveLength(1);
  });

  it("personne à qui le demander, une autre question, ou un monde d'avant ce ticket : rien", async () => {
    expect((await demander("Je commande une bière")).facts).toEqual([]);
    base.scene = { ...aLAuberge(), present: [] };
    expect((await demander("Des ruines ?")).facts).toEqual([]);
    base.scene = aLAuberge();
    donnees().history = { ...resume, places: undefined };
    expect((await demander("Il y a des ruines ?")).facts).toEqual([]);
  });

  it("à l'auberge, on en parle certains jours, et jamais du même", async () => {
    let dites = 0;
    for (let jour = 1; jour <= 40; jour++) dites += (await histoireDeLieuALArrivee(supabase, { worldId: "w", campaignId: "c", callerId: "u", scene: aLAuberge(jour) })).life!.news.length;
    expect(dites).toBeGreaterThan(0);
    expect(dites).toBe(donnees().placePages!.length);
  });
});

describe("y entrer et y prendre (V4-43)", () => {
  it("la première entrée fait naître ce qu'on voit et ce qui est caché, et l'occupant surgit ; la seconde, rien", async () => {
    // Chaque lieu du monde d'essai, l'un après l'autre.
    let combats = 0;
    for (const [k, l] of lieux.entries()) {
      donnees().placePages = [{ placeId: l.id, entity: { kind: "entity", id: `lieu-${k}` } }];
      base.blocs.push({ id: `i-${k}`, entity_id: `lieu-${k}`, block_type: "infobox", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, display_order: 0, data: { __v: 1, entries: [{ label: "Lieu d'aventure", value: "Tombeau" }] } });
      const attendu = contenuDuLieu(l, MONDE_ESSAI, resume);
      const surgie = await entrer(`lieu-${k}`);
      expect(surgie.combat, l.name).toBe(attendu.occupant !== "personne");
      if (surgie.combat) combats++;
      const nes = base.blocs.filter((b) => b.entity_id === `lieu-${k}` && b.block_type !== "infobox");
      expect(nes.find((b) => b.block_type === "rooms")!.visibility_level).toBe("public");
      expect(nes.find((b) => b.block_type === "inventory")!.visibility_level).toBe("gm");
      expect(nes.some((b) => b.block_type === "traps")).toBe(attendu.piege !== null);
      expect((await entrer(`lieu-${k}`)).creatures).toEqual([]);
    }
    expect(base.surgies).toHaveLength(combats);
  });

  it("une page ordinaire ne lit pas la carte et ne change pas", async () => {
    const avant = base.blocs.length;
    expect((await entrer("auberge")).creatures).toEqual([]);
    expect(base.blocs).toHaveLength(avant);
  });

  it("on ne prend que ce qu'on a trouvé, une seule fois", async () => {
    const cache: InventoryBlockData = { __v: 1, items: [{ id: "reste-book", qty: 1, concealed: true, ref: { kind: "rule", key: "book" } }, { id: "reste-mirror", qty: 1, concealed: true, ref: { kind: "rule", key: "mirror" } }], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
    const commun = { entity_id: "tombeau", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, display_order: 0 };
    base.blocs.push({ ...commun, id: "i", block_type: "infobox", data: { __v: 1, entries: [{ label: "Lieu d'aventure", value: "Tombeau" }] } }, { ...commun, id: "s", block_type: "inventory", data: cache });
    base.scene = emptyScene("tombeau", { day: 3, hour: 9, minute: 0 });
    const prendre = (text: string) => prendreCeQuOnATrouve(supabase, { world: { id: "w", slug: "w" }, campaignId: "c", callerId: "u", entityId: "pj", eventId: "e", locale: "fr", text });
    expect(await prendre("Je prends tout")).toEqual([]);
    base.facettes = new Set(["item:reste-book"]);
    expect(await prendre("Je prends le miroir")).toEqual([]);
    expect(await prendre("Je prends le livre")).toEqual(["Le personnage prend : Livre."]);
    expect(base.facettes.has("taken:reste-book")).toBe(true);
    expect(await prendre("Je prends tout")).toEqual([]);
    expect(base.recu).toEqual([{ kind: "item", item: { ref: { kind: "rule", key: "book" } }, qty: 1 }]);
  });
});
