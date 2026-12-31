import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import type { ParlersDeVille } from "@/src/core/worldgen/parlers";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";

/** V4-375 — Câblage des langues : l'arrivée, l'interprète, la langue de longue date, la carte. Les règles sont testées dans `src/core/rules/langues.test.ts`. */

const PJ = "pj";
let attitude = 0;
let nees: string[] = [];
const notees: object[] = [];
let enBase: SceneState | null = null;

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: PJ }) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => enBase }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id === "v" ? "Ostral" : "Mabelle", entity_kind: id === "v" ? "location" : "character" })) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: async () => [{ entity_id: "mabelle", data: FICHE }] }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => [{ source_entity_id: "mabelle", axes: { friendship_hostility: attitude } }] }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 42 }));
vi.mock("@/src/server/services/promotion", () => ({ promoteToEntity: async (_s: unknown, p: { name: string }) => (nees.push(p.name), { ok: true, entity: { id: `pnj-${nees.length}` } }) }));
vi.mock("@/src/server/services/pagesDesLangues", () => ({ noterLesLangues: async (_s: unknown, p: object) => void notees.push(p) }));
vi.mock("@/src/server/services/npcSheet", () => ({ giveNpcSheet: async () => ({ ok: true }), giveNpcGear: async () => ({ ok: true }) }));

const { lireTesLangues, vivreSesLangues } = await import("./langues");
const supabase = {} as SupabaseClient<Database>;
const FICHE = { __v: 1, size: "M", creature_type: "humanoïde", ac: { value: 10 }, hp: { value: 4 }, speed: "9 m", abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, traits: [], actions: [], reactions: [], legendary_actions: [], languages: "Vriens, Granois" };
const vrien = { key: "c-vrie", name: "Vriens" };
const granois = { key: "c-grane", name: "Granois" };
const page = MONDE_ESSAI.sites[0]!;
const scene = (languages: ParlersDeVille | undefined, x: { population?: number; jour?: number; langues?: SceneState["langues"] } = {}): SceneState =>
  ({
    locationId: "marche",
    time: { day: x.jour ?? 10, hour: 12, minute: 0 },
    present: [],
    sketches: [],
    life: { locationId: "marche", cityId: "v", placeType: "tavern", workers: [], computed: [], news: [], settlement: { ...page.settlement, population: x.population ?? 5_000, history_present: { ...(languages ? { languages } : {}) } } },
    ...(x.langues ? { langues: x.langues } : {}),
  }) as unknown as SceneState;
const ETRANGER = { [PJ]: { origine: granois, choisies: [], regles: ["goblin"], dites: [] } };
const jouer = (s: SceneState, texte = "", languages: string[] = ["common", "goblin"]) =>
  vivreSesLangues(supabase, { campaignId: "c", worldId: "w", pcEntityId: PJ, pcName: "Ash", callerId: "u", sessionEventId: null, scene: s, texte, fiche: { sheet: { grantedSpells: [] }, spellcastingData: null, languages } as never });

beforeEach(() => {
  attitude = 0;
  nees = [];
  enBase = null;
});

