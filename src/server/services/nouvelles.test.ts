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
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksOfTypeForWorld: async () => [
    { entity_id: "page-ici", data: { ...ville, siteId: ici } },
    { entity_id: "page-ailleurs", data: { ...ville, siteId: ailleurs } },
    { entity_id: "page-sans-carte", data: ville },
    { entity_id: "page-perdue", data: { ...ville, siteId: "nulle-part" } },
  ],
}));

const { annoncerLaNouvelle, connaitreLesDelais } = await import("./nouvelles");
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
