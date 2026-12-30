import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { FoiDeVille } from "@/src/core/worldgen/courants";

/** V4-326 — un sort payé au temple : le prix suit la foi du lieu et celle du personnage. */
const base = { foiDuLieu: "Ordre du Soleil" as string | null, foiDuPj: null as string | null, faiths: undefined as FoiDeVille[] | undefined, metier: "pretre", lectures: 0 };
const infobox = (entity_id: string, label: string, value: string | null) => (value ? [{ entity_id, block_type: "infobox", data: { __v: 1, entries: [{ label, value }] } }] : []);
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [{ id: "ysolde", name: "Ysolde" }] }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[]) => {
    base.lectures += 1;
    return [{ entity_id: "ysolde", block_type: "statblock", data: {} }, { entity_id: "pj", block_type: "statblock", data: {} }, ...infobox("temple", "Foi", base.foiDuLieu), ...infobox("pj", "Religion", base.foiDuPj)].filter((b) => ids.includes(b.entity_id));
  },
}));
vi.mock("@/src/core/schemas/blocks/statblock", async (original) => ({ ...(await original<object>()), zStatblockBlockData: { safeParse: () => ({ success: true, data: { actions: [], abilities: { wis: 16 } } }) } }));
vi.mock("@/src/core/rules/gages", async (original) => ({ ...(await original<object>()), ficheDeGages: () => ({ force: 10, perceptionPassive: 10 }), tacheDuMetier: () => null }));
vi.mock("@/src/core/rules/npcSpells", async (original) => ({ ...(await original<object>()), incantationDuPnj: () => ({ caracteristique: "wis", sorts: [{ key: "cure-wounds", niveauLance: 1 }] }) }));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: async () => new Map([["ysolde", new Set(["magic"])]]) }));
vi.mock("@/src/server/services/npcSpellCasting", () => ({ chargerSortsDesPnj: async () => new Map([["cure-wounds", { nom: "Soins", niveau: 1, genre: "heal" }]]) }));

const { servicesDuLieu } = await import("./servicesDuLieu");
const soin = async () => {
  const scene = {
    ...emptyScene("temple", { day: 2, hour: 10, minute: 0 }),
    present: [{ entityId: "ysolde", zone: "near" }, { entityId: "pj", zone: "near" }],
    life: {
      locationId: "temple", placeType: "temple", workers: [{ entityId: "ysolde", archetype: base.metier }], agenda: [], regime: null, computed: [], news: [],
      settlement: { __v: 1, seed: 1, population: 9_000, zone: "ville", wealth: "correcte", biome: "grassland", peoples: [], trades: [], history_present: { stability: 0.8, famine: null, epidemic: null, refugees: 0, war: null, ...(base.faiths ? { faiths: base.faiths } : {}) } },
    },
  } as unknown as SceneState;
  const { spellServices, incantations } = await servicesDuLieu({} as SupabaseClient<Database>, { scene, campaignId: "c", pcEntityId: "pj", userId: "u", locale: "fr" });
  expect([...incantations.keys()]).toEqual(["ysolde"]);
  return spellServices[0]!;
};

beforeEach(() => Object.assign(base, { foiDuLieu: "Ordre du Soleil", foiDuPj: null, faiths: [{ id: "s", name: "Ordre du Soleil", family: null, share: 6, status: "first", ways: [] }, { id: "l", name: "Culte de la Lune", family: null, share: 2, status: "hidden", ways: [] }], metier: "pretre", lectures: 0 }));

describe("servicesDuLieu — la foi du lieu (V4-326)", () => {
  it("moins cher pour les siens, plus cher pour une autre foi, refusé à une foi pourchassée ; une seule lecture de blocs", async () => {
    const table = (await soin()).priceCp!;
    expect(base.lectures).toBe(1);
    base.foiDuPj = "Ordre du Soleil";
    expect(await soin()).toMatchObject({ priceCp: table * 0.75, raisonDuPrix: expect.stringContaining("même foi") });
    base.foiDuPj = "Les Neuf";
    expect(await soin()).toMatchObject({ priceCp: table * 1.25, raisonDuPrix: expect.stringContaining("plus cher") });
    base.foiDuPj = "Culte de la Lune";
    expect(await soin()).toMatchObject({ priceCp: null, refus: expect.stringContaining("pourchassée") });
  });

  it("sans foi écrite sur le lieu, ou devant quelqu'un qui n'est pas du clergé, le prix de la table", async () => {
    const table = await soin();
    expect(table.raisonDuPrix).toBeUndefined();
    base.foiDuPj = "Les Neuf";
    base.metier = "pelerin";
    expect(await soin()).toEqual(table);
    Object.assign(base, { metier: "pretre", foiDuLieu: null, faiths: undefined });
    expect(await soin()).toEqual(table);
  });
});
