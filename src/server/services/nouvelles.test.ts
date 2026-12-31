import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { startCalendar } from "@/src/core/calendar/startDate";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";

/** V4-46 — Câblage des nouvelles : les délais gardés dans la scène, l'annonce liée au tour. Les règles sont testées dans `src/core/worldgen/nouvelles.test.ts`. */

const PJ = "pj";
const faits: { scene: { sessionEventId: string; presentIds: string[] }; faits: { gravity: string; phrase?: string }[] }[] = [];
const souvenirs: { sourceEntityId: string; sessionEventId?: string | null }[] = [];
let lectures = 0;

const [ici, ailleurs] = MONDE_ESSAI.links.map((l) => [l.a, l.b])[0]!;
const ville = { ...MONDE_ESSAI.sites[0]!.settlement };

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: async (_s: unknown, scene: (typeof faits)[number]["scene"], f: (typeof faits)[number]["faits"]) => faits.push({ scene, faits: f }) }));
vi.mock("@/src/server/services/psyche", () => ({
  addAttitudeEvent: async (_s: unknown, p: (typeof souvenirs)[number]) => {
    souvenirs.push(p);
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/lieuxAlentour", () => ({
  lireLaCarte: async () => {
    lectures++;
    return { map: { world: MONDE_ESSAI, history: undefined } };
  },
}));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => startCalendar("gregorian", { mode: "exact", month: 1, day: 1 }, 1200, 1) }));
vi.mock("@/src/server/services/effetsDIntrigue", () => ({ weekOfDay: (d: number) => Math.floor(d / 7) }));
let langues = "Commun";
const FICHE = { __v: 1, size: "M", creature_type: "humanoïde", ac: { value: 10 }, hp: { value: 4 }, speed: "9 m", abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, traits: [], actions: [], reactions: [], legendary_actions: [] };
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async () => [{ entity_id: "bram", data: { ...FICHE, languages: langues } }],
  listBlocksOfTypeForWorld: async () => [
    { entity_id: "page-ici", data: { ...ville, siteId: ici } },
    { entity_id: "page-ailleurs", data: { ...ville, siteId: ailleurs } },
    { entity_id: "page-sans-carte", data: ville },
    { entity_id: "page-perdue", data: { ...ville, siteId: "nulle-part" } },
  ],
}));

const denonciations: { delit: string }[] = [];
let de = 0;
const confiance: { source_entity_id: string; axes: object; shown_axes: null }[] = [];
vi.mock("@/src/server/services/justice", () => ({
  prisDansLOmbre: async (_s: unknown, p: { scene: object; delit: string }) => {
    denonciations.push(p);
    return { scene: { ...p.scene, justice: { "page-ici": { delit: p.delit } } }, poursuivi: true };
  },
}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => de } }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => confiance }));

const { annoncerLaNouvelle, aTaireIci, connaitreLesDelais } = await import("./nouvelles");
const supabase = {} as SupabaseClient<Database>;

const scene = {
  locationId: "taverne",
  time: { day: 10, hour: 12, minute: 0 },
  present: [{ entityId: "bram", zone: "near" }, { entityId: PJ, zone: "near" }],
  sketches: [],
  life: { locationId: "taverne", cityId: "page-ici", settlement: { ...ville, siteId: ici } },
} as unknown as SceneState;

beforeEach(() => {
  faits.length = 0;
  souvenirs.length = 0;
  lectures = 0;
});

describe("connaitreLesDelais — V4-46", () => {
  it("garde le délai vers chaque ville de la carte, et ne relit rien tant qu'il vaut", async () => {
    const s = await connaitreLesDelais(supabase, { worldId: "w", scene });
    expect(s.delaisDeNouvelles).toMatchObject({ cityId: "page-ici", week: 1 });
    expect(s.delaisDeNouvelles!.heures["page-ici"]).toBe(0);
    expect(s.delaisDeNouvelles!.heures["page-ailleurs"]).toBeGreaterThan(24);
    expect(s.delaisDeNouvelles!.heures["page-perdue"]).toBeNull();
    expect(s.delaisDeNouvelles!.heures).not.toHaveProperty("page-sans-carte");
    expect(await connaitreLesDelais(supabase, { worldId: "w", scene: s })).toBe(s);
    expect(lectures).toBe(1);
  });

  it("hors d'une ville de la carte, rien n'est lu", async () => {
    await connaitreLesDelais(supabase, { worldId: "w", scene: { ...scene, life: undefined } });
    expect(lectures).toBe(0);
  });
});

