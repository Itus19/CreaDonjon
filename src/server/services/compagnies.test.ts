import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { accueillir, fonder, type Compagnie } from "@/src/core/rules/compagnie";
import { compagniesDe } from "@/src/core/rules/compagniesRivales";
import { SANS_RIVALES, type PartieEnCours } from "@/src/core/rules/rivales";
import { defaultRuntimeState } from "@/src/core/schemas/runtimeState";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";

/** V4-354 — Câblage : former, rejoindre, quitter et perdre une compagnie, et ce que les autres changent au monde. Les règles sont testées dans `src/core/rules/compagnie*.test.ts`. */
const id = (n: number) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const [ORSENE, MIRA, GARIN, SOEUR, FORT, PJ] = [1, 2, 3, 4, 5, 9].map(id) as [string, string, string, string, string, string];
const NOMS: Record<string, string> = { [ORSENE]: "Orsène", [MIRA]: "Mira", [GARIN]: "Garin", [SOEUR]: "Ysaut", [PJ]: "Aubin" };
const GRAINE = 42;

let mj = true;
let scene: SceneState;
let maison: unknown = null;
let affiches: unknown[] = [];
let amitie = 0;
let bourse = 0;
let blocs: { entity_id: string; block_type: string; data: unknown }[] = [];
let etats: { entity_id: string; state: unknown }[] = [];
let relations: unknown[] = [];
let gestes: unknown[] = [];
let lectures: string[] = [];
let pages = 0;
const monde: unknown[] = [];
const ecrits: unknown[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene, putSceneState: async (_s: unknown, p: { state: SceneState }) => void (scene = zSceneState.parse(JSON.parse(JSON.stringify(p.state)))) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: async (_s: unknown, ids: string[], types: string[]) => (lectures.push("fiches"), blocs.filter((b) => ids.includes(b.entity_id) && types.includes(b.block_type))), listBlocksOfTypeForWorld: async () => (lectures.push("affaires"), []) }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((x) => ({ id: x, name: NOMS[x] ?? x, entity_kind: "character" })) }));
vi.mock("@/src/server/repos/pcDeeds", () => ({ listPcDeedsSince: async () => gestes }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => [{ source_entity_id: MIRA, axes: { friendship_hostility: amitie, trust_distrust: amitie } }] }));
vi.mock("@/src/server/repos/relations", () => ({ insertRelation: async (_s: unknown, p: { targetEntityId: string }) => void monde.push(["lien", p.targetEntityId]), listRelationsForEntity: async () => relations }));
vi.mock("@/src/server/repos/runtimeState", () => ({ listRuntimeStatesForCampaign: async () => (lectures.push("états"), etats) }));
vi.mock("@/src/server/repos/sessions", () => ({ listJournalDesQuetes: async () => (lectures.push("journal"), []) }));
vi.mock("@/src/server/services/effetsDIntrigue", () => ({ releveDuTour: () => ({ ecrire: async (p: unknown) => void ecrits.push(p) }) }));
vi.mock("@/src/server/services/intrigues", () => ({ contrecarrerIntrigueDeQuete: async (_s: unknown, p: { seed: number }) => (monde.push(["intrigue", p.seed]), true) }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => bourse, bouger: async (_s: unknown, _p: unknown, cp: number) => ((bourse += cp), true) }));
vi.mock("@/src/server/services/marche", () => ({ marchesDe: async () => null }));
vi.mock("@/src/server/services/menaces", () => ({ detruireLaMenace: async (_s: unknown, p: { seed: number }) => (monde.push(["menace", p.seed]), true), menacesDesBlocs: () => [] }));
vi.mock("@/src/server/services/npcSheet", () => ({ giveNpcSheet: async () => "ok" }));
const nouvellePage = (nom: string) => {
  const page = id(6).replace("0000", String(1000 + pages++));
  NOMS[page] = nom;
  return { ok: true, entity: { id: page, name: nom } };
};
vi.mock("@/src/server/services/promotion", () => ({ promoteToEntity: async (_s: unknown, p: { name: string }) => nouvellePage(p.name) }));
vi.mock("@/src/server/services/sceneSketches", () => ({
  promoteSketch: async (_s: unknown, p: { sketchId: string }) => {
    const esquisse = scene.sketches.find((x) => x.id === p.sketchId)!;
    const page = nouvellePage(esquisse.name);
    scene = { ...scene, sketches: scene.sketches.filter((x) => x !== esquisse), present: [...scene.present, { entityId: page.entity.id, zone: "near" }] };
    return page;
  },
}));
vi.mock("@/src/server/services/reputation", () => ({ lireLaReserveDeRumeurs: async () => null }));
vi.mock("@/src/server/services/soloQuests", () => ({ estLeMjDeLaPartie: async () => mj, journal: (e: unknown) => e, lireLesQuetes: async () => [] }));
vi.mock("@/src/server/services/tableauDeGuilde", () => ({ laMaisonIci: async () => (lectures.push("maison"), maison), lireLeTableau: async () => (lectures.push("tableau"), affiches), pageDeLaVille: (s: SceneState) => (s.voyage ? null : s.locationId) }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => GRAINE }));
vi.mock("@/src/server/services/worlds", async () => ({ getCalendar: async () => ({ ...(await import("@/src/core/calendar/defaultCalendar")).DEFAULT_CALENDAR, currentDate: { year: 1200, month: 1, day: 1 } }) }));

