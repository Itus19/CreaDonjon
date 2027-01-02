import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { MORES_AXES } from "@/src/core/worldgen/moeurs";
import { NOUVELLES_VALEURS } from "@/src/core/worldgen/valeurs";
import type { Database } from "@/src/types/database";

/** V4-294 — posséder en jeu, base simulée : la bourse, la scène, le calendrier (360 jours, l'an 1200). */
const base = { bourse: 0, scene: null as SceneState | null, actes: [] as { kind: string; victimId: string | null }[], lectures: 0, pages: [] as { entity_id: string; data: unknown }[] };
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id === "odile" ? "Odile" : "Brumeval" })) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: async () => [], listBlocksByTypeForEntities: async (_s: unknown, _i: string[], type: string) => (type === "settlement" ? base.pages : []) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene, putSceneState: async (_s: unknown, p: { state: SceneState }) => void (base.scene = p.state) }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));
vi.mock("@/src/server/services/devoirs", () => ({ appartenanceDuPersonnage: async () => ({ appartenance: "resident", toit: null }) }));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: async (_s: unknown, _p: unknown, f: typeof base.actes) => void base.actes.push(...f) }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => (base.lectures++, base.bourse), bouger: async (_s: unknown, _p: unknown, cp: number) => ((base.bourse += cp), true) }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => (base.lectures++, {}) }));
vi.mock("@/src/core/rules/scene", async (vrai) => ({ ...(await vrai<object>()), saisonDeLaSimulation: (jour: number) => ({ annee: 1200 + Math.floor(jour / 360), saison: Math.floor((jour % 360) / 90) }) }));

const { lireCeQueTuPossedes, repondreDeSesBiens } = await import("./biens");
const { transmettreLesPossessions } = await import("./heritageDesBiens");
const { vivreDeSesFonctions } = await import("./fonctions");
const client = {} as SupabaseClient<Database>;
const page = (services: boolean) =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, siteId: "s1", population: 8_000, zone: "ville", wealth: "modeste", biome: "grassland",
    history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0), ...(services ? { services: { wealth: 1, food: 1, labour: 1, skilled: 1 } } : {}) },
  });
const enVille = (jour: number, plus: Partial<SceneState> = {}, services = true): SceneState =>
  ({ ...emptyScene("place", { day: jour, hour: 8, minute: 0 }), life: { locationId: "place", cityId: "cite", placeType: "market", settlement: page(services), quartiers: { ici: "market", ville: ["market", "craftsmen", "slum"] }, workers: [], agenda: [], regime: null, computed: [], news: [] }, ...plus }) as unknown as SceneState;
