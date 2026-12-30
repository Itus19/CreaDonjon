import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { defaultRuntimeState } from "@/src/core/schemas/runtimeState";
import { defaultBlockData } from "@/src/core/schemas/blocks/registry";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { ref, type FaitNarrable } from "@/src/core/plume/fait";
import { echangeDit } from "./echangeDit";
import { DEFAULT_RECIT, type RegistreDuRecit } from "@/src/core/campaigns/recit";
import { lireLaSceneDite } from "@/src/core/rules/texteDeScene";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { DEFAULT_WORLD_CLIMATE } from "@/src/core/weather/climate";

/** V4-21 — Câblage : quelle scène s'écrit, quelle fiche, quel fait part au journal. Les tirages sont testés dans `src/core/rules/presentsDuTour.test.ts`. */

vi.mock("server-only", () => ({}));
const ODON = "0d000000-0000-4000-8000-000000000001";
const LOUP = "10000000-0000-4000-8000-000000000002";
const PJ = "b0000000-0000-4000-8000-000000000003";

let scene: SceneState;
let admin: boolean;
let blocs: { id: string; entity_id: string; block_type: string; data: unknown; version: number; display: unknown; visibility_level: string; visibility_scope_id: null }[];
let attitudes: { source_entity_id: string; axes: unknown; shown_axes: unknown }[];
let etats: { entity_id: string; state: unknown }[];
let evenements: { payload: Record<string, unknown>; gmDetails?: unknown }[];
let effets: { payload: unknown }[];
let atre: boolean;
let nyctalope: boolean;
let torche: boolean;
let connues: Map<string, Set<string>>;
let surnom: string | null;
let actes: unknown[];
let personne: "tu" | "vous" | "il";
let registre: RegistreDuRecit;
const ecritures = { reglages: [] as unknown[], effets: [] as unknown[], scenes: [] as SceneState[], blocs: [] as { data: { speech?: unknown } }[], crees: [] as Record<string, unknown>[], facettes: [] as unknown[], objets: [] as string[], jets: [] as unknown[], meteos: [] as unknown[], tires: [] as unknown[], tablees: [] as { presents: unknown[]; dejaAnnonces: ReadonlySet<string> }[] };
const echanges: unknown[] = [];
let repondu: () => unknown;
let parole: { texte: string; annonce?: string } | null;

vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => admin }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene, putSceneState: async (_s: unknown, p: { state: SceneState }) => void ecritures.scenes.push(p.state) }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => (ecritures.reglages.push(1), { recit: { personne } }) }));
vi.mock("@/src/server/services/tableSettings", () => ({ readReglagesDuRecit: async () => ({ graine: 42, recit: { ...DEFAULT_RECIT, personne, registre_plume: registre } }) }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => [{ id: "taverne", name: "Le Fanal" }, { id: ODON, name: "Odon Barrique" }, { id: LOUP, name: "Loup" }, { id: PJ, name: "Edran" }].filter((e) => ids.includes(e.id)) }));
vi.mock("@/src/server/repos/npcKnowledge", () => ({ listNpcKnowledge: async () => [] }));
vi.mock("@/src/server/services/parolesDuTour", () => ({
  direLaParole: async (_s: unknown, _p: unknown, t: { presents: unknown[]; dejaAnnonces: ReadonlySet<string> }) => (ecritures.tablees.push(t), parole),
}));
vi.mock("@/src/server/services/conversation", () => ({ jouerLEchange: async (_s: unknown, _p: unknown, t: { echange: unknown }) => (echanges.push(t.echange), repondu()) }));
vi.mock("@/src/server/services/turnContext", () => ({
  knownAsByTarget: async () => new Map(surnom ? [[ODON, surnom]] : []),
  nommerLesNouvelles: async (_s: unknown, p: { news: { id: string; name: string | null; change: string }[] }) => p.news.map((n) => ({ nom: n.name ?? n.id, change: n.change })),
}));
vi.mock("@/src/server/services/sceneWeather", () => ({ loadWeatherContext: async () => (ecritures.meteos.push(1), { climate: DEFAULT_WORLD_CLIMATE, seed: 7, calendar: DEFAULT_CALENDAR, roomBlocks: [], buildingHint: true, elevationM: null, biome: null }) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => blocs.filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type)) }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => attitudes }));
vi.mock("@/src/server/repos/runtimeState", () => ({ listRuntimeStatesForCampaign: async () => etats }));
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForEntity: async () => (ecritures.effets.push(1), effets) }));
vi.mock("@/src/server/repos/pcDeeds", () => ({ listPcDeeds: async () => actes }));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: async () => connues }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ revealFacets: async (_s: unknown, p: { entityId: string; facets: string[] }) => void ecritures.facettes.push([p.entityId, ...p.facets]), nameInventoryItems: async (_s: unknown, p: { items: { id: string }[] }) => p.items.map((i) => ({ id: i.id, name: `Objet ${i.id}` })) }));
vi.mock("@/src/server/services/narratedItems", () => ({ addNarratedItem: async (_s: unknown, p: { name: string }) => (ecritures.objets.push(p.name), { ok: true, itemId: "recit-0", added: true }) }));
vi.mock("@/src/server/services/npcChecks", () => ({ jouerJetDePnj: async (_s: unknown, p: unknown) => (ecritures.jets.push(p), "Issue décidée par le moteur : réussite.") }));
vi.mock("@/src/server/services/scenePlan", () => ({
  planDeLaPiece: async () => ({ plan: { width: 6, depth: 5, exits: [{ to: "dehors", side: "south", at: 2, width: 1 }], furniture: [{ id: "c", landmark: "le comptoir", x: 1, y: 1, w: 2, d: 1 }, ...(atre ? [{ id: "a", landmark: "l'âtre", x: 3, y: 1, w: 2, d: 1, light: { bright: 6, dim: 6 } }] : [])], unplaced: [] }, spaceKey: "@lieu", rooms: [] }),
  positionDuPj: () => null,
}));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => ({ sheet: { light: torche ? { bright: 6, dim: 6 } : null, senses: nyctalope ? { darkvision: { value: 18 } } : {} }, activeEffects: [] }) }));
vi.mock("@/src/server/services/sceneSketches", () => ({ drawSketchForScene: async (_s: unknown, p: unknown) => (ecritures.tires.push(p), { ok: true, anchored: false, sketch: { name: "La personne à la cicatrice", trait: "garde, une cicatrice" } }) }));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { data: { speech?: unknown } }) => (ecritures.blocs.push(p), { ok: true }),
  createBlockWithData: async (_s: unknown, p: Record<string, unknown>) => (ecritures.crees.push(p), { ok: true }),
}));
vi.mock("@/src/server/repos/sessions", () => ({
  listRecentEventsByKind: async () => evenements,
  listTracesDesTextes: async () => evenements.map((e) => e.payload as { scene?: Record<string, unknown>; conversation?: Record<string, unknown> }).map((x) => ({ ...x.scene, replique: x.conversation?.tournure })).reverse(),
  nextEventSeq: async () => 9,
  insertSessionEvent: async (_s: unknown, p: { payload: Record<string, unknown> }) => (evenements.push(p), { id: "ev" }),
  findEventDuTour: async (_s: unknown, _session: string, _kind: string, id: string) => evenements.find((e) => e.payload.du_tour === id) ?? null,
}));

let surpris: { fait: string; vue: unknown } | null = null;
vi.mock("@/src/server/services/vieDuLieu", () => ({ ecouterLeLieu: async () => surpris }));