const { compagniesDuTour } = await import("./compagnies");
const { partagerAvecLesSiens } = await import("./partageDeCompagnie");
const supabase = {} as SupabaseClient<Database>;
const jouer = async (text: string, plus: Partial<Parameters<typeof compagniesDuTour>[1]> = {}) =>
  (await compagniesDuTour(supabase, { worldId: "w", campaignId: "c", sessionId: "s", playerEntityId: PJ, callerId: "u", text, prise: null, echouees: 0, aTerre: false, ...plus })).faits.join("\n");
const sienne = () => scene.compagnies?.[PJ];
const jour = (day: number) => void (scene = { ...scene, time: { ...scene.time, day } });
const avec = (c: Compagnie) => void (scene = { ...scene, compagnies: { [PJ]: c } });
const aDeux = (plus: Partial<Compagnie> = {}): Compagnie => ({ ...accueillir(fonder({ nom: "Les Cent Pas", jour: 8, heure: 8 * 24 + 8 }), { entityId: MIRA, nom: "Mira", rang: 0, jour: 8, amitie: 40 }), ...plus });
/** Une ville connue de la scène, sans rien de plus. */
const enVille = () => void (scene = { ...scene, life: { locationId: ORSENE, cityId: ORSENE, placeType: "market", settlement: { __v: 1, seed: 5, population: 9_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [] }, workers: [], agenda: [], regime: null, computed: [], news: [] } } as unknown as SceneState);
const comptoir = { maison: { cityId: ORSENE, nom: "Orsène", forme: "hall", force: 5, population: 9_000 }, ville: {} };

beforeEach(() => {
  mj = true;
  const vide = emptyScene(ORSENE);
  scene = { ...vide, time: { ...vide.time, day: 8, hour: 8 }, present: [PJ, MIRA].map((entityId) => ({ entityId, zone: "near" as const })) };
  [maison, affiches, amitie, bourse, blocs, etats, relations, gestes, lectures, pages] = [null, [], 0, 0, [], [], [], [], [], 0];
  monde.length = ecrits.length = 0;
});

