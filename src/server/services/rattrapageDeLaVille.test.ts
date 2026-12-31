import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { yearLength } from "@/src/core/calendar/sortKey";
import type { HistorySummary } from "@/src/core/schemas/blocks/historySummary";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { initialRegime, type RegimeBlockData } from "@/src/core/worldgen/regime";
import { zViesSuivies } from "@/src/core/worldgen/filDeVieEtat";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { nouvellesNonDites, phraseDeNouvelle, type SceneLife } from "@/src/core/rules/sceneLife";
import { buildTurnContext, type TurnContextInput } from "@/src/core/ai/turnContext";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { simulateHistory } from "@/src/core/worldgen/history/simulate";
import { compresserInstantane, decompresserInstantane, depuisInstantane, versInstantane } from "@/src/core/worldgen/history/sim/instantane";

/**
 * V3.2-201 (PR 2) — la ville où le personnage arrive rattrape ses saisons, et
 * le récit de l'arrivée reçoit ce qui a changé depuis la dernière visite. La
 * base est simulée en mémoire, avec la version de chaque bloc : une écriture
 * qui part d'une version périmée est refusée, comme `updateBlockContent`.
 */

const chronique = simulateHistory(MONDE_ESSAI, { years: 300, instantane: true });
const simulation = await compresserInstantane(chronique.instantane!);
// Un calendrier à l'année : la saison est le quart de l'année écoulé.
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
  created_at?: string;
  display_order?: number;
}
const base = new Map<string, Bloc>();
const ecritures: string[] = [];
/** V4-285 : les octets de chaque écriture, pour dire ce qu'une saison récrit. */
const octets: number[] = [];
let nes = 0;
let lectures = 0;
const lire = (id: string) => structuredClone(base.get(id)!);

function remplir() {
  base.clear();
  const bloc = (id: string, block_type: string, data: unknown): Bloc => ({ id, entity_id: "frise", block_type, version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, data });
  base.set("gen", bloc("gen", "generated_world", { __v: 1, world: MONDE_ESSAI, places: [], factions: [], history: chronique.summary, simulation }));
  base.set("bloc-frise", bloc("bloc-frise", "timeline", { __v: 1, entries: [], groupBy: "none" }));
}

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => calendrier }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 7 }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByKinds: async () => [{ id: "frise" }] }));
vi.mock("@/src/server/services/permissions", () => ({ canUserEditEntityById: async () => true }));
vi.mock("@/src/server/repos/blocks", () => ({
  insertBlock: async (_s: unknown, p: { entityId: string; blockType: string; data: unknown; display: unknown; displayOrder: number; visibilityLevel: string }) => {
    nes += 1;
    const bloc: Bloc = { id: `ne-${nes}`, entity_id: p.entityId, block_type: p.blockType, version: 1, display: p.display, visibility_level: p.visibilityLevel, visibility_scope_id: null, data: p.data, created_at: `2026-12-30T00:00:0${nes}`, display_order: p.displayOrder };
    base.set(bloc.id, bloc);
    ecritures.push(`+${p.blockType}`);
    octets.push(JSON.stringify(p.data).length);
    return structuredClone(bloc);
  },
  deleteBlock: async (_s: unknown, id: string) => {
    base.delete(id);
    ecritures.push(`-${id}`);
  },
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => {
    lectures += 1;
    return [...base.keys()].map(lire).filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type));
  },
}));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { id: string; expectedVersion: number; data: unknown }) => {
    const bloc = base.get(p.id)!;
    if (bloc.version !== p.expectedVersion) return { ok: false, reason: "conflict" };
    base.set(p.id, { ...bloc, version: bloc.version + 1, data: p.data });
    ecritures.push(bloc.block_type === "generated_world" ? p.id : bloc.block_type);
    octets.push(JSON.stringify(p.data).length);
    return { ok: true };
  },
}));

const { rattraperLaVilleDeLaScene } = await import("./rattrapageDeLaVille");
const { mondeBrutDesBlocs } = await import("@/src/core/worldgen/rangementDuMonde");
/** Le monde rassemblé de ses blocs (un seul, rangé à l'ancienne, ou trois). */
const monde = () => mondeBrutDesBlocs([...base.values()].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""))) as { simulation: Parameters<typeof decompresserInstantane>[0]; history: HistorySummary };
const supabase = {} as SupabaseClient<Database>;
const SITE = "v-hornver";
const vie = (): SceneLife =>
  ({ locationId: "page-hornver", placeType: "inn", settlement: { ...MONDE_ESSAI.sites[0]!.settlement, siteId: SITE }, workers: [], agenda: [], regime: null, cityId: "page-hornver", computed: [], news: [] }) as SceneLife;
