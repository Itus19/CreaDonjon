import { mondeBrutDesBlocs } from "@/src/core/worldgen/rangementDuMonde";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import srd from "@/data/srd/srd-2024.json";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { contenuDuLieu, lieuxDuResume } from "@/src/core/worldgen/history/pagesDesLieux";
import { artefactDuResume } from "@/src/core/worldgen/history/artefacts";
import { pouvoirsDe } from "@/src/core/worldgen/history/artefactsAssembles";
import { formeDeJeu, natureDe } from "@/src/core/worldgen/history/natureDesArtefacts";
import { ligneVueParLeJoueur } from "@/src/core/rules/identification";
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
  secrets: new Map<string, unknown>(),
  sac: [] as InventoryItem[],
};
const carte = () => base.blocs.find((b) => b.id === "carte")!;

const raretes = new Map((srd as unknown as { "Magic-Items": { index: string; rarity: { name: string } }[] })["Magic-Items"].map((m) => [m.index, m.rarity.name]));

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/blocks", () => {
  const lire = (ids: string[], types: string[]) => base.blocs.filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type));
  return {
    listBlocksByTypeForEntities: async (_s: unknown, ids: string[], type: string) => lire(ids, [type]),
    listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => lire(ids, types),
    // V4-285 : le monde rangé à l'ancienne se range à sa première écriture.
    insertBlock: async (_s: unknown, i: { entityId: string; blockType: string; data: unknown; visibilityLevel: string; displayOrder: number }) => {
      const b: Bloc = { id: `b-${base.blocs.length}`, entity_id: i.entityId, block_type: i.blockType, version: 1, display: {}, visibility_level: i.visibilityLevel, visibility_scope_id: null, display_order: i.displayOrder, data: i.data };
      base.blocs.push(b);
      return structuredClone(b);
    },
    deleteBlock: async (_s: unknown, id: string) => void (base.blocs = base.blocs.filter((b) => b.id !== id)),
  };
});
vi.mock("@/src/server/repos/worldExport", () => ({
  insertImportedBlocks: async (_s: unknown, items: { entityId: string; blockType: string; data: unknown; visibilityLevel: string; displayOrder: number }[]) => {
    for (const i of items) base.blocs.push({ id: `b-${base.blocs.length}`, entity_id: i.entityId, block_type: i.blockType, version: 1, display: {}, visibility_level: i.visibilityLevel, visibility_scope_id: null, display_order: i.displayOrder, data: i.data });
  },
}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene, putSceneState: async (_s: unknown, p: { state: SceneState }) => void (base.scene = p.state) }));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: async (_s: unknown, p: { entityIds: string[] }) => new Map([[p.entityIds[0]!, base.facettes]]) }));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { id: string; data: GeneratedWorldBlockData; expectedVersion: number }) => {
    if (p.id !== "carte") {
      base.blocs.find((b) => b.id === p.id)!.data = p.data;
      return { ok: true };
    }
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
  nameInventoryItems: async (_s: unknown, p: { items: { id: string; qty: number; artefact?: { name: string } }[] }) => p.items.map((i) => ({ id: i.id, qty: i.qty, name: i.id.startsWith("artefact-") ? i.artefact!.name : i.id === "reste-book" ? "Livre" : "Miroir en acier" })),
  revealFacets: async (_s: unknown, p: { facets: string[] }) => (p.facets.forEach((f) => base.facettes.add(f)), { revealed: p.facets }),
}));
vi.mock("@/src/server/services/inventoryActions", () => ({
  applyTrade: async (_s: unknown, p: { trade: { receive: unknown[] } }) => {
    base.recu.push(...p.trade.receive);
    return { ok: true };
  },
  rangerUneLigne: async (_s: unknown, p: { ligne: InventoryItem }) => {
    base.sac.push(p.ligne);
    return { block: {} };
  },
}));
vi.mock("@/src/server/repos/inventoryItemSecrets", () => ({
  upsertItemSecret: async (_s: unknown, p: { itemId: string; secret: unknown }) => void base.secrets.set(p.itemId, p.secret),
  deleteItemSecrets: async (_s: unknown, _e: string, ids: string[]) => void ids.forEach((i) => base.secrets.delete(i)),
}));
// V4-51 : le ruleset de la partie porte toutes les fiches de la table, chacune à la rareté du SRD.
vi.mock("@/src/server/repos/worlds", () => ({ getWorldDefaultRulesetId: async () => "r" }));
vi.mock("@/src/server/services/rules", () => ({ resolveEntryBlocksInRulesetBatch: async (_s: unknown, _r: string, cles: string[]) => new Map(cles.map((c) => [c, c])) }));
vi.mock("@/src/server/services/resolvedRuleset", () => ({ ficheRare: (cle: string) => ({ rarete: raretes.get(cle) ?? null }) }));
vi.mock("@/src/server/services/maledictionsEtIdentification", () => ({ naturesDesObjets: async (_s: unknown, _r: string, cles: string[]) => new Map(cles.filter((c) => raretes.has(c)).map((c) => [c, { cle: c, nom: `Fiche ${c}` }])) }));
vi.mock("@/src/server/services/lieuxAlentour", () => ({ lireLaCarte: async () => (await import("./carteDuMonde")).carteDesBlocs("frise", structuredClone(base.blocs) as never) }));
vi.mock("@/src/server/services/menaces", () => ({
  fichesDeLaPartie: async () => ["Undead", "Monstrosity", "Ooze", "Construct", "Fiend"].map((type) => ({ key: type.toLowerCase(), name: type, challengeRating: 0.25, xp: 50, type })),
}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true, canUserEditEntityById: async () => true }));

