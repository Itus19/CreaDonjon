import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { startCalendar } from "@/src/core/calendar/startDate";
import type { SceneState } from "@/src/core/rules/scene";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";

/** V4-348 — Câblage des bruits : le jet posé avant le tour, ce qu'on paie, ce qu'on risque, et les semaines. Les règles sont testées dans `src/core/rules/bruits.test.ts`. */

const PJ = "pj";
let bourse = 100_000;
/** Ce que rend le dé, borné à ses faces. */
let de = 0;
let recherches = 0;
let enBase: SceneState | null = null;
const souvenirs: { sourceEntityId: string; targetEntityId: string }[] = [];
const affaires: string[] = [];
const PAGES = [
  { id: "page-ici", name: "Brumeval", slug: "b", entity_kind: "location" },
  { id: "page-loin", name: "Marenque", slug: "m", entity_kind: "location" },
  { id: PJ, name: "Ash", slug: "a", entity_kind: "character" },
  { id: "orsan", name: "Orsan Vell", slug: "o", entity_kind: "character" },
];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: (n: number) => Math.min(n - 1, de) } }));
vi.mock("@/src/server/services/effetsDIntrigue", () => ({ weekOfDay: (d: number) => Math.floor((d - 1) / 7) }));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: async () => 0 }));
vi.mock("@/src/server/services/lieuxAlentour", () => ({ lireLaCarte: async () => null }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => null }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: PJ }) }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({
  lireLaBourse: async () => bourse,
  bouger: async (_s: unknown, _p: unknown, cp: number) => {
    bourse += cp;
    return true;
  },
}));
vi.mock("@/src/server/services/psyche", () => ({
  addAttitudeEvent: async (_s: unknown, p: (typeof souvenirs)[number]) => {
    souvenirs.push(p);
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/justice", () => ({
  prisDansLOmbre: async (_s: unknown, p: { scene: object; delit: string }) => {
    affaires.push(p.delit);
    return { scene: p.scene, poursuivi: true };
  },
}));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => [] }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [], listBlocksOfTypeForWorld: async () => [] }));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => enBase,
  putSceneState: async (_s: unknown, p: { state: SceneState }) => {
    enBase = p.state;
  },
}));
vi.mock("@/src/server/repos/entities", () => ({
  listEntitiesByIds: async (_s: unknown, ids: string[]) => PAGES.filter((e) => ids.includes(e.id)),
  searchEntitiesInWorld: async (_s: unknown, _w: string, q: string) => {
    recherches++;
    return PAGES.filter((e) => e.name.includes(q));
  },
}));

const { ddPourLaParole, lireTesBruits, paroleAuDe, reglerLesBruits, repondreSurLaParole } = await import("./bruits");
const { semaineDesBruits } = await import("./bruitsDeLaSemaine");
const supabase = {} as SupabaseClient<Database>;
const calendrier = startCalendar("gregorian", { mode: "exact", month: 1, day: 1 }, 1200, 1);

const page = MONDE_ESSAI.sites[0]!;
const ville = { ...page.settlement, siteId: page.id, population: 8_000, history_present: { ...(page.settlement.history_present ?? {}), speech: 1 as const } };
const scene = (x: { jour?: number; simple?: boolean; regime?: object; traces?: object[] } = {}): SceneState =>
  ({
    locationId: "marche",
    time: { day: x.jour ?? 100, hour: 12, minute: 0 },
    present: [{ entityId: "bram", zone: "near" }, { entityId: PJ, zone: "near" }],
    sketches: [],
    life: { locationId: "marche", cityId: "page-ici", workers: [], settlement: { ...ville, history_present: x.simple ? undefined : { ...ville.history_present, ...(x.traces ? { traces: x.traces } : {}) } }, regime: { grip: 40, legitimacy: 0, prosperity: 0, stability: 0, cohesion: 0, crime: 0, corruption: 0, ...x.regime } },
    delaisDeNouvelles: { cityId: "page-ici", week: 14, heures: { "page-ici": 0, "page-loin": 192 } },
  }) as unknown as SceneState;
const qui = { campaignId: "c", worldId: "w", pcEntityId: PJ, callerId: "u", sessionEventId: "tour-1" };
const dd = (s: SceneState, phrase: string) => {
  enBase = s;
  return ddPourLaParole(supabase, { worldId: "w", campaignId: "c", entityId: PJ, phrase });
};
const jouer = (s: SceneState, texte: string) => repondreSurLaParole(supabase, { ...qui, scene: s, texte });

beforeEach(() => {
  bourse = 100_000;
  de = 0;
  recherches = 0;
  souvenirs.length = 0;
  affaires.length = 0;
});