const qui = { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Ilan", callerId: "u", sessionEventId: "e" };
const dire = async (scene: SceneState, texte: string) => repondreDeSesBiens(client, { ...qui, scene, texte });
const carte = async (scene: SceneState) => ((base.scene = scene), lireCeQueTuPossedes(client, { campaignId: "c", userId: "u" }));
const tenues = (s: SceneState) => s.fonctions?.pj ?? [];

beforeEach(() => void Object.assign(base, { bourse: 10_000_000, scene: null, actes: [], lectures: 0, pages: [{ entity_id: "cite", data: page(true) }] }));

describe("posséder, en jeu (V4-294)", () => {
  it("acheter une maison, la louer, la revendre : par les seules phrases de la carte", async () => {
    let scene = enVille(10);
    const vente = (await carte(scene)).find((l) => l.texte.includes("une maison"))!;
    expect(vente.gestes.map((g) => g.cle)).toEqual(["acheter"]);
    let r = await dire(scene, vente.gestes[0]!.phrase);
    scene = r.scene;
    const paye = 10_000_000 - base.bourse;
    expect(paye).toBeGreaterThan(0);
    expect(tenues(scene)[0]).toMatchObject({ fonction: { objet: "house", decisions: { use: "let" } }, locataire: { duCp: 0 } });
    expect(r.faits).toHaveLength(2);

    // Une saison passe : elle rapporte.
    const avant = base.bourse;
    const m = await vivreDeSesFonctions(client, { ...qui, scene: { ...scene, time: { ...scene.time, day: 185 } } });
    expect(m.faits[0]).toContain("La maison dans les bas quartiers");
    expect(base.bourse).not.toBe(avant);
    scene = m.scene;

    const ligne = (await carte(scene)).find((l) => l.gestes.some((g) => g.cle === "vendre"))!;
    const reste = base.bourse;
    r = await dire(scene, ligne.gestes.find((g) => g.cle === "vendre")!.phrase);
    expect(tenues(r.scene)).toEqual([]);
    expect(base.bourse - reste).toBe(Math.round((paye * 0.9) / 100) * 100);
  });

  it("qui ne paie plus a une raison, que la carte dit ; lui remettre sa dette se sait", async () => {
    let scene = (await dire(enVille(10), "J'achète une maison pour la louer.")).scene;
    for (let jour = 185; !tenues(scene)[0]?.locataire?.duCp && jour < 20_000; jour += 90) {
      scene = (await vivreDeSesFonctions(client, { ...qui, scene: { ...scene, time: { ...scene.time, day: jour } } })).scene;
      if (!tenues(scene)[0]) scene = (await dire(scene, "J'achète une maison pour la louer.")).scene;
    }
    const ligne = (await carte(scene)).find((l) => l.gestes.some((g) => g.cle === "forgive"))!;
    expect(ligne.texte).toMatch(/et doit .+ \(.+\)/);
    const r = await dire(scene, ligne.gestes[0]!.phrase);
    expect(tenues(r.scene)[0]!.locataire!.duCp).toBe(0);
    expect(base.actes).toMatchObject([{ kind: "charite" }]);
    const dehors = await dire(scene, ligne.gestes.find((g) => g.cle === "evict")!.phrase);
    expect(tenues(dehors.scene)[0]!.fonction.decisions.use).toBe("empty");
    expect(base.actes[1]).toMatchObject({ kind: "menace" });
  });

  it("sa maison d'avant le registre y entre ; louée, il n'y loge plus ; reprise, elle l'attend", async () => {
    const logis = { cityId: "cite", toit: "own" as const, quartier: "market" as const, parMoisCp: 0, prochaine: 1, impayes: 0, arriereCp: 0 };
    const scene = enVille(10, { logis: { pj: logis } });
    expect((await vivreDeSesFonctions(client, { ...qui, scene })).scene.fonctions!.pj).toMatchObject([{ fonction: { decisions: { use: "live" } } }]);
    const loue = (await dire(scene, "Je loue ma maison.")).scene;
    expect(loue.logis!.pj!.toit).toBe("street");
    const reprise = (await dire(loue, "Je reprends ma maison.")).scene;
    expect(reprise.logis!.pj!.biens).toEqual([{ cityId: "cite", quartier: "market" }]);
    const vendue = (await dire(scene, "Je vends ma maison.")).scene;
    expect(vendue.logis!.pj).toMatchObject({ toit: "street" });
    expect(vendue.logis!.pj!.biens).toBeUndefined();
  });

  it("sans argent, rien n'est conclu ; sans bien, non plus ; au réglage simple ou pour une phrase ordinaire, rien n'est lu", async () => {
    base.bourse = 10;
    expect((await dire(enVille(10), "J'achète une échoppe.")).faits[0]).toContain("rien n'est conclu");
    expect((await dire(enVille(10), "Je vends mon navire.")).faits[0]).toContain("ne possède rien");
    base.lectures = 0;
    for (const s of [await dire(enVille(10, {}, false), "J'achète une échoppe."), await dire(enVille(10), "Je bois une bière.")]) expect(s.faits).toEqual([]);
    expect(base.lectures).toBe(0);
    expect(await carte(enVille(10, {}, false))).toEqual([]);
  });

  it("à la relève, l'enfant reçoit le bien et le toit ; une personne qui n'est pas de la famille, rien", async () => {
    const mort = (await dire(enVille(10), "J'achète une échoppe.")).scene;
    const p = { worldId: "w", campaignId: "c", userId: "u", defuntId: "pj", heritierId: "fille", enfants: ["fille"] };
    base.scene = mort;
    expect(await transmettreLesPossessions(client, { ...p, lien: null })).toEqual([]);
    expect(base.scene).toBe(mort);
    const logis = { cityId: "cite", toit: "own" as const, quartier: "market" as const, parMoisCp: 0, prochaine: 1, impayes: 0, arriereCp: 0 };
    base.scene = { ...mort, logis: { pj: logis } };
    expect((await transmettreLesPossessions(client, { ...p, lien: "enfant" })).join()).toContain("L'échoppe");
    expect(base.scene.fonctions!.fille).toHaveLength(2);
    expect(base.scene.fonctions!.pj).toBeUndefined();
    expect(base.scene.logis!.fille).toMatchObject({ toit: "own", quartier: "market" });
    // V4-295 : le commerce suit les murs, sa réserve aussi ; pas la main du défunt.
    const murs = mort.fonctions!.pj!.find((t) => t.fonction.objet === "shop")!;
    const tenu = { ...murs, fonction: { ...murs.fonction, id: `keeper:${murs.fonction.id}`, genre: "keeper" as const, objet: "workshop", decisions: {} }, commerce: { metier: "forge" as const, talent: "high" as const, outillage: 1, reserveCp: 500, voisin: { nom: "Oda", seed: 1, prix: "usual" as const, creuses: 0 } } };
    base.scene = { ...mort, fonctions: { pj: [...mort.fonctions!.pj!, tenu] } };
    await transmettreLesPossessions(client, { ...p, lien: "enfant" });
    expect(base.scene.fonctions!.fille!.find((t) => t.commerce)!.commerce).toMatchObject({ reserveCp: 500, outillage: 1, talent: "low" });
  });

  it("une offre d'ici : la carte la dit, vendre la prend, et passé son terme on vend au prix ordinaire (V4-301)", async () => {
    const { scene } = await dire(enVille(10), (await carte(enVille(10))).find((l) => l.texte.includes("une maison"))!.gestes[0]!.phrase);
    const offrir = (jusqua: number): SceneState => ({ ...scene, fonctions: { pj: tenues(scene).map((t) => ({ ...t, offre: { nom: "Odile", cp: 9_999_999, jusqua } })) } });
    expect((await carte(offrir(99_999))).some((l) => l.texte.includes("l'offre vient de Odile"))).toBe(true);
    const avant = base.bourse;
    expect((await dire(offrir(99_999), "Je vends ma maison.")).faits[0]).toContain("à Odile");
    expect(base.bourse - avant).toBeGreaterThan(9_000_000);
    expect((await dire(offrir(1), "Je vends ma maison.")).faits[0]).not.toContain("Odile");
  });
});
