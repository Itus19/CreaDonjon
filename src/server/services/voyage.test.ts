import { GREGORIAN_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { rangerLesFaits } from "@/src/core/plume/fait";
import { direLeTempsLong } from "@/src/core/plume/tempsLong";
import { dangerAnnonce } from "@/src/core/rules/languesSecretes";
import { zVoyage } from "@/src/core/voyage/etat";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { compresserInstantane, versInstantane } from "@/src/core/worldgen/history/sim/instantane";
import { runSimulation } from "@/src/core/worldgen/history/sim/pas";
import { tirerLaCellule } from "@/src/core/worldgen/contree/cellule";
import { mondeDEssai } from "@/src/core/worldgen/contree/essai";
import { indexerLaContree } from "@/src/core/worldgen/contree/monde";
import { nomDeLHabitat } from "@/src/core/worldgen/contree/noms";
import { languesDuMonde } from "@/src/core/worldgen/langue";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";

/**
 * V3.2-225 — La base est simulée : la carte d'essai (Hornver –60– Berton
 * –85– Pellemont –40– Ostral –70– Gué-Salé), où seule Hornver a sa page.
 */
const base = {
  places: [{ siteId: "v-hornver", entity: { kind: "entity" as const, id: "page-hornver" } }] as GeneratedWorldBlockData["places"],
  roads: [] as NonNullable<GeneratedWorldBlockData["roads"]>,
  creees: [] as string[],
  /** V5-18 — les pages que le personnage a découvertes. */
  connues: [] as string[],
  /** V4-214 — l'instantané de l'histoire gardé avec la carte, et les blocs nés avec les pages. */
  simulation: undefined as GeneratedWorldBlockData["simulation"],
  blocs: [] as { entityId: string; blockType: string; data: unknown }[],
  carte: true,
  /** V5-9 — la géométrie de la carte, et combien de fois elle a été lue. */
  geometrie: null as object | null,
  /** V5-11 — la carte de chaque test : le serveur garde la contrée d'une carte en mémoire. */
  numero: 0,
  lecturesDeGeometrie: 0,
  /** V4-43 — les lieux d'aventure de l'histoire, et ceux dont le personnage a entendu parler. */
  lieux: {} as Partial<Pick<GeneratedWorldBlockData, "history" | "placePages">>,
  /** L'imprévu imposé à une heure donnée (le vrai tirage est testé dans le noyau). */
  langues: undefined as "rules" | undefined,
  /** V3.2-232 — une traversée Hornver–Ostral (120 km) ajoutée à la carte, et la bourse du personnage en po. */
  mer: false,
  bourse: 0,
  paye: [] as number[],
  /** V4-88 — le sac du personnage, et le dé de la fouille (sur mille ; 0 : on fouille). */
  sac: [] as object[],
  tirage: 0,
  /** V4-87 — le bloc « Ville » de la ville d'arrivée. */
  ville: null as object | null,
  imprevuA: null as null | { hour: number; key: string; genre: string; jet?: { competence: string; dd: number }; retardHeures?: number },
};

let droits: string[] = [];
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/droitsDeGuilde", () => ({ droitsDuPersonnage: async () => droits }));
vi.mock("@/src/server/repos/entities", () => ({
  listEntitiesByKinds: async () => (base.carte ? [{ id: "frise" }] : []),
  getEntityById: async () => null,
}));
vi.mock("@/src/server/repos/blocks", () => ({
  // V4-240 : aucune menace dans ce monde.
  listBlocksOfTypeForWorld: async () => [],
  listBlocksByTypeForEntities: async (_s: unknown, _ids: string[], type: string) => (type === "settlement" ? (base.ville ? [{ id: "ville", data: base.ville }] : []) : []),
  // V4-285 : le monde rangé en trois blocs ; une page née n'écrit que le bloc des pages.
  listBlocksByTypesForEntities: async (_s: unknown, _ids: string[], types: string[]) => {
    if (types.includes("map_geometry")) base.lecturesDeGeometrie++;
    const ligne = (id: string, block_type: string, data: unknown) => ({ id, block_type, created_at: "2026-12-30", version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null, data });
    if (types.includes("map_geometry")) return base.geometrie ? [ligne("geometrie", "map_geometry", base.geometrie)] : [];
    return [
      ligne(`carte-${base.numero}`, "generated_world", { __v: 1, world: base.mer ? { ...MONDE_ESSAI, links: [...MONDE_ESSAI.links, { a: "v-hornver", b: "v-ostral", distanceKm: 120, kind: "sea" }] } : { ...MONDE_ESSAI, ...(base.langues ? { langues: base.langues } : {}) }, places: [], factions: [], ...(base.lieux.history ? { history: base.lieux.history } : {}) }),
      ligne("pages", "world_pages", { __v: 1, places: base.places, factions: [], roads: base.roads, ...(base.lieux.placePages ? { placePages: base.lieux.placePages } : {}) }),
      ligne("saison", "world_season", { __v: 1, ...(base.simulation ? { simulation: base.simulation } : {}), ...(base.lieux.history?.present ? { present: base.lieux.history.present } : {}) }),
    ];
  },
}));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: async (_s: unknown, q: { entityId: string }) => void base.connues.push(q.entityId) }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("@/src/server/services/entities", () => ({
  createImportedEntities: async (_s: unknown, p: { items: { name: string }[] }) => {
    base.creees.push(...p.items.map((i) => i.name));
    return p.items.map((i) => ({ id: `page-${i.name}`, slug: i.name.toLowerCase(), name: i.name }));
  },
}));
vi.mock("@/src/server/repos/worldExport", () => ({ insertImportedBlocks: async (_s: unknown, blocs: typeof base.blocs) => void base.blocs.push(...blocs), insertImportedRelations: async () => undefined }));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { data: GeneratedWorldBlockData }) => {
    base.places = p.data.places;
    base.roads = p.data.roads ?? [];
    if (p.data.placePages) base.lieux = { ...base.lieux, placePages: p.data.placePages };
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/inventoryActions", () => ({
  readInventorySnapshot: async () => ({ currency: { pp: 0, gp: base.bourse, ep: 0, sp: 0, cp: 0 }, items: base.sac }),
  changeCurrency: async (_s: unknown, q: { delta: { sp?: number } }) => {
    base.paye.push(-(q.delta.sp ?? 0));
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => base.tirage } }));
vi.mock("@/src/server/services/currencySystem", () => ({ readCurrencySystemForEntity: async () => undefined }));
vi.mock("@/src/server/repos/sceneStates", () => ({ putSceneState: async () => undefined }));
vi.mock("@/src/server/services/tableSettings", () => ({ readTableSettings: async () => ({ solo_road_danger: "normal", world_seed: 7 }) }));
vi.mock("@/src/core/voyage/imprevus", async (importOriginal) => {
  const vrai = await importOriginal<typeof import("@/src/core/voyage/imprevus")>();
  return {
    ...vrai,
    imprevuALHeure: (q: { day: number; hour: number }) => (base.imprevuA && base.imprevuA.hour === q.hour ? { ...base.imprevuA, seed: 42, day: q.day } : null),
  };
});