const BRUIT = "Je fais courir le bruit que l'acier du maître de guilde casse.";

describe("lancer un bruit au dé", () => {
  it("le moteur pose la compétence et le DD ; réussi, le bruit naît faux, et se dit aussitôt", async () => {
    expect(await dd(scene(), BRUIT)).toEqual({ competence: "deception", dc: 16 });
    // Le tour sans dé laisse le jet répondre.
    expect((await jouer(scene(), BRUIT)).faits).toEqual([]);
    const faits = await paroleAuDe(supabase, { ...qui, texte: BRUIT, reussi: true });
    expect(faits[0]).toContain("Un bruit part au marché");
    expect(enBase!.bruits!.liste).toMatchObject([{ par: "pc", vrai: false, cityId: "page-ici", ville: "Brumeval", siteId: page.id }]);
    expect(enBase!.fils!.faits.map((f) => f.phrase)).toEqual(["Au marché, on raconte : « l'acier du maître de guilde casse. »"]);
  });
  it("raté, il ne prend pas, et l'on ne réessaie pas le même jour", async () => {
    enBase = scene();
    await paroleAuDe(supabase, { ...qui, texte: BRUIT, reussi: false });
    expect(enBase!.bruits!.liste).toEqual([]);
    expect(await dd(enBase!, BRUIT)).toBe("sans");
    expect((await jouer(enBase!, BRUIT)).faits[0]).toContain("déjà essayé");
  });
  it("vrai quand il redit une nouvelle que le personnage tient : on le dit à la Persuasion", async () => {
    const s = { ...scene(), nouvellesSues: [{ id: "ev", key: "epidemie", cityId: "page-loin", ville: "Marenque", phrase: "Une fièvre court.", heure: 0, dites: [] }] } as SceneState;
    expect(await dd(s, "Je fais courir le bruit que la fièvre est à Marenque")).toMatchObject({ competence: "persuasion" });
    await paroleAuDe(supabase, { ...qui, texte: "Je fais courir le bruit que la fièvre est à Marenque", reussi: true });
    expect(enBase!.bruits!.liste[0]!.vrai).toBe(true);
  });
  it("sur une personne du wiki, les présents changent de regard", async () => {
    enBase = scene();
    await paroleAuDe(supabase, { ...qui, texte: "Je fais courir le bruit que Orsan Vell a trahi les siens", reussi: true });
    expect(enBase!.bruits!.liste[0]!.sujet).toEqual({ genre: "person", id: "orsan", nom: "Orsan Vell" });
    expect(souvenirs).toMatchObject([{ sourceEntityId: "bram", targetEntityId: "orsan" }]);
  });
  it("un monde simple, ou une phrase ordinaire : la phrase suit son cours, sans une lecture", async () => {
    expect(await dd(scene({ simple: true }), BRUIT)).toBeNull();
    expect(await dd(scene(), "Je demande une chambre")).toBeNull();
    expect(recherches).toBe(0);
  });
});

describe("payer, placarder, écrire", () => {
  it("un barde se paie ; le crieur refuse ce qui blesse le pouvoir, et ne prend rien", async () => {
    const r = await jouer(scene(), "Je paie un barde pour raconter que l'acier du maître casse");
    expect(r.scene.bruits!.liste[0]!.voix).toBe("pedlars");
    expect(bourse).toBeLessThan(100_000);
    const avant = bourse;
    expect((await jouer(scene(), "Je paie un crieur pour annoncer que le seigneur a fui")).scene.bruits).toBeUndefined();
    expect(bourse).toBe(avant);
    bourse = 1;
    expect((await jouer(scene(), "Je paie un barde pour raconter que l'acier casse")).faits[0]).toContain("bourse");
  });
  it("vu à placarder sur un sujet qu'on tait : de la sédition ; pas vu, rien", async () => {
    const tenue = scene({ regime: { grip: 90 }, traces: [{ key: "strong_rule", since: 1100, borrowed: false }] });
    const r = await jouer(tenue, "Je placarde que les greniers du seigneur sont vides");
    expect(r.scene.bruits!.liste).toHaveLength(1);
    expect(affaires).toEqual(["sedition"]);
    de = 999;
    affaires.length = 0;
    await jouer(tenue, "Je placarde que les greniers du seigneur sont vides");
    expect(affaires).toEqual([]);
  });
  it("une lettre ne va que dans une ville que la route atteint", async () => {
    const r = await jouer(scene(), "J'écris une lettre à Marenque pour dire que l'acier casse");
    expect(r.scene.bruits!.liste[0]).toMatchObject({ voix: "letters", vers: "page-loin" });
    expect(r.scene.fils!.faits).toEqual([]);
    expect((await jouer(scene(), "J'écris une lettre à Nulleville pour dire que l'acier casse")).faits[0]).toContain("Aucune route");
  });
});

