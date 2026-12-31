import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ObjetFait } from "@/src/core/butin/recette";
import { appliquerLeSavoir } from "@/src/core/butin/savoir";
import { ligneVueParLeJoueur } from "@/src/core/rules/identification";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";

const etat = vi.hoisted(() => ({ sac: null as unknown, ecritures: 0, pages: [] as string[], decouvertes: [] as string[], langue: { key: "nain", name: "Nain" } as { key: string; name: string } | null, solo: true }));
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/sacEcriture", () => ({
  loadInventory: async () => ({ id: "b", version: 1, data: etat.sac }),
  writeInventory: async (_s: unknown, _c: unknown, data: InventoryBlockData) => { etat.ecritures++; etat.sac = appliquerLeSavoir(data); return { block: { id: "b", version: 2, data: etat.sac } }; },
}));
vi.mock("@/src/server/services/characterActions", () => ({
  itemLabel: (i: InventoryItem, noms: Record<string, string>) => ("ref" in i && i.ref.kind === "rule" ? (noms[i.ref.key] ?? "") : ""),
  resolveCharacterActionContext: async () => ctx(),
}));
vi.mock("@/src/server/services/entities", () => ({ createEntity: async (_s: unknown, p: { name: string }) => { etat.pages.push(p.name); return { id: `page:${p.name}` }; } }));
vi.mock("@/src/server/services/blocks", () => ({ createBlockWithData: async () => ({ ok: true }) }));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: async (_s: unknown, p: { entityId: string }) => void etat.decouvertes.push(p.entityId) }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByKinds: async () => etat.pages.map((name) => ({ id: `page:${name}`, name })), listEntitiesByIds: async () => [{ id: "v1", name: "Orsenne" }] }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [{ data: null }] }));
vi.mock("@/src/core/schemas/blocks/settlement", async (vrai) => ({ ...(await vrai<object>()), zSettlementBlockData: { shape: (await vrai<typeof import("@/src/core/schemas/blocks/settlement")>()).zSettlementBlockData.shape, safeParse: () => ({ success: true, data: { history_present: etat.langue ? { languages: { people: etat.langue } } : {} } }) } }));
vi.mock("@/src/server/services/referenceChips", () => ({ resolveRuleNames: async () => new Map([["longsword", "Épée longue"], ["dagger", "Dague"]]) }));

const apprise = vi.hoisted(() => ({ pages: [] as string[] }));
vi.mock("@/src/server/services/artefactsJouables", () => ({ apprendreLaNature: async (_s: unknown, p: { item: { artefact: { name: string } } }) => void apprise.pages.push(p.item.artefact.name) }));
vi.mock("@/src/server/services/hautsFaitsDObjet", () => ({ tenirLaPage: async () => null }));
import { lireSurUnObjet } from "./inscriptionsDObjet";
import { gesteDeSavoirSolo, noterLesManifestations, reconnaitreParLeSort } from "./savoirDesObjets";

const braise = { key: "strike_fire", set: { tier: 2 } };
const objet = (id: string, cle: string, m: Partial<ObjetFait>, plus: Partial<InventoryItem> = {}): InventoryItem =>
  ({ id, qty: 1, ref: { kind: "rule", key: cle }, made: { material: "steel", craft: "fine", seed: 7, ...m }, identified: false, ...plus }) as InventoryItem;
const sac = () => etat.sac as InventoryBlockData;
const ctx = () => ({ entityId: "pj", entityName: "Ysolde", worldId: "w", rulesetId: "r", ruleNameByKey: { longsword: "Épée longue", dagger: "Dague" }, inventoryData: sac(), sheet: { skills: { arcana: { mod: 0 } }, proficiencyBonus: 40, toolProficiencies: ["smiths-tools"], abilities: { str: { mod: 0 }, dex: { mod: 0 }, int: { mod: 0 } } } }) as never;
const dire = (texte: string, jet: number | null = 30) => gesteDeSavoirSolo({} as never, { ctx: ctx(), texte, campaignId: "c", userId: "u", jour: 1, jet, posement: false });
const vue = (n: number) => ligneVueParLeJoueur(sac().items[n]!, new Map()).made!;

beforeEach(() => {
  Object.assign(etat, {
    ecritures: 0, pages: [], decouvertes: [], langue: { key: "nain", name: "Nain" },
    sac: { __v: 1, items: [objet("a", "longsword", { props: [braise], name: "Ithoriel", origin: "town:v1@412" }, { equipped: true }), objet("b", "dagger", { props: [braise, { key: "might", set: { tier: 1 } }] })], containers: [], currency: { pp: 0, gp: 9, ep: 0, sp: 0, cp: 0 } },
  });
});