const { faitsDesPresents, presentsDuTour } = await import("./presentsDuTour");
const supabase = {} as SupabaseClient<Database>;
const base = { worldId: "w", campaignId: "c", sessionId: "s", eventId: "tour-1", playerEntityId: PJ, callerId: "u", text: "Je demande au vieux buveur ce qu'il sait.", entre: false, sansRecit: false };
const bloc = (entity_id: string, block_type: string, data: unknown) => ({ id: `${block_type}-1`, entity_id, block_type, data, version: 1, display: {}, visibility_level: "gm", visibility_scope_id: null });
const fiche = (creature_type: string) => ({ ...(defaultBlockData("statblock") as Record<string, unknown>), creature_type });

beforeEach(() => {
  admin = true;
  parole = null;
  scene = { ...emptyScene("taverne", { day: 1, hour: 19, minute: 0 }), present: [{ entityId: PJ, zone: "engaged" }, { entityId: ODON, zone: "near" }] };
  blocs = [bloc(ODON, "infobox", { __v: 1, entries: [] })];
  attitudes = [];
  etats = [];
  effets = [];
  atre = false;
  nyctalope = false;
  torche = false;
  connues = new Map();
  surnom = "Le vieux buveur";
  actes = [];
  personne = "tu";
  registre = "sobre";
  evenements = [];
  for (const liste of Object.values(ecritures)) liste.length = 0;
});

