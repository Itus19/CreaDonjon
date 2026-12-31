import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { MORES_AXES } from "@/src/core/worldgen/moeurs";
import { regimeEnRangs, type Regime } from "@/src/core/worldgen/regimeAxes";
import { NOUVELLES_VALEURS } from "@/src/core/worldgen/valeurs";
import type { Database } from "@/src/types/database";

/** V4-298 — gouverner en jeu, base simulée : la bourse, la scène, le calendrier (360 jours, l'an 1200). */
const base = { bourse: 0, scene: null as SceneState | null, lectures: 0, renom: 0, delits: [] as string[] };
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: "Brumeval" })) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [], listBlocksByTypesForEntities: async () => [] }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));
vi.mock("@/src/server/services/devoirs", () => ({ appartenanceDuPersonnage: async () => ({ appartenance: "ours", toit: null }) }));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: async () => 0 }));
vi.mock("@/src/server/services/reputation", () => ({ lireLaReserveDeRumeurs: async () => ({ ville: [] }) }));
vi.mock("@/src/core/fonctions/gouverner", async (vrai) => ({ ...(await vrai<object>()), renomIci: () => base.renom }));
vi.mock("@/src/server/services/justice", () => ({ prisDansLOmbre: async (_s: unknown, p: { scene: SceneState; delit: string }) => (base.delits.push(p.delit), { scene: p.scene, poursuivi: true }) }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => base.bourse, bouger: async (_s: unknown, _p: unknown, cp: number) => ((base.bourse += cp), true) }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => (base.lectures++, {}) }));
vi.mock("@/src/core/rules/scene", async (vrai) => ({ ...(await vrai<object>()), saisonDeLaSimulation: (jour: number) => ({ annee: 1200 + Math.floor(jour / 360), saison: Math.floor((jour % 360) / 90) }) }));

const { lireCeQueTuGouvernes, repondreDeSonPouvoir, vivreDeSonPouvoir } = await import("./gouverner");
const { paroleDeBien } = await import("@/src/core/fonctions/posseder");
const { paroleDEmploi } = await import("@/src/core/fonctions/employer");
const { paroleDeCommerce } = await import("@/src/core/fonctions/tenir");
const { paroleDeDelegation } = await import("@/src/core/fonctions/deleguer");
const { loisDEtat } = await import("@/src/core/fonctions/gouvernement");
const client = {} as SupabaseClient<Database>;
const ROI: Regime = { lawmaker: "one", voice: "none", belonging: "blood", selection: "birth", popular_vote: "never", powers: "one", term: "life", legitimacy_source: "tradition" };
const CITE: Regime = { lawmaker: "representatives", voice: "adults", belonging: "soil", selection: "election", popular_vote: "by_people", powers: "two", term: "fixed", legitimacy_source: "law" };
const page = (regime: Regime | null, stability = 0.4, contests: { group: string; name: null; law: string; degree: number; since: number }[] = []) =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, siteId: "s1", population: 8_000, zone: "ville", wealth: "correcte", biome: "grassland",
    peoples: [{ key: "a", share: 80 }, { key: "b", share: 20 }], trades: [{ key: "paysan·ne", share: 50 }, { key: "tisserand·e", share: 30 }, { key: "commerçant·e", share: 20 }],
    history_present: {
      stability, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0), services: { wealth: 1, food: 1, labour: 1, skilled: 1 },
      society: { classes: [18, 60, 6, 6, 10], institutions: [{ key: "town_council", force: 6, since: 900, origin: "custom" }, { key: "craft_guilds", force: 6, since: 900, origin: "custom" }, { key: "smugglers", force: 4, since: 900, origin: "custom" }] },
      ...(regime ? { politics: { axes: regimeEnRangs(regime), ...(contests.length > 0 ? { contests } : {}) } } : {}),
    },
  });