const scene = (day: number, extra: Partial<SceneState> = {}): SceneState => ({ ...emptyScene("page-hornver", { day, hour: 9, minute: 0 }), life: vie(), ...extra });
const arriver = (s: SceneState) => rattraperLaVilleDeLaScene(supabase, { campaignId: "c", worldId: "w", userId: "u", scene: s });
const faitJusqua = async () => {
  const garde = monde().simulation;
  const etat = (await decompresserInstantane(garde)).etat as unknown as { sites: { id: string }[]; rattrapage?: { faitJusqua: number[] } };
  return etat.rattrapage?.faitJusqua[etat.sites.findIndex((s) => s.id === SITE)] ?? 0;
};
const HIVER = Math.floor(AN * 0.8);

beforeEach(() => {
  ecritures.length = 0;
  octets.length = 0;
  lectures = 0;
  nes = 0;
  remplir();
});

describe("rattraperLaVilleDeLaScene (V3.2-201)", () => {
  it("première arrivée en hiver : la ville rattrape trois saisons sous verrou, la visite est gardée, rien à comparer", async () => {
    const apres = await arriver(scene(HIVER));
    // V4-285 : un monde rangé à l'ancienne se range à sa première écriture (pages et saison naissent, la carte se vide).
    expect(ecritures.slice(0, 3)).toEqual(["+world_pages", "+world_season", "gen"]);
    expect(await faitJusqua()).toBe(354 * 4 + 3);
    expect(apres.visitesDesVilles?.[SITE]?.quand).toBe(354 * 4 + 3);
    expect(apres.life?.news).toEqual([]);
    expect(apres.retourEnVille).toBeUndefined();
  });

  it("V4-285 : un monde rangé, une saison n'écrit que la saison (mesurée en octets), et le monde se lit sans perte", async () => {
    const entier = JSON.stringify(base.get("gen")!.data).length;
    await arriver(scene(Math.floor(AN * 0.3)));
    const carte = structuredClone(base.get("gen")!.data);
    ecritures.length = 0;
    octets.length = 0;
    await arriver(scene(HIVER));
    expect(ecritures.filter((e) => e !== "timeline")).toEqual(["world_season"]);
    expect(base.get("gen")!.data).toEqual(carte);
    const saison = octets[ecritures.indexOf("world_season")]!;
    expect(saison).toBe(JSON.stringify([...base.values()].find((b) => b.block_type === "world_season")!.data).length);
    // Le monde d'essai est petit : sur Anteau, 404 ko au lieu de 1,35 Mo (ADR 0215).
    expect(saison).toBeLessThan(entier * 0.6);
    expect(await faitJusqua()).toBe(354 * 4 + 3);
    expect(monde().history.towns).toEqual(chronique.summary!.towns);
  });

  it("revenir dans la même saison ne lit ni n'écrit rien", async () => {
    const premiere = await arriver(scene(HIVER));
    ecritures.length = 0;
    lectures = 0;
    const retour = await arriver({ ...premiere, time: { ...premiere.time, day: HIVER + 1 } });
    expect(lectures).toBe(0);
    expect(ecritures).toEqual([]);
    expect(retour.visitesDesVilles).toEqual(premiere.visitesDesVilles);
  });

  it("deux arrivées qui lisent la même version : la seconde est refusée et ne raconte rien", async () => {
    const [a, b] = await Promise.all([arriver(scene(HIVER)), arriver(scene(HIVER))]);
    expect(ecritures.filter((e) => e === "gen")).toHaveLength(1);
    // V4-285 : le rangement refusé efface ce qu'il avait fait naître ; il ne reste qu'une saison.
    expect([...base.values()].filter((b) => b.block_type === "world_season")).toHaveLength(1);
    expect([a.visitesDesVilles?.[SITE], b.visitesDesVilles?.[SITE]].filter(Boolean)).toHaveLength(1);
  });

  it("le récit de l'arrivée reçoit les changements visibles ; chiffres et causes vont au MJ seul (contexte du tour)", async () => {
    // La dernière visite, au printemps, voyait une ville deux fois plus peuplée, saine.
    const avant = { quand: 354 * 4, population: 1_000_000, maitre: null, famine: false, malade: false, murailles: false, fleaux: [] };
    const apres = await arriver(scene(HIVER, { visitesDesVilles: { [SITE]: avant } }));
    const faits = nouvellesNonDites(apres).map((n) => phraseDeNouvelle(n.name!, n.change));
    expect(faits.some((f) => f.includes("s'est vidée"))).toBe(true);
    expect(apres.retourEnVille?.secret).toMatch(/population 1000000 →/);

    const contexte = buildTurnContext({
      locationName: "L'auberge de Hornver",
      player: { name: "Perrin" },
      addressedNpcId: null,
      time: apres.time,
      lighting: "bright",
      npcs: [],
      quests: [],
      facts: faits,
      changes: [],
      hints: [],
      playerAction: "j'entre en ville",
      recentNarrations: [],
      locationDescription: null,
      weather: null,
      recentPlayerActions: [],
      addressedIsQuestion: false,
      moveTargets: [],
      rooms: [],
      currentRoom: null,
      secrets: [{ name: apres.retourEnVille!.nom, text: apres.retourEnVille!.secret }],
    } satisfies TurnContextInput);
    const bloc = /<donnee source="secrets-du-mj">[\s\S]*?<\/donnee>/.exec(contexte)?.[0] ?? "";
    const horsSecrets = contexte.replace(bloc, "");
    expect(horsSecrets).toContain("s'est vidée");
    expect(horsSecrets).not.toContain("1000000");
    expect(bloc).toContain("population 1000000 →");
  });

  it("V4-274 : au réglage « vivantes », les personnes rencontrées ont vécu et cela se dit ; « figées », la scène n'en garde rien", async () => {
    const gens = Array.from({ length: 40 }, (_, k) => ({ id: `00000000-0000-4000-8000-${String(k).padStart(12, "0")}`, nom: `Personne ${k}`, ville: "page-hornver", seed: k + 1, age: 40, adulte: 18, vie: 90, depuis: 344 * 4, depart: { bourse: 1, dette: 1, toit: "rent", travail: "precarious", metier: "journalier", sante: "well", faim: false, cran: 0, epuisees: [], repit: false, choc: false, absente: null, unie: false, enfants: 0 }, ordinaire: { bourse: 1, toit: "rent", travail: "precarious" }, gestes: [], faits: [] }));
    const lues = zViesSuivies.parse({ gens, maux: {} });
    const vieux = await arriver(scene(HIVER, { vies: lues }));
    expect(vieux.vies).toBeUndefined();

    remplir();
    const g = base.get("gen")!;
    base.set("gen", { ...g, data: { ...(g.data as object), world: { ...MONDE_ESSAI, vies: "vivantes" } } });
    ecritures.length = 0;
    const apres = await arriver(scene(HIVER, { vies: lues }));
    expect(apres.vies!.gens.every((v) => v.depuis === 354 * 4 + 3)).toBe(true);
    const nouvelles = apres.life!.news.filter((n) => n.id.startsWith("vie-"));
    expect(nouvelles.length).toBeGreaterThan(0);
    expect(nouvelles.length).toBeLessThanOrEqual(3);
    // Rien de plus n'est écrit que sans elles.
    expect(ecritures.slice(0, 3)).toEqual(["+world_pages", "+world_season", "gen"]);
  });

  it("hors de la ville du retour, le secret du MJ s'efface", async () => {
    const ailleurs = { ...scene(HIVER), locationId: "route", retourEnVille: { cityId: "page-hornver", nom: "Hornver", secret: "x" } };
    expect((await arriver(ailleurs)).retourEnVille).toBeUndefined();
  });
});