describe("presentsDuTour", () => {
  it("V4-319 — le geste du personnage ouvre le texte, à la personne de la partie, avec l'issue du jet", async () => {
    scene.present = [{ entityId: PJ, zone: "engaged" }];
    const texte = async (plus: object, i = 0) => {
      evenements = [];
      await presentsDuTour(supabase, { ...base, eventId: `g-${i}`, ...plus });
      return lireLaSceneDite(evenements[0]?.payload.scene)?.texte ?? null;
    };
    expect(await texte({ text: "J'ouvre le coffre." })).toMatch(/^(?=.*(?<!\p{L})tu )(?=.*coffre)/iu);
    personne = "il";
    expect(await texte({ text: "J'ouvre le coffre." })).toMatch(/^(?=.*Edran)(?=.*coffre)/);
    const detail = { intent: { kind: "skill_check", action_id: "sleight_of_hand" }, check: { total: 9, dc: 15, verdict: "fail" } };
    expect((await texte({ text: "Je crochète la serrure.", detail }))!.match(/[.!]/g)!.length).toBeGreaterThanOrEqual(2);
    // Rien de lu : rien de raconté, et le réglage de la partie n'est pas relu.
    ecritures.reglages.length = 0;
    expect((await texte({ text: "Frobnique." }, 1)) ?? "").not.toMatch(/Edran|frobnique/i);
    expect(ecritures.reglages).toHaveLength(0);
  });

  it("V4-315 — un achat marchandé se raconte, et son prix exact reste dans la ligne du dessous", async () => {
    scene.present = [{ entityId: PJ, zone: "engaged" }];
    const { facts, types } = echangeDit({ acteur: ref(PJ, "Edran", { estLePersonnage: true }), aQui: "", direction: "buy", label: "une cape de laine", qty: 1, priceCp: 475, status: "settled", missing: [], bourseCp: 2000, raisonDuPrix: "C'est cher ici : la laine manque." });
    expect(facts).toEqual(["Edran achète une cape de laine pour 4 po 7 pa 5 pc. C'est payé.", "C'est cher ici : la laine manque."]);
    const detail = { trade: { direction: "buy", label: "une cape de laine", status: "settled" } };
    const marchande: FaitNarrable = { id: "m", sorte: "marchandage", moyen: { cle: "achat", nom: "reussite" }, issue: "reussite", mesures: { pourcent: 5 }, texte: "Le marchandage aboutit : tout coûte 5 % de moins ici, jusqu'à demain." };
    for (let i = 0; i < 20; i++) {
      evenements = [];
      await presentsDuTour(supabase, { ...base, eventId: `a-${i}`, text: "Je marchande, puis j'achète la cape.", detail, tempsLong: [marchande, ...types] });
      const texte = lireLaSceneDite(evenements[0]!.payload.scene)!.texte!;
      expect(texte).toMatch(/cape de laine/);
      expect(texte).toContain("C'est cher ici : la laine manque.");
      expect(texte).not.toMatch(/\d/);
      expect(lireLaSceneDite(evenements[0]!.payload.scene)!.tournures.some((t) => t.startsWith("marchandage"))).toBe(true);
    }
  });

  it("fait réagir la personne à qui l'on parle, sous le nom que le personnage lui connaît", async () => {
    const r = await presentsDuTour(supabase, base);
    expect(r.faits[0]).toMatch(/^Le vieux buveur .+, l'air .+\. Sa façon de parler : /);
    expect(r.sceneARelire).toBe(true);
    expect(ecritures.scenes[0]!.present[1]!.disposition).toBeTruthy();
  });

  it("V4-306 — un métier ne sert à le nommer que si sa page le montre, et si l'on sait qui il est", async () => {
    const encadre = (visibility_level: string) => [{ ...bloc(ODON, "infobox", { __v: 1, entries: [{ label: "Métier", value: "Aubergiste" }] }), visibility_level }];
    const textes = async () => {
      const lus: string[] = [];
      for (let i = 0; i < 20; i++) {
        evenements = [];
        await presentsDuTour(supabase, { ...base, text: surnom ? base.text : "Je demande à Odon Barrique ce qu'il sait.", eventId: `m-${i}` });
        lus.push(lireLaSceneDite(evenements[0]?.payload.scene)?.texte ?? "");
      }
      return lus.join("\n");
    };
    blocs = encadre("gm");
    expect(await textes()).not.toMatch(/aubergiste/i);
    // Vu par tous, mais le personnage ne le connaît que sous un surnom : il ne sait pas que c'est lui.
    blocs = encadre("public");
    expect(await textes()).not.toMatch(/aubergiste/i);
    surnom = null;
    expect(await textes()).toMatch(/l'aubergiste/i);
  });

  it("garde les faits au journal : le même tour raconté autrement les relit", async () => {
    const r = await presentsDuTour(supabase, base);
    expect(await faitsDesPresents(supabase, "s", "tour-1")).toEqual(r.faits);
    expect(await faitsDesPresents(supabase, "s", "autre")).toEqual([]);
    expect(evenements[0]!.payload).toMatchObject({ source: "presents", changes_text: [] });
    expect(evenements[0]!.payload).not.toHaveProperty("from_event");
  });

  it("dit la scène de ce qu'il a décidé (V4-226), sous le nom que le personnage connaît, à tous les crans", async () => {
    for (const sansRecit of [false, true]) {
      evenements = [];
      scene.present[1] = { entityId: ODON, zone: "near" };
      parole = { texte: "Le vieux buveur refuse le rendez-vous." };
      await presentsDuTour(supabase, { ...base, sansRecit });
      const dite = lireLaSceneDite(evenements[0]!.payload.scene)!;
      expect(dite.texte).toContain("Le vieux buveur");
      expect(dite.texte).toContain("refuse le rendez-vous.");
      expect(dite.texte).not.toContain("Odon");
      // La scène porte les faits : la ligne du tour ne les redit pas.
      expect(evenements[0]!.payload.changes_text).toEqual([]);
    }
  });

  it("nomme le lieu en entrant, et ne relit la météo qu'en entrant ou quand l'heure change", async () => {
    await presentsDuTour(supabase, { ...base, entre: true });
    expect(lireLaSceneDite(evenements[0]!.payload.scene)!.texte).toMatch(/le fanal/i);
    expect(ecritures.meteos).toHaveLength(1);
    await presentsDuTour(supabase, { ...base, eventId: "tour-2" });
    expect(ecritures.meteos).toHaveLength(1);
    scene.time = { day: 1, hour: 20, minute: 0 };
    evenements.reverse(); // le journal se relit du plus récent au plus ancien
    await presentsDuTour(supabase, { ...base, eventId: "tour-3" });
    expect(ecritures.meteos).toHaveLength(2);
  });

  it("sent ce que la lumière et le corps permettent, sans rien lire de trop (V4-307)", async () => {
    scene.time = { day: 1, hour: 23, minute: 0 };
    scene.lighting = "dark";
    const entrer = async (eventId: string) => {
      evenements = [];
      await presentsDuTour(supabase, { ...base, entre: true, eventId });
      return lireLaSceneDite(evenements[0]!.payload.scene)!;
    };
    const champs = async (n = 12) => {
      const lus = new Set<string>();
      for (let i = 0; i < n; i++) for (const t of (await entrer(`t-${i}`)).tournures) if (t.startsWith("champ:")) lus.add(t);
      return lus;
    };
    expect(await champs()).not.toContain("champ:penombre");
    // Une torche dans la main du personnage, ou un âtre dans la pièce.
    effets = [{ payload: { effectId: "lumiere", activationId: "a", source: PJ, conditions: [], endsOn: [], concentration: false, tokenGrants: null, tokenUsesLeft: 0, startedRound: null } }];
    expect(await champs()).toContain("champ:penombre");
    effets = [];
    atre = true;
    ecritures.effets.length = 0;
    const alAtre = await champs();
    expect(alAtre).toContain("champ:penombre");
    expect(alAtre).not.toContain("champ:noir");
    expect(ecritures.effets).toEqual([]);
    etats = [{ entity_id: PJ, state: { ...defaultRuntimeState(), hp: { current: 9, temp: 0 }, exhaustion: 2 } }];
    expect(await champs()).toContain("champ:corps_fatigue");
    scene.time = { day: 1, hour: 14, minute: 0 };
    scene.lighting = "bright";
    atre = false;
    await champs(2);
    expect(ecritures.effets).toEqual([]);
  });

  it("dit un départ une seule fois ; sans récit, la scène le marque dit", async () => {
    scene.life = { news: [{ id: "x", name: "La mendiante", change: "leave", told: false }] } as unknown as SceneState["life"];
    await presentsDuTour(supabase, base);
    expect(lireLaSceneDite(evenements[0]!.payload.scene)!.texte).toMatch(/la mendiante/i);
    expect(ecritures.scenes.at(-1)!.life!.news[0]!.told).toBe(false);
    await presentsDuTour(supabase, { ...base, eventId: "tour-2", sansRecit: true });
    expect(lireLaSceneDite(evenements[1]!.payload.scene)!.texte).not.toMatch(/la mendiante/i);
    expect(ecritures.scenes.at(-1)!.life!.news[0]!.told).toBe(true);
  });

  it("garde la façon de parler tirée sur la fiche, et la révèle ; celle du wiki l'emporte", async () => {
    blocs.push(bloc(ODON, "statblock", fiche("Humanoid")));
    await presentsDuTour(supabase, base);
    expect(ecritures.crees).toMatchObject([{ blockType: "personality", visibilityLevel: "gm" }]);
    expect(ecritures.facettes).toEqual([[ODON, "speech"]]);

    ecritures.crees.length = 0;
    blocs.push(bloc(ODON, "personality", { __v: 1, poles: [], speech: { register: "sec comme un coup de trique", tics: [] } }));
    const r = await presentsDuTour(supabase, base);
    expect(r.faits[0]).toContain("sec comme un coup de trique");
    expect([...ecritures.crees, ...ecritures.blocs]).toEqual([]);
  });

  it("montre la façade du MJ, jamais ce qui est ressenti", async () => {
    attitudes = [{ source_entity_id: ODON, axes: { friendship_hostility: -90 }, shown_axes: { friendship_hostility: 60 } }];
    expect((await presentsDuTour(supabase, base)).faits[0]).toMatch(/l'air (amical|chaleureux)\./);
  });

  it("laisse en paix les bêtes, les assommés, ceux qu'un état fige, ceux qui suivent leur maître", async () => {
    const muet = async () => (await presentsDuTour(supabase, base)).faits;
    scene.present[1] = { entityId: LOUP, zone: "near" };
    blocs = [bloc(LOUP, "statblock", fiche("Beast"))];
    // Déjà décrit (V4-320) : il ne reste que les gestes, et il n'en fait pas.
    connues.set(LOUP, new Set(["seen"]));
    expect(await muet()).toEqual([]);
    scene.present[1] = { entityId: ODON, zone: "near", disposition: "compagnon" };
    expect(await muet()).toEqual([]);
    scene.present[1] = { entityId: ODON, zone: "near" };
    scene.assommes = [{ entityId: ODON, locationId: "taverne", reveil: { day: 1, hour: 20, minute: 0 }, zone: "near" }];
    expect(await muet()).toEqual([]);
    // La scène dit le temps qu'il fait, jamais ces gens-là.
    for (const e of evenements) {
      expect(e.payload.gestes).toEqual({});
      expect(lireLaSceneDite(e.payload.scene)?.texte ?? "").not.toMatch(/Loup|buveur|Odon/);
    }
  });

  it("V4-320 — décrit une fois qui se voit, d'après ce que sa page montre, jamais ce qu'elle cache", async () => {
    const encadre = (visibility_level: string) => ({ ...bloc(ODON, "infobox", { __v: 1, entries: [{ label: "Yeux", value: "vairons" }, { label: "Cheveux", value: "roux" }] }), display: { label: "Traits physiques" }, visibility_level });
    const inventaire = bloc(ODON, "inventory", {
      ...(defaultBlockData("inventory") as Record<string, unknown>),
      items: [{ id: "cape", label: "Cape", qty: 1, equipped: true }, { id: "dague", label: "Dague", qty: 1, equipped: true, concealed: true }, { id: "lettre", label: "Lettre", qty: 1 }],
    });
    const lire = async (plus: object = {}) => {
      evenements = [];
      ecritures.facettes.length = 0;
      await presentsDuTour(supabase, { ...base, monde: { slug: "m", locale: "fr" }, ...plus });
      return lireLaSceneDite(evenements[0]!.payload.scene)?.texte ?? "";
    };
    blocs = [encadre("gm"), inventaire];
    expect(await lire()).not.toMatch(/vairons|roux/);
    blocs = [encadre("players"), inventaire];
    const texte = await lire();
    expect(texte).toMatch(/vairons/);
    expect(texte).toContain("objet cape");
    expect(texte).not.toMatch(/dague|lettre|Odon/);
    expect(ecritures.facettes).toContainEqual([ODON, "seen", "seen:i_cape"]);
    // Dans le noir, rien ne se voit ; ce qui a été décrit ne l'est plus.
    scene.lighting = "dark";
    expect(await lire()).not.toMatch(/vairons|roux/);
    // Sauf pour qui voit dans le noir : en gris, sans la couleur des yeux ; ou avec une torche.
    blocs = [{ ...encadre("players"), data: { __v: 1, entries: [{ label: "Yeux", value: "vairons" }, { label: "Coiffure", value: "tressés serré" }] } }, inventaire];
    nyctalope = true;
    const enGris = await lire();
    // La tournure du lot, pas son mot : « un monde sans couleurs » le dit aussi.
    expect(lireLaSceneDite(evenements[0]!.payload.scene)!.tournures.some((t) => t.startsWith("vue-gris:"))).toBe(true);
    expect(enGris).toMatch(/tressés serré/);
    expect(enGris).not.toMatch(/vairons/);
    nyctalope = false;
    torche = true;
    expect(await lire()).toMatch(/vairons/);
    scene.lighting = "bright";
    connues.set(ODON, new Set(["seen", "seen:i_cape"]));
    expect(await lire()).not.toMatch(/vairons|roux|cape/);
    // Une bête a sa première vue ; déguisée ou invisible, elle se tait.
    scene.present[1] = { entityId: LOUP, zone: "near" };
    blocs = [bloc(LOUP, "statblock", fiche("Beast"))];
    expect(await lire({ text: "J'attends." })).toMatch(/Loup/i);
    etats = [{ entity_id: LOUP, state: { ...defaultRuntimeState(), conditions: ["invisible"] } }];
    expect(await lire({ text: "J'attends." })).not.toMatch(/Loup/i);
  });

  it("rien en combat, rien pour qui n'est pas MJ de son monde", async () => {
    scene.activeCombatId = "combat";
    expect(await presentsDuTour(supabase, base)).toEqual({ faits: [], sceneARelire: false });
    scene.activeCombatId = null;
    admin = false;
    expect(await presentsDuTour(supabase, base)).toEqual({ faits: [], sceneARelire: false });
  });

  it("dit le décor en entrant, d'après le plan", async () => {
    const r = await presentsDuTour(supabase, { ...base, text: "J'entre.", entre: true });
    expect(r.faits[0]).toBe("Ce qui se remarque en entrant : le comptoir ; une sortie, au sud, vers l'extérieur.");
  });

  it("fait naître la personne qu'on appelle, et personne sur la route", async () => {
    const r = await presentsDuTour(supabase, { ...base, text: "J'appelle un garde !" });
    expect(ecritures.tires).toMatchObject([{ role: "garde" }]);
    expect(r.faits.at(-1)).toBe("À l'appel du personnage, une personne entre dans la scène : La personne à la cicatrice (garde, une cicatrice).");
  });

  it("joue la tentative avant le récit, avec le dé du moteur, et la garde avec les faits", async () => {
    blocs.push(bloc(ODON, "statblock", fiche("Humanoid")));
    attitudes = [{ source_entity_id: ODON, axes: { trust_distrust: -50 }, shown_axes: null }];
    let i = 0;
    while (ecritures.jets.length === 0 && i < 60) await presentsDuTour(supabase, { ...base, text: "J'attends.", eventId: `t${++i}` });
    expect(ecritures.jets).toMatchObject([{ npcId: ODON, npcName: "Le vieux buveur", action: "jauger", onPc: { pcEntityId: PJ } }]);
    expect(await faitsDesPresents(supabase, "s", `t${i}`)).toContain("Issue décidée par le moteur : réussite.");
  });

  it("V4-22 — ce que l'un d'eux dit rejoint les faits et le journal ; un rendez-vous annoncé se retient pour ne pas se redire", async () => {
    parole = { texte: "Le vieux buveur annonce un rendez-vous.", annonce: "odon|105|fanal" };
    blocs = [bloc(ODON, "statblock", fiche("Humanoid")), bloc(ODON, "personality", { ...(defaultBlockData("personality") as object), limits: ["Ne supporte pas le mensonge"] })];
    const r = await presentsDuTour(supabase, base);
    expect(r.faits.at(-1)).toBe(parole.texte);
    expect(ecritures.tablees[0]!.presents[0]).toMatchObject({ confidences: [{ repere: "limit:0", texte: "Ne supporte pas le mensonge" }], sait: [] });
    expect(await faitsDesPresents(supabase, "s", "tour-1")).toEqual(r.faits);
    await presentsDuTour(supabase, { ...base, eventId: "tour-2" });
    expect([...ecritures.tablees[1]!.dejaAnnonces]).toEqual(["odon|105|fanal"]);
  });

  it("V4-311 — revenir où l'on a tué le rappelle une fois, et seulement là ; le journal garde où l'on est entré", async () => {
    const acte = { id: "acte-1", kind: "meurtre", gravity: "marquant", placeEntityId: "taverne", occurredHour: 0, victimEntityId: null, isTrue: true };
    actes = [acte];
    const entrer = async (eventId: string) => {
      await presentsDuTour(supabase, { ...base, text: "J'entre.", entre: true, eventId });
      return evenements.at(-1)!.payload.scene as { tournures: string[]; passage?: unknown };
    };
    scene.time = { day: 3, hour: 19, minute: 0 };
    const [un, deux] = [await entrer("e-1"), await entrer("e-2")];
    expect(un.tournures.filter((t) => t.startsWith("rappel-lieu") || t === "rappel:acte-1")).toHaveLength(2);
    expect(deux.tournures.some((t) => t.startsWith("rappel"))).toBe(false);
    expect(un.passage).toMatchObject({ lieu: "taverne", piece: null });
    evenements = [];
    actes = [{ ...acte, placeEntityId: "ailleurs" }];
    expect((await entrer("e-3")).tournures.some((t) => t.startsWith("rappel"))).toBe(false);
  });

  it("V4-321 — la table voisine se cite dans la scène dite, jamais deux tours de suite ni par-dessus quelqu'un qui parle", async () => {
    surpris = { fait: "Le personnage surprend ces mots.", vue: { id: "v", phrases: [{ symbole: "entendu", situation: { lieu: "tavern" }, cases: { nom: "Joss", dit: "Le sel manque." } }], facettes: [] } };
    try {
      const r = await presentsDuTour(supabase, { ...base, text: "J'attends." });
      expect(r.faits).toContain("Le personnage surprend ces mots.");
      expect(lireLaSceneDite(evenements[0]?.payload.scene)?.texte).toMatch(/Joss[^]*« Le sel manque\. »|« Le sel manque\. »[^]*Joss/);
      expect(evenements[0]?.payload.entendu).toBe(true);
      expect((await presentsDuTour(supabase, { ...base, text: "J'attends.", eventId: "tour-2" })).faits).not.toContain("Le personnage surprend ces mots.");
      evenements = [];
      parole = { texte: "Odon dit bonjour." };
      expect((await presentsDuTour(supabase, { ...base, text: "J'attends." })).faits).not.toContain("Le personnage surprend ces mots.");
    } finally {
      surpris = null;
    }
  });

  describe("V4-228 — l'échange du tour", () => {
    const echange = { npcId: ODON, cle: "self" as const, minutes: 1 };
    beforeEach(() => {
      echanges.length = 0;
      blocs.push(bloc(ODON, "statblock", fiche("Humanoid")));
      parole = { texte: "Une parole tirée au hasard." };
      repondu = () => ({ texte: "Odon répond.", auJournal: { npc: ODON, cle: "self", sorte: "se_presenter", texte: "Odon répond." }, pourLeMj: { issue: "ment", couche: "gardee" }, sceneARelire: false });
    });

    it("tient lieu de la parole du tour ; le journal dit l'échange, et le reste va à part, au MJ seul", async () => {
      const r = await presentsDuTour(supabase, { ...base, echange });
      expect(echanges).toEqual([echange]);
      expect(ecritures.tablees).toEqual([]);
      expect(r.faits.at(-1)).toBe("Odon répond.");
      const [e] = evenements;
      expect(e!.payload.conversation).toMatchObject({ cle: "self", sorte: "se_presenter" });
      expect(JSON.stringify(e!.payload)).not.toMatch(/gardee|"ment"/);
      // Les deux se fusionnent à la lecture (`mergeGmDetails`) : jamais sous la même clé.
      expect(e!.gmDetails).toEqual({ conversation_mj: { issue: "ment", couche: "gardee" } });
    });

    it("une panne laisse le tour joué, sans parole de remplacement", async () => {
      vi.spyOn(console, "error").mockImplementationOnce(() => {});
      repondu = () => {
        throw new Error("base muette");
      };
      const r = await presentsDuTour(supabase, { ...base, echange });
      expect(r.faits.join(" ")).not.toContain("Une parole");
    });
  });
});
