import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import type { ParlersDeVille } from "@/src/core/worldgen/parlers";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";

/** V4-375 — Câblage des langues : l'arrivée, l'interprète, la langue de longue date, la carte. Les règles sont testées dans `src/core/rules/langues.test.ts`. */

const PJ = "pj";
let bourse = 0;
let enBase: SceneState | null = null;

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: PJ }) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => enBase }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [{ id: "v", name: "Ostral" }] }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({
  bouger: async (_s: unknown, _p: unknown, cp: number) => {
    if (bourse + cp < 0) return false;
    bourse += cp;
    return true;
  },
}));

const { lireTesLangues, vivreSesLangues } = await import("./langues");
const supabase = {} as SupabaseClient<Database>;
const vrien = { key: "c-vrie", name: "Vriens" };
const granois = { key: "c-grane", name: "Granois" };
const page = MONDE_ESSAI.sites[0]!;
const scene = (languages: ParlersDeVille | undefined, x: { population?: number; jour?: number; langues?: SceneState["langues"] } = {}): SceneState =>
  ({
    locationId: "marche",
    time: { day: x.jour ?? 10, hour: 12, minute: 0 },
    present: [],
    sketches: [],
    life: { locationId: "marche", cityId: "v", workers: [], settlement: { ...page.settlement, population: x.population ?? 5_000, history_present: { ...(languages ? { languages } : {}) } } },
    ...(x.langues ? { langues: x.langues } : {}),
  }) as unknown as SceneState;
const ETRANGER = { [PJ]: { origine: granois, choisies: [], regles: ["goblin"], dites: [] } };
const jouer = (s: SceneState, texte = "", languages: string[] = ["common", "goblin"]) =>
  vivreSesLangues(supabase, { campaignId: "c", worldId: "w", pcEntityId: PJ, pcName: "Ash", callerId: "u", sessionEventId: null, scene: s, texte, fiche: { sheet: { grantedSpells: [] }, spellcastingData: null, languages } as never });

beforeEach(() => {
  bourse = 10_000;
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
    const encore = await jouer(ailleurs.scene);
    expect(encore.faits).toEqual([]);
    expect(encore.scene).toBe(ailleurs.scene);
  });

  it("l'interprète se paie d'avance, et demande une ville assez grande", async () => {
    const r = await jouer(scene({ people: vrien }, { langues: ETRANGER }), "J'engage un interprète pour 3 jours.");
    expect(r.repondu).toBe(true);
    expect(r.scene.langues![PJ]!.interprete).toEqual({ cityId: "v", jusqua: 12 });
    expect(bourse).toBeLessThan(10_000);
    const village = await jouer(scene({ people: vrien }, { langues: ETRANGER, population: 200 }), "J'engage un interprète.");
    expect(village.scene.langues![PJ]!.interprete).toBeUndefined();
    bourse = 0;
    const pauvre = await jouer(scene({ people: vrien }, { langues: ETRANGER }), "J'engage un interprète.");
    expect(pauvre.scene.langues![PJ]!.interprete).toBeUndefined();
    expect(pauvre.faits.at(-1)).toContain("bourse");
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
    enBase = scene({ people: vrien }, { langues: ETRANGER });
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