const { entrerDansLeLieu, histoireDeLieuALArrivee, prendreCeQuOnATrouve, repondreSurLesLieux } = await import("./lieuxAventure");
const { apprendreLaNature, artefactDeLaLigne } = await import("./artefactsJouables");
const supabase = {} as SupabaseClient<Database>;
const lieux = lieuxDuResume(resume);
const siteId = lieux[0]!.anchorSiteId;

const aLAuberge = (jour = 20): SceneState => {
  const site = MONDE_ESSAI.sites.find((s) => s.id === siteId)!;
  const vide = emptyScene("auberge", { day: jour, hour: 18, minute: 0 });
  return { ...vide, present: [{ entityId: "pj", zone: "near" }, { entityId: "hote", zone: "near" }] as unknown as SceneState["present"], life: { locationId: "auberge", placeType: "inn", settlement: { ...site.settlement, siteId }, workers: [], agenda: [], regime: null, computed: [], news: [] } as unknown as SceneState["life"] };
};
const demander = (text: string) => repondreSurLesLieux(supabase, { worldId: "w", campaignId: "c", callerId: "u", entityId: "pj", text });
const donnees = () => mondeBrutDesBlocs(base.blocs) as GeneratedWorldBlockData;
/** V4-285 : change le monde là où il est rangé (les listes des pages dans leur bloc, s'il est né ; le reste sur la carte). */
const modifier = (patch: Partial<GeneratedWorldBlockData>) => {
  const pages = base.blocs.find((b) => b.block_type === "world_pages");
  for (const [k, v] of Object.entries(patch)) {
    const ou = pages && k !== "history" && k !== "world" ? pages : carte();
    ou.data = { ...(ou.data as object), [k]: v };
  }
};
const entrer = (locationId: string, lit = true) => entrerDansLeLieu(supabase, { worldId: "w", campaignId: "c", callerId: "u", pcEntityId: "pj", locale: "fr", pcLevel: 3, perceptionPassive: 12, locationId, saitLire: () => lit });