const { preparerLaRoute } = await import("./voyage");
const { faitsRecueillis, recueillir } = await import("./recueilDesFaits");
const supabase = {} as SupabaseClient<Database>;

function aHornver(): SceneState {
  const site = MONDE_ESSAI.sites.find((s) => s.id === "v-hornver")!;
  return {
    ...emptyScene("auberge", { day: 2, hour: 8, minute: 0 }),
    life: { locationId: "auberge", placeType: "inn", settlement: { ...site.settlement, siteId: "v-hornver" }, workers: [], agenda: [], regime: null, computed: [], news: [] } as unknown as SceneState["life"],
  };
}
const p = (scene: SceneState, text: string, de = 20) => ({ scene, text, worldId: "w", userId: "u", campaignId: "c", pcEntityId: "pj", jetDeConstitution: () => de, jetDeCompetence: () => de });

beforeEach(() => {
  base.places = [{ siteId: "v-hornver", entity: { kind: "entity", id: "page-hornver" } }];
  base.roads = [];
  base.creees = [];
  base.connues = [];
  base.simulation = undefined;
  base.blocs = [];
  base.carte = true;
  base.geometrie = null;
  base.numero++;
  base.lecturesDeGeometrie = 0;
  base.lieux = {};
  base.imprevuA = null;
  base.langues = undefined;
  base.mer = false;
  base.bourse = 0;
  base.paye = [];
  base.ville = null;
  base.sac = [];
  base.tirage = 0;
});

describe("V5-9 — les pays traversés", () => {
  /** Deux cellules : une plaine douce autour de Hornver, un haut pays froid autour de Berton. */
  const geometrie = {
    __v: 1,
    width: 100,
    height: 100,
    kmPerUnit: 1,
    vertices: [0, 0, 300, 0, 300, 300, 0, 300, 600, 0, 600, 300],
    cells: { center: [150, 150, 450, 150], vertices: [[0, 1, 2, 3], [1, 4, 5, 2]], height: [22, 60], biome: [4, 9], state: [null, null], water: [0, 0], temp: [12, -3], prec: [40, 60] },
    climate: { latN: 50, latT: 10, heightExponent: 2 },
    rivers: [],
    routes: [],
    coasts: [],
    sites: [{ id: "v-hornver", x: 0, y: 150 }, { id: "v-berton", x: 600, y: 150 }],
  };

  it("un départ lit la géométrie une fois et fige les étapes ; la reprise ne la relit pas", async () => {
    base.geometrie = geometrie;
    const depart = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Berton."));
    expect(depart?.voyage?.troncons[0].etapes?.map((e) => e.climate.mean_temp_c)).toEqual([12, -3]);
    expect(base.lecturesDeGeometrie).toBe(1);
    const reprise = await preparerLaRoute(supabase, p({ ...aHornver(), time: { day: 3, hour: 8, minute: 0 }, voyage: depart!.voyage }, "Je reprends la route."));
    expect(reprise).not.toBeNull();
    expect(base.lecturesDeGeometrie).toBe(1);
  });

  it("un monde sans géométrie part comme avant, et la route n'y revient pas", async () => {
    const depart = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Berton."));
    expect(depart?.voyage?.troncons[0].etapes).toBeUndefined();
    await preparerLaRoute(supabase, p({ ...aHornver(), time: { day: 3, hour: 8, minute: 0 }, voyage: depart!.voyage }, "Je reprends la route."));
    expect(base.lecturesDeGeometrie).toBe(1);
  });
});

