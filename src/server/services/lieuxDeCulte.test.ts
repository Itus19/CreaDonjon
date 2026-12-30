import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { advanceSceneTime, emptyScene, type SceneState } from "@/src/core/rules/scene";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import type { FoiDeVille } from "@/src/core/worldgen/courants";
import { foiEcrite, lieuxDeCulteCaches } from "@/src/core/worldgen/lieuxDeCulte";
import { placeTypeOf } from "@/src/core/worldgen/placePresence";
import type { LieuDeVille } from "@/src/core/worldgen/ville/vueDeVille";

/** V4-326 — la base est simulée : une ville, ses lieux de culte, ce que le personnage connaît. */
const SOLEIL: FoiDeVille = { id: "s", name: "Ordre du Soleil", family: null, share: 4, status: "first", ways: [] };
const LUNE: FoiDeVille = { id: "l", name: "Culte de la Lune", family: null, share: 6, status: "hidden", ways: [] };
const ville = (faiths?: FoiDeVille[]): SettlementBlockData => ({
  __v: 1, seed: 11, population: 12_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [], siteId: "burg-1",
  ...(faiths ? { history_present: { stability: 0.8, famine: null, epidemic: null, refugees: 0, war: null, faiths } } : {}),
});
const base = { scene: null as SceneState | null, settlement: ville(), lieux: [] as LieuDeVille[], connus: [] as string[], foiDuPj: null as string | null, admin: true, ecrit: 0 };
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [] }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => (base.foiDuPj ? [{ data: { __v: 1, entries: [{ label: "Religion", value: base.foiDuPj }] } }] : []) }));
vi.mock("@/src/server/services/villeConnue", () => ({ lireLaVille: async () => ({ townId: "hornver", townName: "Hornver", chain: [base.scene!.locationId, "hornver"], settlement: base.settlement, lieux: base.lieux }) }));
vi.mock("@/src/server/services/discoveries", () => ({ listDiscoveredEntityIds: async () => new Set(), discoverEntity: async (_s: unknown, p: { entityId: string }) => void base.connus.push(p.entityId) }));
vi.mock("@/src/server/services/entities", () => ({
  createImportedEntities: async (_s: unknown, p: { items: { name: string }[] }) => {
    base.lieux.push({ id: "ne", name: p.items[0]!.name, type: null });
    return [{ id: "ne" }];
  },
}));
vi.mock("@/src/server/repos/worldExport", () => ({
  insertImportedBlocks: async (_s: unknown, blocs: { data: unknown }[]) => {
    const { entries } = zInfoboxBlockData.parse(blocs[0]!.data);
    base.ecrit += 1;
    base.lieux = base.lieux.map((l) => (l.id === "ne" ? { ...l, type: placeTypeOf("", entries), foi: foiEcrite(entries)! } : l));
  },
}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => base.admin }));
vi.mock("@/src/server/services/relations", () => ({ addRelation: async () => ({ ok: true }) }));

const { repondreSurLesCultes } = await import("./lieuxDeCulte");
const demander = (text: string) => repondreSurLesCultes({} as SupabaseClient<Database>, { worldId: "w", campaignId: "c", callerId: "u", entityId: "pj", text });

function taverne(lieu: string): SceneState {
  const vide = { ...emptyScene(lieu, { day: 20, hour: 20, minute: 0 }), life: { locationId: lieu, placeType: "tavern", settlement: base.settlement, workers: [], agenda: [], regime: null, computed: [], news: [] } } as unknown as SceneState;
  return advanceSceneTime(vide, 60);
}

beforeEach(() => {
  Object.assign(base, { scene: emptyScene("hornver", { day: 20, hour: 12, minute: 0 }), settlement: ville([SOLEIL, LUNE]), connus: [], foiDuPj: null, admin: true, ecrit: 0 });
  base.lieux = [{ id: "temple", name: "Temple de l'Aube blanche", type: "temple", foi: "Ordre du Soleil" }, { id: "auberge", name: "Auberge du Cerf noir", type: "inn" }];
});

describe("repondreSurLesCultes", () => {
  it("dans la rue, le temple et sa foi se trouvent seuls ; le lieu caché ne se dit pas, même une fois sa page née", async () => {
    base.lieux.push({ id: "cave", name: "La Cave aux cierges", type: "temple", foi: "Culte de la Lune" });
    const dit = await demander("Où prier ici ?");
    expect(dit.facts[0]).toContain("« Temple de l'Aube blanche » (Ordre du Soleil)");
    expect(dit.facts[0]).not.toContain("Cave");
    expect(base.connus).toEqual(["temple"]);
  });

  it("le lieu caché : la rue se tait ; à la taverne, un des siens l'indique à qui partage sa foi, et la page naît une fois", async () => {
    expect((await demander("Où trouver un culte interdit ?")).facts[0]).toContain("ne dit rien");
    expect(base.ecrit).toBe(0);
    base.foiDuPj = "Culte de la Lune";
    const reponses: string[] = [];
    for (let i = 0; i < 6; i++) {
      base.scene = taverne(`taverne-${i}`);
      reponses.push(...(await demander("Où trouver un culte interdit ?")).facts);
    }
    expect(reponses.some((f) => f.includes("À voix basse") && f.includes(lieuxDeCulteCaches(base.settlement)[0]!.name))).toBe(true);
    expect(base.ecrit).toBe(1);
    expect(base.connus).toContain("ne");
  });

  it("ne répond pas à une autre phrase, ni au temple même, ni dans une ville sans histoire ni temple", async () => {
    expect((await demander("Je regarde la rue")).facts).toEqual([]);
    base.scene = emptyScene("temple", { day: 20, hour: 12, minute: 0 });
    expect((await demander("Je veux prier")).facts).toEqual([]);
    Object.assign(base, { scene: emptyScene("hornver", { day: 20, hour: 12, minute: 0 }), settlement: ville(), lieux: [] });
    expect((await demander("Où prier ici ?")).facts).toEqual([]);
  });
});
