import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";

/** V4-353 — Câblage : quels faits du monde arrivent au tableau. Le tableau lui-même est testé dans `src/core/rules/tableauDeQuetes.test.ts`. */
const id = (n: number) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const [BRUMEVAL, ORSENE, MIRA, SOEUR, PAGE_DU_LIEU, PJ] = [1, 2, 3, 4, 5, 9].map(id) as [string, string, string, string, string, string];
const NOMS: Record<string, string> = { [BRUMEVAL]: "Brumeval", [ORSENE]: "Orsène", [MIRA]: "Mira", [SOEUR]: "Ysaut" };

let ville: Record<string, unknown>;
let liensDeLieu: { source_entity_id: string; target_entity_id: string }[] = [];
let famille: { source_entity_id: string; target_entity_id: string; relation_type: string }[] = [];
let blocs: { entity_id: string; block_type: string; data: unknown }[] = [];
let monde: unknown = null;
let reglages: unknown = null;

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => blocs.filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type)), listBlocksOfTypeForWorld: async () => [] }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((x) => ({ id: x, name: NOMS[x] ?? x, entity_kind: "character" })) }));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [], listPlaceLinksForWorld: async () => liensDeLieu, listRelationsOfTypesFromSources: async () => famille }));
vi.mock("@/src/server/repos/runtimeState", () => ({ listRuntimeStatesForCampaign: async () => [] }));
vi.mock("@/src/server/services/conditionDesGens", () => ({ BLOCS_DE_CONDITION: ["personality"], fichesDeCondition: (gens: { entityId: string }[]) => gens.map((g) => ({ entityId: g.entityId, archetype: g.entityId === MIRA ? "pretre" : null })) }));
vi.mock("@/src/server/services/lieuxAventure", () => ({ faireConnaitreLeLieu: async () => PAGE_DU_LIEU }));
vi.mock("@/src/server/services/lieuxAlentour", () => ({ lireLaCarte: async () => ({}) }));
vi.mock("@/src/server/services/marche", () => ({ marchesDe: async () => monde }));
vi.mock("@/src/server/services/recompenseDue", () => ({ lireLaBourseDuDonneur: async () => null }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 42 }));
vi.mock("@/src/server/services/worlds", async () => ({ getCalendar: async () => (await import("@/src/core/nature/reserve")).CALENDRIER_SANS_SAISONS }));

vi.mock("@/src/server/services/reglagesDuMonde", () => ({ lireLesReglagesDuMonde: async () => reglages }));