describe("V5-15 — le col sous la neige", () => {
  /** Un mont entre Hornver et Berton. */
  const mont = {
    __v: 1, width: 100, height: 100, kmPerUnit: 1,
    vertices: [0, 0, 200, 0, 200, 300, 0, 300, 400, 0, 400, 300, 600, 0, 600, 300],
    cells: { center: [100, 150, 300, 150, 500, 150], vertices: [[0, 1, 2, 3], [1, 4, 5, 2], [4, 6, 7, 5]], height: [22, 60, 22], biome: [4, 9, 4], state: [null, null, null], water: [0, 0, 0], temp: [12, -3, 12], prec: [40, 60, 40] },
    climate: { latN: 50, latT: 10, heightExponent: 2 },
    rivers: [], routes: [], coasts: [],
    sites: [{ id: "v-hornver", x: 0, y: 150 }, { id: "v-berton", x: 600, y: 150 }],
  };
  const calendrier = { ...GREGORIAN_CALENDAR, currentDate: { year: 1200, month: 1, day: 1, precision: "day" as const, end: null, label: null } };
  const tourDe = (scene: SceneState, texte: string) => preparerLaRoute(supabase, { ...p(scene, texte), calendrier });
  const dit = (r: Awaited<ReturnType<typeof tourDe>>) => JSON.stringify(r!.faits);

  it("se dit au départ, arrête le personnage devant, et se force", async () => {
    base.geometrie = mont;
    let tour = await tourDe(aHornver(), "Je pars pour Berton.");
    expect(dit(tour)).toContain("le col est sous la neige");
    for (let day = 3; tour!.voyage!.arret !== "ferme" && day < 10; day++) tour = await tourDe({ ...aHornver(), time: { day, hour: 8, minute: 0 }, voyage: tour!.voyage }, "Je reprends la route.");
    expect(tour!.voyage!.arret).toBe("ferme");
    const devant = { ...aHornver(), time: { day: 11, hour: 8, minute: 0 }, voyage: tour!.voyage };
    const encore = await tourDe(devant, "Je reprends la route.");
    expect(encore!.minutes).toBeNull();
    expect(dit(encore)).toContain("La neige ferme le col");
    const force = await tourDe(devant, "Je force le passage.");
    expect(force!.voyage!.kmFaits).toBeGreaterThan(tour!.voyage!.kmFaits + 0.3);
  });

  it("l'été, le col est ouvert", async () => {
    base.geometrie = mont;
    expect(dit(await tourDe({ ...aHornver(), time: { day: 190, hour: 8, minute: 0 } }, "Je pars pour Berton."))).not.toContain("neige");
  });
});

describe("V5-18 — les passages du chemin", () => {
  /** Le même mont, et une rivière au bout : Hornver – mont – rivière – Berton. */
  const colEtRiviere = {
    __v: 1, width: 100, height: 100, kmPerUnit: 1,
    vertices: [0, 0, 200, 0, 200, 300, 0, 300, 400, 0, 400, 300, 600, 0, 600, 300, 800, 0, 800, 300, 400, 600, 600, 600],
    cells: { center: [100, 150, 300, 150, 500, 150, 700, 150, 500, 450], vertices: [[0, 1, 2, 3], [1, 4, 5, 2], [4, 6, 7, 5], [6, 8, 9, 7], [5, 7, 11, 10]], height: [22, 60, 22, 22, 22], biome: [4, 9, 4, 4, 4], state: [null, null, null, null, null], water: [0, 0, 0, 0, 0], temp: [12, 8, 12, 12, 12], prec: [40, 40, 40, 40, 40] },
    climate: { latN: 60, latT: 40, heightExponent: 2 },
    rivers: [{ cells: [4, 2], width: 1 }], coasts: [], routes: [{ kind: "road", points: [100, 150, 700, 150] }, { kind: "trail", points: [100, 150, 700, 150] }],
    sites: [{ id: "v-hornver", x: 100, y: 150 }, { id: "v-berton", x: 700, y: 150 }],
  };
  const ete = (day: number) => ({ ...aHornver(), time: { day, hour: 8, minute: 0 } });

  it("se disent une fois, naissent en pages que la carte retient, et se paient quand l'État taxe", async () => {
    base.geometrie = colEtRiviere;
    base.bourse = 10;
    const towns = MONDE_ESSAI.sites.map((s) => [s.id, 10, [[10, "s-grania"]], 3_000, 100, null, null, [], []]);
    const states = [["s-grania", "Grania", 10, null, null, [[10, "v-hornver"]], [null, 1], []]];
    base.lieux = { history: { __v: 1, startYear: 0, presentYear: 300, climate: { globalAnomalyC: 0, centuryTrendC: 0 }, towns, states, ruins: [], grudges: [], present: { towns: [], states: [], regions: [], edicts: [["s-grania", 2, 0, 250]] } } as unknown as GeneratedWorldBlockData["history"] };
    const aller = async () => {
      let tour = await preparerLaRoute(supabase, p(ete(190), "Je pars pour Berton."));
      const dits = [JSON.stringify(tour!.faits)];
      for (let day = 191; tour?.voyage && tour.voyage.kmFaits < tour.voyage.troncons[0].km && day < 200; day++) {
        tour = await preparerLaRoute(supabase, p({ ...ete(day), voyage: tour.voyage }, "Je reprends la route."));
        dits.push(JSON.stringify(tour?.faits ?? []));
      }
      return dits.join("\n");
    };
    const tout = await aller();
    expect(tout.match(/au plus haut de la montagne/g)).toHaveLength(1);
    expect(base.lieux.placePages!.map((x) => x.placeId)).toEqual(["passage:col:1", "passage:eau:2"]);
    expect(base.creees.filter((n) => /^(Col|Pont|Gué) d/.test(n))).toHaveLength(2);
    expect(new Set(base.connues).size).toBe(2);
    expect(tout).toContain("Au passage, le personnage paie 2 pa de péage.");
    // Y repasser ne refait pas de page.
    await aller();
    expect(base.creees.filter((n) => /^(Col|Pont|Gué) d/.test(n))).toHaveLength(2);
  });
});

