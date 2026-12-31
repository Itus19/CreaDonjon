import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { zLanguageBlockData } from "@/src/core/schemas/blocks/language";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { simulateHistory } from "@/src/core/worldgen/history/simulate";
import { villeAuPresent } from "@/src/core/worldgen/toWorldExport";
import { parlersDIci } from "@/src/core/worldgen/parlers";

/** V4-382 — la page d'une langue : quand elle naît, ce qu'elle garde, ce qu'elle laisse partir vers l'écran. */

interface Bloc { id: string; version: number; display: object; visibility_level: string; visibility_scope_id: null; entity_id: string; entity_slug: string; data: unknown }
let pages: Bloc[] = [];
let decouvertes: string[] = [];
let carteLue = 0;

const world = { ...MONDE_ESSAI, langues: "peoples" as const };
const history = simulateHistory(world, { years: 200 }).summary!;
const site = world.sites.find((s) => (villeAuPresent(s, history, world).history_present?.languages) !== undefined)!;
const ville = villeAuPresent(site, history, world);
const ici = parlersDIci(ville.history_present!.languages!);

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksOfTypeForWorld: async () => pages, listBlocksByTypeForEntities: async (_s: unknown, [id]: string[]) => (id === "v" ? [{ data: ville }] : []) }));
vi.mock("@/src/server/repos/entities", () => ({ getEntityById: async (_s: unknown, id: string) => ({ id, name: "Ostral" }), listEntitiesByKinds: async () => [{ id: "frise" }] }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => null }));
vi.mock("@/src/server/services/comptoir", () => ({ dateDuJour: () => "12 mai 1204" }));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: async (_s: unknown, p: { entityId: string }) => void decouvertes.push(p.entityId) }));
vi.mock("@/src/server/services/entities", () => ({ createEntity: async (_s: unknown, p: { name: string }) => ({ id: `e-${p.name}` }) }));
vi.mock("@/src/server/services/carteDuMonde", () => ({ lireLeMondeEtSesBlocs: async () => (carteLue++, { carte: { map: { world, history, places: [{ siteId: site.id, entity: { id: "v" } }] } }, blocs: [] }) }));
vi.mock("@/src/server/services/blocks", () => ({
  createBlockWithData: async (_s: unknown, p: { entityId: string; visibilityLevel: string; data: unknown }) => (pages.push({ id: `b-${pages.length}`, version: 1, display: {}, visibility_level: p.visibilityLevel, visibility_scope_id: null, entity_id: p.entityId, entity_slug: `slug-${pages.length}`, data: p.data }), { ok: true }),
  updateBlockContent: async (_s: unknown, p: { id: string; data: unknown }) => ((pages.find((b) => b.id === p.id)!.data = p.data), { ok: true }),
}));

const { lireLesLanguesDeLaVille, lireUneLangue, noterLesLangues } = await import("./pagesDesLangues");
const supabase = {} as SupabaseClient<Database>;
const noter = (cityId: string, langues = ici.slice(0, 1)) => noterLesLangues(supabase, { worldId: "w", campaignId: "c", userId: "u", cityId, langues, day: 4 });
const lues = () => pages.map((b) => zLanguageBlockData.parse(b.data));

beforeEach(() => {
  pages = [];
  decouvertes = [];
  carteLue = 0;
});

describe("les pages des langues", () => {
  it("naissent à la première écoute, une par langue, puis gardent chaque ville une fois", async () => {
    await noter("v");
    expect(lues()).toEqual([{ __v: 1, key: ici[0]!.key, name: ici[0]!.name, heard: [{ place: { kind: "entity", id: "v" }, name: "Ostral", day: 4, date: "12 mai 1204" }] }]);
    expect(decouvertes).toHaveLength(1);
    await noter("v");
    await noter("v2");
    expect(lues()).toHaveLength(1);
    expect(lues()[0]!.heard.map((h) => (h.place.kind === "entity" ? h.place.id : ""))).toEqual(["v", "v2"]);
  });
  it("à l'ouverture, disent ce que la langue est aujourd'hui, sans nommer une langue jamais entendue", async () => {
    await noter("v");
    const vue = (await lireUneLangue(supabase, { worldId: "w", data: pages[0]!.data }))!;
    expect(vue.etat).not.toBeNull();
    expect(vue.villes.v).toContain("première langue");
    const tues = history.present!.languages!.peoples.filter(([key]) => key !== ici[0]!.key);
    expect(tues.length).toBeGreaterThan(0);
    for (const [key, nom] of tues) expect(JSON.stringify(vue)).not.toMatch(new RegExp(`${key}|${nom}`));
  });
  it("une ville montre les langues qu'il y a entendues, et rien où il n'a rien entendu", async () => {
    expect(await lireLesLanguesDeLaVille(supabase, { worldId: "w", entityId: "v" })).toBeNull();
    await noter("v");
    expect(await lireLesLanguesDeLaVille(supabase, { worldId: "w", entityId: "v" })).toEqual([expect.objectContaining({ slug: "slug-0", ici: expect.stringContaining("première langue") })]);
    expect(await lireLesLanguesDeLaVille(supabase, { worldId: "w", entityId: "ailleurs" })).toBeNull();
    expect(carteLue).toBe(0);
  });
});
