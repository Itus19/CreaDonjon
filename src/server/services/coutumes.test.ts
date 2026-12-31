import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import { amitieDansLaScene, secretDesCoutumes } from "@/src/core/rules/sceneLife";
import { tenueDuPersonnage } from "@/src/core/rules/tenue";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import type { Cran, Pratique } from "@/src/core/worldgen/coutumes";
import { MORES_AXES } from "@/src/core/worldgen/moeurs";
import { NOUVELLES_VALEURS, type Valeur } from "@/src/core/worldgen/valeurs";
import type { Database } from "@/src/types/database";

/** V4-271 — la base est simulée : le sac, l'âge de la fiche, les facettes, les hauts faits et les ressentis. */
const base = { sac: [] as InventoryItem[], age: 30, amitie: 0, mature: true, facettes: new Set<string>(), faits: [] as { kind: string; phrase?: string }[], ressentis: [] as number[], calendriers: 0, scene: null as SceneState | null };
vi.mock("server-only", () => ({}));
vi.mock("@/src/core/genealogy/lifeDates", () => ({ ageFromCharacter: () => base.age }));
vi.mock("@/src/core/campaigns/tableSettings", () => ({ parseTableSettings: () => ({ recit: { scenes_intimes: base.mature } }) }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => ({}) }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: "Mira" })) }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => [{ source_entity_id: "mira", axes: { friendship_hostility: base.amitie } }] }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ revealFacets: async (_s: unknown, p: { facets: string[] }) => ({ revealed: p.facets.filter((f) => !base.facettes.has(f) && base.facettes.add(f)) }) }));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: async (_s: unknown, _o: unknown, f: { kind: string; phrase?: string }[]) => (base.faits.push(...f), f.length) }));
vi.mock("@/src/server/services/inventoryActions", () => ({
  modifierLeSac: async (_s: unknown, p: { changer: (i: { items: InventoryItem[] }) => { items: InventoryItem[] } }) => ((base.sac = p.changer({ items: base.sac }).items), {}),
  rangerUneLigne: async (_s: unknown, p: { ligne: InventoryItem }) => (base.sac.push(p.ligne), {}),
  readInventorySnapshot: async () => ({ items: base.sac, currency: {} }),
}));
vi.mock("@/src/server/services/justice", async () => {
  const { loiDeLaVille } = await import("@/src/core/worldgen/loi");
  return { prisDansLOmbre: async (_s: unknown, p: { scene: SceneState; delit: "indecency" }) => ({ scene: { ...p.scene, justice: { cite: p.delit } }, poursuivi: loiDeLaVille(p.scene.life!.settlement).peines[p.delit] !== "tolerated" }) };
});
vi.mock("@/src/server/services/psyche", () => ({ addAttitudeEvent: async (_s: unknown, p: { deltas: { friendship_hostility: number } }) => (base.ressentis.push(p.deltas.friendship_hostility), { ok: true }) }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));
vi.mock("@/src/server/services/worlds", () => ({
  getCalendar: async () => (base.calendriers++, { months: Array.from({ length: 12 }, (_, i) => ({ name: `M${i}`, days: 30 })), weekdays: [], weekdayEpoch: 0, coldestMonth: 1, currentDate: { year: 10, month: 1, day: 1, precision: "day", end: null, label: null } }),
}));

const { lireTaTenue, vivreLesCoutumes } = await import("./coutumes");
const client = {} as SupabaseClient<Database>;

const ville = (v: Partial<Record<Valeur, number>>, crans: Partial<Record<Pratique, Cran>> = {}, vivantes = true) =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "modeste", biome: "grassland", climate: { mean_temp_c: 22 }, customs: { crans },
    history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map((k) => Math.round((v[k] ?? 0) * 10)), values: NOUVELLES_VALEURS.map((k) => Math.round((v[k] ?? 0) * 10)), intimates: [0, 0, 0, 0], ...(vivantes ? { customs: 1 } : {}) },
  });
const PUDIQUE = ville({ modesty: -0.9, decorum: 0.7, purity: 0.5, piety: 0.6 });
const NATURISTE = ville({ modesty: 0.9, decorum: -0.6, purity: -0.3 });
const scene = (settlement: ReturnType<typeof ville>, plus: object = {}): SceneState =>
  ({ ...emptyScene("place", { day: 100, hour: 8, minute: 0 }), present: [{ entityId: "mira", zone: "near" }], life: { locationId: "place", cityId: "cite", placeType: "market", settlement, workers: [], agenda: [], regime: null, computed: [], news: [] }, ...plus }) as unknown as SceneState;