const enVille = (settlement: ReturnType<typeof page>, plus: Partial<SceneState> = {}): SceneState =>
  ({ ...emptyScene("place", { day: 10, hour: 8, minute: 0 }), delaisDeNouvelles: { cityId: "cite", trone: 0, heures: {} }, life: { locationId: "place", cityId: "cite", placeType: "market", settlement, workers: [], agenda: [], regime: null }, ...plus }) as unknown as SceneState;
const qui = { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Ilan", callerId: "u", sessionEventId: "e" };
let de = 30;
const dire = (scene: SceneState, texte: string) => repondreDeSonPouvoir(client, { ...qui, scene, texte, jet: () => de });
const minuit = (s: SceneState, jour: number) => vivreDeSonPouvoir(client, { ...qui, scene: { ...s, time: { ...s.time, day: jour } } });
const carte = async (scene: SceneState) => ((base.scene = scene), lireCeQueTuGouvernes(client, { campaignId: "c", userId: "u" }));
const tenues = (s: SceneState) => (s.fonctions?.pj ?? []).map((t) => t.fonction.objet);
const roi = async (stability = 0.4) => {
  const s = enVille(page(ROI, stability, [{ group: "class:workers", name: null, law: "trace:wage_cap", degree: 5, since: 1198 }]));
  return (await dire(s, "Je m'empare du trône.")).scene;
};

beforeEach(() => {
  Object.assign(base, { bourse: 100_000_000, scene: null, lectures: 0, renom: 0.3, delits: [] });
  de = 30;
});

describe("gouverner, en jeu (V4-298)", () => {
  it("une phrase ordinaire ne lit rien ; un monde simple n'a pas de carte", async () => {
    await dire(enVille(page(CITE)), "Je regarde la garde passer et je bois ma bière.");
    expect(base.lectures).toBe(0);
    expect(await carte(enVille(page(null)))).toEqual([]);
    expect((await dire(enVille(page(null)), "Je brigue un siège au conseil.")).faits[0]).toContain("aucune charge ne se brigue");
  });

  it("élire : on brigue, on fait campagne, la ville vote à la saison suivante ; annuler remet l'état d'avant", async () => {
    let s = (await dire(enVille(page(CITE)), "Je brigue un siège au conseil.")).scene;
    expect(tenues(s)).toEqual([]);
    for (const l of await carte(s)) for (const g of l.gestes) {
      const r = await dire(s, g.phrase);
      expect(r.faits, g.phrase).toHaveLength(1);
      expect(r.faits[0], g.phrase).not.toMatch(/déjà|ne demande cela|Aucun groupe/);
      s = r.scene;
    }
    expect(s.gouvernements!.cite).toMatchObject({ campagne: { don: true } });
    expect(s.gouvernements!.cite!.appuis.length).toBeGreaterThan(0);
    expect((await minuit(s, 20)).faits).toEqual([]);
    const vote = await minuit(s, 95);
    expect(vote.faits[0]).toContain("est au personnage");
    expect(tenues(vote.scene)).toEqual(["council"]);
    expect(vote.scene.gouvernements!.cite!.campagne).toBeUndefined();
    expect(tenues(s)).toEqual([]);
    // Sans renom ni campagne, et mal vu, on est battu.
    base.renom = -1;
    const nu = (await dire(enVille(page(CITE)), "Je brigue un siège au conseil.")).scene;
    expect((await minuit(nu, 95)).faits[0]).toContain("battu");
  });

  it("chaque bouton de la carte est compris, et par lui seul", async () => {
    const elu = await minuit((await dire(enVille(page(CITE)), "Je brigue un siège au conseil.")).scene, 95);
    const s = await roi();
    const loi = (await dire(s, "Je décrète la loi « Interdiction des étoffes et du cuir ».")).scene;
    const colere = { ...loi, gouvernements: { cite: { ...loi.gouvernements!.cite!, colere: [{ group: "class:workers", name: null, law: "edict:ban:cloth", degree: 3, since: 1200 }] } } };
    for (const scene of [enVille(page(CITE)), elu.scene, s, colere]) {
      const lignes = await carte(scene);
      expect(lignes.length).toBeGreaterThan(0);
      for (const g of lignes.flatMap((l) => l.gestes)) {
        expect([paroleDeBien(g.phrase), paroleDEmploi(g.phrase), paroleDeCommerce(g.phrase), paroleDeDelegation(g.phrase)], g.phrase).toEqual([null, null, null, null]);
        expect((await dire(scene, g.phrase)).faits, g.phrase).toHaveLength(1);
      }
      expect(JSON.stringify(lignes)).not.toContain("ontreband");
    }
  });

  it("au trône, on décrète : la ville change aussitôt, l'histoire l'écrira, et l'on en retient le fait", async () => {
    const s = await roi();
    expect(tenues(s)).toEqual(["state"]);
    const { scene, faits } = await dire(s, "Je décrète la loi « Interdiction des étoffes et du cuir ».");
    expect(faits[0]).toContain("par la seule volonté du personnage");
    expect(faits[0]).toContain("Y perdent");
    expect(scene.life!.settlement.history_present!.edicts).toMatchObject([{ policy: "ban", family: "cloth" }]);
    expect(loisDEtat(scene.gouvernements!.cite!)).toEqual({ laws: [], edits: [{ politique: "ban", famille: "cloth", pose: true }] });
    expect(scene.faitsQuiPesent!.map((f) => f.genre)).toEqual(["fonction_prise", "decision_publique"]);
    // Deux lois la même saison, non ; une saison après, oui. Et l'état passe par le schéma de la scène.
    expect((await dire(scene, "Je décrète la loi « Remise des dettes ».")).faits[0]).toContain("déjà fait passer une loi");
    expect(zSceneState.safeParse(scene).error?.issues.filter((i) => i.path[0] === "gouvernements") ?? []).toEqual([]);
  });

  it("la colère monte avec les années, jusqu'à emporter un pouvoir qu'on ne croit plus ; y répondre la fait taire", async () => {
    let s = (await dire(await roi(0.1), "Je décrète la loi « Interdiction des étoffes et du cuir ».")).scene;
    const un = await minuit(s, 361);
    expect(un.faits.join(" ")).toContain("contestent l'édit");
    const cede = await dire(un.scene, "Je cède à la colère contre la loi « Interdiction des étoffes et du cuir ».");
    expect(cede.scene.gouvernements!.cite!.colere).toEqual([]);
    expect(cede.scene.life!.settlement.history_present!.edicts).toEqual([]);
    const avant = base.bourse;
    const achete = await dire(un.scene, "J'achète les meneurs de la colère contre la loi « Interdiction des étoffes et du cuir ».");
    expect(base.bourse).toBeLessThan(avant);
    expect(achete.scene.gouvernements!.cite!.colere.every((c) => c.degree < 0)).toBe(true);
    let annee = 1;
    while (tenues(s).length > 0 && annee < 12) s = (await minuit(s, 360 * annee++ + 1)).scene;
    expect(tenues(s)).toEqual([]);
    expect(s.gouvernements!.cite!.parti).toBeDefined();
    // L'an d'après, la scène oublie ses lois d'État : l'histoire les tient.
    expect((await minuit(s, 360 * (annee + 1) + 1)).scene.gouvernements!.cite!.decrets).toEqual([]);
  });

  it("un mandat finit, et se remet au vote ; mal vu, on le perd", async () => {
    const elu = (await minuit((await dire(enVille(page(CITE)), "Je brigue un siège au conseil.")).scene, 95)).scene;
    base.renom = -1;
    const fin = await minuit(elu, 725);
    expect(tenues(fin.scene)).toEqual([]);
    base.renom = 1;
    expect((await minuit(elu, 725)).faits.join(" ")).toContain("reste au personnage");
  });

  it("prendre un trône sans que la ville se soulève : non ; et l'échec est une sédition", async () => {
    expect((await dire(enVille(page(ROI)), "Je m'empare du trône.")).faits[0]).toContain("ne se soulève pas");
    de = 1;
    expect(tenues(await roi())).toEqual([]);
    expect(base.delits).toEqual(["sedition"]);
  });
});