describe("former une compagnie", () => {
  it("un tour ordinaire ne lit que la scène, et en ville la maison d'ici", async () => {
    expect(await jouer("je regarde autour de moi")).toBe("");
    expect(lectures).toEqual([]);
    enVille();
    await jouer("je regarde autour de moi");
    expect(lectures).toEqual(["maison"]);
    expect(sienne()).toBeUndefined();
  });

  it("se fonde, puis Mira y entre quand elle a assez d'amitié", async () => {
    expect(await jouer("je fonde une compagnie, « Les Cent Pas »")).toContain("Les Cent Pas");
    expect(await jouer("Mira, veux-tu rejoindre ma compagnie ?")).toContain("Mira décline");
    expect(sienne()!.membres).toEqual([]);
    amitie = 80;
    expect(await jouer("Mira, veux-tu rejoindre ma compagnie ?")).toContain("Mira accepte");
    expect(sienne()!.membres).toMatchObject([{ entityId: MIRA, nom: "Mira", place: "with" }]);
  });

  it("une annonce au comptoir amène du monde le lendemain ; une personne nommée prend corps", async () => {
    maison = comptoir;
    expect(await jouer("je cloue une annonce pour recruter dans ma compagnie")).toContain("guilde d'Orsène");
    jour(9);
    expect(await jouer("je bois un verre")).toContain("l'annonce a fait venir du monde");
    const [premier] = sienne()!.candidats!.gens;
    expect(await jouer(`${premier!.nom}, je te propose de rejoindre ma compagnie`)).toContain(`${premier!.nom} accepte`);
    expect(sienne()!.membres).toMatchObject([{ nom: premier!.nom }]);
    // « Annuler ce tour » saura effacer la page.
    expect(ecrits).toMatchObject([{ kind: "entity_created", entity_id: sienne()!.membres[0]!.entityId }]);
  });

  it("à terre, en combat, ou sans être à la tête de la partie, rien ne se joue", async () => {
    await jouer("je fonde une compagnie, « Les Cent Pas »", { aTerre: true });
    scene = { ...scene, activeCombatId: id(7) };
    await jouer("je fonde une compagnie, « Les Cent Pas »");
    scene = { ...scene, activeCombatId: null };
    mj = false;
    await jouer("je fonde une compagnie, « Les Cent Pas »");
    expect(sienne()).toBeUndefined();
  });
});

describe("rejoindre, quitter, perdre", () => {
  it("rejoindre une compagnie d'ici : ses membres prennent corps, et qui la mène décide", async () => {
    maison = comptoir;
    const la = compagniesDe({ cityId: ORSENE, forme: "hall", graine: GRAINE, jour: 8, langue: null });
    const visee = la.find((c) => c.recrute && c.rang <= 1) ?? la.find((c) => c.recrute)!;
    const reponse = await jouer(`je demande à rejoindre la compagnie « ${visee.nom} »`);
    if (visee.rang <= 1) {
      expect(reponse).toContain("accepte le personnage");
      expect(sienne()!.membres.map((m) => m.nom)).toEqual(visee.gens.map((g) => g.nom));
      expect(sienne()!.mene).toBe(sienne()!.membres[0]!.entityId);
      expect(scene.rivales!.finies).toContain(visee.id);
      expect(await jouer("on partage à parts égales dans la compagnie")).toContain("Ce n'est pas au personnage d'en décider");
      expect(await jouer("je quitte la compagnie")).toContain("Le personnage quitte");
      expect(sienne()).toBeUndefined();
    } else expect(reponse).toContain("refuse");
  });

  it("dissoudre la sienne rend sa part de la caisse", async () => {
    avec(aDeux({ caisseCp: 1_000 }));
    expect(await jouer("je dissous la compagnie")).toContain("se sépare");
    expect(bourse).toBe(500);
    expect(sienne()).toBeUndefined();
  });

  it("Mira meurt : sa part va à sa sœur", async () => {
    const c = aDeux();
    avec({ ...c, partage: "common_chest", caisseCp: 1_000 });
    relations = [{ relation_type: "sibling_of", direction: "out", other: { id: SOEUR, name: "Ysaut" } }];
    etats = [{ entity_id: MIRA, state: { ...defaultRuntimeState(), death_saves: { success: 0, fail: 3 } } }];
    expect(await jouer("je m'agenouille")).toMatch(/perdu Mira.*à Ysaut/);
    expect(sienne()!.membres).toEqual([]);
  });

  it("une quête indigne se dit, et des gages ne suffisent plus au rang B", async () => {
    avec(aDeux());
    blocs = [{ entity_id: MIRA, block_type: "worldview", data: { __v: 1, poles: { peace_force: -90, mercy_justice: -80 }, statements: [] } }];
    scene = { ...scene, gages: { [PJ]: [{ entityId: GARIN, nom: "Garin", parJourCp: 200, payeJusqua: 9 }] } } as unknown as SceneState;
    const dit = await jouer("j'accepte", { prise: { rang: 4, data: { __v: 1, state: "in_progress", giver: null, objectives: [{ id: "o1", text: "Tuer Bran", done: false, check: { kind: "defeated", entity_id: SOEUR } }], rewards: [], prerequisites: [] } as never } });
    expect(dit).toContain("Garin n'est là que pour ses gages");
    expect(scene.gages![PJ]).toEqual([]);
  });

  it("une prime se partage à parts égales", async () => {
    avec(aDeux());
    bourse = 1_000;
    expect((await partagerAvecLesSiens(supabase, { campaignId: "c", callerId: "u", playerEntityId: PJ, sommeCp: 1_000 })).join()).toContain("à Mira");
    expect(bourse).toBe(500);
  });
});

