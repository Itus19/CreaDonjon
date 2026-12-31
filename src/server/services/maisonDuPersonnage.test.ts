import { beforeEach, describe, expect, it, vi } from "vitest";
import { creerCalculFamilial, type RelationEcrite } from "@/src/core/family/family";
import { parenteDuFoyer } from "@/src/core/family/heritage";
import type { LiensDeFamille } from "@/src/core/family/links";
import type { SceneState } from "@/src/core/rules/scene";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import type { Intimates } from "@/src/core/worldgen/intime";
import { parenteDeLaVille, type FaitsDeParente, type VilleDeParente } from "@/src/core/worldgen/parente";
import { CORVELUNE, HAUTS_PRES, SARRANQUE, VAL_D_ESTENE } from "@/src/core/worldgen/parenteEssai";

/**
 * V4-331 — les quatre sociétés de `specs/societes.md` §4.10, vécues par le
 * personnage d'un bout à l'autre : les vrais services, une base en mémoire.
 */
vi.mock("server-only", () => ({}));

type Personne = { nom: string; genre: "f" | "m"; age: number; axes?: Record<string, number>; mort?: { year: number; month: number; day: number }; metier?: string };
let gens: Record<string, Personne> = {};
let relations: RelationEcrite[] = [];
let bourse = 0;
let sansEnfant: string | null = null;
let scene: SceneState;

vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 0 } }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ revealFacets: async (_s: unknown, p: { facets: string[] }) => ({ revealed: p.facets }) }));
const calendrier = { months: Array.from({ length: 12 }, (_, i) => ({ name: `Mois ${i + 1}`, days: 30 })), weekdays: [], currentDate: { year: 1000, month: 1, day: 1 } };
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => calendrier }));
const defait = vi.fn(async (_e: unknown) => void _e);
vi.mock("@/src/server/services/effetsDIntrigue", () => ({ releveDuTour: () => ({ ecrire: defait }) }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));
vi.mock("@/src/server/services/currencySystem", () => ({ readCurrencySystemForEntity: async () => ({ coins: [{ key: "cp", valueInBase: 1 }] }) }));
vi.mock("@/src/core/rules/currency", async (vrai) => ({ ...(await vrai<object>()), totalValueCp: (c: { cp: number }) => c.cp }));
vi.mock("@/src/server/services/inventoryActions", () => ({
  readInventorySnapshot: async () => ({ currency: { cp: bourse }, items: [] }),
  changeCurrency: async (_s: unknown, p: { delta: { cp: number } }) => {
    if (bourse + p.delta.cp < 0) return { error: "insufficient_funds" };
    bourse += p.delta.cp;
    return {};
  },
}));
vi.mock("@/src/server/repos/relations", () => ({
  insertRelation: async (_s: unknown, p: { sourceEntityId: string; targetEntityId: string; relationType: string }) => {
    relations.push({ from: p.sourceEntityId, type: p.relationType, to: p.targetEntityId });
    return { ok: true };
  },
  listUnionsOf: async (_s: unknown, p: { entityIds: string[] }) =>
    relations.filter((r) => ["married_to", "partner_of"].includes(r.type) && (p.entityIds.includes(r.from) || p.entityIds.includes(r.to))).map((r) => ({ source_entity_id: r.from, target_entity_id: r.to, relation_type: r.type })),
}));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async (_s: unknown, p: { sourceEntityIds: string[] }) => p.sourceEntityIds.flatMap((id) => (gens[id]?.axes ? [{ source_entity_id: id, axes: gens[id]!.axes }] : [])) }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: gens[id]!.nom })) }));
vi.mock("@/src/server/repos/sessions", () => ({ getSessionEventById: async () => ({ session_id: "s" }) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async () => [],
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) =>
    ids.flatMap((id) => [
      { entity_id: id, block_type: "character", data: { __v: 1, species: { kind: "rule", key: "human" }, background: { kind: "rule", key: "soldier" }, classes: [], abilities: { method: "standard_array", base: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, choices: {}, hp_method: "fixed", portrait_asset_id: null, age: gens[id]!.age, pronouns: { sets: [gens[id]!.genre === "f" ? "she" : "he"] }, ...(gens[id]!.mort ? { death: { ...gens[id]!.mort, precision: "day" } } : {}) } },
      { entity_id: id, block_type: "personality", data: { __v: 1, poles: [], motive: null, routine: gens[id]!.metier ?? null, intimacy: { orientation: { romantic: { genders: ["f", "m"] } } } } },
    ]).filter((b) => types.includes(b.block_type)),
}));

