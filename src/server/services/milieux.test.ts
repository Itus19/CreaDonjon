import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { avecLeMilieu, milieuDe, milieuxVides, type Milieu } from "@/src/core/rules/milieux";
import { advanceSceneTime, emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import { gensDevantLui } from "@/src/core/rules/sceneLife";
import { secretDeLEnvers } from "@/src/core/rules/secretDeLEnvers";
import { zSettlementBlockData, type SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { foiDeLaPersonne } from "@/src/core/worldgen/courants";
import { enversDeLaPage } from "@/src/core/worldgen/enversEnVille";
import { NB_NOUVELLES_VALEURS } from "@/src/core/worldgen/valeurs";
import { direLInterdit } from "@/src/i18n/enversFr";
import { OU_CELA_VIT, PERSONNE_NE_DIT_RIEN, RECHERCHE_VAINE } from "@/src/i18n/milieuxFr";

/** V4-339 — la base est simulée : une scène, la page du personnage, sa bourse, et le dé. */
const base = {
  scene: null as SceneState | null,
  infobox: [] as { label: string; value: string }[],
  bourse: 100_000,
  de: 999,
  attitudes: [] as { source_entity_id: string; axes: Record<string, number> }[],
  hautsFaits: [] as string[],
  facettes: [] as string[],
};
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene, putSceneState: async (_s: unknown, p: { state: SceneState }) => void (base.scene = p.state) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [{ data: { __v: 1, entries: base.infobox } }] }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: `Nom de ${id}` })) }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => base.attitudes }));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [] }));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: async () => undefined }));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: async (_s: unknown, _o: unknown, f: { phrase: string }[]) => (base.hautsFaits.push(...f.map((x) => x.phrase)), 1) }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ revealFacets: async (_s: unknown, p: { facets: string[] }) => (base.facettes.push(...p.facets), { revealed: p.facets }) }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => base.bourse, bouger: async (_s: unknown, _p: unknown, cp: number) => ((base.bourse += cp), true) }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => false }));
vi.mock("@/src/server/services/reputation", () => ({ lireLaReserveDeRumeurs: async () => null }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => base.de } }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 7 }));
vi.mock("@/src/server/services/villeConnue", () => ({ lireLaVille: async () => null }));

const { ddPourUnMilieu, lireTesMilieux, milieuCherche, suivreLesMilieux } = await import("./milieux");
const client = {} as SupabaseClient<Database>;

const ville = (present: object, reste: object = {}): SettlementBlockData =>
  zSettlementBlockData.parse({
    __v: 1, seed: 7, population: 5_000, zone: "bourg", wealth: "correcte", biome: "temperate_deciduous_forest", ...reste,
    history_present: { stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0, mores: [-8, -9, -5, 8, 2, 3], intimates: [-6, -6, -7, -6], values: new Array(NB_NOUVELLES_VALEURS).fill(0), traces: [], shadow: {}, ...present },
  });
