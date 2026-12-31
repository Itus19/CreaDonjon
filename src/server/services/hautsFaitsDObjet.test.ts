import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ObjetFait } from "@/src/core/butin/recette";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

/** V4-410 — la base est simulée : on vérifie ce qu'un haut fait écrit dans les sacs et sur les pages. */
interface Page { name: string; blocs: { blockType: string; data: unknown }[] }
const etat = vi.hoisted(() => ({ sacs: {} as Record<string, unknown>, pages: {} as Record<string, unknown>, annee: 1203, terre: undefined as unknown, evenements: [] as { payload: Record<string, unknown> }[], fiches: {} as Record<string, unknown>, lectures: 0 }));
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/sacEcriture", () => ({
  loadInventory: async (_s: unknown, id: string) => { etat.lectures++; return etat.sacs[id] ? { entityId: id, data: etat.sacs[id] } : null; },
  writeInventory: async (_s: unknown, sac: { entityId: string }, data: unknown) => { etat.sacs[sac.entityId] = data; return { block: {} }; },
}));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => ({ world_id: "w", ruleset_id: "r" }) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => ({ locationId: "lieu", time: { day: 1 }, life: { locationId: "lieu", settlement: { history_present: { hallow: etat.terre } } } }) }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => ({}) }));
vi.mock("@/src/core/rules/scene", () => ({ anneeDuJourDeJeu: () => etat.annee }));
vi.mock("@/src/server/services/reglagesDuMonde", () => ({ lireLesReglagesDuMonde: async () => ({ eveils: "none" }) }));
vi.mock("@/src/server/services/referenceChips", () => ({ resolveRuleNames: async () => new Map([["longsword", "Épée longue"]]) }));
vi.mock("@/src/server/services/characterActions", async () => {
  const { nomAssemble } = await import("@/src/i18n/butinFr");
  return { itemLabel: (i: InventoryItem, noms: Record<string, string>) => nomAssemble("ref" in i && i.ref.kind === "rule" ? (noms[i.ref.key] ?? i.ref.key) : "", i) };
});
vi.mock("@/src/server/repos/entities", () => ({
  getEntityById: async (_s: unknown, id: string) => (etat.pages[id] ? { id } : id === "lieu" ? { id, name: "Orsenne" } : null),
  listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id })),
}));
vi.mock("@/src/server/services/entities", () => ({ createEntity: async (_s: unknown, p: { name: string }) => { const id = `00000000-0000-4000-8000-00000000000${Object.keys(etat.pages).length}`; etat.pages[id] = { name: p.name, blocs: [] }; return { id }; } }));
vi.mock("@/src/server/services/blocks", () => ({
  createBlockWithData: async (_s: unknown, p: { entityId: string; blockType: string; data: unknown }) => { (etat.pages[p.entityId] as Page).blocs.push({ blockType: p.blockType, data: p.data }); return { ok: true }; },
  updateBlockContent: async (_s: unknown, p: { id: string; data: unknown }) => { (etat.pages[p.id] as Page).blocs.find((b) => b.blockType === "timeline")!.data = p.data; return { ok: true }; },
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) =>
    types[0] === "timeline" ? ids.map((id) => ({ id, version: 1, data: (etat.pages[id] as Page).blocs.find((b) => b.blockType === "timeline")!.data })) : ids.flatMap((id) => (etat.fiches[id] ? [{ entity_id: id, data: etat.fiches[id] }] : [])),
}));
vi.mock("@/src/core/schemas/blocks/statblock", () => ({ zStatblockBlockData: { safeParse: (data: unknown) => ({ data }) } }));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: async () => undefined }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s" }));
vi.mock("@/src/server/repos/sessions", () => ({ nextEventSeq: async () => 1, insertSessionEvent: async (_s: unknown, e: { payload: Record<string, unknown> }) => { etat.evenements.push(e); return { id: "e" }; } }));

import { hautFaitDUneAffaire, hautsFaitsDuCombat, hautsFaitsDuDefunt, hautsFaitsDuRepos } from "./hautsFaitsDObjet";

const objet = (made: Partial<ObjetFait> = {}, plus: Partial<InventoryItem> = {}): InventoryItem =>
  ({ id: "l1", qty: 1, equipped: true, ref: { kind: "rule", key: "longsword" }, made: { material: "iron", craft: "common", seed: 7, ...made }, ...plus }) as InventoryItem;
const sac = (...items: InventoryItem[]): InventoryBlockData => ({ __v: 1, items, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } });
const fait = (id: string, n = 0) => (etat.sacs[id] as InventoryBlockData).items[n]!.made!;
const ligne = (id: string, label: string, plus: Partial<CombatParticipantRow> = {}) => ({ id, label, entity_id: `page-${id}`, is_ally: false, ...plus }) as CombatParticipantRow;
const qui = { campaignId: "c", userId: "u", entityId: "pj" };
const combat = (lignes: CombatParticipantRow[], arme = "Épée longue de fer", plus = {}) =>
  hautsFaitsDuCombat({} as never, { ...qui, lignes, morts: new Set(lignes.map((l) => l.id)), fatals: lignes.map((l) => ({ ligneId: l.id, arme })), ...plus });

beforeEach(() => Object.assign(etat, { sacs: { pj: sac(objet()) }, pages: {}, annee: 1203, terre: undefined, evenements: [], fiches: {}, lectures: 0 }));