const { suivreLesEnfants } = await import("./enfantsDuPersonnage");
const { suivreLIntime } = await import("./intime");
const { lireTaMaison, repondrePourLaMaison, semaineDeLaMaison, vivreEnMaison } = await import("./maisonDuPersonnage");

const PLUSIEURS: Intimates = [8, 0, 0, 0];
const UN_SEUL: Intimates = [-8, 0, 0, 0];
const page = (v: VilleDeParente, intimates: Intimates, faits: FaitsDeParente = {}): SettlementBlockData =>
  ({
    __v: 1, seed: 7, population: 3_000, zone: "bourg", wealth: "correcte", biome: "grassland", peoples: [], trades: [],
    // La parenté que le §4.10 déduit pour cette société.
    kinship: parenteDeLaVille(v),
    history_present: { stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0, intimates, kinship: faits },
  }) as unknown as SettlementBlockData;

function entrer(settlement: SettlementBlockData, presents: string[]): void {
  scene = {
    locationId: "place", time: { day: 10, hour: 12, minute: 0 }, present: presents.map((entityId) => ({ entityId, zone: "near" })), sketches: [], activeCombatId: null,
    trainDeVie: { pj: { jour: 10, jours: 0, dusCp: 0, logementCp: 0, palier: "modeste" } },
    life: { locationId: "place", placeType: "tavern", cityId: "ville", workers: [], agenda: [], regime: null, computed: [], news: [], settlement },
  } as unknown as SceneState;
}

const QUI = { campaignId: "c", worldId: "w", pcEntityId: "pj", callerId: "u" };
/** Un tour où le personnage dit cette phrase : sa maison d'abord, puis l'intime, comme dans la boucle du tour. */
async function dire(texte: string): Promise<string> {
  const p = { ...QUI, pcName: gens.pj!.nom, sessionEventId: "tour", texte };
  const a = await repondrePourLaMaison({} as never, { ...p, scene });
  const e = a.faits.length === 0 ? await suivreLesEnfants({} as never, { ...p, scene: a.scene }) : { scene: a.scene, faits: [] };
  const b = await suivreLIntime({} as never, { ...p, scene: e.scene });
  scene = b.scene;
  return [...a.faits, ...e.faits, ...b.faits].join(" ");
}
/** Les jours passent, un minuit après l'autre. */
async function attendre(jours: number): Promise<string> {
  const faits: string[] = [];
  for (let i = 0; i < jours; i++) {
    scene = { ...scene, time: { ...scene.time, day: scene.time.day + 1 } };
    const r = await vivreEnMaison({} as never, { ...QUI, scene });
    scene = r.scene;
    faits.push(...r.faits);
  }
  return faits.join(" ");
}
async function semaine(toWeek = 1): Promise<string> {
  const { settlement } = scene.life!;
  const calcul = creerCalculFamilial(3, { population: 3_000, relations, parente: parenteDuFoyer(settlement)!, genres: new Map(Object.entries(gens).map(([id, g]) => [id, g.genre])) });
  // Un foyer que la ville tire sans enfant, pour l'essai.
  const seul = sansEnfant;
  const familleDe = (id: string) => (id === seul ? { ...calcul.familleDe(id), proches: calcul.familleDe(id).proches.filter((x) => x.lien !== "child") } : calcul.familleDe(id));
  const liens = { calcul: { ...calcul, familleDe }, morts: new Set(), ages: Object.fromEntries(Object.entries(gens).map(([id, g]) => [id, g.age])), relations: [] } as unknown as LiensDeFamille;
  const r = await semaineDeLaMaison({} as never, {
    scene, qui: QUI, city: { cityId: "ville" }, settlement, gameSeed: 3, toWeek, places: new Set(["ville", "place"]), relations, liens, villeDAilleurs: async () => null,
    personalities: new Map(Object.keys(gens).map((id) => [id, { __v: 1, poles: [], motive: null, routine: gens[id]!.metier ?? null } as never])),
  });
  scene = r.scene;
  return r.faits.join(" ");
}
const enSemaineOu = async (attendu: RegExp): Promise<string> => {
  for (let s = 1; s < 40; s++) {
    const dit = await semaine(s);
    if (attendu.test(dit)) return dit;
  }
  throw new Error(`Jamais dit : ${attendu}`);
};
const maison = () => scene.maisons!.pj!;
const maisonOuRien = () => scene.maisons?.pj;
const EPRIS = { friendship_hostility: 70, attraction_repulsion: 70 };