describe("ce que la partie a changé dans la ville (V4-220)", () => {
  const histoire = () => monde().history;
  const page = () => base.get("ville")!.data as SettlementBlockData;

  it("un fléau porté frappe au rattrapage : le présent du monde, la page de la ville et son régime le savent", async () => {
    // V4-32 : tous ses peuples ont une espèce, que la page ne doit pas perdre en rattrapant ses saisons.
    const monde = { ...MONDE_ESSAI, cultures: MONDE_ESSAI.cultures.map((c) => ({ ...c, species: { key: "elf", name: "Elfe", lifespan: 750, adult: 100 } })) };
    // Un présent sans maladie, pour voir celle du personnage naître.
    const g = base.get("gen")!;
    const etat = depuisInstantane(await decompresserInstantane(simulation));
    etat.catastrophes.maladeJusqua = etat.catastrophes.maladeJusqua.map(() => null);
    etat.catastrophes.immuniseJusqua = etat.catastrophes.immuniseJusqua.map(() => null);
    const present = { ...chronique.summary!.present!, towns: chronique.summary!.present!.towns.filter((t) => t[0] !== SITE) };
    base.set("gen", { ...g, data: { ...(g.data as object), world: monde, history: { ...chronique.summary!, present }, simulation: await compresserInstantane(versInstantane(etat)) } });
    const ville = { ...MONDE_ESSAI.sites[0]!.settlement, siteId: SITE };
    const bloc = (id: string, block_type: string, data: unknown): Bloc => ({ ...g, id, entity_id: "page-hornver", block_type, version: 1, data });
    const regime = initialRegime(ville);
    base.set("ville", bloc("ville", "settlement", ville));
    base.set("regime", bloc("regime", "regime", regime));

    const fait = { id: `fleau_porte:354:${SITE}`, genre: "fleau_porte" as const, annee: 354, saison: 0, ville: SITE, force: 0.2, source: "personnage" as const };
    const apres = await arriver(scene(HIVER, { faitsQuiPesent: [fait] }));
    expect(histoire().present!.towns.find((t) => t[0] === SITE)?.[2]?.[0]).toBe(354);
    expect(page().history_present?.epidemic?.since).toBe(354);
    expect(page().population).toBe(ville.population);
    expect(page().history_present?.species?.map((e) => e.name)).toContain("Elfe");
    expect(page().history_present?.ancestry?.peoples.every((p) => p.species === "elf")).toBe(true);
    expect(apres.life?.settlement.history_present).toEqual(page().history_present);
    expect((base.get("regime")!.data as RegimeBlockData).equilibrium).not.toEqual(regime.equilibrium);
  });
});

