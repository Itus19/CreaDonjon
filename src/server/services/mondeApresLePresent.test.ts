import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { yearLength } from "@/src/core/calendar/sortKey";
import type { PcDeedRow } from "@/src/server/repos/pcDeeds";
import { applyRegimeEffect, initialRegime, suivreLHistoire, type RegimeBlockData } from "@/src/core/worldgen/regime";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import type { FaitQuiPese } from "@/src/core/worldgen/history/sim/faits";
import { emptyScene } from "@/src/core/rules/scene";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { simulateHistory } from "@/src/core/worldgen/history/simulate";
import { compresserInstantane, decompresserInstantane, depuisInstantane, zInstantaneGarde } from "@/src/core/worldgen/history/sim/instantane";
import { houseTitle } from "@/src/core/worldgen/history/timeline";
import { blocHistoire } from "@/src/core/worldgen/history/histoire";
import { rangerLeMonde } from "@/src/core/worldgen/rangementDuMonde";

/**
 * V3.2-196 (PR 3) — l'année de jeu qui passe. La base est simulée en mémoire,
 * avec la version de chaque bloc : une écriture qui part d'une version
 * périmée est refusée, comme `updateBlockContent` le fait.
 */

const chronique = simulateHistory(MONDE_ESSAI, { years: 300, instantane: true });
const simulation = await compresserInstantane(chronique.instantane!);
const calendrier = { ...DEFAULT_CALENDAR, currentDate: { year: 354, month: null, day: null, precision: "year" as const, end: null, label: null } };
const AN = yearLength(calendrier) || 365;

interface Bloc {
  id: string;
  entity_id: string;
  block_type: string;
  version: number;
  display: unknown;
  visibility_level: string;
  visibility_scope_id: null;
  data: unknown;
}
const base = new Map<string, Bloc>();
const ecritures: string[] = [];
/** Les lectures rendent une copie : deux appels qui lisent avant d'écrire voient la même version. */
const lire = (id: string) => structuredClone(base.get(id)!);

function remplir() {
  base.clear();
  const bloc = (id: string, entity_id: string, block_type: string, data: unknown, label = ""): Bloc => ({ id, entity_id, block_type, version: 1, display: { label }, visibility_level: "gm", visibility_scope_id: null, data });
  // V4-285 : un monde rangé en trois blocs (la carte, ses pages, sa saison).
  const range = rangerLeMonde({ __v: 1, world: MONDE_ESSAI, places: [{ siteId: "v-hornver", entity: { kind: "entity", id: "page-hornver" } }, { siteId: "v-berton", entity: { kind: "entity", id: "page-berton" } }], factions: [{ stateId: "s-grania", entity: { kind: "entity", id: "page-grania" } }, { stateId: "s-vriia", entity: { kind: "entity", id: "page-vriia" } }], history: chronique.summary, simulation });
  base.set("gen", bloc("gen", "frise", "generated_world", range.carte));
  base.set("pages", bloc("pages", "frise", "world_pages", range.pages));
  base.set("saison", bloc("saison", "frise", "world_season", range.saison));
  base.set("bloc-frise", bloc("bloc-frise", "frise", "timeline", { __v: 1, entries: [], groupBy: "none" }));
  base.set("ville-hornver", bloc("ville-hornver", "page-hornver", "settlement", MONDE_ESSAI.sites[0]!.settlement));
  for (const page of ["grania", "vriia", "berton"]) base.set(`histoire-${page}`, bloc(`histoire-${page}`, `page-${page}`, "text", blocHistoire([{ year: 54, text: "Naissance." }]), "Histoire"));
}

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/permissions", () => ({ canUserEditEntityById: async () => true }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => calendrier }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 7 }));
const noms: Record<string, string> = { "p-reine": "Isane Calmont", "p-general": "Orm" };
vi.mock("@/src/server/repos/entities", () => ({
  listEntitiesByKinds: async () => [{ id: "frise" }],
  listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.flatMap((id) => (noms[id] ? [{ id, name: noms[id] }] : [])),
}));
const hauts: PcDeedRow[] = [];
vi.mock("@/src/server/repos/pcDeeds", () => ({ listPcDeedsSince: async (_s: unknown, p: { fromHour: number }) => hauts.filter((h) => h.occurredHour >= p.fromHour) }));
vi.mock("@/src/server/services/afflictionsEnBase", () => ({ effetsDesPorteurs: async () => [] }));
/** Les liens de la partie : `[source, type, cible]`. */
const liens: [string, string, string][] = [];
const enLigne = (ls: typeof liens) => ls.map(([source_entity_id, relation_type, target_entity_id]) => ({ source_entity_id, relation_type, target_entity_id }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => [...base.keys()].map(lire).filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type)),
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[], type: string) => [...base.keys()].map(lire).filter((b) => ids.includes(b.entity_id) && b.block_type === type),
}));
vi.mock("@/src/server/repos/relations", () => ({
  listRelationsOfTypeFromSources: async () => [],
  listRelationsOfTypesToTargets: async (_s: unknown, p: { relationTypes: string[]; targetIds: string[] }) => enLigne(liens.filter((l) => p.relationTypes.includes(l[1]) && p.targetIds.includes(l[2]))),
  listRelationsOfTypesFromSources: async (_s: unknown, p: { relationTypes: string[]; sourceIds: string[] }) => enLigne(liens.filter((l) => p.relationTypes.includes(l[1]) && p.sourceIds.includes(l[0]))),
  listNotablePostsOf: async () => [],
}));
vi.mock("@/src/server/services/relations", () => ({ addRelation: async () => ({ ok: true }), removeRelation: async () => undefined }));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { id: string; expectedVersion: number; data: unknown }) => {
    const bloc = base.get(p.id)!;
    if (bloc.version !== p.expectedVersion) return { ok: false, reason: "conflict" };
    base.set(p.id, { ...bloc, version: bloc.version + 1, data: p.data });
    ecritures.push(p.id);
    return { ok: true };
  },
}));