/** Une taverne à 21 h, avec des gens calculés ; `n` choisit laquelle. */
function taverne(settlement: SettlementBlockData, n: number): SceneState {
  const lieu = `taverne-${n}`;
  const vide = { ...emptyScene(lieu, { day: 20, hour: 20, minute: 0 }), life: { locationId: lieu, cityId: "cite", placeType: "tavern", settlement, workers: [], agenda: [], regime: null, computed: [], news: [] } } as unknown as SceneState;
  return advanceSceneTime(vide, 60);
}
const quiJoue = { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Edran", callerId: "u", sessionEventId: "e", lanceDesSorts: false };
const jouer = async (texte: string) => {
  const r = await suivreLesMilieux(client, { ...quiJoue, scene: base.scene!, texte });
  base.scene = r.scene;
  // Ce qu'on écrit se relit.
  expect(zSceneState.shape.milieux.parse(r.scene.milieux)).toEqual(r.scene.milieux);
  return r.faits.join(" ");
};
const milieu = (ban: string) => milieuDe(base.scene?.milieux?.pj, { cityId: "cite", ban });
const poser = (x: Partial<Milieu> & { ban: string }) => {
  base.scene = { ...base.scene!, milieux: { pj: avecLeMilieu(base.scene!.milieux?.pj ?? milieuxVides(), { cityId: "cite", nom: null, confiance: "introduced", jour: 1, contact: null, ...x }) } };
};
/** La première taverne où l'on trouve qui l'on cherche. */
const chercher = (s: SettlementBlockData, ok: (sc: SceneState) => boolean): SceneState => {
  for (let n = 0; n < 400; n++) if (ok(taverne(s, n))) return taverne(s, n);
  throw new Error("aucune taverne ne convient");
};

const KHARSEL = ville({ vice: { users: 0.2, weight: 0.2, laws: [4, 0, 0, 0] }, traces: [{ key: "strong_rule", since: 900, crisis: "revolt", borrowed: false }] });
const SARRANQUE = ville({ traces: [{ key: "persecution", since: 990, crisis: "revolt", borrowed: false }] }, { peoples: [{ key: "nord", share: 87 }, { key: "Rive", share: 13 }] });
const CORVELUNE = ville({ traces: [{ key: "inquisition", since: 940, crisis: "revolt", borrowed: false }], faiths: [{ id: "a", name: "La Flamme", family: null, share: 1, status: "first", ways: [] }, { id: "v", name: "Les Veilleurs", family: null, share: 9, status: "hidden", ways: [] }] });

beforeEach(() => void Object.assign(base, { scene: null, infobox: [], bourse: 100_000, de: 999, attitudes: [], hautsFaits: [], facettes: [] }));

describe("une substance interdite : la cendre-bleue à Kharsel (§6.11)", () => {
  const ban = "substance:drugs";
  it("chercher, être introduit, faire ses preuves, être pris, puis livrer le réseau", async () => {
    // Personne du milieu ici : il faut chercher, au DD du degré.
    base.scene = chercher(KHARSEL, (s) => gensDevantLui(s).length > 0 && gensDevantLui(s).every((o) => !o.consomme && o.archetype !== "malfrat" && o.archetype !== "revendeur"));
    const recherche = await ddPourUnMilieu(client, { campaignId: "c", entityId: "pj", phrase: "Je cherche qui vend de la drogue" });
    expect(recherche).toMatchObject({ ban, issue: "jet" });
    expect(recherche!.dc).toBeGreaterThanOrEqual(12);
    expect((await milieuCherche(client, { worldId: "w", campaignId: "c", callerId: "u", entityId: "pj", ban, issue: "ratee" })).join()).toBe(RECHERCHE_VAINE);
    expect(milieu(ban)).toBeUndefined();
    expect(await ddPourUnMilieu(client, { campaignId: "c", entityId: "pj", phrase: "Je cherche qui vend de la drogue" })).toMatchObject({ issue: "deja" });
    base.scene = advanceSceneTime(base.scene!, 24 * 60);
    await milieuCherche(client, { worldId: "w", campaignId: "c", callerId: "u", entityId: "pj", ban, issue: "reussie" });
    expect(milieu(ban)!.confiance).toBe("outsider");
    // V4-383 : qui parle l'argot lit les marques : un cran de confiance et un DD plus bas ; rien là où tout le monde se comprend.
    const [cherchee, trouvee] = [base.scene!, { ...base.scene!, milieux: undefined }];
    const parlant = (langues: object | undefined): SceneState => ({ ...trouvee, langues: { pj: { origine: { key: "common", name: "Commun" }, choisies: [], regles: ["thieves-cant"], dites: [] } }, life: { ...trouvee.life!, settlement: { ...trouvee.life!.settlement, history_present: { ...trouvee.life!.settlement.history_present, languages: langues } } } }) as unknown as SceneState;
    const chercherEncore = async (langues: object | undefined) => {
      base.scene = parlant(langues);
      const dc = (await ddPourUnMilieu(client, { campaignId: "c", entityId: "pj", phrase: "Je cherche qui vend de la drogue" }))!.dc;
      const dit = (await milieuCherche(client, { worldId: "w", campaignId: "c", callerId: "u", entityId: "pj", ban, issue: "reussie" })).join();
      return { dc, argot: dit.includes("argot"), confiance: milieu(ban)!.confiance };
    };
    const sans = await chercherEncore(undefined);
    expect(sans).toMatchObject({ argot: false, confiance: "outsider" });
    expect(await chercherEncore({ rules: 1, people: { key: "common", name: "Commun" } })).toEqual({ dc: Math.max(8, sans.dc - 4), argot: true, confiance: "introduced" });
    base.scene = cherchee;
    // Sans personne qui réponde de lui, on ne lui demande rien.
    expect(await jouer("Je demande comment gagner leur confiance")).toContain("présenté par personne");

    poser({ ban, confiance: "introduced", contact: { id: "saunier", nom: "Aldo" } });
    expect(await jouer("Je demande comment gagner leur confiance")).toContain("un acte");
    const { acte } = milieu(ban)!.epreuve!;
    if (acte === "silence") base.scene = advanceSceneTime(base.scene!, 11 * 24 * 60);
    const avant = base.bourse;
    await jouer(acte === "carry" ? "Je porte le paquet" : acte === "pay" ? "Je verse la somme" : "J'attends");
    expect(milieu(ban)!.confiance).toBe("tested");
    if (acte === "pay") expect(base.bourse).toBeLessThan(avant);

    // Pris à une visite : l'affaire est celle de la loi du lieu, et la confiance tombe d'un cran.
    base.scene = { ...base.scene!, life: { ...base.scene!.life!, placeType: "smoking_den" } };
    base.de = 0;
    expect(await jouer("Je m'assieds")).toContain("la garde sait");
    expect(base.scene!.justice!.cite).toMatchObject({ delit: "smuggling" });
    expect(base.facettes).toEqual(["law:smuggling"]);
    expect(milieu(ban)!.confiance).toBe("introduced");
    // Une seule visite par jour.
    expect(await jouer("Je m'assieds encore")).toBe("");

    // Livrer le réseau : l'affaire s'oublie, la marque reste, et le mot court dans les villes voisines.
    expect(await jouer("Je dénonce le milieu de la drogue à la garde")).toContain("oublie l'affaire");
    expect(base.scene!.justice).toBeUndefined();
    expect(milieu(ban)).toBeUndefined();
    expect(base.scene!.milieux!.pj!.marques).toMatchObject([{ cityId: "cite", ban }]);
    expect(base.hautsFaits[0]).toContain("a livré les siens");
  });
});

describe("une minorité persécutée : les gens de la Rive à Sarranque (§6.11)", () => {
  const ban = "people:Rive";
  const avecUneRive = () => chercher(SARRANQUE, (s) => gensDevantLui(s).some((o) => o.people === "Rive" && o.seed % 1 === 0));
  it("qui est de la Rive est reconnu ; une personne étrangère peut cacher une famille, ou la vendre", async () => {
    expect(enversDeLaPage(SARRANQUE)!.has(ban)).toBe(true);
    // Une étrangère que personne ne connaît : on trouve une taverne où l'on se méfie d'elle.
    let scene: SceneState | null = null;
    for (let n = 0; n < 400 && !scene; n++) {
      base.scene = taverne(SARRANQUE, n);
      if (gensDevantLui(base.scene).some((o) => o.people === "Rive") && (await jouer("Quelqu'un peut-il me présenter aux gens de la Rive ?")) === PERSONNE_NE_DIT_RIEN) scene = taverne(SARRANQUE, n);
    }
    expect(scene).not.toBeNull();
    base.scene = scene;
    base.infobox = [{ label: "Peuple", value: "Rive" }];
    expect(await jouer("Quelqu'un peut-il me présenter aux gens de la Rive ?")).toContain("reconnu quelqu'un des siens");
    expect(milieu(ban)).toMatchObject({ confiance: "introduced", nom: "Rive" });

    // Cacher une famille pendant la rafle fait monter la confiance.
    expect(await jouer("Je cache la famille de la Rive dans ma cave")).toContain("On s'en souviendra");
    expect(milieu(ban)!.confiance).toBe("tested");
    // Ou la vendre : une prime, faute d'affaire à oublier.
    const avant = base.bourse;
    expect(await jouer("Je livre les gens de la Rive à la garde")).toContain("lui compte");
    expect(base.bourse).toBeGreaterThan(avant);
    // Marqué, il ne rentre plus, même s'il est des leurs.
    expect(await jouer("Quelqu'un peut-il me présenter aux gens de la Rive ?")).toContain("livre les siens");
    expect(milieu(ban)).toBeUndefined();
    expect(avecUneRive()).toBeDefined();
  });
});

describe("un culte proscrit : les Veilleurs de Corvelune (§6.11)", () => {
  const ban = "faith:v";
  it("une personne étrangère ne l'apprend que si quelqu'un le lui confie ; un fidèle y entre d'emblée", async () => {
    const fois = CORVELUNE.history_present!.faiths!;
    expect(enversDeLaPage(CORVELUNE)!.get(ban)!.demande).toBeCloseTo(0.9);
    // Là où neuf fidèles sur dix se taisent, une salle sans l'un d'eux n'existe pas : on prend une ville où ils sont deux sur dix.
    const rares = structuredClone(CORVELUNE);
    rares.history_present!.faiths![0]!.share = 8;
    rares.history_present!.faiths![1]!.share = 2;
    base.scene = chercher(rares, (s) => gensDevantLui(s).length > 0 && gensDevantLui(s).every((o) => foiDeLaPersonne(o.seed, rares.history_present!.faiths!)?.id !== "v"));
    // Personne qui en soit : la réponse est celle d'une ville où il n'y aurait rien.
    expect(await jouer("Qui peut me conduire chez Les Veilleurs ?")).toBe(PERSONNE_NE_DIT_RIEN);
    expect(base.scene!.milieux).toBeUndefined();

    base.scene = chercher(CORVELUNE, (s) => gensDevantLui(s).some((o) => foiDeLaPersonne(o.seed, fois)?.id === "v"));
    base.infobox = [{ label: "Foi", value: "Les Veilleurs" }];
    expect(await jouer("Peut-on me conduire chez Les Veilleurs ?")).toContain("reconnu quelqu'un des siens");
    expect(milieu(ban)).toMatchObject({ confiance: "introduced", nom: "Les Veilleurs" });
  });
});

describe("rien de caché ne sort (règles 5 et 11)", () => {
  it("l'écran ne reçoit que ce que le personnage a rencontré, sans degré ni pression", async () => {
    base.scene = taverne(CORVELUNE, 1);
    expect(await lireTesMilieux(client, { campaignId: "c", userId: "u" })).toEqual([]);
    poser({ ban: "flight:sentence" });
    const lignes = await lireTesMilieux(client, { campaignId: "c", userId: "u" });
    expect(lignes).toHaveLength(1);
    expect(lignes[0]!.ville).toBe("Nom de cite");
    expect(JSON.stringify(lignes)).not.toMatch(/Veilleurs|faith:|flight:|inward|network|front|pression|degr/);
  });

  it("un tour ordinaire ne dit rien de ce qui se cache, et le récit ne le reçoit qu'à part, avec la consigne de se taire", async () => {
    base.scene = taverne(CORVELUNE, 1);
    expect(await jouer("Je commande une bière et je regarde les gens.")).toBe("");
    const mots = { interdit: direLInterdit, ou: OU_CELA_VIT };
    const secret = secretDeLEnvers(base.scene, "pj", mots);
    expect(secret).toHaveLength(1);
    expect(secret[0]!.text).toContain("Les Veilleurs");
    expect(secret[0]!.text).toContain("Ne le dis jamais");
    const simple = structuredClone(CORVELUNE);
    delete simple.history_present!.shadow;
    base.scene = taverne(simple, 1);
    expect(secretDeLEnvers(base.scene, "pj", mots)).toEqual([]);
  });

  it("au réglage simple, aucun geste ne fait rien", async () => {
    const simple = structuredClone(KHARSEL);
    delete simple.history_present!.shadow;
    base.scene = taverne(simple, 1);
    expect(await ddPourUnMilieu(client, { campaignId: "c", entityId: "pj", phrase: "Je cherche qui vend de la drogue" })).toBeNull();
    expect(await jouer("Je dénonce le milieu de la drogue à la garde")).toBe("");
    expect(base.scene!.milieux).toBeUndefined();
  });
});