describe("les villes voisines au même pas (V4-286)", () => {
  it("une épidémie née cette saison dans une ville voisine est connue en y arrivant : sa page la sait, la scène l'annonce, sans la faire vivre deux fois", async () => {
    const { villesAuMemePas } = await import("@/src/core/worldgen/history/rattrapage");
    const voisines = villesAuMemePas(MONDE_ESSAI, SITE);
    expect(voisines.length).toBeGreaterThan(1);
    const VOISINE = voisines[1]!;
    // Un présent sans maladie, pour voir celle de la voisine naître.
    const g = base.get("gen")!;
    const etat = depuisInstantane(await decompresserInstantane(simulation));
    etat.catastrophes.maladeJusqua = etat.catastrophes.maladeJusqua.map(() => null);
    etat.catastrophes.immuniseJusqua = etat.catastrophes.immuniseJusqua.map(() => null);
    const present = { ...chronique.summary!.present!, towns: chronique.summary!.present!.towns.filter((t) => t[0] !== VOISINE) };
    base.set("gen", { ...g, data: { ...(g.data as object), history: { ...chronique.summary!, present }, simulation: await compresserInstantane(versInstantane(etat)) } });
    const site = MONDE_ESSAI.sites.find((s) => s.id === VOISINE)!;
    const ville = { ...site.settlement, siteId: VOISINE };
    base.set("ville-voisine", { ...g, id: "ville-voisine", entity_id: "page-voisine", block_type: "settlement", version: 1, data: ville });

    // Le personnage est à Hornver en hiver ; la voisine porte le fléau de la partie.
    const fait = { id: `fleau_porte:354:${VOISINE}`, genre: "fleau_porte" as const, annee: 354, saison: 0, ville: VOISINE, force: 0.2, source: "personnage" as const };
    await arriver(scene(HIVER, { faitsQuiPesent: [fait] }));
    expect(histoire().present!.towns.find((t) => t[0] === VOISINE)?.[2]?.[0]).toBe(354);

    // Il arrive dans la voisine la même saison : elle est à jour, sa population ne bouge plus (seules ses propres voisines, plus loin, rattrapent).
    const popDe = async () => {
      const e = depuisInstantane(await decompresserInstantane(monde().simulation));
      return e.population.pop[e.sites.findIndex((s) => s.id === VOISINE)];
    };
    const popAvant = await popDe();
    const avant = { quand: 354 * 4, population: 0, maitre: null, famine: false, malade: false, murailles: false, fleaux: [] };
    const vieVoisine = { ...vie(), locationId: "page-voisine", cityId: "page-voisine", settlement: ville } as SceneLife;
    const ici = await arriver({ ...emptyScene("page-voisine", { day: HIVER + 2, hour: 9, minute: 0 }), life: vieVoisine, visitesDesVilles: { [VOISINE]: { ...avant, population: Math.round(etat.population.pop[etat.sites.findIndex((s) => s.id === VOISINE)]!) } } });
    expect(await popDe()).toBe(popAvant);
    expect((base.get("ville-voisine")!.data as SettlementBlockData).history_present?.epidemic?.since).toBe(354);
    expect(ici.life?.settlement.history_present?.epidemic?.since).toBe(354);
    expect(nouvellesNonDites(ici).some((n) => n.id.startsWith(`histoire-${VOISINE}-`))).toBe(true);
  });

  const histoire = () => monde().history;
});
