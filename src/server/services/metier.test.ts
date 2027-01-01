import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Metier } from "@/src/core/rules/metierEtat";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { regimeDeDepart, regimeEnRangs } from "@/src/core/worldgen/regimeAxes";
import type { SecteurPresent } from "@/src/core/worldgen/travail";
import { NB_NOUVELLES_VALEURS, NOUVELLES_VALEURS, type Valeur } from "@/src/core/worldgen/valeurs";
import type { Database } from "@/src/types/database";

/** V4-334 — la base est simulée : la bourse, le dé, la scène ; la ville est une vraie page. Un essai de bout en bout par ville du §5.12. */
const base = { bourse: 0, de: 10, pris: [] as string[], scene: null as SceneState | null, appartenance: "outsider" as string, refuse: false, fiche: null as unknown };
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: `Nom de ${id}` })) }));
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => base.fiche }));
vi.mock("@/src/server/services/devoirs", () => ({ appartenanceDuPersonnage: async () => ({ appartenance: base.appartenance, toit: null }) }));
vi.mock("@/src/server/services/justice", () => ({ prisDansLOmbre: async (_s: unknown, p: { delit: string; scene: SceneState }) => (base.pris.push(p.delit), { scene: p.scene }) }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => base.bourse, bouger: async (_s: unknown, _p: unknown, cp: number) => !base.refuse && ((base.bourse += cp), true) }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: (n: number) => Math.min(base.de, n - 1) } }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));

const { lireTonTravail, repondreAuTravail, vivreDeSonTravail } = await import("./metier");
const client = {} as SupabaseClient<Database>;

const secteur = (sector: SecteurPresent["sector"], owner: SecteurPresent["owner"], bond: SecteurPresent["bond"], wage_setter: SecteurPresent["wage_setter"], entry: SecteurPresent["entry"] = "open"): SecteurPresent => ({ sector, owner, bond, wage_setter, entry });
const PORT_CENDRE = [secteur("land", "house", "bonded", "custom"), secteur("mines", "house", "bonded", "custom"), secteur("workshops", "house", "bonded", "custom"), secteur("trade", "self", "own_account", "custom")];
const BRUMEVAL = [secteur("workshops", "guild", "apprenticeship", "guild", "guild_closed"), secteur("trade", "guild", "apprenticeship", "guild", "guild_closed"), secteur("land", "self", "household", "custom")];
const LES_AULNES = [secteur("land", "commons", "service_due", "custom"), secteur("wilds", "commons", "service_due", "custom"), secteur("workshops", "self", "household", "custom")];
const KHARSEL = [secteur("mines", "crown", "wage", "custom"), secteur("land", "crown", "wage", "custom"), secteur("trade", "crown", "wage", "custom")];

const valeurs = (v: Partial<Record<Valeur, number>>) => NOUVELLES_VALEURS.map((k) => Math.round((v[k] ?? 0) * 10));
const ville = (labour: SecteurPresent[] | null, present: object = {}) =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "correcte", biome: "grassland",
    history_present: { stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0, mores: [0, 0, 0, 0, 0, 0], values: new Array(NB_NOUVELLES_VALEURS).fill(0), traces: [], ...(labour ? { labour } : {}), ...present },
  });
type Ville = ReturnType<typeof ville>;
const scene = (settlement: Ville | null, jour: number, plus: object = {}): SceneState =>
  ({
    ...emptyScene("place", { day: jour, hour: 8, minute: 0 }),
    ...(settlement ? { life: { locationId: "place", cityId: "cite", placeType: "market", settlement, workers: [], agenda: [], regime: null, computed: [], news: [] } } : {}),
    ...plus,
  }) as unknown as SceneState;
const fiche = (outils: string[] = [], competences: string[] = []) =>
  ({
    worldId: "w",
    sheet: {
      toolProficiencies: outils,
      proficiencyBonus: 2,
      abilities: { dex: { mod: 3 }, int: { mod: 0 } },
      skills: Object.fromEntries(["persuasion", "intimidation", "athletics", "survival", "nature", "animal_handling"].map((k) => [k, { mod: 1, proficiency: competences.includes(k) ? "proficient" : "none" }])),
    },
  }) as never;
const qui = { campaignId: "c", worldId: "w", pcEntityId: "pj", callerId: "u", sessionEventId: "e" };
const dire = (s: SceneState, f: never, texte: string) => repondreAuTravail(client, { ...qui, fiche: f, scene: s, texte });
const minuit = (s: SceneState) => vivreDeSonTravail(client, { ...qui, scene: s });
/** Le même personnage, `n` jours plus tard, là où il est. */
const plusTard = (s: SceneState, n: number): Promise<{ scene: SceneState; faits: string[] }> => minuit({ ...s, time: { ...s.time, day: s.time.day + n } });
const metier = (s: SceneState): Metier => zSceneState.shape.metiers.parse(s.metiers)!.pj!;