describe("V4-407 — étudier et jauger, en solo", () => {
  it("reconnaître la braise de l'épée la montre aussitôt sur la dague, et lui donne une page", async () => {
    expect(await dire("J'examine l'épée longue.")).toMatch(/comprend.*braise/);
    expect(vue(1).props).toEqual([{ ...braise, known: true }]);
    expect(sac().items.map((i) => i.identified)).toEqual([undefined, false]);
    expect(etat.pages).toEqual(["Propriété d'objet : braise"]);
    expect(etat.decouvertes).toHaveLength(1);
  });
  it("un artefact dont on reconnaît la dernière propriété le dit sur sa page (V4-411)", async () => {
    apprise.pages.length = 0;
    etat.sac = { ...sac(), items: sac().items.map((i) => ({ ...i, artefact: { id: `artefact:${i.id}`, name: `Lame ${i.id}` } })) };
    expect(await dire("J'examine l'épée longue.")).toContain("braise");
    // La dague a encore quelque chose à dire : sa page attend.
    expect(apprise.pages).toEqual(["Lame a"]);
  });
  it("un jet trop bas n'apprend rien, n'écrit rien, et ne dit pas ce qui se cache", async () => {
    const dit = await dire("J'examine l'épée longue.", 5);
    expect(dit).toContain("Arcanes 5");
    expect(dit).not.toMatch(/braise|feu|Ithoriel/);
    expect(etat.ecritures).toBe(0);
  });
  it("une phrase qui ne nomme aucun objet du sac ne fait rien", async () => {
    expect([await dire("J'examine la porte."), await dire("J'examine l'inscription de l'épée longue.")]).toEqual([null, null]);
  });
  it("jauger dit la facture, et combien de choses restent à reconnaître, sans les nommer", async () => {
    const dit = await dire("Je jauge la dague.");
    expect(dit).toContain("facture fine");
    expect(dit).toContain("2 propriétés");
    expect(dit).not.toMatch(/braise|puissance/);
  });
  it("le sort Identification dit tout ce que l'objet fait, pas ce qui est écrit dessus", async () => {
    const r = await reconnaitreParLeSort({} as never, { worldId: "w", campaignId: "c", entityId: "pj", userId: "u", ruleNameByKey: { longsword: "Épée longue" }, sac: { data: sac() } as never, itemId: "a" });
    expect(r!.fait).toContain("braise");
    expect(vue(0)).toMatchObject({ read: false });
    expect(vue(0).name).toBeUndefined();
  });
});

it("V4-407 — à la troisième touche, la braise est reconnue ; un coup sans rien à montrer n'écrit rien", async () => {
  const touche = (itemId: string) => noterLesManifestations({} as never, { ctx: ctx(), campaignId: "c", userId: "u", occasion: "touche", itemId });
  expect([(await touche("a")).faits, (await touche("a")).faits]).toEqual([[], []]);
  expect((await touche("a")).faits.join(" ")).toMatch(/À force de s'en servir.*braise/);
  const avant = etat.ecritures;
  expect(await touche("a")).toEqual({ faits: [] });
  expect(await touche("b")).toEqual({ faits: [] });
  expect(etat.ecritures).toBe(avant);
});

describe("V4-407 — lire l'inscription", () => {
  const lire = (p: Partial<Parameters<typeof lireSurUnObjet>[1]> = {}) =>
    lireSurUnObjet({} as never, { entityId: "pj", userId: "u", rulesetId: "r", texte: "Je lis l'inscription de l'épée longue.", seul: false, lit: () => false, scribe: false, payer: async () => null, ...p });
  it("sans la langue, le nom propre et la provenance restent cachés", async () => {
    const dit = await lire();
    expect(dit).not.toMatch(/Ithoriel|Orsenne|412/);
    expect(vue(0).read).toBe(false);
  });
  it("dans une langue qu'il lit, elle dit le nom, la ville et l'année ; là où tout le monde se comprend, toujours", async () => {
    expect(await lire({ lit: (l) => l.key === "nain" })).toMatch(/Ithoriel.*Orsenne.*412/);
    expect(vue(0)).toMatchObject({ name: "Ithoriel", origin: "town:v1@412" });
  });
  it("un monde sans langues la rend toujours", async () => {
    etat.langue = null;
    expect(await lire()).toContain("Ithoriel");
  });
  it("un scribe d'ici la rend contre paiement ; sans argent, elle reste muette", async () => {
    expect(await lire({ scribe: true, payer: async () => false })).toContain("ne suffit pas");
    expect(await lire({ scribe: true, payer: async () => 200 })).toMatch(/scribe.*Ithoriel/);
  });
  it("une phrase qui ne nomme pas l'objet n'est pour lui que s'il n'y a rien d'autre à lire", async () => {
    expect(await lire({ texte: "Je lis les inscriptions." })).toBeNull();
    expect(await lire({ texte: "Je lis les inscriptions.", seul: true })).not.toBeNull();
  });
});