describe("les langues en jeu", () => {
  it("au réglage simple, rien : ni fait, ni état, ni carte", async () => {
    const s = scene(undefined);
    expect(await jouer(s, "J'engage un interprète")).toEqual({ scene: s, faits: [], repondu: false });
    enBase = s;
    expect(await lireTesLangues(supabase, { campaignId: "c", userId: "u" })).toEqual([]);
  });

  it("au départ, il parle la langue d'ici ; ailleurs, on lui dit une fois ce qu'il ne comprend pas", async () => {
    const depart = await jouer(scene({ people: granois }));
    expect(depart.scene.langues![PJ]).toMatchObject({ origine: granois, regles: ["goblin"], dites: ["v"] });
    expect(depart.faits).toHaveLength(1);
    const ailleurs = await jouer(scene({ people: vrien }, { langues: ETRANGER }));
    expect(ailleurs.faits.join()).toContain("ne comprend pas");
    // V4-382 : ce qu'il entend ici a sa page, une fois par ville.
    expect(notees.at(-1)).toMatchObject({ cityId: "v", langues: [vrien] });
    const avant = notees.length;
    const encore = await jouer(ailleurs.scene);
    expect(notees).toHaveLength(avant);
    expect(encore.faits).toEqual([]);
    expect(encore.scene).toBe(ailleurs.scene);
  });

  const DEUX_LANGUES: ParlersDeVille = { people: vrien, trade: granois };
  it("l'interprète est une personne, tirée si personne n'est là, payée chaque soir ; on la remercie", async () => {
    const r = await jouer(scene(DEUX_LANGUES, { langues: ETRANGER, population: 200 }), "J'engage un interprète.");
    expect(r.repondu).toBe(true);
    expect(nees).toHaveLength(1);
    expect(r.scene.gages![PJ]).toEqual([expect.objectContaining({ entityId: "pnj-1", nom: nees[0], tache: "traduire", payeJusqua: 10 })]);
    expect(r.scene.present.map((x) => x.entityId)).toEqual(["pnj-1"]);
    expect(r.scene.langues![PJ]!.suite).toEqual({ "pnj-1": { langues: [vrien, granois], groupe: "merchants" } });
    expect(zSceneState.parse({ ...emptyScene("marche", { day: 10, hour: 12, minute: 0 }), gages: r.scene.gages, langues: r.scene.langues })).toMatchObject({ gages: r.scene.gages, langues: r.scene.langues });
    expect((await jouer(r.scene, "J'engage un interprète.")).faits.at(-1)).toContain("traduit déjà");
    enBase = r.scene;
    const carte = await lireTesLangues(supabase, { campaignId: "c", userId: "u" });
    expect(carte.map((l) => l.texte).join()).toContain(`${nees[0]} traduit pour toi`);
    const geste = carte.flatMap((l) => l.gestes).find((g) => g.cle === "remercier")!;
    const seul = await jouer(r.scene, geste.phrase);
    expect(seul.scene.gages![PJ]).toEqual([]);
    expect(seul.scene.langues![PJ]!.suite).toEqual({});
  });
  it("la personne nommée devant lui sert d'abord, si elle parle les deux et le veut bien", async () => {
    const ici = { ...scene(DEUX_LANGUES, { langues: ETRANGER }), present: [{ entityId: PJ }, { entityId: "mabelle" }] } as unknown as SceneState;
    const r = await jouer(ici, "J'engage Mabelle comme interprète.");
    expect(nees).toEqual([]);
    expect(r.scene.gages![PJ]).toEqual([expect.objectContaining({ entityId: "mabelle", nom: "Mabelle" })]);
    attitude = -80;
    const refus = await jouer(ici, "J'engage Mabelle comme interprète.");
    expect(refus.faits.at(-1)).toContain("ne veut pas");
    expect(refus.scene.gages).toBeUndefined();
  });
  it("personne ne parle les deux langues : pas d'interprète ; un ancien forfait garde ses jours payés", async () => {
    const r = await jouer(scene({ people: vrien }, { langues: ETRANGER }), "J'engage un interprète.");
    expect(r.faits.at(-1)).toContain("Personne ici ne parle");
    expect(nees).toEqual([]);
    enBase = scene({ people: vrien }, { langues: { [PJ]: { ...ETRANGER[PJ], interprete: { cityId: "v", jusqua: 12 } } } });
    expect((await lireTesLangues(supabase, { campaignId: "c", userId: "u" })).map((l) => l.texte).join()).toContain("reste encore 2 jours");
  });
  it("un compagnon garde les langues de chez lui, et la carte dit qu'il traduit", async () => {
    const s = { ...scene({ people: vrien }, { langues: ETRANGER }), present: [{ entityId: "mabelle" }], compagnies: { [PJ]: { membres: [{ entityId: "mabelle", nom: "Mabelle" }] } } } as unknown as SceneState;
    const r = await jouer({ ...s, langues: { [PJ]: { ...ETRANGER[PJ], suite: { mabelle: { langues: [vrien, granois] } } } } });
    expect(r.scene.langues![PJ]!.suite!.mabelle!.langues).toEqual([vrien, granois]);
    enBase = r.scene;
    const carte = await lireTesLangues(supabase, { campaignId: "c", userId: "u" });
    expect(carte.map((l) => l.texte).join()).toContain("Mabelle te traduit tout");
    expect((await jouer(s)).scene.langues![PJ]!.suite!.mabelle!.langues.map((l) => l.key)).toContain("c-vrie");
  });

  it("une langue de sa fiche en vaut une du monde, une seule fois", async () => {
    const dit = "Je connais la langue du peuple des Vriens depuis l'enfance.";
    const r = await jouer(scene({ people: vrien, trade: { key: "c-x", name: "Xer" } }, { langues: ETRANGER }), dit);
    expect(r.scene.langues![PJ]!.choisies).toEqual([vrien]);
    const autre = await jouer(r.scene, "Je connais la langue du peuple Xer depuis l'enfance.");
    expect(autre.scene.langues![PJ]!.choisies).toEqual([vrien]);
    expect((await jouer(scene({ people: vrien }, { langues: ETRANGER }), dit, ["common"])).scene.langues![PJ]!.choisies).toEqual([]);
  });

  it("la carte dit ce qu'il parle, ce qu'on parle ici, et propose l'interprète et les leçons", async () => {
    enBase = scene(DEUX_LANGUES, { langues: ETRANGER });
    const lignes = await lireTesLangues(supabase, { campaignId: "c", userId: "u" });
    expect(lignes.flatMap((l) => l.gestes.map((g) => g.cle))).toEqual(["interprete", "connait", "apprendre"]);
    // Chaque bouton écrit une phrase que le moteur reconnaît.
    const connait = lignes.flatMap((l) => l.gestes).find((g) => g.cle === "connait")!;
    expect((await jouer(enBase, connait.phrase)).scene.langues![PJ]!.choisies).toEqual([vrien]);
  });

  it("au cran des règles (V4-376) : il parle sa fiche, le commun suffit, et la carte propose la langue des gens d'ici", async () => {
    const commun = { key: "common", name: "Commun" };
    const naine: ParlersDeVille = { rules: 1, people: { key: "dwarvish", name: "Nain" }, trade: commun, court: commun };
    // Il jouait au cran des peuples : ses langues repartent de sa fiche.
    const r = await jouer(scene(naine, { langues: ETRANGER }), "", ["common", "elvish"]);
    expect(r.scene.langues![PJ]).toMatchObject({ origine: commun, regles: ["elvish"], choisies: [] });
    expect(r.faits.join()).toContain("le commun et l'elfique");
    expect(r.faits.join()).toContain("les gens parlent le nain, que le personnage ne comprend pas");
    expect((await jouer(r.scene, "", ["common", "elvish"])).faits).toEqual([]);
    enBase = r.scene;
    const lignes = await lireTesLangues(supabase, { campaignId: "c", userId: "u" });
    expect(lignes.map((l) => l.texte).join(" ")).toContain("Il s'apprend en 50 journées");
    expect(lignes.flatMap((l) => l.gestes)).toEqual([{ cle: "apprendre", phrase: "Je prends des leçons de langue : je veux apprendre le nain." }]);
    const nain = await jouer(scene(naine, { langues: ETRANGER }), "", ["common", "dwarvish"]);
    expect(nain.faits.join()).toContain("on se confie à lui");
  });
});