beforeEach(() => void Object.assign(base, { bourse: 0, de: 10, pris: [], scene: null, appartenance: "outsider", refuse: false, fiche: null }));

describe("les quatre villes du §5.12, de bout en bout (V4-334)", () => {
  it("V5-65 : dans la rue, on cherche du travail comme sur le marché", async () => {
    const marche = scene(ville(PORT_CENDRE), 100);
    const rue: SceneState = { ...marche, life: { ...marche.life!, placeType: "street" } };
    const dits = (await dire(marche, fiche(), "Je cherche du travail.")).faits;
    expect(dits.length).toBeGreaterThan(0);
    expect((await dire(rue, fiche(), "Je cherche du travail.")).faits).toEqual(dits);
  });

  it("Port-Cendre : à qui est libre, on dit que la main asservie fait l'ouvrage ; qui se fait obéir y garde les autres, et en vit", async () => {
    const s = scene(ville(PORT_CENDRE), 100);
    const sans = await dire(s, fiche(), "Je cherche du travail.");
    expect(sans.faits.join(" ")).toContain("la main asservie fait l'ouvrage");
    expect((await dire(s, fiche(), "Je m'embauche aux champs.")).scene.metiers?.pj?.emploi).toBeUndefined();
    const garde = await dire(s, fiche([], ["intimidation"]), "Je m'embauche aux champs.");
    expect(metier(garde.scene).emploi).toMatchObject({ genre: "hired", secteur: "land" });
    const paye = await plusTard(garde.scene, 3);
    expect(paye.faits[0]).toContain("3 journées");
    expect(base.bourse).toBe(3 * metier(garde.scene).emploi!.gageCp);
    // Le négoce, lui, est à chacun, pour qui sait y parler.
    expect(metier((await dire(s, fiche([], ["persuasion"]), "J'exerce mon métier au négoce.")).scene).emploi).toMatchObject({ genre: "own" });
  });

  it("Brumeval : qui sait forger travaille chez un maître, ou montre un ouvrage et paie, puis vend à son compte", async () => {
    const forge = fiche(["smiths-tools"]);
    const s = scene(ville(BRUMEVAL), 100);
    const chezUnMaitre = await dire(s, forge, "Je m'embauche à l'atelier, chez un maître.");
    const gageDuBras = metier(chezUnMaitre.scene).emploi!.gageCp;
    expect(metier(chezUnMaitre.scene).emploi).toMatchObject({ genre: "hired", secteur: "workshops" });
    // Sans le droit d'entrée, rien ; avec, l'ouvrage est jugé ; raté, il faut une lune.
    expect((await dire(s, forge, "Je montre mon ouvrage à la guilde, à l'atelier.")).faits[0]).toContain("n'a pas le droit d'entrée");
    base.bourse = 100_000;
    base.de = 0;
    const rate = await dire(s, forge, "Je montre mon ouvrage à la guilde, à l'atelier.");
    expect(rate.faits[0]).toContain("pas encore");
    expect(base.bourse).toBe(100_000);
    base.de = 19;
    expect((await dire(rate.scene, forge, "Je montre mon ouvrage à la guilde, à l'atelier.")).faits[0]).toContain("avant une lune");
    const recu = await dire(s, forge, "Je montre mon ouvrage à la guilde, à l'atelier.");
    expect(recu.faits[0]).toContain("la guilde reçoit le personnage");
    expect(base.bourse).toBeLessThan(100_000);
    const aSonCompte = await dire(recu.scene, forge, "J'exerce mon métier à l'atelier, à mon compte.");
    expect(metier(aSonCompte.scene).emploi!.genre).toBe("own");
    expect(metier(aSonCompte.scene).emploi!.gageCp).toBeGreaterThan(gageDuBras);
  });

  it("Brumeval : vendre sous le manteau paie autant, jusqu'au jour où l'on est vu ; et la carte ne le propose pas", async () => {
    const forge = fiche(["smiths-tools"]);
    const s = scene(ville(BRUMEVAL), 100);
    const cache = await dire(s, forge, "J'exerce mon métier à l'atelier, sans permis.");
    expect(metier(cache.scene).emploi!.genre).toBe("unlicensed");
    base.de = 999;
    expect(metier((await plusTard(cache.scene, 5)).scene).emploi).toBeDefined();
    expect(base.pris).toEqual([]);
    base.de = 0;
    const vu = await plusTard(cache.scene, 5);
    expect(base.pris).toEqual(["smuggling"]);
    expect(metier(vu.scene).emploi).toBeUndefined();
    Object.assign(base, { scene: s, fiche: forge });
    const carte = JSON.stringify(await lireTonTravail(client, { campaignId: "c", userId: "u", locale: "fr" }));
    expect(carte).toContain("chez un maître");
    expect(carte).not.toContain("sans en avoir le droit");
  });

  it("les Aulnes : de passage, rien à gagner ; après une lune, ou par une union, on doit ses journées et l'on reçoit sa part", async () => {
    const s = scene(ville(LES_AULNES), 100);
    expect((await dire(s, fiche(), "Je donne mes journées à la commune.")).scene.metiers?.pj?.emploi).toBeUndefined();
    const demande = "Je demande à l'assemblée de m'accueillir dans la commune.";
    expect((await dire(s, fiche(), demande)).faits[0]).toContain("ne connaît pas encore");
    const uneLune = await plusTard({ ...s, metiers: { pj: { jour: 100, recu: [], communes: [] } } }, 30);
    const accueil = await dire(uneLune.scene, fiche(), demande);
    expect(metier(accueil.scene).communes).toEqual(["cite"]);
    for (const de of [accueil.scene, { ...s, maisons: { pj: { toits: [{ cityId: "cite" }] } } } as unknown as SceneState]) {
      base.bourse = 0;
      const auPot = await dire(de, fiche(), "Je donne mes journées à la commune.");
      expect(metier(auPot.scene).emploi).toMatchObject({ genre: "commons" });
      expect((await plusTard(auPot.scene, 5)).faits[0]).toContain("sa part");
      expect(base.bourse).toBeGreaterThan(0);
    }
  });

  it("Kharsel : du dehors, on travaille aux salines à gages, sans grain ; qui est d'ici est inscrit et reçoit", async () => {
    const finances = { base: "trades", form: "coin", collector: "agents", levy: "paid", command: "ruler", funded: ["dole"] };
    const politics = { axes: regimeEnRangs({ ...regimeDeDepart("scribal", [], 0), belonging: "blood" }) };
    const s = scene(ville(KHARSEL, { finances, politics, values: valeurs({}) }), 100);
    const saline = await dire(s, fiche(), "Je m'embauche à la mine.");
    expect(metier(saline.scene).emploi).toMatchObject({ genre: "hired", secteur: "mines" });
    await plusTard(saline.scene, 2);
    expect(base.bourse).toBe(2 * metier(saline.scene).emploi!.gageCp);
    base.bourse = 0;
    const dehors = await dire(s, fiche(), "Je demande du secours.");
    expect(dehors.faits[0]).not.toContain("grain");
    base.bourse = 0;
    base.appartenance = "ours";
    const dIci = await dire(s, fiche(), "Je demande du secours.");
    expect(dIci.faits[0]).toContain("le grain des gens inscrits");
    expect(base.bourse).toBeGreaterThan(0);
    base.bourse = 0;
    expect((await dire(dIci.scene, fiche(), "Je demande du secours.")).faits[0]).toContain("moins d'une semaine");
  });
});