describe("les autres compagnies", () => {
  const partie = (plus: Partial<PartieEnCours>): PartieEnCours => ({ compagnie: `${ORSENE}:9`, nom: "Les Loups d'août", rang: 6, meneur: "Bran", source: "s", titre: "Le fort", rangDeLaQuete: 0, genre: "threat", cityId: ORSENE, depuis: 1, fin: 8, ...plus });
  const rentrer = async (plus: Partial<PartieEnCours>, issue: RegExp) => {
    // La graine fait l'issue : on cherche la première date qui donne celle qu'on veut.
    for (let depuis = 1; depuis < 60; depuis++) {
      monde.length = 0;
      scene = { ...scene, rivales: { ...SANS_RIVALES, jours: { [ORSENE]: 8 }, parties: [partie({ ...plus, depuis })] } };
      const dit = await jouer("j'attends");
      if (issue.test(dit)) return dit;
    }
    throw new Error("issue jamais tirée");
  };

  it("prennent des affiches dès le lendemain", async () => {
    enVille();
    maison = comptoir;
    affiches = Array.from({ length: 7 }, (_, rang) => ({ genre: "threat", rang, fait: "f", source: `s${rang}`, quete: { title: `Quête ${rang}`, objectives: [] }, primeCp: 100, echeance: 90 }));
    await jouer("je regarde");
    expect(lectures).not.toContain("tableau");
    jour(20);
    await jouer("je regarde");
    expect(scene.rivales!.parties.length).toBeGreaterThan(0);
    lectures = [];
    await jouer("je regarde");
    expect(lectures).toEqual([]);
  });

  it("réussir détruit la menace, déjoue l'intrigue ou brise la bande", async () => {
    await rentrer({ affaire: { genre: "menace", seed: 7 } }, /c'est fait/);
    expect(monde).toEqual([["menace", 7]]);
    await rentrer({ genre: "inquiry", affaire: { genre: "intrigue", seed: 8 } }, /c'est fait/);
    expect(monde).toEqual([["intrigue", 8]]);
    await rentrer({ genre: "bounty_band", source: "bande:3", force: 9 }, /c'est fait/);
    expect(scene.faitsQuiPesent).toMatchObject([{ genre: "bande_touchee", bande: "bande:3", force: 5 }]);
  });

  it("échouer ne change rien au monde", async () => {
    await rentrer({ affaire: { genre: "menace", seed: 7 } }, /sans avoir mené à bien/);
    expect(monde).toEqual([]);
  });

  it("qui n'est pas rentré a une page là où il allait, et s'y retrouve", async () => {
    await rentrer({ rang: 1, rangDeLaQuete: 5, lieu: FORT, affaire: { genre: "menace", seed: 7 } }, /n'est pas rentrée/);
    const [perdue] = scene.rivales!.perdues;
    expect(perdue).toMatchObject({ nom: "Les Loups d'août", ou: FORT, membre: { nom: "Bran" } });
    expect(monde).toEqual([["lien", FORT]]);
    scene = { ...scene, locationId: FORT };
    expect(await jouer("j'entre")).toContain("retrouve Bran");
    expect(scene.present.map((x) => x.entityId)).toContain(perdue!.membre.id);
    expect(scene.rivales!.perdues).toEqual([]);
  });
});
