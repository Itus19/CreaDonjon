import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import { sourcesNaturelles } from "@/src/core/nature/sourcesMagiques";
import type { SceneState } from "@/src/core/rules/scene";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";

const source = sourcesNaturelles(MONDE_ESSAI)[0]!;
const blocs = { place_finds: [] as unknown[] };
const gens = { liste: [] as { nom: string; metier: string }[] };
const carte = { presente: true };
const createBlockWithData = vi.fn(async (_s: unknown, _p: { entityId: string; blockType: string; data: { magic?: unknown } }) => ({ ok: true }));
const updateBlockContent = vi.fn(async (_s: unknown, _p: { id: string; data: { magic?: unknown; entries: unknown[] } }) => ({ ok: true }));

vi.mock("@/src/server/services/marche", () => ({ marchesDe: async () => (carte.presente ? { world: MONDE_ESSAI, commerce: {}, siteDeLaPage: new Map([["ville", source.siteId]]) } : null) }));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [{ source_entity_id: "bois", target_entity_id: "ville" }] }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => blocs.place_finds, listBlocksOfTypeForWorld: async () => [] }));
vi.mock("@/src/server/services/blocks", () => ({ createBlockWithData: (s: unknown, p: never) => createBlockWithData(s, p), updateBlockContent: (s: unknown, p: never) => updateBlockContent(s, p) }));
vi.mock("@/src/server/services/comptoir", () => ({ dateDuJour: () => "12 juillet" }));
vi.mock("@/src/server/services/plantes", () => ({ gensDIci: async () => gens.liste }));

import { gesteSurLaTerreSolo, signeDeLaTerre } from "./terreMarquee";

const supabase = {} as SupabaseClient<Database>;
const scene = (locationId: string, plus: object = {}) => ({ locationId, time: { day: 1, hour: 10, minute: 0 }, activeCombatId: null, room: null, ...plus }) as unknown as SceneState;
const ici = (s = scene("bois")) => ({ worldId: "w", userId: "u", scene: s, calendrier: DEFAULT_CALENDAR });
const dire = (texte: string, plus: { jetDuTour?: number | null; scene?: SceneState } = {}) =>
  gesteSurLaTerreSolo(supabase, { ...ici(plus.scene), campaignId: "c", entityId: "pj", nom: "Lia", texte, modArcanes: 0, jetDuTour: plus.jetDuTour ?? null });

beforeEach(() => {
  blocs.place_finds = [];
  gens.liste = [];
  carte.presente = true;
  vi.clearAllMocks();
});

describe("V4-98 — la magie du pays en solo", () => {
  it("un test d'Arcanes réussi s'écrit sur la page du lieu ; un raté ne laisse rien", async () => {
    expect(await dire("Je sonde la magie de ces terres", { jetDuTour: 3 })).toContain("sans rien en tirer de sûr");
    expect(createBlockWithData).not.toHaveBeenCalled();
    expect(await dire("Je sonde la magie de ces terres", { jetDuTour: 25 })).toContain("une source naturelle");
    expect(createBlockWithData.mock.calls[0]![1]).toMatchObject({ entityId: "bois", blockType: "place_finds", data: { entries: [], magic: { tint: source.teinte, level: "marked", how: "arcana", day: 1, date: "12 juillet" } } });
  });

  it("sans jet du tour, le même jour rend la même réponse", async () => {
    expect(await dire("Je sonde la magie de ces terres")).toBe(await dire("Je sonde la magie de ces terres"));
  });

  it("un signe vu garde les trouvailles, ne nomme rien, et n'est une nouvelle qu'une fois", async () => {
    const entree = { page: null, name: "Chapeau rouge", family: "mushrooms", day: 1, date: null };
    const bloc = (data: object) => [{ id: "b", entity_id: "bois", version: 1, display: {}, visibility_level: "public", visibility_scope_id: null, data }];
    blocs.place_finds = bloc({ __v: 1, entries: [entree] });
    const fait = await signeDeLaTerre(supabase, { ...ici(), contree: source.siteId, survie: 18 });
    expect(fait).toMatch(/^Un signe étrange dans ce pays/);
    const ecrit = updateBlockContent.mock.calls[0]![1].data;
    expect(ecrit).toMatchObject({ entries: [entree], magic: { level: null, tint: null, how: "sign" } });
    blocs.place_finds = bloc(ecrit);
    expect(await signeDeLaTerre(supabase, { ...ici(), contree: source.siteId, survie: 18 })).toBeNull();
    expect(updateBlockContent).toHaveBeenCalledTimes(1);
  });

  it("la personne nommée répond, sinon celle dont c'est le métier, sinon n'importe qui", async () => {
    const question = "Je demande si ces terres sont maudites";
    expect(await dire(question)).toBe("Il n'y a personne ici à qui le demander.");
    gens.liste = [{ nom: "Maro", metier: "Maro aubergiste" }, { nom: "Sœur Aude", metier: "Sœur Aude prêtresse" }];
    expect(await dire(question)).toContain("Sœur Aude connaît la magie");
    expect(await dire("Je demande à Maro si ces terres sont maudites")).toContain("Maro raconte");
  });

  it("en mer, en combat, sans carte du monde ou pour une autre phrase, le tour suit son cours", async () => {
    const phrase = "Je sonde la magie de ces terres";
    expect(await dire(phrase, { scene: scene("mer", { voyage: { troncons: [{ from: "a", to: "b", kind: "sea", km: 9 }], index: 0, kmFaits: 1 } }) })).toBeNull();
    expect(await dire(phrase, { scene: scene("bois", { activeCombatId: "x" }) })).toBeNull();
    expect(await dire("Je marche")).toBeNull();
    carte.presente = false;
    expect(await dire(phrase)).toBeNull();
  });
});