describe("les bords (V4-334)", () => {
  it("un monde simple n'en garde rien : ni état, ni fait, ni carte", async () => {
    const s = scene(ville(null), 100);
    expect(await minuit(s)).toEqual({ scene: s, faits: [] });
    expect(await dire(s, fiche(), "Je cherche du travail.")).toEqual({ scene: s, faits: [] });
    base.scene = s;
    expect(await lireTonTravail(client, { campaignId: "c", userId: "u", locale: "fr" })).toEqual([]);
  });

  it("sous les armes, la journée n'est pas payée ; parti cinq jours, la place est prise", async () => {
    const s = (await dire(scene(ville(KHARSEL), 100), fiche(), "Je m'embauche à la mine.")).scene;
    const arme = { ...s, devoirs: { pj: { service: {} } } } as unknown as SceneState;
    expect((await plusTard(arme, 1)).faits).toEqual([]);
    expect((await dire({ ...arme, metiers: {} }, fiche(), "Je m'embauche à la mine.")).faits[0]).toContain("doit déjà ses journées");
    const parti = await plusTard({ ...s, life: undefined } as unknown as SceneState, 5);
    expect(parti.faits[0]).toContain("la place est prise");
    expect(base.bourse).toBe(0);
  });

  it("si la bourse ne peut pas bouger, la journée n'est pas comptée : le prochain minuit la paiera", async () => {
    const s = (await dire(scene(ville(KHARSEL), 100), fiche(), "Je m'embauche à la mine.")).scene;
    base.refuse = true;
    const rate = await plusTard(s, 1);
    expect(metier(rate.scene).jour).toBe(100);
    base.refuse = false;
    expect((await plusTard(rate.scene, 1)).faits[0]).toContain("2 journées");
  });
});
