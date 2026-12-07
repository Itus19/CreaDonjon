import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { yearLength } from "@/src/core/calendar/sortKey";
import { emptyScene } from "@/src/core/rules/scene";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { simulateHistory } from "@/src/core/worldgen/history/simulate";
import { compresserInstantane, decompresserInstantane, zInstantaneGarde } from "@/src/core/worldgen/history/sim/instantane";
import { blocHistoire } from "@/src/core/worldgen/history/histoire";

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
  base.set("gen", bloc("gen", "frise", "generated_world", { __v: 1, world: MONDE_ESSAI, places: [{ siteId: "v-hornver", entity: { kind: "entity", id: "page-hornver" } }, { siteId: "v-berton", entity: { kind: "entity", id: "page-berton" } }], factions: [{ stateId: "s-grania", entity: { kind: "entity", id: "page-grania" } }, { stateId: "s-vriia", entity: { kind: "entity", id: "page-vriia" } }], history: chronique.summary, simulation }));
  base.set("bloc-frise", bloc("bloc-frise", "frise", "timeline", { __v: 1, entries: [], groupBy: "none" }));
  base.set("ville-hornver", bloc("ville-hornver", "page-hornver", "settlement", MONDE_ESSAI.sites[0]!.settlement));
  for (const page of ["grania", "vriia", "berton"]) base.set(`histoire-${page}`, bloc(`histoire-${page}`, `page-${page}`, "text", blocHistoire([{ year: 54, text: "Naissance." }]), "Histoire"));
}

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => calendrier }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 7 }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByKinds: async () => [{ id: "frise" }] }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => [...base.keys()].map(lire).filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type)),
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[], type: string) => [...base.keys()].map(lire).filter((b) => ids.includes(b.entity_id) && b.block_type === type),
}));
vi.mock("@/src/server/repos/relations", () => ({ listRelationsOfTypeFromSources: async () => [] }));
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
const derniereAnnee = () => zInstantaneGarde.parse((base.get("gen")!.data as { simulation: unknown }).simulation).derniereAnnee;
const tick = (jourAvant: number, jour: number) => faireVivreLAnneeDeJeu(supabase, { campaignId: "c", worldId: "w", userId: "u", jourAvant, scene: scene(jour) });

beforeEach(() => {
  ecritures.length = 0;
  remplir();
});

describe("faireVivreLAnneeDeJeu (V3.2-196)", () => {
  it("franchir une année de jeu fait passer un an au monde : l'année qui vient de finir", async () => {
    expect(derniereAnnee()).toBe(353);
    const r = await tick(AN, AN + 1);
    expect(r.passees).toBe(1);
    expect(derniereAnnee()).toBe(354);
    expect(ecritures[0]).toBe("gen");
    const etat = await decompresserInstantane(zInstantaneGarde.parse((base.get("gen")!.data as { simulation: unknown }).simulation));
    expect(etat.etat.year).toBe(355);
    // Le résumé suit : son présent est celui de l'année nouvelle.
    expect((base.get("gen")!.data as { history: { present: unknown } }).history.present).toBeDefined();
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
    const g = base.get("gen")!;
    const data = { ...(g.data as Record<string, unknown>) };
    delete data.simulation;
    base.set("gen", { ...g, data });
    const r = await tick(AN, AN + 1);
    expect(r.passees).toBe(0);
    expect(ecritures).toEqual([]);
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