const tour = (s: SceneState, texte = "Je regarde autour de moi.", plus: object = {}) =>
  vivreLesCoutumes(client, { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Ilan", callerId: "u", sessionEventId: "ev", scene: s, texte, fiche: { inventoryData: { items: base.sac } as never, ruleNameByKey: {}, characterData: {} as never }, sort: null, echange: null, victimes: [], defaut: false, ...plus });
const plusTard = (s: SceneState, heures: number): SceneState => ({ ...s, time: { ...s.time, day: s.time.day + Math.floor((s.time.hour + heures) / 24), hour: (s.time.hour + heures) % 24 } });

beforeEach(() => void Object.assign(base, { sac: [{ id: "h", ref: { kind: "rule", key: "clothes-travelers" }, qty: 1, equipped: true }, { id: "e", ref: { kind: "rule", key: "longsword" }, qty: 1 }], age: 30, amitie: 0, mature: true, facettes: new Set(), faits: [], ressentis: [], calendriers: 0, scene: null }));

describe("la tenue devant l'usage (V4-271)", () => {
  it("hors du réglage vivant, rien ne se lit ni ne se dit", async () => {
    const s = scene(ville({ modesty: 0.9 }, {}, false));
    expect(await tour(s, "Je retire mes vêtements.")).toEqual({ scene: s, faits: [] });
    expect(base.calendriers).toBe(0);
    expect(secretDesCoutumes(s, true)).toEqual([]);
  });

  it("dans un pays naturiste, on remarque son habit ; dans un pays pudique, sa nudité le mène devant la garde", async () => {
    const a = await tour(scene(NATURISTE));
    expect(a.faits.join(" ")).toContain("sans vêtement");
    expect(a.faits.join(" ")).toContain("Ilan garde ses habits là où personne n'en porte");
    expect(a.scene.justice).toBeUndefined();
    expect(zSceneState.shape.coutumes.parse(a.scene.coutumes)).toEqual(a.scene.coutumes);

    const b = await tour(scene(PUDIQUE), "Je retire mes vêtements.");
    expect(tenueDuPersonnage(base.sac).corps).toBe("nude");
    expect(b.faits.at(-1)).toContain("on le prévient que la loi d'ici le punit");
    const c = await tour(plusTard(b.scene, 1));
    expect(c.faits.at(-1)).toContain("va chercher la garde");
    expect(c.scene.justice).toEqual({ cite: "indecency" });
    expect(base.faits).toMatchObject([{ kind: "profanation" }]);
    expect(base.facettes.has("custom:public_nudity")).toBe(true);
    // Le froid pèse sur le premier abord, puis passe.
    const avant = amitieDansLaScene(scene(PUDIQUE), "mira", 0)!;
    expect(amitieDansLaScene(c.scene, "mira", 0)).toBeLessThan(avant);
    expect(amitieDansLaScene(plusTard(c.scene, 24 * 8), "mira", 0)).toBe(avant);
  });

  it("le réglage coupé dit les mêmes faits sobrement ; une fiche sans âge d'adulte ne se dévêt pas", async () => {
    base.mature = false;
    const a = await tour(scene(NATURISTE));
    expect(a.faits.length).toBeGreaterThan(1);
    expect(a.faits.join(" ")).not.toMatch(/vêtement|\bnus?\b|corps/);
    base.age = 15;
    const b = await tour(scene(PUDIQUE), "Je me déshabille.");
    expect(b.faits[0]).toContain("garde ses vêtements");
    expect(tenueDuPersonnage(base.sac).corps).toBe("covered");
  });

  it("le lendemain on ne redit pas la tenue des gens, et le même tour ne relève qu'une chose", async () => {
    const s = scene(ville({}, { bare_head: "shunned", bear_arms: "frowned" }));
    base.sac[1]!.equipped = true;
    const a = await tour(s);
    expect(a.faits.filter((f) => f.startsWith("Ilan"))).toEqual([expect.stringContaining("va tête nue : c'est un scandale")]);
    const b = await tour(a.scene);
    expect(b.faits).toEqual([expect.stringContaining("porte une arme")]);
    expect((await tour(b.scene)).faits).toEqual([]);
  });
});

describe("demander, être reçu, trahir", () => {
  it("la première demande donne les coutumes marquantes, la seconde le reste et les fêtes", async () => {
    const s = scene(PUDIQUE);
    const a = await tour(s, "Quelles sont les coutumes d'ici ?");
    expect(a.faits.at(-1)).toContain("On explique au personnage les coutumes d'ici.");
    const b = await tour(a.scene, "Quelles sont les coutumes d'ici ?");
    expect(b.faits.at(-1)).toContain("Les fêtes à venir");
    expect(base.facettes.has("custom:feasts")).toBe(true);
  });

  it("là où l'on ne refuse pas le toit, on l'offre une fois ; l'accepter lie, et le trahir coûte cher", async () => {
    const s = scene(ville({}, { refuse_shelter: "unthinkable", harm_guest: "unthinkable" }));
    const a = await tour(s);
    expect(a.faits.join(" ")).toContain("Mira offre l'hospitalité");
    base.scene = a.scene;
    expect((await lireTaTenue(client, { campaignId: "c", userId: "u" }))[0]!.gestes.map((g) => g.cle)).toEqual(["accept_rite", "decline_rite"]);
    const b = await tour(a.scene, "J'accepte l'hospitalité.");
    expect(b.scene.coutumes!.pj).toMatchObject({ hotes: [{ entityId: "mira" }] });
    expect(amitieDansLaScene(b.scene, "mira", -60)).toBe(20);
    const c = await tour(b.scene, "Je lui vole sa bourse.", { victimes: [{ id: "mira", kind: "vol" }] });
    expect(c.scene.coutumes!.pj!.hotes).toEqual([]);
    expect(c.faits.join(" ")).toContain("le lien d'hôte est rompu");
    expect(c.scene.justice).toEqual({ cite: "breach_of_hospitality" });
    expect(base.ressentis).toEqual([15, -40]);
  });

  it("ailleurs on ne reçoit que ses amis, et décliner se remarque là où l'on y tient", async () => {
    const s = scene(ville({}, { refuse_shelter: "accepted", refuse_shared_meal: "shunned" }));
    expect((await tour(s, "Je demande l'hospitalité.")).faits.join(" ")).toContain("ne reçoit pas");
    base.amitie = 60;
    const a = await tour(s, "Je demande l'hospitalité.");
    const b = await tour(a.scene, "Je décline l'hospitalité.");
    expect(b.faits.join(" ")).toContain("refuse le repas");
  });
});
