import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { yearLength } from "@/src/core/calendar/sortKey";
import { emptyScene } from "@/src/core/rules/scene";
import { houseTitle } from "@/src/core/worldgen/history/timeline";

/** V3.2-158 — La base est simulée : on vérifie ce que les années écrivent, et où. */

const ecrits: string[] = [];
const monde = { frise: true, graine: 7 };
const an = (year: number) => ({ year, month: null, day: null, precision: "year", end: null, label: null });

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => DEFAULT_CALENDAR }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => monde.graine }));
vi.mock("@/src/server/repos/campaigns", () => ({ listPcEntityIdsForWorld: async () => ["defunt", "autre-pj"] }));
vi.mock("@/src/server/repos/entities", () => ({
  listEntitiesByKinds: async (_s: unknown, worldId: string, kinds: string[]) => {
    ecrits.push(`lit:${worldId}:${kinds.join(",")}`);
    if (kinds.includes("world_timeline")) return monde.frise ? [{ id: "frise" }] : [];
    return ["defunt", "autre-pj", "fille", "vieux", "deja-mort", "jeune"].map((id) => ({ id }));
  },
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id === "vieux" || id === "jeune").map((id) => ({ id: `fiche-${id}`, entity_id: id, version: 1, display: {}, visibility_level: "public", visibility_scope_id: null, data: { age: id === "vieux" ? 400 : 20 } })),
  listBlocksByTypesForEntities: async () => [
    { id: "gen", block_type: "generated_world", data: { __v: 1, world: { states: [{ id: "s1", name: "Tarnelle" }], presentYear: 1000 }, places: [], factions: [] } },
    { id: "bloc-frise", block_type: "timeline", version: 3, display: {}, visibility_level: "public", visibility_scope_id: null, data: { __v: 1, entries: [{ id: "history:house:orsel:s1", date: an(900), kind: "founding", title: houseTitle("Orsel"), summary: "", visibility: { level: "gm", scopeId: null } }], groupBy: "none" } },
  ],
}));
vi.mock("@/src/core/schemas/blocks/generatedWorld", () => ({ zGeneratedWorldBlockData: { safeParse: (d: unknown) => ({ success: true, data: d }) } }));
vi.mock("@/src/server/repos/runtimeState", () => ({ listRuntimeStatesForCampaign: async () => [{ entity_id: "deja-mort", state: { death_saves: { success: 0, fail: 3 } } }] }));
vi.mock("@/src/core/schemas/runtimeState", () => ({ zRuntimeState: { safeParse: (s: unknown) => ({ success: true, data: s }) } }));
vi.mock("@/src/server/services/runtimeState", () => ({
  applyRuntimeStateChange: async (_s: unknown, p: { entityId: string; campaignId: string }) => {
    ecrits.push(`mort:${p.campaignId}:${p.entityId}`);
  },
}));
vi.mock("@/src/server/services/blocks", () => ({
  updateBlockContent: async (_s: unknown, p: { id: string; data: { entries?: { id: string }[] } }) => {
    ecrits.push(p.id === "bloc-frise" ? `frise:${(p.data.entries ?? []).filter((e) => e.id.startsWith("apres:")).length}` : `fiche:${p.id}`);
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/pageDuDefunt", () => ({
  ecrireSurLaPage: async (_s: unknown, p: { entityId: string; texte: string }) => {
    ecrits.push(`page:${p.entityId}:${p.texte}`);
  },
}));

const { laisserPasserLesAnnees } = await import("./soloAnnees");
const supabase = {} as SupabaseClient<Database>;
const scene = { ...emptyScene("lieu", { day: 4, hour: 22, minute: 0 }), releve: true as const };

beforeEach(() => {
  ecrits.length = 0;
  monde.frise = true;
  monde.graine = 7;
});

describe("laisserPasserLesAnnees (V3.2-158)", () => {
  it("fait mourir les très vieux dans la partie, épargne le défunt, les PJ et l'héritier, puis avance la scène", async () => {
    const apres = await laisserPasserLesAnnees(supabase, { campaignId: "c", worldId: "w", userId: "u", defuntId: "defunt", mois: 300, scene, epargnes: ["fille"] });
    expect(ecrits).toContain("mort:c:vieux");
    expect(ecrits.filter((e) => e.startsWith("mort:")).every((e) => ["mort:c:vieux", "mort:c:jeune"].includes(e))).toBe(true);
    expect(ecrits.some((e) => /mort:c:(defunt|autre-pj|fille|deja-mort)$/.test(e))).toBe(false);
    // Le calendrier par défaut n'a pas de date du jour : ni date sur la fiche, ni année dans la phrase.
    expect(ecrits).not.toContain("fiche:fiche-vieux");
    expect(ecrits).toContain("page:vieux:Est décédé·e pendant les années qui ont suivi la mort du personnage précédent.");
    expect(apres.time).toEqual({ day: 4 + 25 * yearLength(DEFAULT_CALENDAR), hour: 22, minute: 0 });
    expect(apres.absence?.mois).toBe(300);
    expect(apres.absence?.faits[0]).toBe("Vingt-cinq ans ont passé depuis la mort du personnage précédent.");
    expect(apres.releve).toBe(true);
    // Rien d'autre que le monde de la partie n'est lu.
    expect(ecrits.filter((e) => e.startsWith("lit:")).every((e) => e.startsWith("lit:w:"))).toBe(true);
  });

  it("écrit les avènements dans la frise et les raconte, quand le monde est né d'une carte", async () => {
    // Une fin de règne sur vingt par an : sur vingt-cinq ans, la plupart des graines en voient une.
    let apres = scene as Awaited<ReturnType<typeof laisserPasserLesAnnees>>;
    for (monde.graine = 1; monde.graine < 30 && !ecrits.some((e) => e.startsWith("frise:")); monde.graine++) {
      ecrits.length = 0;
      apres = await laisserPasserLesAnnees(supabase, { campaignId: "c", worldId: "w", userId: "u", defuntId: "defunt", mois: 300, scene, epargnes: [] });
    }
    const frise = ecrits.find((e) => e.startsWith("frise:"));
    expect(frise).toBeDefined();
    const racontees = (apres.absence?.faits ?? []).filter((f) => f.includes("Tarnelle"));
    expect(racontees.length).toBeGreaterThan(0);
    expect(racontees[0]).toMatch(/^En 10[0-2]\d, à Tarnelle, /);
  });

  it("un monde fait à la main n'a pas de règnes : la frise n'est pas touchée", async () => {
    monde.frise = false;
    await laisserPasserLesAnnees(supabase, { campaignId: "c", worldId: "w", userId: "u", defuntId: "defunt", mois: 120, scene, epargnes: [] });
    expect(ecrits.some((e) => e.startsWith("frise:"))).toBe(false);
  });
});