describe("annoncerLaNouvelle — V4-46", () => {
  const arrivee = {
    ...scene,
    delaisDeNouvelles: { cityId: "page-ici", week: 1, heures: { "page-ailleurs": 90 } },
    nouvellesSues: [{ id: "ev-1", key: "epidemie", cityId: "page-ailleurs", ville: "Clairval", phrase: "Une fièvre court.", heure: 200, dites: [] }],
  } as SceneState;
  const p = { texte: "J'annonce à tous qu'une fièvre court à Clairval.", worldId: "w", campaignId: "c", callerId: "u", pcEntityId: PJ, pcName: "Ash", sessionEventId: "tour-1" };

  it("arrivé avant la nouvelle, le personnage l'annonce : la ville la sait, les présents s'en souviennent, un haut fait naît, liés au tour", async () => {
    const r = (await annoncerLaNouvelle(supabase, { ...p, scene: arrivee }))!;
    expect(r.scene.nouvellesSues![0]!.dites).toEqual(["page-ici"]);
    expect(r.fait).toContain("Clairval");
    expect(faits).toMatchObject([{ scene: { sessionEventId: "tour-1", presentIds: ["bram"] }, faits: [{ gravity: "notable", phrase: expect.stringContaining("Clairval") }] }]);
    expect(souvenirs).toMatchObject([{ sourceEntityId: "bram", sessionEventId: "tour-1" }]);
    // La redire n'apprend plus rien à personne.
    expect(await annoncerLaNouvelle(supabase, { ...p, scene: r.scene })).toBeNull();
  });

  it("après la nouvelle, seul, en combat ou sans la dire : rien", async () => {
    expect(await annoncerLaNouvelle(supabase, { ...p, scene: { ...arrivee, time: { ...arrivee.time, day: 40 } } })).toBeNull();
    expect(await annoncerLaNouvelle(supabase, { ...p, scene: { ...arrivee, present: [] } })).toBeNull();
    expect(await annoncerLaNouvelle(supabase, { ...p, scene: { ...arrivee, activeCombatId: "cb" } })).toBeNull();
    expect(await annoncerLaNouvelle(supabase, { ...p, scene: arrivee, texte: "Je commande une bière." })).toBeNull();
    expect(faits).toEqual([]);
  });
});

describe("dire ce que le pouvoir tait — V4-347", () => {
  // Une emprise totale tait tout ; un pouvoir sans partage a ses délateurs.
  const surveillee = { ...ville, siteId: ici, history_present: { ...(ville.history_present ?? {}), speech: 1, traces: [{ key: "strong_rule", since: 1100, borrowed: false }] } };
  const muette = {
    ...scene,
    life: { ...scene.life!, settlement: surveillee, regime: { grip: 90, legitimacy: 0 } },
    delaisDeNouvelles: { cityId: "page-ici", week: 1, heures: { "page-ailleurs": 90 }, parole: { memeEtat: ["page-ailleurs"], defaites: [] } },
    nouvellesSues: [{ id: "ev-1", key: "disette", cityId: "page-ailleurs", ville: "Clairval", phrase: "Le pain manque.", heure: 0, dites: [] }],
  } as unknown as SceneState;
  const p = { texte: "Je raconte que le pain manque à Clairval.", worldId: "w", campaignId: "c", callerId: "u", pcEntityId: PJ, pcName: "Ash", sessionEventId: "tour-1", scene: muette };
  beforeEach(() => {
    denonciations.length = 0;
    confiance.length = 0;
    de = 0;
  });

  it("dénoncé par qui ne lui fait pas confiance ; jamais par qui la lui donne ; jamais quand le dé l'épargne", async () => {
    const r = (await annoncerLaNouvelle(supabase, p))!;
    expect(denonciations).toMatchObject([{ delit: "sedition" }]);
    expect(r.fait).toContain("sédition");
    expect(r.scene.justice).toMatchObject({ "page-ici": { delit: "sedition" } });
    confiance.push({ source_entity_id: "bram", axes: { trust_distrust: 40 }, shown_axes: null });
    expect(await annoncerLaNouvelle(supabase, p)).toBeNull();
    confiance.length = 0;
    de = 999;
    expect(await annoncerLaNouvelle(supabase, p)).toBeNull();
    expect(denonciations).toHaveLength(1);
  });

  it("dit avec les mains à qui les lit, personne ne l'entend ; il faut connaître les signes, et qu'on les connaisse (V4-383)", async () => {
    const signes = (regles: string[]) => ({ ...p, texte: "Je raconte en signes que le pain manque à Clairval.", scene: { ...muette, langues: { [PJ]: { origine: { key: "common", name: "Commun" }, choisies: [], regles, dites: [] } }, life: { ...muette.life!, settlement: { ...surveillee, history_present: { ...surveillee.history_present, languages: { rules: 1, people: { key: "common", name: "Commun" } } } } } } as unknown as SceneState });
    langues = "Commun, Langue des signes commune";
    await annoncerLaNouvelle(supabase, signes(["common-sign"]));
    expect(denonciations).toEqual([]);
    await annoncerLaNouvelle(supabase, signes([]));
    expect(denonciations).toHaveLength(1);
    langues = "Commun";
    expect((await annoncerLaNouvelle(supabase, signes(["common-sign"])))!.fait).toContain("Personne ici ne connaît la langue des signes");
    expect(denonciations).toHaveLength(1);
  });

  it("sans nommer la ville, parler de pain ne dénonce personne", async () => {
    expect(await annoncerLaNouvelle(supabase, { ...p, texte: "Je dis bonjour et je demande du pain." })).toBeNull();
    expect(denonciations).toEqual([]);
  });

  it("l'écran ne le rappelle qu'à qui connaît la loi, et ne dit rien au réglage simple", () => {
    expect(aTaireIci(muette, false)).toEqual([]);
    expect(aTaireIci(muette, true)).toEqual([{ ville: "Clairval", sujet: "famine", surveille: true }]);
    expect(aTaireIci({ ...muette, life: { ...muette.life!, settlement: { ...ville, siteId: ici } } } as SceneState, true)).toEqual([]);
  });

  it("les villes du même État et les conquêtes ne se lisent qu'au réglage vivant", async () => {
    const simple = await connaitreLesDelais(supabase, { worldId: "w", scene });
    expect(simple.delaisDeNouvelles).not.toHaveProperty("parole");
    const vivant = await connaitreLesDelais(supabase, { worldId: "w", scene: { ...muette, delaisDeNouvelles: undefined } as SceneState });
    expect(vivant.delaisDeNouvelles!.parole).toEqual({ memeEtat: [], defaites: [] });
  });
});
