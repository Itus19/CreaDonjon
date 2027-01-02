import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import type { HistorySummary } from "@/src/core/schemas/blocks/historySummary";
import type { StatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";

/** V5-45 — la base est simulée : le monde d'essai, avec une terre maudite près d'Ostral. */
const history = { presentYear: MONDE_ESSAI.presentYear, present: { hallows: [["v-ostral", 0, 300]] } } as unknown as HistorySummary;
const map = { world: MONDE_ESSAI, history };
const base = { scene: null as SceneState | null, pages: [] as string[], blocs: [] as { entityId: string; blockType: string; visibilityLevel: string; data: unknown; display: { label?: string } }[], connues: [] as string[] };

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene, putSceneState: async (_s: unknown, p: { state: SceneState }) => void (base.scene = p.state) }));
vi.mock("@/src/server/repos/entities", () => ({ searchEntitiesInWorld: async (_s: unknown, _w: string, q: string) => base.pages.flatMap((name, i) => (name === q ? [{ id: `page-${i + 1}`, name }] : [])) }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksForEntity: async (_s: unknown, id: string) => base.blocs.flatMap((b, i) => (b.entityId === id ? [{ id: `b${i}`, block_type: b.blockType, display: b.display, version: 1, visibility_level: b.visibilityLevel, visibility_scope_id: null }] : [])),
  updateBlockWithVersionCheck: async (_s: unknown, p: { id: string; data: unknown }) => void (base.blocs[Number(p.id.slice(1))]!.data = p.data),
}));
vi.mock("@/src/server/repos/worldExport", () => ({ insertImportedBlocks: async (_s: unknown, b: typeof base.blocs) => void base.blocs.push(...b) }));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: async (_s: unknown, p: { entityId: string; level: string }) => void base.connues.push(`${p.entityId}:${p.level}`) }));
vi.mock("@/src/server/services/entities", () => ({ createImportedEntities: async (_s: unknown, p: { items: { name: string }[] }) => p.items.map((i) => ({ id: `page-${base.pages.push(i.name)}` })) }));
vi.mock("@/src/server/services/lieuxAlentour", () => ({ lireLaCarte: async () => ({ map }) }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));

const { uniquesDuMonde } = await import("@/src/core/nature/uniques");
const { apresLeCombatDeLUnique, choisirLUnique, donnerSaPage, estVivante, presenterLUnique, recitDUniqueALArrivee, repondreSurLesCreatures } = await import("./uniquesEnJeu");
const supabase = {} as SupabaseClient<Database>;
const unique = uniquesDuMonde(MONDE_ESSAI, history)[0]!;
const chemin = presenterLUnique(map, unique);
const p = { worldId: "w", campaignId: "c", callerId: "u" };
const texteDe = (b: { data: unknown }) => JSON.stringify(b.data);

const aLAuberge = (day = 20): SceneState => {
  const site = MONDE_ESSAI.sites.find((s) => s.id === "v-ostral")!;
  return { ...emptyScene("auberge", { day, hour: 18, minute: 0 }), present: [{ entityId: "pj", zone: "near" }, { entityId: "hote", zone: "near" }] as unknown as SceneState["present"], life: { locationId: "auberge", placeType: "inn", settlement: { ...site.settlement, siteId: site.id }, workers: [], agenda: [], regime: null, news: [] } as unknown as SceneState["life"] };
};

beforeEach(() => Object.assign(base, { scene: aLAuberge(), pages: [], blocs: [], connues: [] }));