describe("V5-11 — quitter la route pour un hameau de la contrée", () => {
  const { geo } = mondeDEssai();
  const geometrie = { ...geo, sites: [{ id: "v-hornver", x: 150, y: 150 }, { id: "v-berton", x: 350, y: 150 }] };
  /** Le hameau le plus proche à plus de 8 km de Hornver, avec le nom que le moteur lui donne. */
  const hameau = () => {
    const monde = indexerLaContree(geometrie, { seed: MONDE_ESSAI.seed, sites: MONDE_ESSAI.sites, links: MONDE_ESSAI.links });
    const culture = MONDE_ESSAI.sites.find((s) => s.id === "v-hornver")!.cultureId;
    const h = tirerLaCellule(monde, 5).habitats.filter((x) => Math.hypot(x.i - 60, x.j - 60) > 8).sort((a, b) => Math.hypot(a.i - 60, a.j - 60) - Math.hypot(b.i - 60, b.j - 60))[0]!;
    return { ...h, nom: nomDeLHabitat(MONDE_ESSAI.seed, h, culture === null ? undefined : languesDuMonde(MONDE_ESSAI).get(culture)) };
  };

  it("on y va par son chemin, sa page naît, la scène retient les pas, et l'on en revient", async () => {
    base.geometrie = geometrie;
    const h = hameau();
    const aller = await preparerLaRoute(supabase, p(aHornver(), `Je pars pour ${h.nom}.`));
    expect(aller?.faits).toContain(`Arrivée à ${h.nom}.`);
    expect(aller?.minutes).toBeGreaterThan(60);
    expect(aller?.lieu).toBe(`page-${h.nom}`);
    expect(aller?.pas?.pays).toBe("v-hornver");
    expect(aller?.pas?.cases.at(-1)).toEqual({ i: h.i, j: h.j });
    expect(base.lieux.placePages).toEqual([{ placeId: h.id, entity: { kind: "entity", id: `page-${h.nom}` } }]);
    expect(base.blocs.find((b) => b.entityId === `page-${h.nom}`)?.data).toMatchObject({ population: h.population, zone: "bourg" });

    base.creees = [];
    const retour = await preparerLaRoute(supabase, p(emptyScene(`page-${h.nom}`, { day: 3, hour: 8, minute: 0 }), "Je repars pour Hornver."));
    expect(retour?.lieu).toBe("page-hornver");
    expect(base.creees).toEqual([]);
    // La contrée reste en mémoire : un aller et un retour, une seule lecture de la géométrie.
    expect(base.lecturesDeGeometrie).toBe(1);
  });

  it("un nom que personne ne porte n'est pas un départ, et une carte sans géométrie ne connaît pas de hameau", async () => {
    base.geometrie = geometrie;
    expect(await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Nullepart-les-Bains."))).toBeNull();
    base.numero++;
    base.geometrie = null;
    expect(await preparerLaRoute(supabase, p(aHornver(), `Je pars pour ${hameau().nom}.`))).toBeNull();
  });
});

describe("V4-43 — aller à un lieu d'aventure et en revenir", () => {
  const history = { __v: 1, startYear: 0, presentYear: 300, climate: { globalAnomalyC: 0, centuryTrendC: 0 }, towns: [], states: [], ruins: [], grudges: [], places: [[4, "Mine perdue de Hornver", "v-hornver", 9, "economic_era:120:s-1", null, "s-1"]] } as unknown as GeneratedWorldBlockData["history"];
  const placePages = [{ placeId: "lieu:4:v-hornver", entity: { kind: "entity" as const, id: "page-mine" } }];

  it("un lieu dont on n'a pas entendu parler n'est pas une destination", async () => {
    base.lieux = { history };
    // Le nom de la ville, seul reconnu, est celui d'où l'on part : aucun voyage.
    expect(await preparerLaRoute(supabase, p(aHornver(), "Je pars pour la Mine perdue de Hornver."))).toBeNull();
  });

  it("connu, on y va par son sentier, on arrive sur sa page, et l'on en repart pour la ville", async () => {
    base.lieux = { history, placePages };
    const aller = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour la Mine perdue de Hornver."));
    expect(aller?.voyage).toBeUndefined();
    expect(aller?.lieu).toBe("page-mine");
    expect(aller?.minutes).toBeGreaterThan(60);
    expect(aller?.faits).toContain("Arrivée à Mine perdue de Hornver.");
    const retour = await preparerLaRoute(supabase, p(emptyScene("page-mine", { day: 3, hour: 8, minute: 0 }), "Je repars pour Hornver."));
    expect(retour?.lieu).toBe("page-hornver");
    expect(base.creees).toEqual([]);
  });
});

describe("V3.2-232 — traverser par la mer", () => {
  it("prend la mer quand elle est plus courte et fait payer le passage", async () => {
    base.mer = true;
    base.bourse = 20;
    const tour = await preparerLaRoute(supabase, p(aHornver(), "je pars pour Ostral"));
    // Le navire vogue jour et nuit : 120 km à 2 milles à l'heure, l'arrivée dans le même tour.
    expect(tour?.voyage).toBeUndefined();
    expect(tour?.minutes).toBe(Math.ceil((120 / (2 * 1.609)) * 60));
    expect(tour?.lieu).toBe("page-Ostral");
    expect(base.paye).toEqual([75]); // 120 km = 74,6 milles, 1 pa le mille
    expect(tour?.faits[0]).toContain("7 po 5 pa");
  });

  it("sans argent pour le passage, le moteur le dit et prend la route de terre", async () => {
    base.mer = true;
    base.bourse = 2;
    const tour = await preparerLaRoute(supabase, p(aHornver(), "je pars pour Ostral"));
    expect(base.paye).toEqual([]);
    expect(tour?.faits[0]).toBe("Le passage en mer coûte 7 po 5 pa : le personnage prend la route de terre.");
    expect(tour?.voyage?.troncons[0].kind).toBe("road");
  });

  it("sans argent, une traversée demandée n'embarque pas", async () => {
    base.mer = true;
    const tour = await preparerLaRoute(supabase, p(aHornver(), "je prends la mer pour Ostral"));
    expect(tour?.minutes).toBeNull();
    expect(tour?.faits).toEqual(["Le passage en mer coûte 7 po 5 pa : le personnage ne peut pas embarquer."]);
  });

  it("des pirates en mer arrêtent la traversée en rencontre de brigands", async () => {
    base.mer = true;
    base.bourse = 20;
    base.imprevuA = { hour: 14, key: "pirates", genre: "hostile" };
    const tour = await preparerLaRoute(supabase, p(aHornver(), "je pars pour Ostral"));
    expect(tour?.rencontre).toEqual({ genre: "brigands", terrain: "coastal", seed: 42, danger: "normal" });
  });
});

describe("preparerLaRoute (V3.2-225)", () => {
  it("ne fait rien sans départ écrit", async () => {
    expect(await preparerLaRoute(supabase, p(aHornver(), "Je commande une bière."))).toBeNull();
  });

  it("« je pars pour Ostral » ouvre le voyage, marche jusqu'au soir et pose la scène sur la route", async () => {
    const tour = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Ostral."));
    expect(tour?.minutes).toBe(8 * 60);
    expect(tour?.voyage?.destinationSiteId).toBe("v-ostral");
    expect(tour?.voyage?.troncons.map((t) => t.to)).toEqual(["v-berton", "v-pellemont", "v-ostral"]);
    expect(tour?.lieu).toBe("page-Route de Berton à Hornver");
    expect(base.roads).toEqual([{ key: "v-berton|v-hornver|road", entity: { kind: "entity", id: "page-Route de Berton à Hornver" } }]);
    expect(tour?.faits[0]).toMatch(/^Le personnage quitte Hornver pour Ostral : 185 km/);
    expect(tour?.faits.some((f) => f.startsWith("Huit heures de marche"))).toBe(true);
    // V3.2-228 : la halte, au campement, sous le ciel de la ville la plus proche.
    expect(tour?.halte).toBe(true);
    expect(tour?.faits).toContain("Le personnage établit un campement au bord du chemin.");
    expect(tour?.voyage?.troncons[0]?.ciel?.from.biome).toBe(MONDE_ESSAI.sites.find((s) => s.id === "v-hornver")?.settlement.biome);
  });

  it("V4-262 : part aussi de la rue, où la ville n'a pas de vie calculée", async () => {
    const rue = emptyScene("page-hornver", { day: 2, hour: 8, minute: 0 });
    const tour = await preparerLaRoute(supabase, p(rue, "Je pars pour Ostral."));
    expect(tour!.voyage?.originSiteId).toBe("v-hornver");
    const ailleurs = await preparerLaRoute(supabase, p({ ...rue, locationId: "page-inconnue" }, "Je pars pour Ostral."));
    expect(ailleurs!.voyage).toBeUndefined();
  });

  it("reprend la route le lendemain et arrive : la ville d'arrivée naît", async () => {
    let scene = aHornver();
    let tour = await preparerLaRoute(supabase, p(scene, "Je pars pour Ostral."));
    for (let jour = 3; jour < 12 && tour?.voyage; jour++) {
      scene = { ...scene, time: { day: jour, hour: 7, minute: 0 }, voyage: tour.voyage, locationId: tour.lieu ?? scene.locationId };
      tour = await preparerLaRoute(supabase, p(scene, "Je reprends la route."));
    }
    expect(tour?.voyage).toBeUndefined();
    expect(tour?.lieu).toBe("page-Ostral");
    expect(tour?.faits).toContain("Arrivée à Ostral.");
  });

  it("V4-315 : tout un voyage se raconte à l'arrivée en trois phrases, et son détail reste dessous, un jour par ligne", async () => {
    base.imprevuA = null;
    let scene = aHornver();
    let phrase = "je pars pour Gué-Salé";
    let nuits = 0;
    for (;;) {
      if (nuits === 2) base.imprevuA = { hour: 12, key: "pont_emporte", genre: "obstacle", retardHeures: 2 };
      const { tour, types } = await recueillir(async () => ({ tour: await preparerLaRoute(supabase, p(scene, phrase)), types: faitsRecueillis() }));
      base.imprevuA = null;
      const dites = direLeTempsLong({ graine: 7, tour: `t${nuits}`, personne: "tu", nom: "", faits: types, dejaDites: [] });
      expect(dites.length).toBeGreaterThan(0);
      expect(dites.map((d) => d.texte).join(" ")).not.toMatch(/\d/);
      if (tour!.voyage) {
        // Une nuit au bord du chemin, et l'on repart.
        nuits++;
        expect(zVoyage.parse(tour!.voyage).carnet).toHaveLength(nuits);
        scene = { ...scene, time: { day: scene.time.day + 1, hour: 8, minute: 0 }, voyage: tour!.voyage };
        phrase = "je reprends la route";
        continue;
      }
      const detail = tour!.faits.filter((f) => /^Jour \d+ : /.test(f));
      expect(detail).toHaveLength(nuits + 1);
      expect(detail[2]).toContain("un pont emporté");
      expect(dites).toHaveLength(3);
      expect(dites[0]!.texte).toMatch(/jours/i);
      expect(dites[2]!.texte).toMatch(/troisième jour/i);
      // Le journal du tour les garde : ses lignes se déplient sous le récit.
      expect(rangerLesFaits(types, tour!.faits)).not.toBeNull();
      break;
    }
    expect(nuits).toBeGreaterThan(5);
  });

  it("une réplique ne fait partir personne, ni un lieu absent de la carte", async () => {
    expect(await preparerLaRoute(supabase, p(aHornver(), "Je lui dis « je pars pour Ostral »."))).toBeNull();
    expect(await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Atlantis."))).toBeNull();
  });

  it("un monde sans carte le dit, sans avancer l'horloge", async () => {
    base.carte = false;
    const tour = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Ostral."));
    expect(tour?.minutes).toBeNull();
    expect(tour?.faits[0]).toMatch(/pas de carte/);
  });

  it("la marche forcée lance un JS par heure en trop ; un échec fatigue", async () => {
    const tour = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Ostral et je force la marche.", 5));
    expect(tour?.epuisement).toBeGreaterThan(0);
    expect(tour?.faits.some((f) => f.startsWith("Marche forcée, 9e heure : JS de Constitution 5 contre DD 11, raté"))).toBe(true);
  });

  it("qui lit le druidique évite un danger marqué ; les autres, et le réglage simple, le subissent (V4-383)", async () => {
    const marque = (["eboulement", "gue_en_crue"] as const).find((key) => dangerAnnonce({ key, seed: 42 }));
    const druide = (s: SceneState): SceneState => ({ ...s, langues: { pj: { origine: { key: "common", name: "Commun" }, choisies: [], regles: ["druidic"], dites: [] } } });
    base.imprevuA = { hour: 10, key: marque ?? "eboulement", genre: "obstacle", retardHeures: 2 };
    const lire = async (s: SceneState) => (await preparerLaRoute(supabase, p(s, "Je pars pour Berton")))!.faits.join(" ");
    expect(await lire(druide(aHornver()))).not.toContain("marque druidique");
    base.langues = "rules";
    expect(await lire(aHornver())).not.toContain("marque druidique");
    expect(marque).toBeDefined();
    const lu = await lire(druide(aHornver()));
    expect(lu).toContain("marque druidique");
    expect(lu).not.toContain("de retard");
  });

  it("une rencontre arrête la route à son heure et reste dans le voyage le temps qu'on la joue", async () => {
    base.imprevuA = { hour: 11, key: "patrouille", genre: "rencontre" };
    const tour = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Ostral."));
    expect(tour?.minutes).toBe(3 * 60);
    expect(tour?.voyage?.imprevu).toEqual({ key: "patrouille", genre: "rencontre", seed: 42 });
    expect(tour?.faits).toContain("Une patrouille armée arrête les voyageurs pour les questionner.");
  });

  it("un éboulement retarde sans arrêter ; un égarement raté coûte des heures", async () => {
    base.imprevuA = { hour: 10, key: "eboulement", genre: "obstacle", retardHeures: 2 };
    const ebou = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Ostral."));
    expect(ebou?.minutes).toBe(8 * 60);
    expect(ebou?.faits.some((f) => f.endsWith("2 h de retard."))).toBe(true);
    base.imprevuA = { hour: 10, key: "egarement", genre: "egarement", jet: { competence: "survival", dd: 15 } };
    const perdu = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Ostral.", 3));
    expect(perdu?.faits.some((f) => /Survie 3 contre DD 15, raté/.test(f))).toBe(true);
  });
});

describe("V4-87 — le péage à la porte", () => {
  const taxee = (policy: string) => ({ ...MONDE_ESSAI.sites.find((s) => s.id === "v-berton")!.settlement, policies: [{ policy, family: "salt" }] });
  const arriver = async () => {
    let scene = aHornver();
    let tour = await preparerLaRoute(supabase, p(scene, "Je pars pour Berton."));
    for (let jour = 3; jour < 8 && tour?.voyage; jour++) {
      scene = { ...scene, time: { day: jour, hour: 7, minute: 0 }, voyage: tour.voyage, locationId: tour.lieu ?? scene.locationId };
      tour = await preparerLaRoute(supabase, p(scene, "Je reprends la route."));
    }
    expect(tour?.lieu).toBe("page-Berton");
    return tour!.faits;
  };

  it("se paie en entrant dans une ville où l'on taxe, et nulle part ailleurs", async () => {
    base.bourse = 10;
    base.ville = taxee("tax");
    expect(await arriver()).toContain("À la porte de la ville, le personnage paie 2 pa de péage.");
    expect(base.paye).toEqual([2]);
    base.ville = taxee("monopoly");
    expect((await arriver()).join(" ")).not.toContain("péage");
    expect(base.paye).toEqual([2]);
  });

  it("V4-355 : une plaque de la guilde passe sans payer, là où elle en donne le droit", async () => {
    base.bourse = 10;
    base.ville = taxee("tax");
    droits = ["gate_toll_free"];
    expect((await arriver()).join(" ")).toContain("montre sa plaque");
    expect(base.paye).toEqual([]);
    droits = [];
  });

  it("V4-279 : qui vient d'un pays aux péages communs ne paie pas, et l'on dit pourquoi", async () => {
    base.bourse = 10;
    base.ville = taxee("tax");
    // Hornver et toutes les villes du chemin sont d'un pays, Berton d'un autre.
    const towns = MONDE_ESSAI.sites.map((s) => [s.id, 10, [[10, s.id === "v-berton" ? "s-b" : "s-h"]], 3_000, 100, null, null, [], []]);
    const states = [["s-b", "Bertonnie", 10, null, null, [[10, "v-berton"]], [null, 1], []], ["s-h", "Hornverie", 10, null, null, [[10, "v-hornver"]], [null, 1], []]];
    const histoire = (pact: string) => ({ __v: 1, startYear: 0, presentYear: 300, climate: { globalAnomalyC: 0, centuryTrendC: 0 }, towns, states, ruins: [], grudges: [], present: { towns: [], states: [], regions: [], pacts: [[pact, ["s-b", "s-h"], null, 250]] } }) as unknown as GeneratedWorldBlockData["history"];
    base.lieux = { history: histoire("tolls") };
    expect((await arriver()).join(" ")).toContain("la garde ne demande rien au personnage : on ne paie qu'une fois pour traverser ces terres (Union de péages entre Bertonnie et Hornverie)");
    expect(base.paye).toEqual([]);
    base.lieux = { history: histoire("truce") };
    expect(await arriver()).toContain("À la porte de la ville, le personnage paie 2 pa de péage.");
    base.lieux = {};
  });

  it("sans argent, on entre quand même", async () => {
    base.ville = taxee("tax");
    expect((await arriver()).join(" ")).toContain("la garde laisse entrer le personnage pour cette fois");
    expect(base.paye).toEqual([]);
  });
});

describe("V4-88 — la porte d'une ville et la contrebande", () => {
  const SEL = { id: "sel", label: "Sac de sel", qty: 3, trade_good: "sel" };
  const reglee = (policy: string) => ({ ...MONDE_ESSAI.sites.find((s) => s.id === "v-berton")!.settlement, policies: [{ policy, family: "salt" }] });
  const arriver = async (depart: string, de: number) => {
    let scene = aHornver();
    let tour = await preparerLaRoute(supabase, p(scene, depart, de));
    for (let jour = 3; jour < 8 && tour?.voyage; jour++) {
      scene = { ...scene, time: { day: jour, hour: 7, minute: 0 }, voyage: tour.voyage, locationId: tour.lieu ?? scene.locationId };
      tour = await preparerLaRoute(supabase, p(scene, "Je reprends la route.", de));
    }
    expect(tour?.lieu).toBe("page-Berton");
    return tour!;
  };

  it("une denrée interdite se fouille : trouvée, cachée, ou passée sans fouille", async () => {
    base.ville = reglee("ban");
    base.sac = [SEL];
    const pris = await arriver("Je pars pour Berton.", 1);
    expect(pris.faits.join(" ")).toContain("la garde trouve sur le personnage ce que la loi d'ici interdit : ");
    expect(pris.contrebande).toMatchObject({ lots: 3, loi: { peines: { smuggling: expect.any(String) } } });
    const cachee = await arriver("Je pars pour Berton en cachant le sel.", 40);
    expect(cachee.faits.join(" ")).toContain("ne trouve rien");
    expect(cachee.contrebande).toBeUndefined();
    base.tirage = 999;
    expect((await arriver("Je pars pour Berton.", 1)).faits.join(" ")).toContain("sans fouiller");
    base.sac = [];
    base.tirage = 0;
    expect((await arriver("Je pars pour Berton.", 1)).faits.join(" ")).not.toContain("porte de la ville");
  });

  it("passer en douce évite le péage, ou le fait payer et poursuivre", async () => {
    base.ville = reglee("tax");
    base.bourse = 10;
    expect((await arriver("Je pars pour Berton, en douce.", 40)).faits.join(" ")).toContain("personne ne lui réclame le péage");
    expect(base.paye).toEqual([]);
    const pris = await arriver("Je pars pour Berton, en douce.", 1);
    expect(pris.contrebande).toMatchObject({ lots: 0 });
    expect(base.paye).toEqual([2]);
  });

  it("cacher sa marchandise à la halte se retient, sans avancer la route", async () => {
    const tour = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Ostral."));
    const halte = { ...aHornver(), time: { day: 2, hour: 16, minute: 0 }, voyage: tour!.voyage } as SceneState;
    const cache = await preparerLaRoute(supabase, p(halte, "Je cache le sel sous la paille."));
    expect(cache).toMatchObject({ minutes: null, voyage: { enDouce: true } });
    expect(await preparerLaRoute(supabase, p({ ...halte, voyage: cache!.voyage }, "Je cache le sel sous la paille."))).toBeNull();
  });
});

describe("V3.2-235 — changer de plan en route", () => {
  async function auCampement() {
    const tour = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Ostral."));
    return { ...aHornver(), time: { day: 2, hour: 16, minute: 0 }, voyage: tour!.voyage } as SceneState;
  }

  it("demi-tour : retour vers Hornver, sur le même tronçon", async () => {
    const scene = await auCampement();
    const tour = await preparerLaRoute(supabase, p({ ...scene, time: { day: 3, hour: 8, minute: 0 } }, "Je fais demi-tour."));
    expect(tour?.faits[0]).toMatch(/^Le personnage fait demi-tour vers Hornver : 39 km\./);
    // Une journée de marche refait presque tout le chemin : Hornver est à portée au soir.
    expect(tour?.voyage?.destinationSiteId).toBe("v-hornver");
    expect(tour?.faits.some((f) => f.startsWith("Hornver est à 0 km") || f.startsWith("Hornver est à 1 km"))).toBe(true);
  });

  it("nouveau cap : Berton au lieu d'Ostral, en finissant le tronçon", async () => {
    const scene = await auCampement();
    const tour = await preparerLaRoute(supabase, p({ ...scene, time: { day: 3, hour: 8, minute: 0 } }, "Finalement je pars pour Berton."));
    expect(tour?.faits[0]).toBe("Nouveau cap : Berton, à 21 km.");
    expect(tour?.lieu).toBe("page-Berton");
  });

  it("monter à cheval sans reprendre la route : la vitesse change, la route n'avance pas", async () => {
    const scene = await auCampement();
    const tour = await preparerLaRoute(supabase, p(scene, "Je monte en selle, à cheval."));
    expect(tour?.minutes).toBeNull();
    expect(tour?.voyage?.moyen).toBe("monture");
    expect(tour?.voyage?.troncons[0].kmh).toBeGreaterThan(scene.voyage!.troncons[0].kmh);
    expect(tour?.faits[0]).toMatch(/^Le personnage continue à cheval, 5\.4 km\/h ; 146 km jusqu'à Ostral\.$/);
  });
});

describe("la charge au départ (V4-86)", () => {
  const charge = { porteeLb: 600, capaciteLb: 150, aDesBetes: false };
  it("trop chargé à pied, on ne part pas, et le fait dit de combien", async () => {
    const r = await preparerLaRoute(supabase, { ...p(aHornver(), "je pars pour Ostral"), charge });
    expect(r?.minutes).toBeNull();
    expect(r?.faits[0]).toContain("272 kg pour 68 kg");
  });
  it("en charrette, la même charge prend la route", async () => {
    const r = await preparerLaRoute(supabase, { ...p(aHornver(), "je pars pour Ostral en charrette"), charge });
    expect(r?.minutes).toBeGreaterThan(0);
  });
  it("sans règle de charge, rien ne retient", async () => {
    const r = await preparerLaRoute(supabase, { ...p(aHornver(), "je pars pour Ostral"), charge: null });
    expect(r?.minutes).toBeGreaterThan(0);
  });
});

describe("le trafic de la route vient de l'histoire (V4-214)", () => {
  beforeEach(async () => {
    base.simulation = await compresserInstantane(versInstantane(runSimulation(MONDE_ESSAI, { years: 400, instantane: true }).instantane!));
  });

  it("la route retient son passage, le dit, et sa page l'écrit une seule fois", async () => {
    const tour = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Ostral."));
    expect(tour?.voyage?.troncons.every((t) => t.trafic !== undefined)).toBe(true);
    expect(tour?.voyage?.troncons[0]?.trafic?.cran).toBe("grand_axe");
    expect(tour?.faits.some((f) => f.startsWith("La route de Berton : c'est un grand axe"))).toBe(true);
    const page = base.blocs.filter((b) => b.entityId === "page-Route de Berton à Hornver");
    expect(page).toHaveLength(1);
    expect(JSON.stringify(page[0].data)).toContain("À son premier passage : c'est un grand axe");
  });

  it("après une journée de marche, on fait étape au relais, dont la page naît une seule fois ; on en repart le lendemain", async () => {
    const tour = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Ostral."));
    const nom = tour!.voyage!.relais!.nom;
    expect(nom).toMatch(/^Relais /);
    expect(tour?.lieu).toBe(`page-${nom}`);
    expect(tour?.halte).toBeUndefined();
    expect(tour?.voyage?.kmFaits).toBe(30);
    expect(tour?.faits.some((f) => f.includes("une auberge au bord du chemin"))).toBe(true);
    expect(base.roads[0].relais).toEqual([{ rang: 1, nom, entity: { kind: "entity", id: `page-${nom}` } }]);

    const auRelais: SceneState = { ...aHornver(), locationId: `page-${nom}`, voyage: tour!.voyage, time: { day: 3, hour: 8, minute: 0 } };
    const suite = await preparerLaRoute(supabase, p(auRelais, "Je reprends la route."));
    expect(suite?.voyage?.relais).toBeUndefined();
    expect(suite?.voyage?.index).toBe(1);

    base.creees = [];
    const encore = await preparerLaRoute(supabase, p(aHornver(), "Je pars pour Ostral."));
    expect(encore?.lieu).toBe(`page-${nom}`);
    expect(base.creees).toEqual([]);
  });
});
