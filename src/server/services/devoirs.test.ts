import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { JOURS_POUR_HABITER, nouveauxDevoirs } from "@/src/core/rules/devoirs";
import type { Devoirs } from "@/src/core/rules/devoirsEtat";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import type { FinancesDeVille } from "@/src/core/worldgen/financesPresentes";
import { regimeDeDepart, regimeEnRangs } from "@/src/core/worldgen/regimeAxes";
import { CLASSES } from "@/src/core/worldgen/societe";
import { NB_NOUVELLES_VALEURS } from "@/src/core/worldgen/valeurs";
import { DEVOIRS_FR } from "@/src/i18n/devoirsFr";
import type { Database } from "@/src/types/database";

/** V4-342 — la base est simulée : une scène, la page du personnage, sa bourse, ses PV, et le dé. */
const base = { infobox: [] as { label: string; value: string }[], bourse: 100_000, de: 999, pv: 3, convalescences: 0, facettes: [] as string[], scene: null as SceneState | null };
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [{ data: { __v: 1, entries: base.infobox } }] }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: `Nom de ${id}` })) }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ revealFacets: async (_s: unknown, p: { facets: string[] }) => (base.facettes.push(...p.facets), { revealed: p.facets }) }));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: async () => 1 }));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ hp: { current: base.pv, temp: 0 } }) }));
vi.mock("@/src/server/services/characterActions", () => ({ changeHp: async (_s: unknown, p: { delta: number }) => void (base.pv += p.delta) }));
vi.mock("@/src/server/services/afflictions", () => ({ convalescenceEnBase: async () => (base.convalescences++, ["La fièvre recule."]) }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => base.bourse, bouger: async (_s: unknown, _p: unknown, cp: number) => ((base.bourse += cp), true) }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: (n: number) => Math.min(base.de, n - 1) } }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => ({ months: [{ name: "Un", days: 360 }], weekdays: [], currentDate: null }) }));

const { lireTesDevoirs, repondreAuPouvoir, vivreSesDevoirs } = await import("./devoirs");
const client = {} as SupabaseClient<Database>;

const MARENQUE: FinancesDeVille = { base: "gates", form: "coin", collector: "communes", levy: "all_adults", command: "captains", funded: ["care"] };
const BRANNOIS: FinancesDeVille = { base: "heads", form: "coin", collector: "farmed", levy: "paid", command: "ruler", funded: ["splendour"] };
/** Une assemblée : on est d'ici quand on y vit. */
const ASSEMBLEE = { politics: { axes: regimeEnRangs({ ...regimeDeDepart("orders", [], 0), lawmaker: "assembly", belonging: "soil" }) } };
const FLAMME = { id: "a", name: "La Flamme", family: null, share: 9, status: "first", ways: [] };
const ville = (finances: FinancesDeVille | null, present: object = {}) =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, population: 5_000, zone: "bourg", wealth: "correcte", biome: "temperate_deciduous_forest",
    history_present: { stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0, mores: [0, 0, 0, 0, 0, 0], values: new Array(NB_NOUVELLES_VALEURS).fill(0), traces: [], faiths: [FLAMME], ...(finances ? { finances } : {}), ...present },
  });
const scene = (settlement: ReturnType<typeof ville>, jour: number, devoirs?: Devoirs): SceneState =>
  ({
    ...emptyScene("place", { day: jour, hour: 8, minute: 0 }),
    life: { locationId: "place", cityId: "cite", placeType: "market", settlement, workers: [], agenda: [], regime: null, computed: [], news: [] },
    logis: { pj: { cityId: "cite", toit: "rent", quartier: "craftsmen", parMoisCp: 100, prochaine: 999, impayes: 0, arriereCp: 0 } },
    trainDeVie: { pj: { palier: "modeste", vecu: "modeste" } },
    ...(devoirs ? { devoirs: { pj: devoirs } } : {}),
  }) as unknown as SceneState;
const fiche = { characterData: { classes: [] }, hitDiceTotals: { d8: 3 }, sheet: { hitPoints: { max: 20 }, abilities: { con: { mod: 2 } } }, activeEffects: [] as unknown[] };
const qui = { campaignId: "c", worldId: "w", pcEntityId: "pj", callerId: "u", sessionEventId: "e", fiche: fiche as never };
const minuit = (s: SceneState) => vivreSesDevoirs(client, { ...qui, scene: s });
const dire = (s: SceneState, texte: string) => repondreAuPouvoir(client, { ...qui, scene: s, texte });
/** Installé depuis une saison : l'impôt et l'appel le trouvent. */
const depuisLongtemps = (jour: number): Devoirs => ({ ...nouveauxDevoirs(jour - 1), habite: { cityId: "cite", depuis: jour - JOURS_POUR_HABITER, prochain: jour } });

beforeEach(() => void Object.assign(base, { infobox: [], bourse: 100_000, de: 999, pv: 3, convalescences: 0, facettes: [], scene: null }));