describe("on en parle", () => {
  it("à qui le demande : sa page naît, avec la version de cette ville, une seule fois", async () => {
    const dit = await repondreSurLesCreatures(supabase, { ...p, entityId: "pj", text: "Une bête rôde-t-elle par ici ?" });
    expect(dit.facts[0]).toContain(chemin.titre);
    expect(dit.facts[0]).toMatch(/Ostral.*On dit qu'(elle|un)/);
    expect(base.pages).toEqual([chemin.titre]);
    expect(base.blocs.map((b) => [b.blockType, b.visibilityLevel])).toEqual([["text", "public"]]);
    expect(base.connues).toEqual(["page-1:mentioned"]);
    expect(zSceneState.shape.uniques.parse(base.scene!.uniques)).toEqual({ [unique.id]: { entityId: "page-1", villes: ["v-ostral"] } });
    expect((await repondreSurLesCreatures(supabase, { ...p, entityId: "pj", text: "Quel monstre rôde ?" })).facts).toEqual(dit.facts);
    expect(base.blocs).toHaveLength(1);
    expect((await repondreSurLesCreatures(supabase, { ...p, entityId: "pj", text: "Une bière !" })).facts).toEqual([]);
  });
  it("un tour annulé laisse sa page : on la reprend, sans rien doubler, et sa fiche suit la nouvelle rencontre", async () => {
    const demander = () => repondreSurLesCreatures(supabase, { ...p, entityId: "pj", text: "Une bête rôde-t-elle par ici ?" });
    await demander();
    base.scene = aLAuberge();
    await demander();
    expect([base.pages.length, base.blocs.length]).toEqual([1, 1]);
    const naitre = (fiche: unknown) => donnerSaPage(supabase, { ...p, chemin, ...choisirLUnique(aLAuberge(), chemin, 1200)!, fiche: fiche as StatblockBlockData });
    await naitre({ un: 1 });
    await naitre({ deux: 2 });
    expect([base.pages.length, base.blocs.length]).toEqual([1, 4]);
    expect(base.blocs.find((b) => b.blockType === "statblock")!.data).toEqual({ deux: 2 });
  });
  it("à l'auberge, certains jours, une seule fois par ville", async () => {
    let scene = aLAuberge();
    let dites = 0;
    for (let day = 1; day <= 30; day++) {
      const apres = await recitDUniqueALArrivee(supabase, { ...p, scene: { ...aLAuberge(day), ...(scene.uniques ? { uniques: scene.uniques } : {}) } });
      dites += apres.life!.news.length;
      scene = apres;
    }
    expect(dites).toBe(1);
  });
});

describe("on la rencontre", () => {
  it("à la mesure de la rencontre, puis toujours la même ; trop peu de danger, elle ne se montre pas", async () => {
    expect(choisirLUnique(base.scene, chemin, 150)).toBeNull();
    const choisie = choisirLUnique(base.scene, chemin, 1200)!;
    expect(choisie.creature).toMatchObject({ label: chemin.titre, xp: 1100 });
    const prete = (await donnerSaPage(supabase, { ...p, chemin, ...choisie, fiche: {} as StatblockBlockData }))!;
    expect(base.blocs.map((b) => [b.blockType, b.visibilityLevel])).toEqual([["statblock", "gm"], ["text", "public"], ["text", "gm"]]);
    // Sa vraie faiblesse et sa cause restent au MJ.
    expect(texteDe(base.blocs[1]!)).toContain(prete.vue);
    expect(texteDe(base.blocs[1]!)).not.toMatch(/faiblesse|maudite/);
    expect(texteDe(base.blocs[2]!)).toContain("d'une terre maudite");
    const scene = { ...base.scene!, uniques: { [unique.id]: prete.connue } };
    const encore = choisirLUnique(scene, chemin, 9000)!;
    expect(encore.creature.key).toBe(choisie.creature.key);
    await donnerSaPage(supabase, { ...p, chemin, ...encore, fiche: {} as StatblockBlockData });
    expect(base.pages).toHaveLength(1);
    expect(base.blocs).toHaveLength(3);
  });
  it("connue par ouï-dire, elle garde sa page ; tuée, elle ne revient pas, et l'on n'en parle plus", async () => {
    await repondreSurLesCreatures(supabase, { ...p, entityId: "pj", text: "Une bête rôde-t-elle par ici ?" });
    const choisie = choisirLUnique(base.scene, chemin, 1200)!;
    const prete = (await donnerSaPage(supabase, { ...p, chemin, ...choisie, fiche: {} as StatblockBlockData }))!;
    expect(prete.connue).toEqual({ entityId: "page-1", cle: choisie.creature.key, villes: ["v-ostral"] });
    expect(base.pages).toHaveLength(1);
    base.scene = { ...base.scene!, uniques: { [unique.id]: prete.connue } };
    expect(await apresLeCombatDeLUnique(supabase, { ...p, scene: base.scene, morts: new Set(["rat"]) })).toEqual([]);
    expect(await apresLeCombatDeLUnique(supabase, { ...p, scene: base.scene, morts: new Set(["page-1"]) })).toHaveLength(1);
    expect(estVivante(base.scene, unique)).toBe(false);
    expect(choisirLUnique(base.scene, chemin, 9000)).toBeNull();
    expect((await repondreSurLesCreatures(supabase, { ...p, entityId: "pj", text: "Une bête rôde-t-elle par ici ?" })).facts).toEqual([]);
  });
});