describe("les semaines : le bruit du §9.8", () => {
  const vivre = async (s: SceneState, jour: number) => {
    const semaine = semaineDesBruits({ scene: { ...s, time: { ...s.time, day: jour } }, toWeek: Math.floor((jour - 1) / 7), calendrier });
    const regle = await reglerLesBruits(supabase, { ...qui, scene: semaine.scene });
    return { scene: regle.scene, faits: [...semaine.faits, ...regle.faits], locaux: semaine.locaux };
  };
  const lancer = async (): Promise<SceneState> => {
    enBase = scene();
    await paroleAuDe(supabase, { ...qui, texte: "Je fais courir le bruit que Orsan Vell vend de l'acier qui casse", reussi: true });
    souvenirs.length = 0;
    return enBase!;
  };
  it("le maître dément, remonte à l'auteur : rancune, fraude, et une riposte que le personnage dément", async () => {
    const s = await lancer();
    de = 19;
    const r = await vivre(s, 121);
    expect(souvenirs).toEqual([expect.objectContaining({ sourceEntityId: "orsan", targetEntityId: PJ })]);
    expect(affaires).toEqual(["fraud"]);
    const [premier, riposte] = r.scene.bruits!.liste;
    expect(premier).toMatchObject({ dementi: { par: "target", tenu: true }, regle: true });
    expect(riposte).toMatchObject({ par: "npc", auteur: { id: "orsan" }, sujet: { id: PJ }, vrai: false });
    expect(r.locaux.length).toBeGreaterThan(0);
    // Une semaine de plus ne le refait pas payer.
    souvenirs.length = 0;
    await vivre(r.scene, 128);
    expect(souvenirs).toEqual([]);
    const phrase = "Je démens le bruit : « Ash vend des mensonges à qui les paie ».";
    expect(await dd({ ...r.scene, time: { ...r.scene.time, day: 121 } }, phrase)).toEqual({ competence: "persuasion", dc: 12 });
    await paroleAuDe(supabase, { ...qui, texte: phrase, reussi: true });
    expect(enBase!.bruits!.liste[1]!.dementi).toMatchObject({ par: "pc", tenu: true });
  });
  it("sans chance pour eux, il court toujours ; un bruit sur le pouvoir pèse une fois sur l'histoire", async () => {
    enBase = scene();
    await paroleAuDe(supabase, { ...qui, texte: "Je fais courir le bruit que le seigneur a fui", reussi: true });
    const r = await vivre(enBase!, 121);
    expect(affaires).toEqual([]);
    expect(r.scene.faitsQuiPesent).toMatchObject([{ genre: "choc_de_regime", agregat: "stability", force: -4, ville: page.id }]);
    expect((await vivre(r.scene, 128)).scene.faitsQuiPesent).toEqual(r.scene.faitsQuiPesent);
  });
  it("étouffé, il se tait ; il s'échappe, et repart deux fois plus fort", async () => {
    const s = await lancer();
    const tu = await jouer(s, "Je paie pour faire taire le bruit : « l'acier qui casse ».");
    expect(tu.scene.fils!.faits).toEqual([]);
    de = 19;
    const r = await vivre(tu.scene, 108);
    expect(r.faits.join(" ")).toContain("deux fois plus fort");
    expect(r.scene.bruits!.liste[0]).toMatchObject({ force: 2 });
  });
  it("sans bruit, rien ne se lit ni ne change", async () => {
    const s = scene();
    expect(semaineDesBruits({ scene: s, toWeek: 20, calendrier }).scene).toBe(s);
  });
});

it("la carte dit ce qu'il fait dire et les voix d'ici, jamais si le bruit est vrai", async () => {
  enBase = scene();
  await paroleAuDe(supabase, { ...qui, texte: BRUIT, reussi: true });
  const lignes = await lireTesBruits(supabase, { campaignId: "c", userId: "u" });
  expect(lignes[0]!.ville).toBe("Brumeval");
  expect(lignes[0]!.gestes.map((g) => g.cle)).toContain("courir");
  expect(lignes[1]!.texte).toBe("Tu fais dire, au marché : « l'acier du maître de guilde casse ». On le dit ici.");
  expect(JSON.stringify(lignes)).not.toMatch(/vrai|faux/);
  enBase = scene({ simple: true });
  expect(await lireTesBruits(supabase, { campaignId: "c", userId: "u" })).toEqual([]);
});