beforeEach(() => {
  relations = [];
  sansEnfant = null;
  bourse = 0;
  defait.mockClear();
});

describe("Sarranque, plusieurs épouses (§4.10)", () => {
  beforeEach(() => {
    gens = { pj: { nom: "Aubin", genre: "m", age: 30 }, mira: { nom: "Mira", genre: "f", age: 28, axes: EPRIS }, sorya: { nom: "Sorya", genre: "f", age: 27, axes: EPRIS } };
    entrer(page(SARRANQUE, PLUSIEURS), ["mira"]);
  });

  it("un homme sans fortune apprend le prix avant de demander, et le doit après les noces", async () => {
    const annonce = await dire("Mira, veux-tu m'épouser ?");
    expect(annonce).toContain("Avant toute demande");
    expect(annonce).toMatch(/paie .* le prix de l'union/);
    expect(annonce).toContain("ce serait une dette");
    expect(relations).toEqual([]);
    const { montantCp } = maison().annonce!.termes;
    expect(montantCp).toBeGreaterThan(0);

    expect(await dire("Mira, veux-tu m'épouser ?")).toContain("promises l'une à l'autre");
    const noces = await dire("Mira, célébrons nos noces !");
    expect(noces).toContain("sont mariées");
    expect(noces).toContain("une dette entre les deux maisons");
    expect(maison().dettes).toMatchObject([{ avec: "mira", due: true, resteCp: montantCp }]);
    // Le couple vit chez l'époux : aucun toit ne s'ouvre à lui.
    expect(maison().toits).toEqual([]);

    bourse = 100;
    expect(await dire("Je paie ma dette à la maison de Mira.")).toContain("Il reste");
    expect(bourse).toBe(0);
    expect(maison().dettes[0]!.resteCp).toBe(montantCp - 100);
    expect(await attendre(365)).toContain("réclame");
  });

  it("riche, il prend une seconde épouse si la première y consent", async () => {
    bourse = 10_000_000;
    relations = [{ from: "pj", type: "married_to", to: "sorya" }];
    expect(await dire("Mira, veux-tu m'épouser ?")).toContain("l'accord du conjoint déjà là");
    gens.sorya!.axes = { friendship_hostility: 10, attraction_repulsion: 0 };
    expect(await dire("Mira, veux-tu m'épouser ?")).toContain("refuse d'en accueillir un autre");
    gens.sorya!.axes = EPRIS;
    expect(await dire("Mira, veux-tu m'épouser ?")).toContain("promises l'une à l'autre");
    const avant = bourse;
    expect(await dire("Mira, célébrons nos noces !")).toMatch(/Aubin verse/);
    expect(bourse).toBeLessThan(avant);
    const lignes = (await lireTaMaison({} as never, { campaignId: "c", userId: "u" })).filter((l) => l.sorte === "conjoint").map((l) => l.texte);
    expect(lignes).toEqual(["Mariage avec Sorya.", "Mariage avec Mira."]);
  });

  it("sans fortune, l'usage ne lui ouvre pas une seconde union ; et la loi d'une seule union la laisse sans noces", async () => {
    relations = [{ from: "pj", type: "married_to", to: "sorya" }];
    await dire("Mira, veux-tu m'épouser ?");
    expect(await dire("Mira, veux-tu m'épouser ?")).toContain("l'usage n'ouvre pas une autre union");

    bourse = 10_000_000;
    entrer(page(SARRANQUE, PLUSIEURS, { laws: { one_spouse: 3 } }), ["mira"]);
    await dire("Mira, veux-tu m'épouser ?");
    expect(await dire("Mira, veux-tu m'épouser ?")).toContain("sans noces");
    expect(relations.at(-1)).toMatchObject({ type: "partner_of", to: "mira" });
  });

  it("une femme peut y être demandée comme seconde épouse, et refuser sans suite", async () => {
    gens = { pj: { nom: "Aude", genre: "f", age: 30 }, bran: { nom: "Bran", genre: "m", age: 40, axes: EPRIS, metier: "noble" }, sorya: { nom: "Sorya", genre: "f", age: 38 } };
    relations = [{ from: "bran", type: "married_to", to: "sorya" }];
    const dit = await enSemaineOu(/demande Aude en mariage/);
    expect(dit).toContain("comme second conjoint");
    expect(dit).toContain("La maison de Bran paie");
    expect(await dire("Je refuse l'union que Bran me propose.")).toContain("sans rancune");
    expect(maison().propositions).toEqual([]);
    expect(relations).toHaveLength(1);
    // Il ne revient pas à la charge avant un an.
    for (let s = 1; s < 40; s++) expect(await semaine(s)).toBe("");
  });

  it("à la mort de son père, le cadet ne reçoit rien, et peut contester", async () => {
    gens = { pj: { nom: "Aubin", genre: "m", age: 30 }, pere: { nom: "Bran", genre: "m", age: 62, mort: { year: 1000, month: 1, day: 8 } }, ainee: { nom: "Sorya", genre: "f", age: 38 } };
    relations = [{ from: "pere", type: "parent_of", to: "pj" }, { from: "pere", type: "parent_of", to: "ainee" }, { from: "pere", type: "located_in", to: "ville" }];
    expect(await semaine()).toMatch(/La maison va .*le personnage ne reçoit rien/);
    // Une fois par mort.
    expect(await semaine(2)).toBe("");
    expect(await dire("Je conteste l'héritage de Bran.")).toContain("On donne raison au personnage");
    expect(bourse).toBeGreaterThan(0);
    expect(await dire("Je conteste l'héritage de Bran.")).toBe("");
  });
});

describe("le Val d'Estène, plusieurs époux (§4.10)", () => {
  beforeEach(() => {
    gens = { pj: { nom: "Aubin", genre: "m", age: 30 }, mira: { nom: "Mira", genre: "f", age: 28, axes: EPRIS }, loic: { nom: "Loïc", genre: "m", age: 33, axes: { friendship_hostility: 50 } } };
    relations = [{ from: "mira", type: "married_to", to: "loic" }];
    entrer(page(VAL_D_ESTENE, PLUSIEURS), ["mira"]);
  });

  it("il épouse une place parmi des frères : l'accord de l'époux, puis la grande maison et ses aînés", async () => {
    bourse = 10_000_000;
    await dire("Mira, veux-tu m'épouser ?");
    expect(await dire("Mira, veux-tu m'épouser ?")).toContain("promises l'une à l'autre");
    const noces = await dire("Mira, célébrons nos noces !");
    expect(noces).toContain("Le grand âge y commande");
    expect(maison().toits).toMatchObject([{ par: "mira", residence: "longhouse", authority: "elders" }]);
    expect(await attendre(30)).toContain("attendent la part du personnage");
    expect(await dire("Je travaille pour la maison de Mira.")).toContain("trois jours");
    expect(await attendre(3)).toContain("a fait sa part de travail");
    // Il peut partir : au bout d'un an, sa place est donnée.
    scene = { ...scene, locationId: "loin" };
    expect(await attendre(365)).toContain("a donné sa place");
  });

  it("un homme déjà marié n'y prend pas une seconde épouse", async () => {
    relations = [{ from: "pj", type: "married_to", to: "sorya" }];
    gens.sorya = { nom: "Sorya", genre: "f", age: 30, axes: EPRIS };
    bourse = 10_000_000;
    await dire("Mira, veux-tu m'épouser ?");
    expect(await dire("Mira, veux-tu m'épouser ?")).toContain("l'usage n'ouvre pas une autre union");
  });

  it("une maison sans héritier l'adopte, et il en hérite comme un enfant", async () => {
    gens = { pj: { nom: "Aubin", genre: "m", age: 25 } };
    relations = [];
    // Une personne âgée et sans enfant, telle que la ville la calcule.
    const calc = creerCalculFamilial(3, { population: 3_000, parente: parenteDuFoyer(scene.life!.settlement)! });
    const vieux = Array.from({ length: 3_000 }, (_, i) => `v${i}`).find((id) => {
      const f = calc.familleDe(id);
      return !f.proches.some((p) => p.lien === "child" && p.vivant) && !f.proches.filter((p) => p.lien === "sibling").some((s) => calc.familleDe(s.id).proches.some((q) => q.lien === "child" && q.vivant));
    })!;
    gens[vieux] = { nom: "Oda", genre: "f", age: 66, axes: { friendship_hostility: 60 } };
    expect(await enSemaineOu(/adopter/)).toContain("Oda, qui n'a pas d'enfant, propose d'adopter Aubin");
    expect(await dire("J'accepte l'adoption qu'Oda me propose.")).toContain("Oda adopte Aubin");
    expect(relations).toContainEqual({ from: "pj", type: "adopted_by", to: vieux });
    expect(defait).toHaveBeenCalledWith({ kind: "relation_added", source: "pj", type: "adopted_by", target: vieux });
    expect(maison().toits).toMatchObject([{ par: vieux }]);
    gens[vieux]!.mort = { year: 1000, month: 1, day: 9 };
    expect(await semaine(39)).toContain("la maison ne se divise pas");
  });
});

describe("les Hauts-Prés, la maison passe par les mères (§4.10)", () => {
  beforeEach(() => {
    gens = { pj: { nom: "Aubin", genre: "m", age: 30 }, mira: { nom: "Mira", genre: "f", age: 28, axes: EPRIS } };
    entrer(page(HAUTS_PRES, UN_SEUL), ["mira"]);
  });

  it("il sert une saison, s'unit, vit chez elle ; veuf, il retourne chez les siens", async () => {
    expect(await dire("Quelles sont vos coutumes ?")).toContain("La maison y passe à la fille aînée.");
    expect(await dire("Mira, veux-tu m'épouser ?")).toMatch(/Aubin doit \d+ jours de travail chez les parents de Mira/);
    expect(await dire("Mira, veux-tu m'épouser ?")).toContain("Chaque jour passé dans la ville compte");
    const { jours } = maison().service!;
    expect(jours).toBeGreaterThanOrEqual(90);
    expect(await dire("Mira, célébrons nos noces !")).toContain("le service promis aux beaux-parents n'est pas fini");
    expect(await attendre(jours)).toContain("plus rien n'empêche les noces");
    const noces = await dire("Mira, célébrons nos noces !");
    expect(noces).toContain("sont mariées");
    expect(noces).toContain("La mère et son frère y commandent");
    expect(maison().service).toBeUndefined();
    expect(bourse).toBe(0);

    gens.mira!.mort = { year: 1000, month: 1, day: 20 };
    expect(await semaine()).toContain("retourne chez les siens");
    expect(maison().toits).toEqual([]);
  });

  it("une seule union : qui a déjà quelqu'un est refusé", async () => {
    gens.sorya = { nom: "Sorya", genre: "f", age: 30, axes: EPRIS };
    relations = [{ from: "pj", type: "married_to", to: "sorya" }];
    await dire("Mira, veux-tu m'épouser ?");
    expect(await dire("Mira, veux-tu m'épouser ?")).toContain("les usages d'ici refusent cette union");
  });
});

describe("Corvelune, les maisons indivises (§4.10)", () => {
  it("un toit, une table, des aîné·es à qui obéir, et une place à la mort d'un parent d'ici", async () => {
    gens = { pj: { nom: "Aude", genre: "f", age: 30 }, malo: { nom: "Bran", genre: "m", age: 32, axes: EPRIS } };
    entrer(page(CORVELUNE, UN_SEUL), ["malo"]);
    // Ici, c'est la maison de l'époux qui paie : celle de Bran.
    expect(await dire("Bran, veux-tu m'épouser ?")).toContain("La maison de Bran paie");
    await dire("Bran, veux-tu m'épouser ?");
    const noces = await dire("Bran, célébrons nos noces !");
    expect(noces).toContain("s'ouvre au personnage");
    expect(bourse + (maison().dettes[0]?.resteCp ?? 0)).toBeGreaterThan(0);
    // Ce qu'elle gagne dehors, la maison s'attend à en voir une part.
    expect(await attendre(30)).toContain("de ce qu'il a gagné dehors");
    bourse = 1_000;
    const { montantCp } = maison().toits[0]!.demande!;
    expect(await dire("Je paie ma part à la maison de Bran.")).toContain("paie sa part");
    expect(bourse).toBe(1_000 - montantCp);
    // La garder pour soi trois fois : la porte se ferme.
    expect(await attendre(150)).toContain("lui ferme sa porte");
  });

  it("la maison d'un parent ne se divise pas", async () => {
    gens = { pj: { nom: "Aude", genre: "f", age: 30 }, pere: { nom: "Bran", genre: "m", age: 62, mort: { year: 1000, month: 1, day: 8 } } };
    relations = [{ from: "pere", type: "parent_of", to: "pj" }];
    entrer(page(CORVELUNE, UN_SEUL), []);
    expect(await semaine()).toContain("la maison ne se divise pas");
    expect(bourse).toBe(0);
    // Une mort d'avant la partie n'ouvre rien.
    gens.pere!.mort = { year: 990, month: 1, day: 1 };
    entrer(page(CORVELUNE, UN_SEUL), []);
    expect(await semaine()).toBe("");
  });
});

describe("un monde à la parenté simple", () => {
  it("rien ne change : pas d'annonce, pas de maison, pas de semaine", async () => {
    gens = { pj: { nom: "Aubin", genre: "m", age: 30 }, mira: { nom: "Mira", genre: "f", age: 28, axes: EPRIS } };
    const simple = page(SARRANQUE, PLUSIEURS);
    delete simple.history_present!.kinship;
    entrer(simple, ["mira"]);
    expect(await dire("Mira, veux-tu m'épouser ?")).toContain("promises l'une à l'autre");
    expect(scene.maisons).toBeUndefined();
    expect(await lireTaMaison({} as never, { campaignId: "c", userId: "u" })).toEqual([]);
  });
});

describe("les enfants du personnage (V4-387)", () => {
  beforeEach(() => {
    gens = { pj: { nom: "Aubin", genre: "m", age: 30 }, mira: { nom: "Mira", genre: "f", age: 28, axes: { friendship_hostility: 60 } }, loic: { nom: "Loïc", genre: "m", age: 33, axes: EPRIS } };
    relations = [{ from: "pj", type: "married_to", to: "loic" }];
    entrer(page(SARRANQUE, UN_SEUL), ["mira"]);
  });

  it("deux hommes demandent à une amie, par contrat : chaque part est dite, l'enfant vient, le reste se paie", async () => {
    bourse = 100;
    expect(await dire("Mira, accepterais-tu de porter notre enfant, par contrat ?")).toContain("n'a pas de quoi s'engager");
    expect(maisonOuRien()).toBeUndefined();
    bourse = 100_000;
    const accord = await dire("Mira, accepterais-tu de porter notre enfant, par contrat ?");
    expect(accord).toContain("Mira accepte librement de porter l'enfant d'Aubin");
    expect(accord).toContain("à l'arrivée de l'enfant");
    const [e] = maison().enfants!;
    expect(bourse).toBe(100_000 - e!.soldeCp);
    expect(await dire("Je voudrais adopter un enfant.")).toContain("déjà attendu");
    const lignes = await lireTaMaison({} as never, { campaignId: "c", userId: "u" });
    expect(lignes.find((l) => l.sorte === "enfant")!.texte).toContain("que Mira porte : attendu dans 270 jours");
    expect(await attendre(270)).toContain("L'enfant attendu est né, et va bien. Le personnage doit maintenant à Mira");
    expect(maison().dettes).toMatchObject([{ avec: "mira", cause: "child", due: true }]);
    expect(await dire("J'appelle mon enfant Élio.")).toContain("s'appelle désormais Élio");
    expect(maison().enfants).toMatchObject([{ prenom: "Élio", arrive: true }]);
  });

  it("par don, il faut une vraie amitié ; et jamais avec une personne mineure", async () => {
    gens.mira!.axes = { friendship_hostility: 5 };
    expect(await dire("Mira, voudrais-tu porter notre enfant ?")).toContain("leur lien n'est pas assez fort");
    gens.mira!.axes = { friendship_hostility: 90 };
    gens.mira!.age = 16;
    expect(await dire("Mira, voudrais-tu porter notre enfant ?")).toBe("");
    gens.mira!.age = 28;
    expect(await dire("Mira, voudrais-tu porter notre enfant ?")).toContain("C'est un don");
    expect(await dire("Je renonce à cet accord.")).toContain("L'affaire s'arrête là");
    expect(maison().enfants).toEqual([]);
  });

  it("il adopte sans demander à personne ; un rite n'existe que si le monde l'admet", async () => {
    expect(await dire("Je demande un rite pour avoir un enfant.")).toContain("ne connaît de rite");
    expect(await dire("Je voudrais adopter un enfant.")).toContain("on cherche un enfant sans maison");
    expect(await attendre(30)).toContain("il arrive chez le personnage");
  });

  it("là où la parenté est restée simple, la phrase reste une parole", async () => {
    const simple = page(SARRANQUE, UN_SEUL);
    delete (simple as { kinship?: unknown }).kinship;
    delete (simple.history_present as { kinship?: unknown }).kinship;
    entrer(simple, ["mira"]);
    expect(await dire("Mira, voudrais-tu porter notre enfant ?")).toBe("");
  });

  it("un couple ami de deux femmes lui demande de donner, il accepte, et l'enfant est le leur", async () => {
    relations = [{ from: "mira", type: "married_to", to: "sorya" }];
    sansEnfant = "mira";
    gens.sorya = { nom: "Sorya", genre: "f", age: 29 };
    gens.mira!.axes = { friendship_hostility: 80 };
    const dit = await enSemaineOu(/de les aider à en avoir un/);
    expect(dit).toContain("un refus n'aura pas de suite");
    expect(await dire("J'accepte de donner pour l'enfant de Mira.")).toContain("Aubin accepte librement d'aider");
    expect(maison().enfants).toMatchObject([{ role: "gives", voie: "donor" }]);
    expect(await attendre(270)).toContain("il est chez les siens, comme convenu");
    expect((await lireTaMaison({} as never, { campaignId: "c", userId: "u" })).filter((l) => l.sorte === "enfant")).toEqual([]);
  });
});