const { faireVivreLAnneeDeJeu } = await import("./mondeApresLePresent");
const supabase = {} as SupabaseClient<Database>;
const scene = (day: number) => emptyScene("page-hornver", { day, hour: 9, minute: 0 });
const derniereAnnee = () => zInstantaneGarde.parse((base.get("saison")!.data as { simulation: unknown }).simulation).derniereAnnee;
const tick = (jourAvant: number, jour: number) => faireVivreLAnneeDeJeu(supabase, { campaignId: "c", worldId: "w", userId: "u", jourAvant, scene: scene(jour) });

beforeEach(() => {
  ecritures.length = 0;
  hauts.length = 0;
  liens.length = 0;
  remplir();
});

describe("faireVivreLAnneeDeJeu (V3.2-196)", () => {
  it("franchir une année de jeu fait passer un an au monde : l'année qui vient de finir", async () => {
    expect(derniereAnnee()).toBe(353);
    const r = await tick(AN, AN + 1);
    expect(r.passees).toBe(1);
    expect(derniereAnnee()).toBe(354);
    // V4-285 : la saison d'abord (son instantané dit l'année vécue), puis la carte ; les pages ne bougent pas.
    expect(ecritures.slice(0, 2)).toEqual(["saison", "gen"]);
    const etat = await decompresserInstantane(zInstantaneGarde.parse((base.get("saison")!.data as { simulation: unknown }).simulation));
    expect(etat.etat.year).toBe(355);
    // Le résumé suit : son présent est celui de l'année nouvelle.
    expect((base.get("saison")!.data as { present: unknown }).present).toBeDefined();
    expect((base.get("gen")!.data as { history: { present?: unknown } }).history.present).toBeUndefined();
  });

  it("une seule fois : la même année refranchie (un double envoi) ne fait rien", async () => {
    await tick(AN, AN + 1);
    ecritures.length = 0;
    const r = await tick(AN, AN + 2);
    expect(r.passees).toBe(0);
    expect(ecritures).toEqual([]);
    expect(derniereAnnee()).toBe(354);
  });

  it("une seule fois : deux onglets qui lisent en même temps ne font passer qu'un an", async () => {
    const [a, b] = await Promise.all([tick(AN, AN + 1), tick(AN, AN + 1)]);
    expect([a.passees, b.passees].sort()).toEqual([0, 1]);
    expect(derniereAnnee()).toBe(354);
    expect(ecritures.filter((e) => e === "saison")).toHaveLength(1);
    expect(ecritures.filter((e) => e === "gen")).toHaveLength(1);
  });

  it("un jour dans la même année ne lit que le calendrier et ne fait rien", async () => {
    const r = await tick(3, 4);
    expect(r.passees).toBe(0);
    expect(ecritures).toEqual([]);
    expect(derniereAnnee()).toBe(353);
  });

  it("des années manquées se rattrapent au changement d'année suivant", async () => {
    const r = await tick(2 * AN, 2 * AN + 1);
    expect(r.passees).toBe(2);
    expect(derniereAnnee()).toBe(355);
  });

  it("un monde sans état gardé ne bouge pas en cours de partie", async () => {
    const g = base.get("saison")!;
    const data = { ...(g.data as Record<string, unknown>) };
    delete data.simulation;
    base.set("saison", { ...g, data });
    const r = await tick(AN, AN + 1);
    expect(r.passees).toBe(0);
    expect(ecritures).toEqual([]);
  });

  it("V5-14 : une ville retirée par le MJ est une ruine pour l'histoire dès le passage d'année, et une ville ajoutée ne la dérange pas", async () => {
    const commun = { palier: "monde", jour: 3, annee: 354 };
    const neuve = { ...MONDE_ESSAI.sites[3]!, id: "aj-neuve", name: "Valneuve" };
    const edits = [
      { ...commun, id: "neuve", op: "ville-ajouter", cible: { x: 1, y: 1 }, valeur: { site: neuve } },
      { ...commun, id: "retire", op: "ville-retirer", cible: { siteId: "v-berton" }, valeur: {} },
    ];
    base.set("retouches", { ...base.get("pages")!, id: "retouches", block_type: "map_edits", data: { __v: 1, tirage: 1, edits } });
    expect((await tick(AN, AN + 1)).passees).toBe(1);
    const { present } = base.get("saison")!.data as { present: object };
    const { world } = base.get("gen")!.data as { world: { sites: { id: string; settlement: { population: number } }[] } };
    // Le tirage garde sa ville : c'est l'histoire qui la dit morte, et personne ne vient la repeupler.
    expect(world.sites.find((x) => x.id === "v-berton")!.settlement.population).toBe(0);
    expect(JSON.stringify(base.get("bloc-frise")!.data)).toContain("history:ruin:354:v-berton");
    expect(JSON.stringify([present, world])).not.toContain("aj-neuve");
  });

  it("la page d'une ville déjà née prend sa population nouvelle, et la section « Histoire » d'une page citée s'allonge", async () => {
    let vu = false;
    for (let k = 1; k <= 30 && !vu; k++) {
      await tick(k * AN, k * AN + 1);
      vu = ["grania", "vriia", "berton"].some((page) => (base.get(`histoire-${page}`)!.data as { segments: unknown[] }).segments.length > 1);
    }
    expect(vu).toBe(true);
    const ville = base.get("ville-hornver")!.data as { population: number };
    expect(ville.population).not.toBe(MONDE_ESSAI.sites[0]!.settlement.population);
  });
});

