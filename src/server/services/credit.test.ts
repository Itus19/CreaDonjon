import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { MORES_AXES } from "@/src/core/worldgen/moeurs";
import { NOUVELLES_VALEURS, type Valeur } from "@/src/core/worldgen/valeurs";
import type { Database } from "@/src/types/database";

/** V4-335 — la base est simulée : la bourse, le sac, les présents et ce qu'ils pensent du personnage. */
const base = { bourse: 0, sac: [] as InventoryItem[], amitie: 0, souvenirs: [] as string[], faits: [] as string[], scene: null as SceneState | null, refuse: false };
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) => ids.map((id) => ({ entity_id: id, data: { routine: "journalier" } })) }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id === "mira" ? "Mira" : `Nom de ${id}` })) }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => [{ source_entity_id: "mira", axes: { friendship_hostility: base.amitie } }] }));
vi.mock("@/src/server/services/characterActions", () => ({ itemLabel: (i: object) => ("ref" in i ? "Épée longue" : "") }));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: async (_s: unknown, _o: unknown, f: { kind: string }[]) => (base.faits.push(...f.map((x) => x.kind)), f.length) }));
vi.mock("@/src/server/services/inventoryActions", () => ({
  modifierLeSac: async (_s: unknown, p: { changer: (i: { items: InventoryItem[] }) => { items: InventoryItem[] } }) => ((base.sac = p.changer({ items: base.sac }).items), {}),
  rangerUneLigne: async (_s: unknown, p: { ligne: InventoryItem }) => (base.sac.push(p.ligne), {}),
}));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => base.bourse, bouger: async (_s: unknown, _p: unknown, cp: number) => cp === 0 || (!base.refuse && ((base.bourse += cp), true)) }));
vi.mock("@/src/server/services/psyche", () => ({ addAttitudeEvent: async (_s: unknown, p: { sourceEntityId: string }) => (base.souvenirs.push(p.sourceEntityId), { ok: true }) }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));

const { lireCeQueTuDois, repondreAuCredit, vivreSesPrets } = await import("./credit");
const client = {} as SupabaseClient<Database>;

const ville = (v: Partial<Record<Valeur, number>>, labour = true) =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "modeste", biome: "grassland",
    history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map((k) => Math.round((v[k] ?? 0) * 10)), values: NOUVELLES_VALEURS.map((k) => Math.round((v[k] ?? 0) * 10)), traces: [], ...(labour ? { labour: [{ sector: "land", owner: "house", bond: "wage", wage_setter: "custom", entry: "open" }] } : {}) },
  });
const OUVERTE = ville({ commerce: 1, piety: -0.5, mutual_aid: -0.5 });
const DEFENDUE = ville({ piety: 1, mutual_aid: 1, commerce: -1 });
const scene = (settlement: ReturnType<typeof ville>, plus: object = {}): SceneState =>
  ({
    ...emptyScene("place", { day: 100, hour: 8, minute: 0 }),
    present: [{ entityId: "mira", zone: "near" }],
    life: { locationId: "place", cityId: "cite", placeType: "market", settlement, workers: [], agenda: [], regime: null, computed: [], news: [] },
    ...plus,
  }) as unknown as SceneState;