const { laMaisonIci, lireLeTableau, panneauSansMaison } = await import("./tableauDeGuilde");
const supabase = {} as SupabaseClient<Database>;
const settlement = (present: object) => ({ __v: 1, seed: 5, population: 4_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", siteId: "b", peoples: [], trades: [], history_present: present });
const scene = (jour = 8): SceneState => {
  const vide = emptyScene(BRUMEVAL);
  return { ...vide, time: { ...vide.time, day: jour }, life: { locationId: BRUMEVAL, cityId: BRUMEVAL, placeType: "market", settlement: ville as unknown as SettlementBlockData, workers: [], agenda: [], regime: null, computed: [], news: [] } } as unknown as SceneState;
};
const guilde = { society: { classes: [], institutions: [{ key: "adventurers_hall", force: 5 }] } };
const lire = async (plus: Partial<Parameters<typeof lireLeTableau>[1]> = {}) => {
  const s = plus.scene ?? scene();
  const ici = await laMaisonIci(supabase, s, "w");
  return lireLeTableau(supabase, { worldId: "w", campaignId: "c", callerId: "u", playerEntityId: PJ, scene: s, quetes: [], affaires: { intrigues: [], menaces: [] }, ...plus }, ici!);
};

beforeEach(() => {
  ville = settlement(guilde);
  reglages = null;
  [liensDeLieu, famille, blocs, monde] = [[], [], [], null];
});

describe("la maison d'ici", () => {
  it("se lit dans la société de la ville ; sans elle, aucun tableau", async () => {
    expect((await laMaisonIci(supabase, scene(), "w"))?.maison).toMatchObject({ cityId: BRUMEVAL, nom: "Brumeval", forme: "counter", force: 5 });
    ville = settlement({ society: { classes: [], institutions: [] } });
    expect(await laMaisonIci(supabase, scene(), "w")).toBeNull();
  });

  it("V4-355 — le réglage baissé ferme les portes sans rien effacer ; il nomme aussi les rangs", async () => {
    reglages = { guilde: "small", rangs: "names" };
    expect(await laMaisonIci(supabase, scene(), "w")).toMatchObject({ rangs: "names" });
    for (const g of [{}, { guilde: "none" }, { guilde: "mercenary" }]) {
      reglages = g;
      expect(await laMaisonIci(supabase, scene(), "w")).toBeNull();
    }
  });

  it("V4-355 — sans maison : un panneau de louage, ou celui qui se cache", async () => {
    expect(await panneauSansMaison(supabase, scene(), "w")).toBeNull();
    reglages = { guilde: "mercenary" };
    expect(await panneauSansMaison(supabase, scene(), "w")).toMatchObject({ genre: "louage", maison: { forme: "board", nom: "Brumeval" } });
    ville = settlement({ society: { classes: [], institutions: [], guild_hidden: true } });
    reglages = { guilde: "everywhere" };
    expect(await panneauSansMaison(supabase, scene(), "w")).toMatchObject({ genre: "cache" });
    reglages = { guilde: "none" };
    expect(await panneauSansMaison(supabase, scene(), "w")).toBeNull();
  });
});

describe("les faits du tableau", () => {
  it("un monde sans rien à dire a un tableau vide", async () => {
    expect(await lire()).toEqual([]);
  });

  it("une bande s'affiche tant qu'elle a son chef", async () => {
    ville = settlement({ ...guilde, bands: [{ id: "bande:1", genre: "brigands", cause: "famine", effectif: 30, chefs: ["Rolf"], ville: "Orsène", vers: ["Orsène"] }] });
    expect(await lire()).toMatchObject([{ genre: "bounty_band", source: "bande:1" }]);
    const sansChef = { ...scene(), faitsQuiPesent: [{ genre: "bande_touchee", bande: "bande:1", force: 1, chefs: 1 }] } as unknown as SceneState;
    expect(await lire({ scene: sansChef })).toEqual([]);
  });

  it("une affiche déjà prise n'est plus au tableau", async () => {
    ville = settlement({ ...guilde, bands: [{ id: "bande:1", genre: "brigands", cause: "famine", effectif: 30, chefs: ["Rolf"], ville: "Orsène", vers: [] }] });
    const [a] = await lire();
    expect(await lire({ quetes: [{ bloc: { id: "q" }, titre: a!.quete.title, data: { state: "in_progress" } as never }] })).toEqual([]);
  });

  it("une personne enlevée se cherche, tant que le tort est vif", async () => {
    const tort = (status: string) => ({ __v: 1, live: [{ id: "wrong:1", kind: "abduction", gravity: "marquant", week: 1, siteId: BRUMEVAL, victimId: SOEUR, authorId: null, knownBy: [], cause: { kind: "threat", id: "x" }, rank: 0, status, answers: [] }], past: [] });
    blocs = [{ entity_id: BRUMEVAL, block_type: "wrongs", data: tort("live") }];
    expect(await lire()).toMatchObject([{ genre: "missing", source: `disparition:${SOEUR}` }]);
    blocs = [{ entity_id: BRUMEVAL, block_type: "wrongs", data: tort("avenged") }];
    expect(await lire()).toEqual([]);
  });

  it("la carte donne les convois qui passent par ici, le lieu voisin et la famille au loin", async () => {
    const site = (s: string, name: string) => ({ id: s, name, stateId: "e", settlement: settlement({}), river: false });
    const lieu = await import("@/src/core/worldgen/history/pagesDesLieux");
    vi.spyOn(lieu, "lieuxDuResume").mockReturnValue([]);
    monde = {
      world: { seed: 1, sites: [site("b", "Brumeval"), site("o", "Orsène")], links: [{ a: "b", b: "o", kind: "road", distanceKm: 40 }], cultures: [], freeSites: [] },
      history: { present: { supplies: [["grain", "e", "f", ["o", "b"], 900]] } },
      siteDeLaPage: new Map([[BRUMEVAL, "b"], [ORSENE, "o"]]),
    };
    liensDeLieu = [{ source_entity_id: MIRA, target_entity_id: BRUMEVAL }, { source_entity_id: SOEUR, target_entity_id: ORSENE }];
    famille = [{ source_entity_id: MIRA, target_entity_id: SOEUR, relation_type: "sibling_of" }];
    const affiches = await lire();
    expect(affiches.find((a) => a.genre === "escort")).toMatchObject({ source: `accord:grain:${ORSENE}` });
    expect(affiches.find((a) => a.genre === "delivery")).toMatchObject({ source: `lien:${MIRA}:${SOEUR}`, confie: "Pli cacheté pour Ysaut" });
  });

  it("V4-360 — le grand donjon : un niveau de plus que le personnage n'est descendu, jusqu'à la fin de ce qui le creuse", async () => {
    const pages = await import("@/src/core/worldgen/history/pagesDesLieux");
    const lieu = { id: "lieu:7:b", genre: "antre", name: "Antre de Vharzul", anchorSiteId: "b", km: 5, factId: "power_rise:100:b:dragon", year: 100, stateId: null, ruinSiteId: null };
    vi.spyOn(pages, "lieuxDuResume").mockReturnValue([lieu] as never);
    const avec = (powers: unknown[]) => ({
      world: { seed: 1, sites: [{ id: "b", name: "Brumeval", stateId: "e", settlement: settlement({}), river: false }], links: [], cultures: [], freeSites: [] },
      history: { present: { powers } },
      siteDeLaPage: new Map([[BRUMEVAL, "b"]]),
    });
    monde = avec([["b", 0, 0, 100, "Vharzul", [], "b"]]);
    const affiches = async (rang: number) => (await lire({ scene: { ...scene(), ...(rang ? { donjons: { [lieu.id]: { [rang]: { changes: [] } } } } : {}) } as unknown as SceneState })).filter((a) => a.genre === "survey");
    expect((await affiches(0)).map((a) => [a.source, a.rang])).toEqual([[`${PAGE_DU_LIEU}#1`, 2]]);
    expect((await affiches(7)).map((a) => a.source)).toEqual([`${PAGE_DU_LIEU}#8`]);
    expect(await affiches(20)).toEqual([]);
    // Elle n'y est plus : la ville ne paie plus ; c'est un lieu comme un autre.
    vi.spyOn(pages, "contenuDuLieu").mockReturnValue({ occupant: "personne" } as never);
    monde = avec([]);
    expect((await affiches(7)).map((a) => a.source)).toEqual([PAGE_DU_LIEU]);
  });
});