beforeEach(() => {
  base.blocs = [{ id: "carte", entity_id: "frise", block_type: "generated_world", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, display_order: 0, data: { __v: 1, world: MONDE_ESSAI, places: [], factions: [], history: resume } }];
  Object.assign(base, { scene: aLAuberge(), pages: 0, connues: [], facettes: new Set(), surgies: [], recu: [], conflits: 0, sac: [], secrets: new Map() });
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
    modifier({ history: { ...resume, places: [[0, "Kisber", siteId, 6, l.factId, "h-1", null]] } });
    modifier({ placePages: [] });
    modifier({ ruinPages: [{ siteId: "h-1", entity: { kind: "entity", id: "page-ruine" } }] });
    await demander("Il y a des ruines ?");
    expect(donnees().placePages).toEqual([{ placeId: "lieu:0:h-1", entity: { kind: "entity", id: "page-ruine" } }]);
    expect(donnees().ruinPages).toHaveLength(1);
  });

  it("personne à qui le demander, une autre question, ou un monde d'avant ce ticket : rien", async () => {
    expect((await demander("Je commande une bière")).facts).toEqual([]);
    base.scene = { ...aLAuberge(), present: [] };
    expect((await demander("Des ruines ?")).facts).toEqual([]);
    base.scene = aLAuberge();
    modifier({ history: { ...resume, places: undefined } });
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
      modifier({ placePages: [{ placeId: l.id, entity: { kind: "entity", id: `lieu-${k}` } }] });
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
    // V4-390 : quelques lieux tenus gardent un mort, chacun le sien.
    const morts = base.scene!.blessures ?? [];
    expect(morts.length).toBeGreaterThan(0);
    expect(morts.every((b) => b.mort && b.nom === undefined)).toBe(true);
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

describe("un artefact pris dans un lieu (V4-51)", () => {
  const deux = resume.artefacts!.map(artefactDuResume);
  const magie = (a: (typeof deux)[number]) => formeDeJeu(a, natureDe(a, MONDE_ESSAI.seed, resume), MONDE_ESSAI.seed, raretes).propriete;
  const artefact = deux.find((a) => magie(a) !== null)!;
  const poser = () => {
    const cache: InventoryBlockData = { __v: 1, items: [{ id: "artefact-1", qty: 1, concealed: true, label: artefact.name, artefact: { id: artefact.id, name: artefact.name } }], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
    const commun = { entity_id: "tombeau", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, display_order: 0 };
    base.blocs.push({ ...commun, id: "i", block_type: "infobox", data: { __v: 1, entries: [{ label: "Lieu d'aventure", value: "Tombeau" }] } }, { ...commun, id: "s", block_type: "inventory", data: cache });
    base.scene = emptyScene("tombeau", { day: 3, hour: 9, minute: 0 });
    base.facettes = new Set(["item:artefact-1"]);
  };
  const prendre = () => prendreCeQuOnATrouve(supabase, { world: { id: "w", slug: "w" }, campaignId: "c", callerId: "u", entityId: "pj", eventId: "e", locale: "fr", text: "Je prends tout" });
  const textes = (niveau: string) => JSON.stringify(base.blocs.filter((b) => b.entity_id === "page-1" && b.visibility_level === niveau).map((b) => b.data));

  it("il entre dans le sac sous son nom ; ce qu'il est reste un secret, et sa page ne dit que ce qu'on raconte", async () => {
    poser();
    expect(await prendre()).toEqual([`Le personnage prend : ${artefact.name}.`]);
    expect(base.recu).toEqual([]);
    const [ligne] = base.sac;
    expect(ligne).toMatchObject({ identified: false, artefact: { id: artefact.id, name: artefact.name, page: "page-1" } });
    const cle = magie(artefact)!;
    expect(JSON.stringify(ligne)).not.toContain(cle);
    expect(JSON.stringify(base.secrets.get(ligne!.id))).toContain(cle);
    expect(donnees().artefactPages).toEqual([{ artefactId: artefact.id, entity: { kind: "entity", id: "page-1" } }]);
    expect(base.connues).toEqual(["page-1:known"]);
    expect(textes("gm")).toContain(`Fiche ${cle}`);
    expect(textes("public")).not.toContain(cle);
    // Une seule fois.
    expect(await prendre()).toEqual([]);
    expect(base.sac).toHaveLength(1);
  });

  it("sa nature découverte, la page la dit, à la suite de ce qu'on racontait, une seule fois", async () => {
    poser();
    await prendre();
    const { identified, ...connue } = base.sac[0]!;
    void identified;
    const revelee = { ...connue, ...(base.secrets.get(connue.id) as object) } as InventoryItem;
    for (let k = 0; k < 2; k++) await apprendreLaNature(supabase, { worldId: "w", userId: "u", item: revelee });
    const lisible = base.blocs.find((b) => b.entity_id === "page-1" && b.visibility_level === "public")!.data as { segments: unknown[] };
    expect(lisible.segments).toHaveLength(2);
    expect(textes("public")).toContain(`Fiche ${magie(artefact)}`);
  });

  it("au réglage « Assemblées », il se compose dans le fonds : sa magie est sur la ligne, à reconnaître, et sa page le dit quand on sait tout (V4-411)", async () => {
    poser();
    const monde = carte().data as GeneratedWorldBlockData;
    carte().data = { ...monde, world: { ...monde.world, butin: "assembled" } };
    await prendre();
    const [ligne] = base.sac;
    expect(ligne).toMatchObject({ identified: false, artefact: { id: artefact.id, name: artefact.name, page: "page-1" }, made: { name: artefact.name, named: true, page: "page-1" } });
    expect(ligne!.made!.props!.length).toBeGreaterThan(0);
    expect(ligne!.magic).toBeUndefined();
    // Rien à ranger à part : ce que le navigateur reçoit ne dit rien de ses propriétés.
    expect(base.secrets.size).toBe(0);
    const vue = ligneVueParLeJoueur(ligne!, new Map());
    for (const p of ligne!.made!.props!) expect(JSON.stringify(vue)).not.toContain(p.key);
    const { textes: pouvoirs } = pouvoirsDe(ligne!.made!)!;
    expect(textes("gm")).toContain(pouvoirs[0]!);
    expect(textes("public")).not.toContain(pouvoirs[0]!);
    await apprendreLaNature(supabase, { worldId: "w", userId: "u", item: ligne! });
    expect(textes("public")).toContain(pouvoirs[0]!);
  });

  it("composé sans magie, il a son secret comme les autres (V4-411, règle 5)", async () => {
    poser();
    const monde = carte().data as GeneratedWorldBlockData;
    carte().data = { ...monde, world: { ...monde.world, butin: "assembled" } };
    const ordinaire = deux.find((a) => magie(a) === null)!;
    const coffre = base.blocs.find((b) => b.id === "s")!;
    coffre.data = { ...(coffre.data as InventoryBlockData), items: [{ id: "artefact-1", qty: 1, concealed: true, label: ordinaire.name, artefact: { id: ordinaire.id, name: ordinaire.name } }] };
    await prendre();
    const [ligne] = base.sac;
    expect(ligne).toMatchObject({ identified: false, made: { name: ordinaire.name } });
    expect(ligne!.made).not.toHaveProperty("props");
    expect(base.secrets.has(ligne!.id)).toBe(true);
  });

  it("une ligne d'avant ce ticket, qui n'a que son nom, se reconnaît aussi", () => {
    expect(artefactDeLaLigne({ id: "artefact-1", qty: 1, label: artefact.name }, donnees())?.id).toBe(artefact.id);
    expect(artefactDeLaLigne({ id: "reste-book", qty: 1, ref: { kind: "rule", key: "book" } }, donnees())).toBeNull();
  });
});