const EPEE = { id: "e", ref: { kind: "rule", key: "longsword" }, qty: 1, equipped: true } as unknown as InventoryItem;
const qui = { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Ilan", callerId: "u", sessionEventId: "ev" };
const dire = (s: SceneState, texte: string) => repondreAuCredit(client, { ...qui, scene: s, texte, fiche: { inventoryData: { items: base.sac } as never, costByKey: { longsword: { quantity: 15, unit: "gp" } } as never, ruleNameByKey: {} } });
const sac = () => ({ inventoryData: { items: base.sac } as never, costByKey: { longsword: { quantity: 15, unit: "gp" }, mule: { quantity: 8, unit: "gp" } } as never, ruleNameByKey: {} });
const auJour = (s: SceneState, jour: number, plus: object = {}) => vivreSesPrets(client, { ...qui, fiche: sac(), scene: { ...s, time: { ...s.time, day: jour }, ...plus } });

beforeEach(() => void Object.assign(base, { bourse: 0, sac: [{ ...EPEE }], amitie: 0, souvenirs: [], faits: [], scene: null, refuse: false }));

describe("emprunter en jeu (V4-335)", () => {
  it("le prix est dit avant ; l'épée part en gage, l'argent vient, et tout revient quand il rend", async () => {
    const s = scene(OUVERTE);
    expect((await dire(s, "Qui prête de l'argent, ici ?")).faits[0]).toContain("20 % par an");
    const r = await dire(s, "Je laisse mon épée longue en gage chez un marchand.");
    expect(base).toMatchObject({ bourse: 750, sac: [] });
    expect(r.faits[0]).toContain("contre son gage : Épée longue");
    expect(zSceneState.shape.credits.parse(r.scene.credits)).toEqual(r.scene.credits);
    base.bourse = 5_000;
    const rendu = await dire(r.scene, "Je rembourse ce que je dois.");
    expect(base.sac).toMatchObject([{ id: "e", equipped: false }]);
    expect(rendu.scene.credits!.pj!.prets).toEqual([]);
    expect(rendu.faits[0]).toContain("reprend son gage");
  });

  it("V5-65 : dans la rue, on prête aux mêmes conditions que sur le marché", async () => {
    const marche = scene(OUVERTE);
    const rue = scene(OUVERTE, { life: { ...marche.life!, placeType: "street" } });
    const offre = (await dire(marche, "Qui prête de l'argent, ici ?")).faits;
    expect(offre[0]).toContain("20 % par an");
    expect((await dire(rue, "Qui prête de l'argent, ici ?")).faits).toEqual(offre);
  });

  it("si la bourse ne bouge pas, le gage revient et rien n'est dû", async () => {
    base.refuse = true;
    const s = scene(OUVERTE);
    expect(await dire(s, "Je laisse mon épée longue en gage.")).toEqual({ scene: s, faits: [] });
    expect(base.sac).toHaveLength(1);
  });

  it("là où l'usure est défendue, rien d'autre que le prêt caché, dit à qui le cherche", async () => {
    const s = scene(DEFENDUE);
    const grandJour = (await dire(s, "Qui prête de l'argent, ici ?")).faits[0]!;
    expect(grandJour).toContain("puni");
    expect(grandJour).not.toMatch(/%|se cache/);
    expect((await dire(s, "J'emprunte 10 po.")).faits[0]).not.toMatch(/%|se cache/);
    expect(base.bourse).toBe(0);
    const cache = await dire(s, "J'emprunte 10 po en cachette.");
    expect(base.bourse).toBe(1_000);
    expect(cache.scene.credits!.pj!.prets[0]).toMatchObject({ cache: true, resteCp: 1_125 });
  });

  it("une amie répond de lui ; il ne rend pas, elle paie, et lui en veut", async () => {
    const s = scene(OUVERTE);
    expect((await dire(s, "J'emprunte 10 po, Mira se porte garante.")).faits[0]).toContain("ne connaît pas assez");
    base.amitie = 90;
    const r = await dire(s, "J'emprunte 10 po, Mira se porte garante.");
    expect(r.faits[0]).toContain("Mira répond pour lui");
    base.bourse = 0;
    const apres = await auJour(r.scene, 190);
    expect(base.souvenirs).toEqual(["mira"]);
    expect(apres.scene.credits!.pj!.prets).toMatchObject([{ avec: { nom: "Mira" }, resteCp: 1_050 }]);
  });

  it("sur la parole des siens : saisi, puis cherché, et la ville s'en souvient", async () => {
    const s = scene(OUVERTE, { maisons: { pj: { toits: [{ cityId: "cite" }] } } });
    const r = await dire(s, "J'emprunte 10 po à ma famille.");
    base.bourse = 100;
    const apres = await auJour(r.scene, 190);
    expect(base).toMatchObject({ bourse: 0, faits: ["escroquerie"] });
    expect(apres.scene.credits!.pj).toMatchObject({ marques: ["cite"], prets: [{ resteCp: 900, enFuite: true }] });
    base.scene = apres.scene;
    const carte = await lireCeQueTuDois(client, { campaignId: "c", userId: "u" });
    expect(carte[0]).toMatchObject({ ville: "Nom de cite", gestes: [{ cle: "rendre" }] });
    expect(carte[0]!.texte).toContain("l'on te cherche");
  });
});

describe("la saisie (V4-335)", () => {
  it("sans assez d'argent, on prend sa mule ; ce qu'elle rapporte en plus lui reste", async () => {
    const r = await dire(scene(OUVERTE, { maisons: { pj: { toits: [{ cityId: "cite" }] } } }), "J'emprunte 3 po à ma famille.");
    base.bourse = 0;
    base.sac = [{ ...EPEE }, { id: "m", ref: { kind: "rule", key: "mule" }, qty: 1 } as unknown as InventoryItem];
    const apres = await auJour(r.scene, 190);
    expect(base).toMatchObject({ bourse: 100, sac: [{ id: "e" }] });
    expect(apres.faits[0]).toContain("on lui prend et on vend");
    expect(apres.scene.credits!.pj).toMatchObject({ prets: [], marques: [] });
  });
  it("sans bête, on prend son bien et on le vend de force ; il n'y loge plus (V4-294)", async () => {
    const r = await dire(scene(OUVERTE, { maisons: { pj: { toits: [{ cityId: "cite" }] } } }), "J'emprunte 3 po à ma famille.");
    base.bourse = 0;
    const maison = { fonction: { id: "owner:m", genre: "owner", objet: "house", nom: "La maison", cityId: "cite", quartier: "slum", gens: 0, decisions: { use: "live" } }, depuis: 0, aCompter: 1, duCp: 0, coffreCp: 0 };
    const logis = { cityId: "cite", toit: "own", quartier: "slum", parMoisCp: 0, prochaine: 1, impayes: 0, arriereCp: 0 };
    const riche = zSettlementBlockData.parse({ ...OUVERTE, history_present: { ...OUVERTE.history_present, services: { wealth: 1, food: 1, labour: 1, skilled: 1 } } });
    const apres = await auJour({ ...r.scene, life: { ...r.scene.life!, settlement: riche } }, 190, { fonctions: { pj: [maison] }, logis: { pj: logis } });
    expect(apres.faits[0]).toContain("la maison dans les bas quartiers");
    expect(base.bourse).toBeGreaterThan(0);
    expect(apres.scene.fonctions!.pj).toEqual([]);
    expect(apres.scene.logis!.pj!.toit).toBe("street");
    expect(apres.scene.credits!.pj).toMatchObject({ prets: [], marques: [] });
  });
});

describe("prêter, et les bords (V4-335)", () => {
  it("il prête à Mira, qui rend selon ce qu'elle a ; une corde prêtée ne regarde pas le moteur", async () => {
    base.bourse = 2_000;
    const s = scene(OUVERTE);
    expect((await dire(s, "Je prête ma corde à Mira.")).faits).toEqual([]);
    const r = await dire(s, "Je prête 5 po à Mira.");
    if (r.faits[0]!.includes("décline")) return expect(base.bourse).toBe(2_000);
    expect(base.bourse).toBe(1_500);
    const apres = await auJour(r.scene, 190);
    expect(apres.faits.length).toBeGreaterThan(0);
    expect(base.bourse).toBeGreaterThanOrEqual(1_500);
  });

  it("un monde simple n'offre aucun prêt, et l'ardoise d'avant se lit toujours", async () => {
    const s = scene(ville({}, false), { tabs: [{ locationId: "taverne", label: "Bière", priceCp: 4, creditor: "Mabelle" }, { locationId: "taverne", label: "Ragoût", priceCp: 6, creditor: "Mabelle" }] });
    expect(await dire(s, "J'emprunte 10 po.")).toEqual({ scene: s, faits: [] });
    expect(await auJour(s, 101)).toMatchObject({ faits: [] });
    base.scene = s;
    expect(await lireCeQueTuDois(client, { campaignId: "c", userId: "u" })).toEqual([{ ville: "Nom de taverne", texte: "Une ardoise de 1 pa, due à Mabelle, sur parole.", gestes: [] }]);
  });
});