describe("à minuit (V4-342)", () => {
  it("dans un monde simple, rien : ni état, ni fait", async () => {
    const s = scene(ville(null), 100);
    expect(await minuit(s)).toEqual({ scene: s, faits: [] });
    expect((await dire(s, "Je me fais soigner.")).faits).toEqual([]);
  });

  it("au Brannois, un fermier réclame la capitation ; le personnage la paie, et l'état se relit", async () => {
    const r = await minuit(scene(ville(BRANNOIS), 100, depuisLongtemps(100)));
    expect(r.faits).toEqual([expect.stringContaining("fermier d'impôt")]);
    expect(r.faits[0]).toContain("15 po");
    expect(zSceneState.shape.devoirs.parse(r.scene.devoirs)).toEqual(r.scene.devoirs);
    const paye = await dire(r.scene, "Je paie mon impôt.");
    expect(base.bourse).toBe(100_000 - 1_500);
    expect(paye.scene.devoirs!.pj!.impot).toBeUndefined();
    base.bourse = 10;
    expect((await dire(r.scene, "Je paie mon impôt.")).faits).toEqual([DEVOIRS_FR.impotTropCher(1_500)]);
    expect(base.bourse).toBe(10);
  });

  it("l'impôt laissé passer devient une affaire ; le percepteur s'achète à moitié prix", async () => {
    const du = (await minuit(scene(ville(BRANNOIS), 100, depuisLongtemps(100)))).scene;
    const tard = await minuit({ ...du, time: { day: 140, hour: 8, minute: 0 } });
    expect(tard.scene.justice?.cite?.delit).toBe("fraud");
    expect(base.facettes).toContain("law:fraud");
    await dire(du, "Je glisse une bourse au percepteur de l'impôt.");
    expect(base.bourse).toBe(100_000 - 750);
  });

  it("à Marenque, la guerre appelle qui habite, pas un étranger ; refuser est une désertion", async () => {
    const guerre = ville(MARENQUE, { war: "war:1", ...ASSEMBLEE });
    const r = await minuit(scene(guerre, 100, depuisLongtemps(100)));
    expect(r.faits).toEqual([expect.stringContaining("on appelle aux armes".slice(3))]);
    expect((await minuit(scene(guerre, 100))).faits).toEqual([]);
    const refus = await dire(r.scene, "Je refuse l'appel.");
    expect(refus.scene.justice?.cite?.delit).toBe("desertion");
    expect((await dire(r.scene, "Je réponds à l'appel aux armes.")).scene.devoirs!.pj!.service).toMatchObject({ genre: "called" });
    expect((await dire(r.scene, "Je paie quelqu'un pour servir à ma place.")).faits).toEqual([DEVOIRS_FR.pasDeRemplacant]);
  });

  it("à la solde, la paie tombe à minuit", async () => {
    const s = await dire(scene(ville(BRANNOIS), 100), "Je m'engage à la solde du prince.");
    expect(s.scene.devoirs!.pj!.service).toMatchObject({ genre: "paid", soldeCp: 200 });
    const demain = await minuit({ ...s.scene, time: { day: 101, hour: 8, minute: 0 } });
    expect(base.bourse).toBe(100_200);
    expect(demain.faits.join(" ")).toContain("solde");
    expect((await dire(scene(ville(MARENQUE), 100), "Je m'engage à la solde du prince.")).faits).toEqual([DEVOIRS_FR.personneNEngage]);
  });
});

describe("se faire soigner", () => {
  const temple = { society: { classes: CLASSES.map(() => 0), institutions: [{ key: "temple_order", since: 900, force: 8, origin: "custom" }] } };
  const saVille = () => ville(MARENQUE, temple);

  it("le prix est dit avant, puis le soin se fait, une fois par jour", async () => {
    const s = scene(saVille(), 100);
    const prix = await dire(s, "Je cherche quelqu'un pour soigner mes blessures.");
    expect(prix.faits[0]).toContain("à quel prix");
    expect(base.bourse).toBe(100_000);
    const soin = await dire(prix.scene, "Je me fais soigner par la guérisseuse.");
    expect(base.bourse).toBe(100_000 - 100);
    expect(base.pv).toBe(13);
    expect((await dire(soin.scene, "Je me fais soigner par la guérisseuse.")).faits).toEqual([DEVOIRS_FR.dejaSoigne]);
  });

  it("un étranger n'a pas la porte du temple réservée aux fidèles ; un fidèle, si", async () => {
    const s = scene(saVille(), 100);
    expect((await dire(s, "Je me fais soigner au temple.")).faits).toEqual([DEVOIRS_FR.templeFerme]);
    const prix = await dire(s, "Je veux me faire soigner.");
    expect(prix.faits[0]).toContain(DEVOIRS_FR.templeFerme);
    expect((await dire(prix.scene, "Je me fais soigner au temple.")).faits).toEqual([DEVOIRS_FR.templeFerme]);
    base.infobox = [{ label: "Foi", value: "La Flamme" }];
    const siens = await dire(s, "Je me fais soigner au temple.");
    expect((await dire(siens.scene, "Je me fais soigner au temple.")).faits[0]).toContain("le temple");
    expect(base.pv).toBe(13);
  });

  it("sans rien à soigner on ne paie pas ; une contagion a droit à sa convalescence", async () => {
    base.pv = 20;
    const prix = await dire(scene(saVille(), 100), "Je me fais soigner.");
    expect((await dire(prix.scene, "Je me fais soigner.")).faits).toEqual([DEVOIRS_FR.rienASoigner]);
    fiche.activeEffects = [{ bearer: "pj", affliction: { cle: "peste", famille: "contagion" } }];
    expect((await dire(prix.scene, "Je me fais soigner.")).faits).toContain("La fièvre recule.");
    fiche.activeEffects = [];
    expect(base.convalescences).toBe(1);
  });
});

describe("« Tes devoirs »", () => {
  it("dit ce qu'on lui réclame ici, avec ses gestes ; rien dans un monde simple", async () => {
    base.scene = scene(ville(null), 100);
    expect(await lireTesDevoirs(client, { campaignId: "c", userId: "u" })).toEqual([]);
    base.scene = (await minuit(scene(ville(BRANNOIS), 100, depuisLongtemps(100)))).scene;
    const lignes = await lireTesDevoirs(client, { campaignId: "c", userId: "u" });
    expect(lignes[0]).toMatchObject({ ville: "Nom de cite", gestes: [{ cle: "payer" }] });
    expect(lignes[1]!.gestes[0]!.cle).toBe("engager");
  });
});