const { zGouvernement } = await import("@/src/core/fonctions/gouvernement");
describe("ce qui s'est passé en jeu pèse sur le monde (V4-220)", () => {
  const etatDuMonde = async () => depuisInstantane(await decompresserInstantane(zInstantaneGarde.parse((base.get("saison")!.data as { simulation: unknown }).simulation)));
  const passer = (faitsQuiPesent?: FaitQuiPese[]) => faireVivreLAnneeDeJeu(supabase, { campaignId: "c", worldId: "w", userId: "u", jourAvant: AN, scene: { ...scene(AN + 1), ...(faitsQuiPesent ? { faitsQuiPesent } : {}) } });
  const coup = (extra: Partial<PcDeedRow>): PcDeedRow => ({ id: "h1", kind: "meurtre", gravity: "marquant", placeEntityId: "page-hornver", occurredHour: 100 * 24, witnessIds: [], anonymousWitnesses: 12, victimEntityId: "p-reine", factionEntityId: null, named: true, isTrue: true, summary: "Ysolde a tué Isane Calmont.", origin: "engine", sourceEventId: null, ...extra });
  const frise = () => (base.get("bloc-frise")!.data as { entries: { id: string; title: string; date: { year: number } }[] }).entries;
  const richesse = async () => {
    const e = await etatDuMonde();
    return e.economie.richesse[e.sites.findIndex((s) => s.id === "v-hornver")]!;
  };

  it("la reine tuée par le personnage : une succession cette année-là, dans la simulation et dans la frise", async () => {
    liens.push(["p-reine", "leads", "page-grania"]);
    hauts.push(coup({}));
    base.set("bloc-frise", { ...base.get("bloc-frise")!, data: { __v: 1, groupBy: "none", entries: [{ id: "history:house:calmont:s-grania", date: { year: 60, month: null, day: null, precision: "year", end: null, label: null }, kind: "founding", title: houseTitle("Calmont"), summary: "", visibility: { level: "gm", scopeId: null } }] } });
    const avant = await etatDuMonde();
    const r = await passer();
    const apres = await etatDuMonde();
    const regne = (e: typeof avant) => e.states.find((s) => s.id === "s-grania")!.reignOrdinal;
    expect(regne(apres)).toBe(regne(avant) + 1);
    expect(r.successions.filter((s) => s.stateId === "s-grania")).toHaveLength(1);
    expect(frise().some((e) => e.title === "Ysolde a tué Isane Calmont" && e.date.year === 354)).toBe(true);
  });

  it("épargnée ensuite, elle vit : rien ne change dans le règne", async () => {
    liens.push(["p-reine", "leads", "page-grania"]);
    await passer();
    const sans = (await etatDuMonde()).states;
    remplir();
    hauts.push(coup({}), coup({ id: "h2", kind: "clemence", gravity: "notable", occurredHour: 100 * 24 + 1 }));
    await passer();
    expect((await etatDuMonde()).states).toEqual(sans);
  });

  it("un général mort de sa belle mort ébranle son État, un peu", async () => {
    liens.push(["p-general", "serves", "page-grania"]);
    await passer();
    const sans = (await etatDuMonde()).states.find((s) => s.id === "s-grania")!.stabilite;
    remplir();
    base.set("fiche-general", { ...base.get("histoire-grania")!, id: "fiche-general", entity_id: "p-general", block_type: "character", data: { death: { year: 354, month: null, day: null, precision: "year", end: null, label: null } } });
    await passer();
    expect((await etatDuMonde()).states.find((s) => s.id === "s-grania")!.stabilite).toBeLessThan(sans);
  });

  it("les chocs du régime de la ville remontent à sa richesse, et son équilibre suit son présent", async () => {
    await passer();
    const sans = await richesse();
    remplir();
    const ville = base.get("ville-hornver")!.data as SettlementBlockData;
    const regime = applyRegimeEffect(applyRegimeEffect(initialRegime(ville), 10, "prosperity", -20), 20, "prosperity", -20);
    base.set("regime-hornver", { ...base.get("ville-hornver")!, id: "regime-hornver", block_type: "regime", data: regime });
    await passer();
    expect(await richesse()).toBeLessThan(sans);
    const apres = base.get("ville-hornver")!.data as SettlementBlockData;
    const attendu = suivreLHistoire(regime, ville, apres);
    expect((base.get("regime-hornver")!.data as RegimeBlockData).equilibrium).toEqual((attendu ?? regime).equilibrium);
    expect(ecritures.includes("regime-hornver")).toBe(attendu !== null);
  });

  it("V4-298 : l'édit pris au trône entre dans l'histoire à la fin de l'année ; celui d'un trône quitté depuis longtemps, non", async () => {
    const taxe = { politique: "tax", famille: "salt" };
    const avec = async (parti?: number) => {
      remplir();
      const gouvernements = { "page-hornver": zGouvernement.parse({ decrets: [{ loi: "edict:tax:salt", posee: true, annee: 354, etat: true }], ...(parti === undefined ? {} : { parti }) }) };
      await faireVivreLAnneeDeJeu(supabase, { campaignId: "c", worldId: "w", userId: "u", jourAvant: AN, scene: { ...scene(AN + 1), gouvernements } });
      return ((await etatDuMonde()).edits?.enVigueur ?? []).flat().filter((x) => x.politique === taxe.politique && x.famille === taxe.famille).length;
    };
    const sans = await avec(352);
    expect(await avec()).toBe(sans + 1);
    expect(await avec(354)).toBe(sans + 1);
  });

  it("un fait de la scène passe une seule fois, et les faits d'une année vécue sont jetés", async () => {
    const f: FaitQuiPese = { id: "reserves_detruites:354:v-hornver", genre: "reserves_detruites", annee: 354, saison: 1, ville: "v-hornver", force: 0.9, source: "personnage" };
    await passer([f, { ...f, id: "reserves_detruites:353:v-hornver", annee: 353 }]);
    expect(frise().filter((e) => e.id.includes("reserves_detruites"))).toHaveLength(1);
    const etat = await etatDuMonde();
    await passer([f]);
    expect(await etatDuMonde()).toEqual(etat);
  });
});