describe("l'arme se souvient de qui elle a tué (V4-410)", () => {
  it("tuer une créature nommée écrit le fait, donne un nom à l'arme et une page avec sa frise", async () => {
    const r = await combat([ligne("m", "Morvak")]);
    expect(fait("pj").deeds).toEqual([{ year: 1203, kind: "slew", ref: "Morvak", lived: true }]);
    expect(fait("pj").name).toBeTruthy();
    expect(r.faits[0]).toContain("a tué Morvak");
    expect(r.faits[0]).toContain(fait("pj").name!);
    expect(r.avant).toEqual([{ entity_id: "pj", inventory: sac(objet()) }]);
    const page = etat.pages[fait("pj").page!] as Page;
    expect(page.name).toBe(fait("pj").name);
    expect(page.blocs.find((b) => b.blockType === "timeline")!.data).toMatchObject({ entries: [{ title: "A tué Morvak", date: { year: 1203, precision: "year" } }] });
  });

  it("le second fait s'ajoute à la même page", async () => {
    await combat([ligne("m", "Morvak")]);
    await combat([ligne("y", "Ysolde")], `${fait("pj").name} (épée longue de fer)`);
    expect(Object.keys(etat.pages)).toHaveLength(1);
    expect((etat.pages[fait("pj").page!] as Page).blocs.find((b) => b.blockType === "timeline")!.data).toMatchObject({ entries: [{ title: "A tué Morvak" }, { title: "A tué Ysolde" }] });
  });

  it("un gobelin, un villageois sans arme, une autre arme : rien ne s'écrit", async () => {
    etat.fiches["page-v"] = { creature_type: "humanoid", challenge_rating: "0", legendary_actions: [] };
    expect(await combat([ligne("g", "Gobelin 2"), ligne("v", "Bran")])).toEqual({ faits: [], avant: [] });
    expect((await combat([ligne("m", "Morvak")], "Dague")).faits).toEqual([]);
    expect(fait("pj").deeds).toBeUndefined();
  });

  it("une créature légendaire ou à la tête d'une bande compte, même sans nom propre", async () => {
    etat.fiches["page-d"] = { creature_type: "dragon", challenge_rating: "17", legendary_actions: [{}] };
    expect((await combat([ligne("d", "Dragon rouge adulte")])).faits).toHaveLength(1);
    expect((await combat([ligne("b", "Bandit")], `${fait("pj").name} (épée longue de fer)`, { chefId: "page-b" })).faits).toHaveLength(1);
  });

  it("ce que portait la créature nommée lui survit, et son sac d'avant se rend", async () => {
    etat.sacs["page-m"] = sac(objet({ seed: 9 }));
    const r = await combat([ligne("m", "Morvak")]);
    expect(fait("page-m").deeds).toEqual([{ year: 1203, kind: "outlived", ref: "Morvak", lived: true }]);
    expect(fait("page-m").page).toBeUndefined();
    expect(r.avant.map((a) => a.entity_id)).toEqual(["pj", "page-m"]);
  });
});

describe("les autres hauts faits", () => {
  it("une affaire close se retient sur ce qu'on porte ; sans objet assemblé, rien ne se lit de plus que le sac", async () => {
    expect(await hautFaitDUneAffaire({} as never, { ...qui, titre: "Le grain volé" })).toHaveLength(1);
    expect(fait("pj").deeds![0]).toMatchObject({ kind: "foiled", ref: "Le grain volé" });
    etat.sacs.pj = sac({ id: "x", qty: 1, label: "Corde" } as InventoryItem);
    etat.lectures = 0;
    expect(await hautFaitDUneAffaire({} as never, { ...qui, titre: "Autre" })).toEqual([]);
    expect(etat.lectures).toBe(1);
  });

  it("le premier repos note l'année sans rien dire ; dix ans plus tard, l'objet s'en souvient, et le tour s'annule", async () => {
    const repos = (long = false) => hautsFaitsDuRepos({} as never, { ...qui, sac: etat.sacs.pj as InventoryBlockData, long });
    expect(await repos()).toEqual([]);
    expect(fait("pj").since).toBe(1203);
    expect(etat.evenements).toEqual([]);
    etat.annee = 1213;
    expect(await repos()).toHaveLength(1);
    expect(fait("pj").deeds![0]).toMatchObject({ kind: "carried", ref: "10" });
    expect(etat.evenements[0]!.payload.others_inventory_before).toMatchObject([{ entity_id: "pj" }]);
    expect(await repos()).toEqual([]);
  });

  it("une longue nuit sur une terre marquée compte une fois par lieu ; un repos court, jamais", async () => {
    etat.terre = { sacred: false, since: 800 };
    const repos = (long: boolean) => hautsFaitsDuRepos({} as never, { ...qui, sac: etat.sacs.pj as InventoryBlockData, long });
    expect(await repos(false)).toEqual([]);
    expect((await repos(true))[0]).toContain("terre maudite : Orsenne");
    expect(await repos(true)).toEqual([]);
  });

  it("le sac du personnage mort garde qui l'a porté ; qui le reprend lui donne une page en se reposant", async () => {
    await hautsFaitsDuDefunt({} as never, { ...qui, nom: "Aube" });
    expect(fait("pj").deeds![0]).toMatchObject({ kind: "outlived", ref: "Aube" });
    expect(etat.pages).toEqual({});
    etat.sacs.heritier = etat.sacs.pj;
    await hautsFaitsDuRepos({} as never, { ...qui, entityId: "heritier", sac: etat.sacs.heritier as InventoryBlockData, long: false });
    expect(Object.keys(etat.pages)).toHaveLength(1);
    expect(fait("heritier").page).toBeTruthy();
  });

  it("ce qu'on n'a pas lu n'est pas sur la page", async () => {
    etat.sacs.pj = sac(objet({ origin: "town:v@900", name: "Ancien", deeds: [{ year: 950, kind: "borne", ref: "Reine Ode" }] }));
    await combat([ligne("m", "Morvak")]);
    expect(JSON.stringify(etat.pages)).toContain("Morvak");
    expect(JSON.stringify(etat.pages)).not.toMatch(/Ancien|Ode/);
  });
});
